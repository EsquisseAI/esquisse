import {DatabaseSync} from 'node:sqlite'
import {createHash,randomUUID} from 'node:crypto'
import {existsSync} from 'node:fs'
import {join} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import {pathToFileURL} from 'node:url'
import {DeleteObjectCommand,GetObjectCommand,PutObjectCommand,S3Client} from '@aws-sdk/client-s3'
import {snapshot} from './storage-snapshot.mjs'

const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
export function initialize(db) {
  db.exec(`PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS studio_objects (
      id TEXT PRIMARY KEY, object_key TEXT UNIQUE NOT NULL, digest TEXT NOT NULL, size INTEGER NOT NULL,
      state TEXT NOT NULL CHECK(state IN ('pending','ready','delete')));
    CREATE INDEX IF NOT EXISTS studio_objects_state ON studio_objects(state);`)
  for(const table of ['jobs','variations']) {
    db.exec(`CREATE TRIGGER IF NOT EXISTS cleanup_${table} AFTER DELETE ON ${table}
      BEGIN UPDATE studio_objects SET state='delete' WHERE id=OLD.id; END;`)
  }
}

// A single worker owns transfers. The database row doubles as a durable retry queue.
// Retrying a PUT always uses the same opaque key, including after a crash.
export async function drain(db,send,limit=20) {
  let changes=0
  for(const row of db.prepare("SELECT object_key FROM studio_objects WHERE state='delete' LIMIT ?").all(limit)){
    await send(DeleteObjectCommand,row.object_key)
    db.prepare("DELETE FROM studio_objects WHERE object_key=? AND state='delete'").run(row.object_key)
    changes++
  }
  for(const table of ['jobs','variations']){
    const owner=table==='jobs'?'j.id':'j.quote_id'
    const ids=db.prepare(`SELECT j.id FROM ${table} j JOIN render_owners r ON r.quote_id=${owner}
      WHERE length(j.image)>0 LIMIT ?`).all(limit)
    for(const {id} of ids){
      const bytes=db.prepare('SELECT image FROM '+table+' WHERE id=?').get(id)?.image
      if(!bytes?.length)continue
      const digest=sha(bytes)
      db.prepare(`INSERT OR IGNORE INTO studio_objects SELECT ?,?,?,?,'pending'
        WHERE EXISTS(SELECT 1 FROM ${table} WHERE id=? AND length(image)>0)`)
        .run(id,'renders/'+randomUUID(),digest,bytes.length,id)
      const ref=db.prepare("SELECT * FROM studio_objects WHERE id=? AND state='pending'").get(id)
      if(!ref || ref.digest!==digest)continue
      await send(PutObjectCommand,ref.object_key,bytes)
      const {Body}=await send(GetObjectCommand,ref.object_key)
      if(sha(await Body.transformToByteArray())!==digest)throw Error('Storage checksum mismatch')
      db.exec('BEGIN IMMEDIATE')
      try {
        if(db.prepare("UPDATE studio_objects SET state='ready' WHERE object_key=? AND state='pending'").run(ref.object_key).changes){
          if(!db.prepare("UPDATE "+table+" SET image=X'' WHERE id=? AND image=?").run(id,bytes).changes)throw Error('Image changed')
          changes++
        }
        db.exec('COMMIT')
      }catch(error){db.exec('ROLLBACK');throw error}
    }
  }
  return changes
}

async function start(){
  const env=process.env
  const dir=env.ESQUISSE_DATA_DIR
  const client=new S3Client({endpoint:env.ESQUISSE_S3_ENDPOINT,region:env.ESQUISSE_S3_REGION,
    requestChecksumCalculation:'WHEN_REQUIRED',maxAttempts:2,
    credentials:{accessKeyId:env.ESQUISSE_S3_ACCESS_KEY_ID,secretAccessKey:env.ESQUISSE_S3_SECRET_ACCESS_KEY}})
  const send=(Command,Key,Body)=>client.send(new Command({Bucket:env.ESQUISSE_S3_BUCKET,Key,...(Body?{Body}:{})}),
    {abortSignal:AbortSignal.timeout(60000)})
  const path=join(dir,'studio.sqlite')
  while(!existsSync(path)||!existsSync(join(dir,'accounts.sqlite')))await delay(5000)
  const db=new DatabaseSync(path)
  while(!db.prepare("SELECT 1 FROM sqlite_master WHERE name='variations'").get())await delay(5000)
  initialize(db)
  const auth=new DatabaseSync(join(dir,'accounts.sqlite'),{readOnly:true})
  const version=()=>[db,auth].map(d=>d.prepare('PRAGMA data_version').get().data_version).join('/')
  let saved='',next=0,dirty=true
  for(;;){
    try {
      const n=await drain(db,send)
      if(n){dirty=true;console.log('Private storage transfers completed:',n)}
    }catch{dirty=true;console.error('Storage retry pending, local originals retained')}
    if(Date.now()>=next){
      const current=version()
      try {
        if(dirty||saved!==current){
          await snapshot(dir,send)
          saved=current
          dirty=false
          console.log('Encrypted database snapshot verified')
        }
        next=Date.now()+120000
      }catch{console.error('Snapshot pending retry');next=Date.now()+60000}
    }
    await delay(8000)
  }
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href)
  start().catch(()=>{console.error('Storage worker stopped');process.exitCode=1})
