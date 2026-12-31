import {after} from 'next/server'
import {ZodError} from 'zod'
import {accountId,authOrigin} from '../../../../lib/auth'
import {wanAccount,wanHistory,wanDB,resumeWan,submitWan,deleteWan} from '../../../../lib/wan-jobs'
import {WanError} from '../../../../lib/toapis-happywan'
import {streamWanFile} from '../../../../lib/wan-storage'

export const runtime='nodejs'
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}
function failure(e:unknown){
  if(e instanceof WanError)return Response.json({error:e.message},{status:e.status,headers})
  if(e instanceof SyntaxError||e instanceof ZodError)return Response.json({error:'Invalid video request.'},{status:400,headers})
  return Response.json({error:'Could not check the video request.'},{status:503,headers})
}

async function video(request:Request,id:string){
  const owner=await accountId(request)
  if(!owner)throw new WanError('Sign in to view this clip.',401)
  const sql=wanDB()
  const row=sql.prepare('SELECT size,object_key FROM wan_files JOIN wan_jobs USING(id) WHERE owner=? AND id=?').get(owner,id)
  if(!row)throw new WanError('Video not found.',404)
  const size=Number(row.size),range=request.headers.get('range')
  const match=range?.match(/^bytes=(\d+)-(\d*)$/)
  const start=Number(match?.[1]??0),end=match?.[2]?Math.min(size-1,Number(match[2])):size-1
  if(range&&(!match||start>end))return new Response(null,{status:416,headers:{...headers,'Content-Range':'bytes */'+size}})
  const length=end-start+1
  let cursor=start
  const body=row.object_key?await streamWanFile(String(row.object_key),start,end):new ReadableStream({
    pull(controller){
      const count=Math.min(512*1024,end-cursor+1)
      const part=sql.prepare('SELECT substr(mp4,?,?) AS chunk FROM wan_files WHERE id=?').get(cursor+1,count,id)!
      controller.enqueue(new Uint8Array(part.chunk as Uint8Array))
      cursor+=count
      if(cursor>end)controller.close()
    }
  })
  return new Response(body,{status:range?206:200,headers:{...headers,'Content-Type':'video/mp4',
    'Content-Length':String(length),'Accept-Ranges':'bytes','Content-Disposition':'inline; filename="HappyWan.mp4"',
    ...(range?{'Content-Range':'bytes '+start+'-'+end+'/'+size}:{})}})
}

export async function GET(request:Request){
  try{
    const id=new URL(request.url).searchParams.get('file')
    if(id)return await video(request,id)
    const {owner,plan,balance}=await wanAccount(request)
    const jobs=wanHistory(owner)
    if(jobs.some(j=>j.charged===null))after(()=>resumeWan(owner))
    return Response.json({plan,jobs,balance},{headers})
  }catch(e){return failure(e)}
}

export async function DELETE(request:Request){
  try{
    if(request.headers.get('origin')!==authOrigin(request))throw new WanError('Unexpected request origin.',403)
    const owner=await accountId(request)
    if(!owner)throw new WanError('Sign in to delete this video.',401)
    const params=new URL(request.url).searchParams
    if(params.get('owner')!==owner)throw new WanError('Your account changed. Refresh the page.',409)
    await deleteWan(owner,params.get('file')??'')
    return new Response(null,{status:204,headers})
  }catch(e){return failure(e)}
}

export async function POST(request:Request){
  try{
    if(request.headers.get('origin')!==authOrigin(request))throw new WanError('Unexpected request origin.',403)
    const account=await wanAccount(request)
    if(!account.plan)throw new WanError('Live video is unavailable for this account.',403)
    if(!request.headers.get('content-type')?.startsWith('multipart/form-data;'))throw new WanError('Multipart form required.',415)
    const length=Number(request.headers.get('content-length'))
    if(!Number.isSafeInteger(length)||length<1||length>101000000)throw new WanError('Send at most 100 MB per request.',413)
    const id=await submitWan(await request.formData(),account)
    after(()=>resumeWan(account.owner))
    return Response.json({id},{status:202,headers})
  }catch(e){return failure(e)}
}
