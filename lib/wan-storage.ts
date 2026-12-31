import {DeleteObjectCommand,GetObjectCommand,PutObjectCommand,S3Client} from '@aws-sdk/client-s3'
import {createHash} from 'node:crypto'
import {Readable} from 'node:stream'

let storage:S3Client|undefined
function client(){
  const env=process.env
  if(!env.ESQUISSE_S3_ENDPOINT?.startsWith('https://')||!env.ESQUISSE_S3_BUCKET||
    !env.ESQUISSE_S3_ACCESS_KEY_ID||!env.ESQUISSE_S3_SECRET_ACCESS_KEY)throw Error('Storage unavailable')
  return storage??=new S3Client({
    endpoint:env.ESQUISSE_S3_ENDPOINT,region:env.ESQUISSE_S3_REGION,maxAttempts:2,
    credentials:{accessKeyId:env.ESQUISSE_S3_ACCESS_KEY_ID,secretAccessKey:env.ESQUISSE_S3_SECRET_ACCESS_KEY}
  })
}
export async function saveWanFile(id:string,bytes:Buffer){
  if(!process.env.ESQUISSE_S3_BUCKET)return {bytes,size:bytes.length,key:null}
  const key='videos/'+id+'.mp4'
  const hash=createHash('sha256').update(bytes).digest('hex')
  const target={Bucket:process.env.ESQUISSE_S3_BUCKET,Key:key}
  await client().send(new PutObjectCommand({...target,Body:bytes,ContentType:'video/mp4'}),
    {abortSignal:AbortSignal.timeout(60000)})
  const result=await client().send(new GetObjectCommand(target),{abortSignal:AbortSignal.timeout(60000)})
  if(!result.Body)throw Error('Missing output')
  const check=createHash('sha256')
  for await(const part of result.Body as Readable)check.update(part)
  if(hash!==check.digest('hex'))throw Error('Unexpected video checksum')
  return {bytes:null,size:bytes.length,key}
}

export async function removeWanFile(id:string,key:string){
  if(!/^wan-[0-9a-f-]{36}$/.test(id)||key!=='videos/'+id+'.mp4')throw Error('Invalid video key')
  await client().send(new DeleteObjectCommand({Bucket:process.env.ESQUISSE_S3_BUCKET,Key:key}),
    {abortSignal:AbortSignal.timeout(30000)})
}

export async function streamWanFile(key:string,start:number,end:number){
  if(!/^videos\/wan-[0-9a-f-]{36}\.mp4$/.test(key))throw Error('Invalid video key')
  const {Body,ContentLength}=await client().send(new GetObjectCommand({
    Bucket:process.env.ESQUISSE_S3_BUCKET,Key:key,Range:'bytes='+start+'-'+end
  }),{abortSignal:AbortSignal.timeout(180000)})
  if(!Body||ContentLength!==end-start+1){
    if(Body&&'destroy' in Body)Body.destroy()
    throw Error('Video unavailable')
  }
  return Body.transformToWebStream()
}
