import {test,expect} from '@playwright/test'
import {randomUUID} from 'node:crypto'
import {mkdtempSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {walletSnapshot,walletHistory} from '../lib/studio-wallet'

test('video holds share the Studio budget, survive Image cleanup and cap the debit',async()=>{
  const state=globalThis as typeof globalThis & {esquisseGatewayDb?:import('node:sqlite').DatabaseSync}
  const prior=state.esquisseGatewayDb,env={...process.env},owner=randomUUID(),original=global.fetch
  delete state.esquisseGatewayDb
  try{
    Object.assign(process.env,{ESQUISSE_DATA_DIR:mkdtempSync(join(tmpdir(),'wan-test-')),ESQUISSE_MUSE_DAILY_CAP_CENTS:'60',
      TOAPIS_API_KEY:'fake',ESQUISSE_S3_BUCKET:''})
    let calls=0
    global.fetch=async (input,init)=>{
      if(String(input).endsWith('/fixture.mp4'))return new Response(new Uint8Array(readFileSync('public/media/coupe.mp4')))
      if(String(input).endsWith('/uploads/videos'))return Response.json({data:{url:'https://files.toapis.com/test.mp4'}})
      if(init?.method==='POST'){calls++
        if(calls===6)expect(JSON.parse(String(init.body))).toMatchObject({model:'happywan-prime',duration:-1,reference_task_type:'edit',ratio:'adaptive'})
        if(calls===4)return Response.json({},{status:422})
        return Response.json({id:'wan-test-'+calls,status:'queued'})}
      return Response.json({id:String(input).split('/').pop(),status:'completed',billing:{status:'settled',cost_usd:'0.45'},
        result:{data:[{url:'https://files.toapis.com/fixture.mp4'}]}})
    }
    const {submitWan,wanDB,resumeWan}=await import('../lib/wan-jobs')
    const sql=wanDB()
    const submit=(request=randomUUID(),count=1)=>{
      const form=new FormData()
      form.append('request',JSON.stringify({owner,request,plan:'live',mode:'References',prompt:'Test',
        sound:true,seconds:5,quality:'720p',ratio:'Auto',count,maximum:540000*count}))
      return submitWan(form,{owner,plan:'live',balance:5000000})
    }
    await expect(submit()).rejects.toThrow('Insufficient Studio balance')
    sql.prepare("INSERT INTO studio_orders(id,owner,mode,cents,created,paid) VALUES (?,?, 'live',500,?,?)").run(randomUUID(),owner,Date.now(),Date.now())
    const request=randomUUID()
    await expect(submit(randomUUID(),2)).rejects.toThrow('Daily Studio budget')
    expect(walletSnapshot(sql,owner,'live').held).toBe(0)
    await submit(request)
    await submit(request)
    await expect(submit()).rejects.toThrow('Daily Studio budget')
    expect(calls).toBe(1)
    sql.prepare('UPDATE studio_holds SET created=? WHERE owner=?').run(Date.now()-16*60000,owner)
    expect(walletSnapshot(sql,owner,'live').held).toBe(540000)
    await resumeWan(owner)
    await resumeWan(owner)
    expect(walletSnapshot(sql,owner,'live')).toMatchObject({available:4460000,held:0})
    expect(walletHistory(sql,owner,'live').some(row=>row.kind==='video'&&row.amount===-540000)).toBe(true)
    expect(sql.prepare('SELECT usd_micros FROM muse_costs').get()?.usd_micros).toBe(450000)
    process.env.ESQUISSE_MUSE_DAILY_CAP_CENTS='500'
    const batch=randomUUID()
    await submit(batch,4)
    await submit(batch,4)
    expect(calls).toBe(5)
    expect(walletSnapshot(sql,owner,'live').held).toBe(3*540000)
    await expect(submit(randomUUID(),2)).rejects.toThrow('Up to 4 videos')
    await resumeWan(owner)
    expect(walletSnapshot(sql,owner,'live')).toMatchObject({available:5000000-4*540000,held:0})
    expect(sql.prepare("SELECT count(*) n FROM wan_jobs WHERE status='failed'").get()?.n).toBe(1)
    const edit=(maximum:number)=>{
      const form=new FormData()
      form.append('request',JSON.stringify({owner,request:randomUUID(),plan:'live',mode:'Edit',fast:true,prompt:'Adjust the color',
        sound:false,seconds:5,quality:'720p',ratio:'Auto',count:1,maximum}))
      form.append('reference_video',new File([readFileSync('public/media/coupe.mp4')],'source.mp4',{type:'video/mp4'}))
      return submitWan(form,{owner,plan:'live',balance:2840000})
    }
    await expect(edit(864000)).rejects.toThrow('Video price changed')
    expect(calls).toBe(5)
    const id=await edit(1088600)
    expect(calls).toBe(6)
    expect(JSON.parse(String(sql.prepare('SELECT details FROM wan_jobs WHERE id=?').get(id)?.details))).toMatchObject({fast:true,maximum:1088600})
    expect(walletSnapshot(sql,owner,'live').held).toBe(1088600)
    await resumeWan(owner)
    expect(walletSnapshot(sql,owner,'live')).toMatchObject({held:0,available:2840000-607500})
  }finally{
    global.fetch=original
    process.env=env
    const db=(globalThis as typeof state).esquisseGatewayDb
    db?.close()
    state.esquisseGatewayDb=prior
  }
})
