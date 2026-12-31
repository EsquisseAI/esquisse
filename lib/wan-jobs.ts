import {db} from './server'
import {getAuth} from './auth'
import {isPilot,walletFor,walletSnapshot,budget} from './studio-wallet'
import {verifiedTrial,trialConfigured,remainingMicros} from './muse-trial'
import {museMeter} from './muse-costs'
import {managedFee} from './usage-pricing'
import {wanPrice,type Plan,type WanJob} from './happywan'
import {WanError,inspectWan,uploadWan,startWan,pollWan,downloadWan} from './toapis-happywan'
import {setTimeout as delay} from 'node:timers/promises'
import {saveWanFile,removeWanFile} from './wan-storage'

export function wanDB(){
  const sql=db()
  sql.exec(`CREATE TABLE IF NOT EXISTS wan_jobs(
    id TEXT PRIMARY KEY REFERENCES quotes(id), owner TEXT NOT NULL, created INTEGER NOT NULL,
    fingerprint TEXT NOT NULL, plan TEXT NOT NULL, details TEXT NOT NULL, status TEXT NOT NULL,
    progress INTEGER NOT NULL DEFAULT 0, message TEXT NOT NULL DEFAULT '', charged INTEGER,
    lease INTEGER NOT NULL DEFAULT 0, done INTEGER NOT NULL DEFAULT 0
  ) STRICT;
  CREATE INDEX IF NOT EXISTS wan_owner ON wan_jobs(owner,created);
  CREATE TABLE IF NOT EXISTS wan_files(id TEXT PRIMARY KEY REFERENCES wan_jobs(id), mp4 BLOB, object_key TEXT UNIQUE,
    size INTEGER NOT NULL, CHECK((mp4 IS NULL) != (object_key IS NULL))) STRICT`)
  return sql
}
function atomic<T>(fn:()=>T){
  const sql=db()
  sql.exec('BEGIN IMMEDIATE')
  try{const value=fn();sql.exec('COMMIT');return value}
  catch(error){sql.exec('ROLLBACK');throw error}
}
function keyFor(plan:Plan){
  return (plan==='trial'?process.env.ESQUISSE_MUSE_TRIAL_KEY:process.env.TOAPIS_API_KEY)?.trim()
}

export async function wanAccount(request:Request){
  const session=await (await getAuth(request)).api.getSession({headers:request.headers})
  if(!session?.user.id)throw new WanError('Sign in to generate a video.',401)
  const owner=session.user.id,sql=wanDB()
  let plan:Plan|null=null,balance:number|null=null
  if(trialConfigured()&&verifiedTrial(sql,session.user)){
    plan='trial'
    balance=remainingMicros(sql,owner)
  }else if(walletFor(owner)==='live'&&keyFor('live')){
    plan='live'
    balance=walletSnapshot(sql,owner,plan).available
  }else if(!process.env.ESQUISSE_PUBLIC_ORIGIN&&!process.env.BETTER_AUTH_URL&&isPilot(owner)&&keyFor('pilot')){
    plan='pilot'
  }
  return {owner,plan,balance}
}
export function wanHistory(owner:string):WanJob[]{
  return db().prepare(`SELECT details,status,progress,charged,message FROM wan_jobs WHERE owner=? AND status!='deleted'
    ORDER BY created DESC, rowid ASC LIMIT 100`).all(owner).map(({details,...info})=>({...JSON.parse(String(details)),...info}))
}

export async function deleteWan(owner:string,id:string){
  const sql=wanDB()
  const row=sql.prepare('SELECT done,status,object_key FROM wan_jobs LEFT JOIN wan_files USING(id) WHERE owner=? AND id=?').get(owner,id)
  if(!row)throw new WanError('Video not found.',404)
  if(row.status==='deleted')return
  if(!row.done)throw new WanError('Wait for processing and billing to finish.',409)
  if(row.object_key)await removeWanFile(id,String(row.object_key))
  // Retain the receipt and request fingerprint so a retry cannot create a second debit.
  atomic(()=>{
    sql.prepare('DELETE FROM wan_files WHERE id=?').run(id)
    sql.prepare("UPDATE wan_jobs SET details='{}',message='',status='deleted' WHERE id=? AND owner=? AND done=1").run(id,owner)
  })
}

function finish(id:string,status:'completed'|'failed'|'review',message:string,cost:number|null,mp4?:Awaited<ReturnType<typeof saveWanFile>>){
  const sql=db()
  atomic(()=>{
    const row=sql.prepare('SELECT plan,details,status FROM wan_jobs WHERE id=? AND done=0').get(id)
    if(!row)return
    if(mp4)sql.prepare('INSERT INTO wan_files VALUES (?,?,?,?)').run(id,mp4.bytes,mp4.key,mp4.size)
    const delivered=!!mp4||row.status==='completed'
    const {maximum}=JSON.parse(String(row.details))
    // A successful delivery never captures more than the displayed ceiling.
    const charge=delivered ? cost===null?null:Math.min(maximum,cost+(row.plan==='live'?Math.round(managedFee(cost/10000)*10000):0)):0
    const done=status!=='completed'||charge!==null
    sql.prepare(`UPDATE wan_jobs SET status=?,message=?,charged=?,done=?,progress=CASE WHEN ? THEN 100 ELSE progress END WHERE id=?`)
      .run(delivered?'completed':status,message,charge,+done,+delivered,id)
    if(row.plan==='live' && done){
      const result=sql.prepare('UPDATE studio_holds SET captured=?,supplier_estimate=coalesce(?,supplier_estimate) WHERE id=? AND captured IS NULL')
        .run(charge??0,cost,id)
      if(!result.changes)throw Error('Missing video hold')
    }
  })
}

export async function submitWan(form:FormData,account:Awaited<ReturnType<typeof wanAccount>>){
  const {plan,owner}=account
  if(!plan)throw new WanError('Live video is unavailable for this account.',403)
  const key=keyFor(plan)
  if(!key)throw new WanError('Video service unavailable.',503)
  const {req,media,input,fingerprint}=await inspectWan(form,owner)
  const sql=db(),id='wan-'+req.request
  const {supplier,maximum,output}=wanPrice(req.quality,req.mode,req.seconds,input,plan,req.fast)
  const {count}=req
  const ids=atomic(()=>{
    const existing=sql.prepare('SELECT owner,fingerprint,status FROM wan_jobs WHERE id=?').get(id)
    if(existing){
      if(existing.status==='deleted'||existing.owner!==owner||existing.fingerprint!==fingerprint)throw new WanError('Request already used.',409)
      return null
    }
    if(req.plan!==plan||req.maximum!==maximum*count)throw new WanError('Video price changed. Check the source duration and refresh.',409)
    const pending=sql.prepare('SELECT count(*) AS n FROM wan_jobs WHERE owner=? AND done=0').get(owner)!
    if(Number(pending.n)+count>4)throw new WanError('Up to 4 videos can run at once. Reduce the batch or wait.',429)
    if(plan==='trial'&&remainingMicros(sql,owner)<supplier*count)throw new WanError('Insufficient private Studio credit.',402)
    if(plan==='live'){
      if(walletSnapshot(sql,owner,plan).available<maximum*count)throw new WanError('Insufficient Studio balance.',402)
      const today=new Date().setUTCHours(0,0,0,0)
      const used=sql.prepare("SELECT coalesce(sum(supplier_estimate),0) AS cost FROM studio_holds WHERE mode='live' AND created>=?").get(today)!
      if(Number(used.cost)+supplier*count>budget())throw new WanError('Daily Studio budget reached.',429)
    }
    // Reserve the entire batch together. The first job doubles as the replay key.
    const created=Date.now()
    return Array.from({length:count},(_,index)=>{
      const job=index===0?id:'wan-'+crypto.randomUUID()
      const details={id:job,inputSeconds:input,referenceCount:media.length,requestedSeconds:req.seconds,requestedRatio:req.ratio,createdAt:new Date(created).toISOString(),mode:req.mode,quality:req.quality,
        ratio:['Edit','Extend'].includes(req.mode)?'Source ratio':req.ratio,seconds:output,sound:req.sound,fast:req.fast,prompt:req.prompt,maximum,
        ...(count>1?{batchId:id,batchSize:count,batchIndex:index+1}:{})}
      sql.prepare('INSERT INTO quotes VALUES (?,?)').run(job,JSON.stringify({id:job,modelId:req.fast?'happywan-prime':'happywan',supplier:'ToAPIs',input,output,maximum,supplierMicros:supplier}))
      if(plan==='trial')sql.prepare('INSERT INTO studio_trial_slots VALUES (?,1,?)').run(job,supplier)
      if(plan==='live')sql.prepare('INSERT INTO studio_holds(id,owner,mode,created,reserved,supplier_estimate) VALUES(?,?,?,?,?,?)')
        .run(job,owner,plan,created,maximum,supplier)
      sql.prepare("INSERT INTO wan_jobs(id,owner,created,fingerprint,plan,details,status) VALUES (?,?,?,?,?,?,'submitting')")
        .run(job,owner,created,fingerprint,plan,JSON.stringify(details))
      museMeter(sql,job).start(1)
      return job
    })
  })
  if(!ids)return id
  let refs:Awaited<ReturnType<typeof uploadWan>>
  try{
    refs=await uploadWan(key,media)
  }catch(e){
    for(const job of ids)atomicFailure(job,e instanceof WanError?e.message:'Reference upload failed.')
    return id
  }
  await Promise.all(ids.map(async job=>{
    try{
      const task=await startWan(key,job,req,refs)
      atomic(()=>{
        museMeter(sql,job).record(1,task.id,task.billing)
        sql.prepare("UPDATE wan_jobs SET status='processing' WHERE id=?").run(job)
      })
    }catch(e){
      if(e instanceof WanError)atomicFailure(job,e.message)
      else{
        // Never replay an ambiguous POST. Retain its business ID for reconciliation.
        sql.prepare("UPDATE wan_jobs SET status='review',message=? WHERE id=?").run('Submission unconfirmed. Do not resubmit. Reference '+job,job)
      }
    }
  }))
  return id
}

function atomicFailure(id:string,reason:string){
  museMeter(db(),id).unsent(1)
  finish(id,'failed',reason,0)
}

// Next after() keeps polling when the tab closes. A later visit recovers work after restarts.
const workers=new Set<string>()
export async function resumeWan(owner:string){
  const sql=wanDB()
  const rows=sql.prepare(`SELECT w.id,w.created,w.plan,w.status,c.task_id FROM wan_jobs w
    JOIN muse_costs c ON c.quote_id=w.id AND c.slot=1 WHERE w.owner=? AND w.done=0`).all(owner)
  await Promise.all(rows.map(async row=>{
    const id=String(row.id),key=keyFor(row.plan as Plan)
    if(workers.has(id))return
    const deadline=Number(row.created)+2*3600000
    if(!row.task_id||!key){
      if(Date.now()>deadline)finish(id,'review','Request needs review. Reference '+id,null)
      return
    }
    workers.add(id)
    try{
      while(Date.now()<deadline){
        if(!sql.prepare('UPDATE wan_jobs SET lease=? WHERE id=? AND done=0 AND lease<?').run(Date.now()+300000,id,Date.now()).changes)return
        try{
          const task=await pollWan(key,String(row.task_id))
          museMeter(sql,id).record(1,task.id,task.billing)
          const bill=sql.prepare('SELECT usd_micros FROM muse_costs WHERE quote_id=? AND slot=1').get(id)!
          const cost=bill.usd_micros as number|null
          if(task.status==='failed'){
            finish(id,'failed','Generation failed.',cost)
            return
          }
          if(task.status==='completed'){
            const url=task.result?.data?.[0]?.url
            if(!url)throw Error('Waiting for video')
            const saved=sql.prepare('SELECT 1 FROM wan_files WHERE id=?').get(id)
            const file=saved?undefined:await saveWanFile(id,await downloadWan(url))
            finish(id,'completed',cost===null?'Final cost pending.':'',cost,file)
            if(cost!==null)return
          }else if(Number.isFinite(task.progress)){
            sql.prepare('UPDATE wan_jobs SET progress=? WHERE id=?').run(Math.min(99,Math.max(0,Math.floor(task.progress!))),id)
          }
        }catch{/* Retry status or download only. Never submit twice. */}
        finally{sql.prepare('UPDATE wan_jobs SET lease=0 WHERE id=?').run(id)}
        await delay(Date.now()-Number(row.created)<600000?6000:30000)
      }
      finish(id,'review','Delivery or billing needs review. Reference '+id,null)
    }finally{workers.delete(id)}
  }))
}
