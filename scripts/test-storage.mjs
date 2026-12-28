import {DatabaseSync} from 'node:sqlite'
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {randomBytes} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {drain,initialize} from './storage-worker.mjs'
import {snapshot,decrypt} from './storage-snapshot.mjs'

const dir=mkdtempSync(join(tmpdir(),'storage-test-'))
const db=new DatabaseSync(join(dir,'studio.sqlite'))
try{
  const auth=new DatabaseSync(join(dir,'accounts.sqlite'))
  auth.exec("PRAGMA journal_mode=WAL;CREATE TABLE users(id);INSERT INTO users VALUES(42)")
  auth.close()
  db.exec(`PRAGMA journal_mode=WAL;
    CREATE TABLE jobs(id TEXT PRIMARY KEY,image BLOB);
    CREATE TABLE variations(id TEXT PRIMARY KEY,quote_id TEXT,image BLOB);
    CREATE TABLE render_owners(quote_id TEXT PRIMARY KEY,user_id TEXT);
    INSERT INTO jobs VALUES('a',X'00FF'),('b',X'01'),('guest',X'99');
    INSERT INTO variations VALUES('v','a',X'10');
    INSERT INTO render_owners VALUES('a','1'),('b','2')`)
  initialize(db)
  const data=new Map()
  const send=async(C,key,bytes)=>{
    if(C.name==='PutObjectCommand')data.set(key,Buffer.from(bytes))
    else if(C.name==='DeleteObjectCommand')data.delete(key)
    else return {Body:{transformToByteArray:async()=>data.get(key)}}
  }
  await assert.rejects(drain(db,async()=>{throw Error('offline')}))
  await assert.rejects(drain(db,async(C,key,bytes)=>send(C,key,bytes?Buffer.alloc(10):undefined)),/checksum/)
  assert.equal(db.prepare("SELECT hex(image) AS b FROM jobs WHERE id='a'").get().b,'00FF')
  await drain(db,send)
  assert.equal(data.size,3)
  assert.equal(db.prepare("SELECT count(*) n FROM jobs WHERE length(image)>0").get().n,1)
  db.exec("BEGIN;DELETE FROM jobs WHERE id='a';ROLLBACK")
  await drain(db,send)
  assert.equal(data.size,3)
  db.exec("DELETE FROM jobs WHERE id='a';DELETE FROM variations WHERE quote_id='a'")
  await drain(db,send)
  assert.equal(data.size,1)
  process.env.ESQUISSE_SNAPSHOT_KEY=randomBytes(32).toString('hex')
  await snapshot(dir,send)
  const encrypted=[...data.values()].at(-1)
  const plain=gunzipSync(decrypt(encrypted,process.env.ESQUISSE_SNAPSHOT_KEY))
  encrypted[30]^=1
  assert.throws(()=>decrypt(encrypted,process.env.ESQUISSE_SNAPSHOT_KEY))
  const end=12+plain.readUInt32BE(8)
  for(const [bytes,query,value] of [[plain.subarray(12,end),'SELECT id n FROM users',42],
    [plain.subarray(end),"SELECT count(*) n FROM studio_objects WHERE state='ready'",1]]){
    const path=join(dir,'restore'+value)
    writeFileSync(path,bytes)
    const restored=new DatabaseSync(path,{readOnly:true})
    assert.equal(restored.prepare(query).get().n,value)
    restored.close()
  }
  console.log('OK: offline, corruption, retry, guest, variants, rollback, delete, decryption, restore')
}finally{db.close();rmSync(dir,{recursive:true,force:true})}
