import {execFile} from 'node:child_process'
import {mkdtemp,rm,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {promisify} from 'node:util'
import {createHash} from 'node:crypto'
import sharp from 'sharp'
import {z} from 'zod'
import {hasMissingVideo,wanModes,wanRatios} from './happywan'
import type {TaskBill} from './muse-costs'

export class WanError extends Error {
  constructor(message:string,readonly status=400){super(message)}
}

const spec=z.object({
  request:z.uuid(),owner:z.string().min(1),mode:z.enum(wanModes),prompt:z.string().trim().min(1).max(25000),
  quality:z.enum(['480p','720p','1080p']),sound:z.boolean(),ratio:z.enum(wanRatios),
  count:z.number().int().min(1).max(4).default(1),
  seconds:z.number().int().min(2).max(45),maximum:z.number().int().positive(),
  fast:z.boolean().optional(),plan:z.enum(['live','pilot','trial'])
}).strict()
export type WanRequest=z.infer<typeof spec>
type Role='first_frame'|'last_frame'|'reference_image'|'reference_video'|'reference_audio'
type Media={file:File;role:Role;kind:'image'|'video'|'audio';ext:string}
const formats:Record<string,string>={
  'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif',
  'video/mp4':'mp4','video/quicktime':'mov','audio/mpeg':'mp3','audio/wav':'wav','audio/x-wav':'wav'
}

function dimensions(width:number,height:number,max:number){
  const small=Math.min(width,height),large=Math.max(width,height)
  if(!(small>=240 && large<=max && large<=small*8))
    throw new WanError('Each side must be 240–'+max+' px with a maximum aspect ratio of 8:1.')
}
const run=promisify(execFile)
async function probe(bytes:Buffer,video:boolean,ext:string){
  const dir=await mkdtemp(join(tmpdir(),'esquisse-wan-'))
  try{
    const path=join(dir,'input.'+ext)
    await writeFile(path,bytes,{mode:0o600})
    const {stdout}=await run('ffprobe',['-v','error','-protocol_whitelist','file','-f',video?'mov':ext,
      '-show_entries','format=duration:stream=codec_type,codec_name,width,height,avg_frame_rate,duration','-of','json',path],
      {windowsHide:true,timeout:15000,maxBuffer:64000})
    const info=JSON.parse(stdout)
    const stream=info.streams.find((s:{codec_type:string})=>s.codec_type===(video?'video':'audio'))
    const length=Number(info.format.duration)
    if(!stream||!(length>=2 && length<=45))throw new WanError('Use clips between 2 and 45 seconds.')
    if(video){
      const [n,d]=String(stream.avg_frame_rate).split('/').map(Number)
      if(!['h264','hevc'].includes(stream.codec_name)||!(n/d>=23.97 && n/d<=60.01))
        throw new WanError('Use H.264 or H.265 video at 24–60 fps.')
      dimensions(stream.width,stream.height,4096)
    }
    return length
  }catch(e){
    if(e instanceof WanError)throw e
    if((e as NodeJS.ErrnoException).code==='ENOENT')throw new WanError('Video inspection is unavailable on this server.',503)
    throw new WanError('Could not read the clip. Use MP4, MOV, WAV or MP3.')
  }finally{await rm(dir,{recursive:true,force:true})}
}

export async function inspectWan(form:FormData,owner:string){
  const req=spec.parse(JSON.parse(String(form.get('request'))))
  if(req.fast&&req.mode!=='Edit')throw new WanError('Fast is only available in Edit.')
  if(req.owner!==owner)throw new WanError('Your account changed. Refresh the page.',409)
  const media:Media[]=[]
  const digest=createHash('sha256').update(JSON.stringify(req.count===1?{...req,count:undefined}:req))
  let video=0,audio=0
  for(const [role,file] of form){
    if(role==='request') continue
    if(!(file instanceof File)||!file.size||media.length>=70)throw new WanError('Invalid media.')
    const kind=file.type.split('/')[0] as Media['kind']
    const ext=formats[file.type]
    if(!ext)throw new WanError('Use JPG, PNG, GIF, WebP, MP4, MOV, WAV or MP3.')
    const limit={image:30,video:50,audio:15}[kind]
    if(file.size>limit*1000000)throw new WanError('Maximum '+kind+' size is '+limit+' MB.')
    const frame=req.mode==='Frames'
    if(frame ? kind!=='image'||!['first_frame','last_frame'].includes(role)||media.some(m=>m.role===role)
      : role!=='reference_'+kind || (req.mode==='Extend'&&kind!=='video'))
      throw new WanError('These references cannot be combined in this mode.')
    const cap=kind==='image'?50:kind==='video'&&req.mode==='Edit'?1:10
    if(media.filter(m=>m.kind===kind).length>=cap)throw new WanError('Too many '+kind+' references.')
    const bytes=Buffer.from(await file.arrayBuffer())
    digest.update(role).update(createHash('sha256').update(bytes).digest())
    if(kind==='image'){
      const image=await sharp(bytes,{limitInputPixels:64000000}).metadata().catch(()=>null)
      if(!image||!['jpeg','png','gif','webp'].includes(image.format))throw new WanError('Invalid image.')
      dimensions(image.width,image.height,8000)
    }else{
      const duration=await probe(bytes,kind==='video',ext)
      if(kind==='video')video+=duration
      else audio+=duration
      if(video>45||audio>45)throw new WanError('Use at most 45 seconds of video and 45 seconds of audio.')
    }
    media.push({file,kind,role:role as Role,ext})
  }
  if(req.mode==='Frames'&&!media.length)throw new WanError('Add a first or last frame.')
  if((req.mode==='Edit'||req.mode==='Extend')&&!video)throw new WanError('Add a source video.')
  if(req.mode==='Extend'&&hasMissingVideo(req.prompt,media.length))
    throw new WanError('Add the missing video or update its @ mention.')
  return {req,media,input:Math.ceil(video),fingerprint:digest.digest('hex')}
}

const root='https://api.toapis.com/v1'
const tasks='/videos/generations'
type Task={id:string;status:string;progress?:number;billing?:TaskBill;result?:{data?:{url?:string}[]}}
async function api(key:string,path:string,body?:FormData|string){
  const response=await fetch(root+path,{method:body?'POST':'GET',body,redirect:'error',cache:'no-store',
    signal:AbortSignal.timeout(body?90000:15000),
    headers:{Authorization:'Bearer '+key,...(typeof body==='string'?{'Content-Type':'application/json'}:{})}})
  if(!response.ok){
    if(body&&[400,401,402,403,404,413,422,429].includes(response.status))
      throw new WanError('HappyWan rejected this request (HTTP '+response.status+').',422)
    throw Error('Unconfirmed provider response')
  }
  return response.json()
}
function fileURL(value:string){
  const u=new URL(value)
  if(u.protocol!=='https:'||u.port||u.username||u.password||!['files.toapis.com','files.toapis.xyz'].includes(u.hostname))
    throw Error('Unexpected media host')
  return u.href
}
export async function uploadWan(key:string,media:Media[]){
  const refs={image_with_roles:[] as {url:string;role:Role}[],video_with_roles:[] as {url:string;role:Role}[],audio_with_roles:[] as {url:string;role:Role}[]}
  for(let i=0;i<media.length;i+=3){
    const batch=await Promise.all(media.slice(i,i+3).map(async({kind,file,role,ext})=>{
      const form=new FormData()
      form.append('file',file,'reference.'+ext)
      const data=await api(key,'/uploads/'+kind+'s',form)
      return {kind,role,url:fileURL(data.data.url)}
    }))
    for(const {kind,role,url} of batch)refs[`${kind}_with_roles`].push({url,role})
  }
  return Object.fromEntries(Object.entries(refs).filter(([,list])=>list.length))
}
export async function startWan(key:string,id:string,r:WanRequest,refs:Awaited<ReturnType<typeof uploadWan>>):Promise<Task>{
  const edit=r.mode==='Edit',extend=r.mode==='Extend'
  const task=await api(key,tasks,JSON.stringify({
    model:r.fast?'happywan-prime':'happywan',client_business_id:id,prompt:r.prompt,resolution:r.quality,output_format:'mp4',audio:r.sound,
    duration:edit?-1:r.seconds,ratio:edit||extend||r.ratio==='Auto'?'adaptive':r.ratio,
    reference_task_type:edit?'edit':extend?'extend':r.mode==='References'&&Object.keys(refs).length?'reference':'auto',...refs
  }))
  if(typeof task?.id!=='string'||!/^[-a-zA-Z0-9_]{1,200}$/.test(task.id))throw Error('Missing task')
  return task
}
export async function pollWan(key:string,id:string):Promise<Task>{
  const task=await api(key,tasks+'/'+encodeURIComponent(id))
  if(task?.id!==id)throw Error('Task mismatch')
  return task
}

export async function downloadWan(url:string){
  const response=await fetch(fileURL(url),{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(90000)})
  if(!response.ok||!response.body)throw Error('Download unavailable')
  const reader=response.body.getReader(),parts:Uint8Array[]=[]
  let bytes=0
  while(true){
    const {value,done}=await reader.read()
    if(done)break
    bytes+=value.byteLength
    if(bytes>160000000){await reader.cancel();throw Error('Video too large')}
    parts.push(value)
  }
  const mp4=Buffer.concat(parts)
  if(mp4.toString('ascii',4,8)!=='ftyp')throw Error('Invalid MP4')
  return mp4
}
