import {DatabaseSync,backup} from 'node:sqlite'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {randomBytes,createCipheriv,createDecipheriv} from 'node:crypto'
import {gzipSync} from 'node:zlib'
import {GetObjectCommand,PutObjectCommand} from '@aws-sdk/client-s3'

export function decrypt(bytes,key) {
  const box=createDecipheriv('aes-256-gcm',Buffer.from(key,'hex'),bytes.subarray(0,12))
  box.setAuthTag(bytes.subarray(12,28))
  return Buffer.concat([box.update(bytes.subarray(28)),box.final()])
}
export async function snapshot(dir,send){
  const key=process.env.ESQUISSE_SNAPSHOT_KEY
  if(!/^[a-f0-9]{64}$/.test(key||''))throw Error('Missing backup key')
  const temp=mkdtempSync(join(tmpdir(),'esquisse-'))
  const names=['accounts.sqlite','studio.sqlite']
  try{
    // Hold write locks on separate connections only while copying both WAL databases.
    const locks=[]
    try {
      for(const name of names){
        const lock=new DatabaseSync(join(dir,name))
        locks.push(lock)
        lock.exec('PRAGMA busy_timeout=1000;BEGIN IMMEDIATE')
      }
      for(const name of names){
        const source=new DatabaseSync(join(dir,name),{readOnly:true})
        try{await backup(source,join(temp,name),{rate:512})}finally{source.close()}
      }
    }finally{for(const lock of locks)lock.close()}
    const files=names.map(name=>{
      const path=join(temp,name)
      const db=new DatabaseSync(path)
      try{
        if(db.prepare('PRAGMA integrity_check').get().integrity_check!=='ok'||db.prepare('PRAGMA foreign_key_check').get())
          throw Error('Snapshot invalid')
        if(name==='studio.sqlite')db.exec('PRAGMA secure_delete=ON;VACUUM')
      }finally{db.close()}
      return readFileSync(path)
    })
    const header=Buffer.alloc(12)
    header.writeBigUInt64BE(BigInt(Date.now()))
    header.writeUInt32BE(files[0].length,8)
    const iv=randomBytes(12)
    const box=createCipheriv('aes-256-gcm',Buffer.from(key,'hex'),iv)
    const payload=Buffer.concat([box.update(gzipSync(Buffer.concat([header,...files]))),box.final()])
    const data=Buffer.concat([iv,box.getAuthTag(),payload])
    const slot='snapshots/day-'+new Date().getUTCDay()+'.aes'
    await send(PutObjectCommand,slot,data)
    const copy=Buffer.from(await (await send(GetObjectCommand,slot)).Body.transformToByteArray())
    if(!data.equals(copy))throw Error('Backup readback failed')
    decrypt(copy,key)
  }finally{rmSync(temp,{recursive:true,force:true})}
}
