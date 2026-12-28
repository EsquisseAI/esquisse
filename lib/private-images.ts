import {createHash} from 'node:crypto'
import {GetObjectCommand,S3Client} from '@aws-sdk/client-s3'

let client: S3Client | undefined
export async function readObject(key:string,digest:string,size:number) {
  if(!/^renders\/[a-f0-9-]{36}$/.test(key) || !Number.isSafeInteger(size) || size<=0) throw Error('Invalid image reference')
  const env = process.env
  if(!env.ESQUISSE_S3_ENDPOINT?.startsWith('https://') || !env.ESQUISSE_S3_BUCKET ||
     !env.ESQUISSE_S3_ACCESS_KEY_ID || !env.ESQUISSE_S3_SECRET_ACCESS_KEY) throw Error('Storage unavailable')
  client ??= new S3Client({
    region:env.ESQUISSE_S3_REGION, endpoint:env.ESQUISSE_S3_ENDPOINT, maxAttempts:2,
    credentials:{accessKeyId:env.ESQUISSE_S3_ACCESS_KEY_ID,secretAccessKey:env.ESQUISSE_S3_SECRET_ACCESS_KEY}
  })
  const {Body,ContentLength} = await client.send(new GetObjectCommand({Bucket:env.ESQUISSE_S3_BUCKET,Key:key}),
    {abortSignal:AbortSignal.timeout(20000)})
  if(!Body || ContentLength!==size) { if(Body && 'destroy' in Body) Body.destroy(); throw Error('Unexpected image size') }
  const bytes = await Body.transformToByteArray()
  if(bytes.length!==size || createHash('sha256').update(bytes).digest('hex')!==digest) throw Error('Invalid image')
  return bytes
}
