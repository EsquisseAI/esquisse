import {useEffect,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {AuthDialog} from '../auth-dialog'
import {useCopy} from '../i18n'
import {dollars,hasMissingVideo,wanPrice,type WanQuality,type WanMode,type WanFeed} from '../../lib/happywan'
import type {useStudioProvider} from '../studio-provider'
import {VideoIcon} from './video-media'

const endpoint='/api/video/happywan'

type Submission={
  owner:string;request:string;mode:WanMode;quality:WanQuality;seconds:number;prompt:string;sound:boolean
  ratio:string;plan:NonNullable<WanFeed['plan']>;count:number;maximum:number;fast?:boolean
}
export function sendWan(request:Submission,media:File[],firstMissing=false){
  const data=new FormData()
  data.set('request',JSON.stringify(request))
  for(const [i,file] of media.entries()){
    const field=request.mode==='Frames'?(i||firstMissing?'last_frame':'first_frame'):'reference_'+file.type.split('/')[0]
    data.append(field,file)
  }
  return fetch(endpoint,{method:'POST',body:data})
}

export function useWanFeed(owner:string|null){
  const [feed,setFeed]=useState<WanFeed>()
  const [version,setVersion]=useState(0)
  const [offline,setOffline]=useState(false)
  useEffect(()=>{
    if(!owner)return
    const controller=new AbortController()
    let timer:number
    async function read(){
      try{
        const response=await fetch(endpoint,{cache:'no-store',signal:controller.signal})
        if(!response.ok)throw Error()
        const data:WanFeed=await response.json()
        if(controller.signal.aborted)return
        setFeed(data)
        setOffline(false)
        if(data.jobs.some(job=>job.charged===null))timer=window.setTimeout(read,5000)
      }catch{
        if(controller.signal.aborted)return
        setOffline(true)
        timer=window.setTimeout(read,12000)
      }
    }
    void read()
    return ()=>{controller.abort();window.clearTimeout(timer)}
  },[owner,version])
  return {feed,offline,refresh:()=>setVersion(v=>v+1)}
}

type Props={
  provider:ReturnType<typeof useStudioProvider>
  mode:WanMode;prompt:string;settings:{quality:string;duration:string;ratio:string;sound:boolean;count:number;fast?:boolean}
  refs:File[];source:File|null;frames:(File|null)[];owner:string|null
  account:ReturnType<typeof useWanFeed>;submitted:(id:string)=>void
}
export function WanControls({provider,mode,prompt,settings,refs,source,frames,owner,account,submitted}:Props){
  const ui=useCopy()
  const [signIn,setSignIn]=useState(false)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [input,setInput]=useState<number|null>(null)
  const lock=useRef(false)
  const retry=useRef<string|null>(null)
  const {feed,offline,refresh}=account
  const editing=mode==='Edit',clip=editing||mode==='Extend'
  useEffect(()=>{
    retry.current=null
    setError('')
  },[settings,source,mode,prompt,refs,frames])
  useEffect(()=>{
    const clips=clip?(source?[source,...(editing?[]:refs)]:[]):mode==='References'?refs.filter(f=>f.type.startsWith('video/')):[]
    if(!clips.length){setInput(0);return}
    let cancelled=false
    setInput(null)
    const elements=clips.map(()=>document.createElement('video'))
    const timer=setTimeout(()=>{if(!cancelled)setInput(-1)},15000)
    Promise.all(elements.map((el,i)=>new Promise<number>((resolve,reject)=>{
      el.onloadedmetadata=()=>Number.isFinite(el.duration)&&el.duration>=2?resolve(el.duration):reject()
      el.onerror=reject
      el.preload='metadata'
      el.src=URL.createObjectURL(clips[i])
    }))).then(values=>{if(!cancelled)setInput(Math.ceil(values.reduce((a,b)=>a+b,0)))})
      .catch(()=>{if(!cancelled)setInput(-1)}).finally(()=>clearTimeout(timer))
    return ()=>{cancelled=true;clearTimeout(timer);for(const el of elements)URL.revokeObjectURL(el.src)}
  },[refs,source,mode,clip,editing])
  const plan=feed?.plan
  const quality=settings.quality as WanQuality
  const seconds=parseInt(settings.duration)
  const missingVideo=mode==='Extend'&&hasMissingVideo(prompt,refs.length+1)
  const invalid=input===null||input<0||input>45||(clip&&!source)||(mode==='Frames'&&!frames.some(Boolean))
  const fast=editing&&settings.fast||undefined
  const quote=invalid?null:wanPrice(quality,mode,seconds,input,plan??'live',fast)
  const {count}=settings
  const total=(quote?.maximum??0)*count
  const insufficient=quote&&feed?.balance!=null&&feed.balance<total
  const blocked=provider.preview||!quote||!prompt.trim()||missingVideo||!!insufficient||!plan||offline||busy
  async function submit(){
    if(!owner||!plan||!quote||blocked||lock.current)return
    lock.current=true
    setBusy(true);setError('')
    const request=retry.current??crypto.randomUUID()
    retry.current=request
    const media=clip&&source?[source,...refs]:mode==='Frames'?frames.filter((f):f is File=>!!f):refs
    try{
      const response=await sendWan({owner,request,mode,quality,seconds,prompt,sound:settings.sound,ratio:settings.ratio,plan,count,maximum:total,fast},media,!frames[0])
      const result=await response.json()
      if(!response.ok||!result.id){
        setError(result.error||ui('Submission unconfirmed. Check My generations.'))
        return
      }
      retry.current=null
      submitted(result.id)
    }catch{setError(ui('Submission unconfirmed. Check My generations before retrying.'))}
    finally{refresh();lock.current=false;setBusy(false)}
  }
  return <>
    {provider.picker({busy,price:quote&&plan?dollars(total):undefined})}
    {provider.preview?<div className="wan-byok">
      <small role="status">{ui('BYOK preview only. HappyWan cannot run on these keys.','Aperçu BYOK. Ces clés ne permettent pas de générer avec HappyWan.')}</small>
      <button type="button" onClick={()=>provider.reset()}>{ui('Use Esquisse','Utiliser Esquisse')}</button>
    </div>:<div className="vc-wan">
    <div style={{justifyContent:'flex-end',flexWrap:'wrap'}}>
      {mode==='Extend'&&source&&input!=null&&input>=0&&<span style={{marginRight:'auto'}}>{input} / 45 s</span>}
      <span>{plan==='trial'?ui('Private credit','Crédit privé'):plan==='pilot'?ui('Pilot','Pilote'):ui('Studio balance','Solde Studio')}{feed?.balance!=null?' · '+dollars(feed.balance):''}</span>
    </div>
    {missingVideo&&<small role="alert">{ui('Add the missing video or update its @ mention.','Ajoute la vidéo manquante ou corrige sa mention @.')}</small>}
    {quote&&<div title={ui('Maximum charge. The final price uses actual video seconds.')}>
      <span>{count>1?count+" \u00d7 ":""}{input?input+' s '+ui('in','entrée')+' + ':''}{quote.output} s {ui('out','sortie')}</span>
      <span>{dollars(quote.supplier*count)}{plan==='live'||!plan?' + '+dollars((quote.maximum-quote.supplier)*count)+' '+ui('fee','frais'):''}</span>
    </div>}
    {(error||offline||input===-1||(input??0)>45||insufficient)&&<small role="alert">{error||(offline?ui('Reconnecting…'):input===-1?ui('Choose a readable video of at least 2 seconds.','Choisis une vidéo lisible de 2 secondes minimum.'):(input??0)>45?ui('Use up to 45 seconds of video.'):ui('Insufficient Studio credit.','Crédit Studio insuffisant.'))}</small>}
    {owner?<button type="button" className="vc-primary" disabled={blocked} onClick={submit}>
      <VideoIcon name="film"/>{busy?ui('Submitting…'):feed&&!plan?ui('Video unavailable','Vidéo indisponible'):ui('Generate','Générer')}{quote&&plan&&!busy?' · '+dollars(total):''}
    </button>:<button type="button" className="vc-primary" onClick={()=>setSignIn(true)}>{ui('Sign in to generate','Se connecter pour générer')}{quote?' · '+dollars(total):''}</button>}
    {signIn&&createPortal(<AuthDialog close={()=>setSignIn(false)} returnTo="/video?model=HappyWan"/>,document.body)}
  </div>}
  </>
}
