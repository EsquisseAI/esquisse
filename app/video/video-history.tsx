import {Label,useCopy} from '../i18n'
import {useEffect,useId,useRef,useState,type CSSProperties} from 'react'
import {createPortal} from 'react-dom'
import {sampleLabel,sampleShots,shotSizes} from './shot-details'
import {matchesPeriod} from '../image/gallery-date-filter'
import {HistoryControls,type HistoryFilters,type HistoryLayout} from './history-controls'
import type {Draft} from './video-creator'
import type {LocalInputs} from './video-inputs'
import {sendWan} from './happywan'
import {wanPrice,dollars,type WanFeed,type WanJob,type WanMode} from '../../lib/happywan'
import {FilePreview,VideoIcon} from './video-media'
import {GenerationsButton,useVideoState} from './video-session'
import {useGallery} from './edit/gallery'
import type {Clip} from './edit/clip'
import './edit/gallery.css'
import '../gallery-controls.css'
import './generation-history.css'

type Card={id:string;name:string;model:string;prompt:string;poster?:string;draft?:Draft;job?:WanJob;input?:LocalInputs}
type Actions={
  use:(file:File,mode:Exclude<WanMode,'Frames'>)=>void
  reuse:(text:string,shot?:Draft,missing?:boolean)=>void
  actions:{owner:string|null;feed?:WanFeed;blocked:boolean;removed:(id:string,key?:string)=>void;reran:(shot:Draft)=>void}
}

function asClip(card:Card):Clip{
  return {id:card.id,name:card.name+'.mp4',date:card.job?.createdAt,engine:card.model,description:card.prompt,
    url:card.job?'/api/video/happywan?file='+card.id:'/media/'+card.id+'.mp4'}
}

type Reference={source:File|string;label:string;name:string}

function ReferenceMedia({item,large=false}:{item:Reference;large?:boolean}){
  return typeof item.source==='string'?<img src={item.source} alt="Sample reference"/>:<FilePreview file={item.source} large={large}/>
}

function ReferenceViewer({items,initial,close}:{items:Reference[];initial:number;close:()=>void}){
  const [current,choose]=useState(initial)
  const ref=useRef<HTMLDialogElement>(null)
  const item=items[current]
  useEffect(()=>{
    const dialog=ref.current!
    dialog.showModal()
    return ()=>dialog.close()
  },[])
  const move=(delta:number)=>choose(i=>(i+delta+items.length)%items.length)
  return <dialog ref={ref} className="gen-viewer" aria-label="Reference preview" onCancel={close}
    onClick={e=>{if(e.target===ref.current)close()}}
    onKeyDown={e=>{
      if(e.target instanceof HTMLMediaElement||items.length<2)return
      if(e.key==='ArrowRight')move(1)
      if(e.key==='ArrowLeft')move(-1)
    }}>
    <header><span>{item.label}</span><strong title={item.name}>{item.name}</strong>
      <button aria-label="Close preview" onClick={close}><VideoIcon name="close"/></button>
    </header>
    <div key={current} className="gen-source"><ReferenceMedia item={item} large/></div>
    {items.length>1&&<footer>
      <button aria-label="Previous reference" onClick={()=>move(-1)}><VideoIcon name="arrow"/></button>
      <span aria-live="polite">{current+1} / {items.length}</span>
      <button aria-label="Next reference" onClick={()=>move(1)}><VideoIcon name="arrow"/></button>
    </footer>}
  </dialog>
}

function ShotReferences({prompt,files,poster,select,selected,frames,firstMissing}:{prompt:string;files:File[];poster?:string;select:(i:number)=>void;selected?:number;frames:boolean;firstMissing?:boolean}){
  const ui=useCopy()
  const [peek,setPeek]=useState<{index:number;left:number;top:number}>()
  const [opened,open]=useState<number>()
  const counts={Image:0,Video:0,Audio:0}
  const items:Reference[]=poster?[{source:poster,label:'Image 1',name:'Sample reference'}]:files.map((file,i)=>{
    if(frames)return {source:file,label:i===0&&!firstMissing?ui('Start frame','Image de début'):ui('End frame','Image de fin'),name:file.name}
    const kind=file.type.startsWith('video/')?'Video':file.type.startsWith('audio/')?'Audio':'Image'
    return {source:file,label:kind+' '+(++counts[kind]),name:file.name}
  })
  useEffect(()=>{
    if(!peek)return
    const hide=()=>setPeek(undefined)
    window.addEventListener('scroll',hide,true)
    window.addEventListener('resize',hide)
    return ()=>{window.removeEventListener('scroll',hide,true);window.removeEventListener('resize',hide)}
  },[peek])
  function preview(i:number,element:HTMLElement){
    if(opened!==undefined)return
    const r=element.getBoundingClientRect()
    setPeek({index:i,left:Math.min(innerWidth-120,Math.max(8,r.left+(r.width-112)/2)),
      top:r.bottom+126<=innerHeight?r.bottom+7:Math.max(6,r.top-119)})
  }
  function trigger(i:number){
    return {
      'aria-haspopup':'dialog' as const,
      onPointerEnter:(e:React.PointerEvent<HTMLButtonElement>)=>{if(e.pointerType==='mouse')preview(i,e.currentTarget)},
      onPointerLeave:()=>setPeek(undefined),
      onFocus:(e:React.FocusEvent<HTMLButtonElement>)=>{if(e.currentTarget.matches(':focus-visible'))preview(i,e.currentTarget)},
      onBlur:()=>setPeek(undefined),
      onKeyDown:(e:React.KeyboardEvent)=>{if(e.key==='Escape')setPeek(undefined)},
      onClick:()=>{setPeek(undefined);select(i);open(i)}
    }
  }
  return <>
    <p className="gen-prompt" tabIndex={0}>{prompt.split(/(@(?:image|audio|video)\s*\d+)/gi).map((part,i)=>{
      if(i%2===0)return part
      const index=items.findIndex((item,i)=>(frames?'Image '+(i+1):item.label).replace(' ','').toLowerCase()===part.slice(1).replace(/\s/g,'').toLowerCase())
      return index<0?<mark key={i}>{part}</mark>:<button key={i} {...trigger(index)}>{part}</button>
    })}</p>
    {!!items.length&&<div className="vc-files">{items.map((item,i)=>
      <button key={i} aria-label={'Preview '+item.label+' · '+item.name} aria-pressed={selected===undefined?undefined:selected===i} {...trigger(i)}>
        <ReferenceMedia item={item}/>
        {frames&&<span className="gen-ref-badge">{i===0&&!firstMissing?ui('Start','Début'):ui('End','Fin')}</span>}
        {item.label.startsWith('Video')&&<span className="gen-ref-badge"><VideoIcon name="camera"/></span>}
      </button>)}</div>}
    {peek&&items[peek.index]&&createPortal(<div aria-hidden="true" className="gen-ref-peek" style={{left:peek.left,top:peek.top}}>
      <ReferenceMedia item={items[peek.index]}/><span>{items[peek.index].label}</span>
    </div>,document.body)}
    {opened!==undefined&&items[opened]&&createPortal(<ReferenceViewer items={items} initial={opened} close={()=>open(undefined)}/>,document.body)}
  </>
}

function HistoryCard({card,gallery,openClip,liked,toggleLiked,download,failed,onFailure,openStudy,use,reuse,selected,select,hide,erase,actions}:Actions & {
  gallery:ReturnType<typeof useGallery>
  openClip:(clip:Clip,copy:()=>void)=>void
  erase:()=>void
  card:Card;liked:boolean;toggleLiked:()=>void;download:()=>void;failed:boolean;onFailure:()=>void;openStudy:()=>void
  selected:boolean;select:()=>void;hide:()=>void
}){
  const ui=useCopy()
  const [index,setIndex]=useState(0)
  const [details,setDetails]=useState(true)
  const [started,setStarted]=useState(false)
  const [busy,setBusy]=useState(false)
  const [notice,setNotice]=useState('')
  const player=useRef<HTMLVideoElement>(null)
  const menu=useRef<HTMLDivElement>(null)
  const menuId=useId()
  const anchor=useRef<HTMLButtonElement>(null)
  const [tools,setTools]=useState(false)
  useEffect(()=>{
    const el=menu.current!,btn=anchor.current!
    function position(){
      if(!el.matches(':popover-open'))return
      const r=btn.getBoundingClientRect()
      el.style.left=Math.max(8,Math.min(innerWidth-el.offsetWidth-8,r.left))+'px'
      el.style.top=Math.max(8,Math.min(innerHeight-el.offsetHeight-8,r.bottom+6))+'px'
    }
    const observer=new ResizeObserver(position)
    observer.observe(el)
    window.addEventListener('resize',position)
    window.addEventListener('scroll',position,true)
    return ()=>{
      observer.disconnect()
      window.removeEventListener('resize',position)
      window.removeEventListener('scroll',position,true)
    }
  },[])
  const {id,name,prompt,draft,job,input,model}=card
  const [ready,setReady]=useState(false)
  const [dimensions,setDimensions]=useState('')
  const [nearby,setNearby]=useState(false)
  const stage=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    const observer=new IntersectionObserver(entries=>{
      for(const entry of entries){
        if(entry.isIntersecting)setNearby(true)
        else player.current?.pause()
      }
    },{rootMargin:'250px'})
    observer.observe(stage.current!)
    return ()=>observer.disconnect()
  },[])
  useEffect(()=>{
    if(!notice||busy)return
    const id=window.setTimeout(()=>setNotice(''),2500)
    return ()=>window.clearTimeout(id)
  },[notice,busy])
  const files=(draft??input)?.media??[]
  const file=draft?.media[index]
  const clip=asClip(card)
  const asset=clip.url
  const pending=job&&job.status!=='completed'
  const playable=!draft&&!pending&&!failed
  const ratio=dimensions||job?.ratio||draft?.ratio||'16:9'
  const duration=job?job.seconds+'s':draft?.duration??'4s'
  const date=draft?.createdAt??job?.createdAt
  const confirm=useRef<HTMLDialogElement>(null)
  const [action,setAction]=useState<'delete'|'rerun'>('rerun')
  const [problem,setProblem]=useState('')
  const retry=useRef<string|null>(null)
  const lock=useRef(false)
  const {owner,feed,blocked,removed,reran}=actions
  const plan=feed?.plan
  const sample=!draft&&!job
  const missing=!!job&&(job.referenceCount===undefined||files.length!==job.referenceCount)
  const settings:Draft=draft??{
    id,model:job?'HappyWan':'Horizon Demo',createdAt:job?.createdAt??'',prompt,media:files,
    quality:job?.quality??'480p',mode:job?.mode??'References',firstMissing:input?.firstMissing,fast:job?.fast,
    duration:job?.requestedSeconds?job.requestedSeconds+'s':duration,
    ratio:job?.requestedRatio??(ratio==='Source ratio'?'Auto':ratio),sound:job?.sound??false,count:job?.batchSize??1
  }
  const estimate=job&&plan&&job.inputSeconds!=null?wanPrice(job.quality,job.mode,job.requestedSeconds??job.seconds,job.inputSeconds,plan,job.fast).maximum:null
  const price=estimate==null?'':plan==='trial'?Number((estimate/5000).toFixed(3))+' cr':dollars(estimate)
  const unavailable=!job?'':missing?'Original files or settings unavailable. Use Copy and review the inputs.':
    blocked||!plan||!owner||estimate==null?'Select Esquisse and check your connection to rerun.':
    feed?.balance!=null&&feed.balance<estimate?'Insufficient Studio credit.':''
  const canDelete=!job||job.charged!==null&&['failed','completed'].includes(job.status)
  async function configuration(){
    if(!sample||!card.poster)return settings
    const response=await fetch(card.poster)
    if(!response.ok)throw Error('Sample unavailable.')
    const blob=await response.blob()
    return {...settings,media:[new File([blob],name+'.webp',{type:'image/webp'})]}
  }
  async function copy(){
    if(lock.current)return
    lock.current=true;setBusy(true)
    try{
      const shot=await configuration()
      if(!stage.current)return
      reuse(prompt,shot,missing)
      setNotice(missing?'Add the original references.':ui('Copied to editor','Copié dans le formulaire'))
    }catch{setNotice(ui('Could not load this shot.'))}
    finally{lock.current=false;setBusy(false)}
  }
  function review(next:'delete'|'rerun'){
    setAction(next)
    setProblem('')
    confirm.current?.showModal()
  }
  async function apply(){
    if(lock.current||!confirm.current?.open)return
    lock.current=true;setBusy(true);setProblem('')
    try{
      if(action==='delete'){
        if(!canDelete)return
        if(job){
          if(!owner)return
          const response=await fetch('/api/video/happywan?'+new URLSearchParams({owner,file:id}),{method:'DELETE'})
          if(!response.ok){setProblem('Could not delete the video. Refresh and retry.');return}
          await gallery.forgetVideo(id)
        }
        confirm.current?.close()
        removed(id,job?.batchId??job?.id)
        erase()
      }else{
        if(unavailable)return
        const shot=await configuration()
        let next=crypto.randomUUID() as string
        if(job){
          if(!owner||!plan||estimate===null)return
          const request=retry.current??crypto.randomUUID()
          retry.current=request
          const response=await sendWan({owner,request,plan,maximum:estimate,count:1,prompt,
            mode:job.mode,fast:job.fast,quality:job.quality,ratio:shot.ratio,sound:shot.sound,seconds:parseInt(shot.duration)},files,shot.firstMissing)
          const result=await response.json()
          if(!response.ok||!result.id){setProblem(result.error||'Check My generations before retrying.');return}
          next=result.id
          retry.current=null
        }
        confirm.current?.close()
        reran({...shot,id:next,count:1,createdAt:new Date().toISOString()})
      }
    }catch{setProblem('Could not confirm the action. Check My generations before retrying.')}
    finally{setBusy(false);lock.current=false}
  }
  async function load(mode:Exclude<WanMode,'Frames'>){
    menu.current?.hidePopover()
    setBusy(true)
    setNotice(ui('Loading video…','Chargement…'))
    try{
      const response=await fetch(asset)
      if(!response.ok)throw Error()
      const blob=await response.blob()
      if(!player.current)return
      if(blob.size>50*1024*1024){setNotice(ui('Use a video under 50 MB.'));return}
      use(new File([blob],name.replaceAll('·','-')+'.mp4',{type:'video/mp4'}),mode)
      setNotice(ui('Video added','Vidéo ajoutée'))
    }catch{setNotice(ui('Could not load this video.'))}
    finally{setBusy(false)}
  }
  function item(label:string,icon:React.ComponentProps<typeof VideoIcon>['name'],run:()=>void,disabled=false,more=false){
    return <button type="button" disabled={disabled||busy||gallery.pending} data-danger={icon==='trash'}
      onClick={()=>{menu.current?.hidePopover();run()}}>
      <VideoIcon name={icon}/>{label}{more&&<VideoIcon name="arrow"/>}
    </button>
  }
  return <article id={'shot-'+id} aria-label={name} className="vc-review gen-shot" data-details={details}
    data-portrait={ratio.includes(':')&&Number(ratio.split(':')[0])<Number(ratio.split(':')[1])} data-selected={selected} style={{'--shot-ratio':ratio.includes(':')?ratio.replace(':',' / '):'16 / 9'} as CSSProperties}>
    <div className="vc-stage" ref={stage} onErrorCapture={event=>{
      if(event.target instanceof HTMLMediaElement||event.target instanceof HTMLImageElement)onFailure()
    }}>
      {pending?<div className="vc-message" role="status"><VideoIcon name="film"/>
        <h2>{job.status==='processing'?'Generating · '+job.progress+'%':job.status==='submitting'?'Uploading references…':job.status==='failed'?'Generation failed':'Checking submission'}</h2>
        {job.status==='processing'&&<progress value={job.progress} max={100}/>}
        {job.message&&<p>{job.message}</p>}</div>:failed?<div className="vc-message"><VideoIcon name="film"/><h2><Label text="Preview unavailable"/></h2></div>:draft?file?<FilePreview file={file} large/>:
        <div className="vc-message"><VideoIcon name="film"/><h2><Label text="Text-only draft"/></h2><p>{prompt}</p></div>:<>
          <video ref={player} controls={started} playsInline preload={nearby?'metadata':'none'} onError={onFailure}
            onLoadedMetadata={event=>{
              const {videoWidth:w,videoHeight:h}=event.currentTarget
              if(!w||!h)return
              const common=['21:9','16:9','4:3','1:1','3:4','9:16'].find(r=>{
                const [x,y]=r.split(':').map(Number)
                return Math.abs(w/h-x/y)<0.015
              })
              setDimensions(common??w+' × '+h)
            }} onPlay={event=>{
            setStarted(true)
            event.currentTarget.closest('.vc-feed')?.querySelectorAll('video').forEach(v=>{if(v!==event.currentTarget)v.pause()})
          }} onEnded={()=>setStarted(false)} src={asset} aria-label={name} onLoadedData={()=>setReady(true)}/>
          {card.poster&&!ready&&!started&&<img className="gen-poster" src={card.poster} alt=""/>}
          {!started&&<button className="gen-play" aria-label={'Play '+name} onClick={()=>void player.current?.play().catch(()=>setStarted(true))}>
            <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 4.7c0-1.6 1.6-2.4 3-1.6l11 7.3c1.2.8 1.2 2.4 0 3.2L9 20.9c-1.4.8-3 0-3-1.6z"/></svg>
          </button>}
        </>}
      <label className="gen-select"><input type="checkbox" aria-label={'Select '+name} checked={selected} onChange={select}/></label>
      <div className="vc-actions">
        <button title="Favorite" aria-label="Favorite shot" aria-pressed={liked} onClick={toggleLiked}><VideoIcon name="heart"/></button>
        <button title="Copy to editor" aria-label="Copy to editor" disabled={busy} onClick={copy}><VideoIcon name="copy"/></button>
        {playable&&<a aria-label="Download MP4" title="Download MP4" href={asset} download onClick={download}><VideoIcon name="download"/></a>}
        <button title="More actions" aria-label="More actions" disabled={busy} ref={anchor} popoverTarget={menuId}
          onClick={()=>setTools(false)}><VideoIcon name="more"/></button>
      </div>
      <div ref={menu} popover="auto" id={menuId} className="gen-menu" role="group" aria-label="Shot actions">
        {item('Open','open',()=>openClip(clip,copy),!playable)}
        <button type="button" aria-expanded={tools} onClick={()=>setTools(!tools)}><VideoIcon name="sliders"/>Video tools<VideoIcon name="arrow"/></button>
        {tools&&<div className="gen-tools">
          {playable&&<>
            {item('Use as reference','references',()=>load('References'))}
            {item('Edit','prompt',()=>load('Edit'))}
            {item('Extend','camera',()=>load('Extend'))}
          </>}
          {item(details?'Hide details':'Show details','detail',()=>setDetails(!details))}
          {item('Copy prompt text','text',async()=>{try{await navigator.clipboard.writeText(prompt);setNotice('Prompt copied')}catch{setNotice('Select the prompt to copy it.')}})}
          {item('Hide from view','hidden',hide)}
        </div>}
        {item('Reuse','copy',copy)}
        <hr/>
        {item(liked?'Unlike':'Like','heart',toggleLiked)}
        {item('Share','share',()=>gallery.run('share',[clip]),!playable,true)}
        {item('Add to folder','folderPlus',()=>gallery.run('folder',[clip]),!playable,true)}
        {item(gallery.published.includes(id)?'Unpublish':'Publish','upload',()=>gallery.run('publish',[clip]),!playable)}
        <hr/>
        {item('Download','download',()=>gallery.run('download',[clip]),!playable)}
        <hr/>
        {item('Delete','trash',()=>review('delete'),!canDelete)}
      </div>
      {notice&&<button role="status" className="gen-notice" onClick={()=>setNotice('')}>{notice}<VideoIcon name="close"/></button>}
    </div>
    {details&&<aside className="vc-inspector">
      <div className="gen-head"><span className="vc-model"><VideoIcon name="film"/>{model}{job?.fast?' · Fast':''}</span>
        {job?.batchSize&&<small>{job.batchIndex} / {job.batchSize}</small>}</div>
      {!date&&<h2><a href={'/video?study='+id} onClick={event=>{
        if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return
        event.preventDefault();openStudy()
      }}>{name}</a></h2>}
      <ShotReferences prompt={prompt} files={files} poster={sample?card.poster:undefined} selected={draft?index:undefined}
        frames={settings.mode==='Frames'} firstMissing={settings.firstMissing}
        select={i=>{
          stage.current?.closest('.vc-feed')?.querySelectorAll('video,audio').forEach(node=>(node as HTMLMediaElement).pause())
          if(draft)setIndex(i)
        }}/>
      <div className="vc-tags">
        <span><VideoIcon name="sliders"/>{job?.quality??draft?.quality??'MP4'}</span>
        <span><VideoIcon name="clock"/>{duration}</span>
        <span><VideoIcon name="frames"/>{ratio}</span>
      </div>
      {date&&<div className="gen-meta">{settings.mode} · {settings.sound?'Sound on':'Sound off'}{draft?' · ×'+draft.count:job?.charged!=null?' · '+dollars(job.charged):job?' · Up to '+dollars(job.maximum):''}</div>}
      {job&&!pending&&job.message&&<p>{job.message}</p>}
      <div className="gen-bottom">
        <div className="vc-caption">{date?<time dateTime={date}>{new Date(date).toLocaleString(undefined,{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'})}</time>:
          <>{/* The three sample clips entered the library together. */}Sample · <time dateTime="2026-11-27">Nov 27, 2026</time></>}</div>
        <div className="gen-commands">
          <button type="button" aria-label="Rerun" title={price?'Rerun · '+price:'Rerun'} disabled={busy||!!pending&&job.status!=='failed'} onClick={()=>review('rerun')}>
            <VideoIcon name="rerun"/>Rerun{price&&<small>{price}</small>}
          </button>
          <button type="button" title="Copy" aria-label="Copy" disabled={busy} onClick={copy}><VideoIcon name="copy"/></button>
          <button type="button" title={canDelete?'Delete':'Wait for processing and billing'} aria-label="Delete" disabled={!canDelete||busy} onClick={()=>review('delete')}><VideoIcon name="trash"/></button>
        </div>
      </div>
    </aside>}
    <dialog className="gen-confirm" ref={confirm} aria-label={action==='delete'?'Delete video':'Rerun video'} onCancel={event=>{if(busy)event.preventDefault()}}>
      <h2>{action==='delete'?ui('Delete video?','Supprimer la vidéo ?'):ui('Rerun video?','Relancer la vidéo ?')}</h2>
      <p>{action==='delete'?(job?ui('This permanently deletes this MP4 and its history entry. Billing records are kept.','Le MP4 et son historique seront supprimés définitivement. Le reçu reste disponible.'):draft?ui('Delete this local draft?','Supprimer ce brouillon local ?'):ui('Remove this sample from this browser?','Retirer cet exemple de ce navigateur ?')):
        job?unavailable||[job.mode,job.fast?'Fast · Prime':null,job.quality,duration,'1 video',plan==='trial'?price:null,dollars(estimate??0)].filter(Boolean).join(' · '):ui('Create one local draft at no charge.','Créer un brouillon local gratuit.')}</p>
      {problem&&<p role="alert">{problem}</p>}
      <footer>
        <button type="button" disabled={busy} onClick={()=>confirm.current?.close()}>{ui('Cancel','Annuler')}</button>
        <button type="button" data-danger={action==='delete'} disabled={busy||(action==='delete'?!canDelete:!!unavailable)} onClick={apply}>
          {busy?'…':action==='delete'?ui('Delete','Supprimer'):job&&estimate!=null?'Rerun · '+dollars(estimate):'Rerun'}
        </button>
      </footer>
    </dialog>
  </article>
}

export type HistoryView='generations'|'help'
export function VideoHistory({drafts,jobs=[],inputs,study,filters,setFilters,view,setView,use,reuse,actions}:Actions & {
  jobs?:WanJob[];inputs:LocalInputs[]
  drafts:Draft[];study?:string;filters:HistoryFilters;setFilters:(value:HistoryFilters)=>void;view:HistoryView;setView:(value:HistoryView)=>void
}){
  const [layout,setLayout]=useVideoState<HistoryLayout>('create.layout','list')
  const [size,setSize]=useVideoState('create.size',2)
  const [liked,setLiked]=useVideoState<string[]>('create.liked',[])
  const reuseOpened=useRef<()=>void>(()=>{})
  const gallery=useGallery(actions.owner,[],false,()=>reuseOpened.current(),()=>{},true)
  function openClip(clip:Clip,copy:()=>void){
    reuseOpened.current=copy
    gallery.run('open',[clip])
  }
  function playable(card:Card){
    return !card.draft&&(!card.job||card.job.status==='completed')&&!failed.includes(card.id)
  }
  function isLiked(card:Card){
    return !!gallery.states?.[card.id]?.favorite||liked.includes(card.id)
  }
  const [downloads,setDownloads]=useVideoState<string[]>('create.downloads',[])
  const [failed,setFailed]=useState<string[]>([])
  const [activeStudy,setActiveStudy]=useVideoState('create.study',study)
  const deletedKey='video.samples.deleted.'+(actions.owner??'guest')
  const [deleted,setDeleted]=useVideoState<string[]>('create.deleted',[])
  useEffect(()=>{
    try{
      const ids=JSON.parse(localStorage.getItem(deletedKey)??'[]')
      if(Array.isArray(ids))setDeleted(prev=>Array.from(new Set([...prev,...ids.filter(id=>sampleShots.some(shot=>shot.id===id))])))
    }catch{}
  },[deletedKey,setDeleted])
  function erase(card:Card){
    setDeleted(prev=>[...prev,card.id])
    select(prev=>prev.filter(id=>id!==card.id))
    if(!card.job&&!card.draft){
      try{localStorage.setItem(deletedKey,JSON.stringify(sampleShots.filter(s=>s.id===card.id||deleted.includes(s.id)).map(s=>s.id)))}catch{}
    }
  }
  const [selection,select]=useState<string[]>([])
  const [hidden,hide]=useVideoState<string[]>('create.hidden',[])
  const samples=activeStudy||filters.models?.includes(sampleLabel)||(!jobs.length&&!drafts.length)
  const personal:Card[]=[
    ...jobs.map(job=>({id:job.id,name:'HappyWan · '+job.mode,prompt:job.prompt,model:'HappyWan',job,
      input:inputs.find(i=>i.id===(job.batchId??job.id))})),
    ...drafts.map(draft=>({id:draft.id,name:'Video draft',prompt:draft.prompt,model:draft.model,draft})),
  ]
  personal.sort((a,b)=>Date.parse(b.job?.createdAt??b.draft!.createdAt)-Date.parse(a.job?.createdAt??a.draft!.createdAt))
  const cards:Card[]=[
    ...sampleShots.filter(item=>item.id===activeStudy),
    ...personal,
    ...sampleShots.filter(item=>samples&&item.id!==activeStudy)
  ]
  const today=new Date()
  const visible=cards.filter(card=>!deleted.includes(card.id)&&!hidden.includes(card.id)&&(!filters.models?.length||filters.models.includes(card.model))
    &&matchesPeriod(filters.period,card.draft?.createdAt??card.job?.createdAt,today)
    &&(!filters.liked||isLiked(card))&&(!filters.downloaded||downloads.includes(card.id)||gallery.states?.[card.id]?.downloaded)
    &&(!filters.hideFailed||(!failed.includes(card.id)&&card.job?.status!=='failed')))
  const selected=visible.filter(c=>selection.includes(c.id)).map(c=>c.id)
  function remove(ids:string[]){hide(previous=>[...previous,...ids]);select([])}
  return <>
    {gallery.dialogs&&<div className="gen-dialogs">{gallery.dialogs}</div>}
    <header className="vc-toolbar">
      <GenerationsButton selected={view==='generations'} show={()=>setView('generations')}/>
      <button aria-pressed={view==='help'} onClick={()=>setView('help')}><VideoIcon name="book"/><Label text="How it works"/></button>
      {view==='generations'&&<HistoryControls filters={filters} change={f=>{setFilters(f);select([])}} layout={layout} setLayout={setLayout} size={size} setSize={setSize}/>}
    </header>
    {view==='help'?<div className="vc-message">
      <VideoIcon name="film"/><h2><Label text="Create a video"/></h2>
      <p>Choose HappyWan for a saved MP4. Check the price before generating. Edit accepts a source video plus images and audio. Extend accepts a video only. Use MP4 or MOV up to 50 MB.</p>
      <p><Label text="Choose References to combine media, or Frames to set the opening and closing images. Edit changes a source clip. Extend continues the action after the last frame."/></p>
      <p>Copy restores the prompt, settings and available inputs. Rerun asks for confirmation before submitting one new video. Delete removes a saved video permanently.</p>
      <button onClick={()=>setView('generations')}>Back to my generations</button></div>:<>
      {!!(selected.length||hidden.length)&&<div className="gen-selection">
        {selected.length?<><strong>{selected.length} selected</strong>
          <button onClick={()=>{const chosen=visible.filter(c=>selected.includes(c.id)&&!isLiked(c))
            const clips=chosen.filter(playable).map(asClip)
            if(clips.length)void gallery.run('like',clips)
            setLiked(ids=>[...ids,...chosen.filter(c=>!playable(c)).map(c=>c.id)])
            select([])}}><VideoIcon name="heart"/>Favorite</button>
          <button onClick={()=>remove(selected)}><VideoIcon name="hidden"/>Hide</button>
          <button aria-label="Clear selection" onClick={()=>select([])}><VideoIcon name="close"/></button></>:
          <button onClick={()=>hide([])}>Restore hidden ({hidden.length})</button>}
      </div>}
      {visible.length?<div className="vc-feed gen-feed" data-layout={layout} style={shotSizes(size)}><div className="vc-feed-cards">
        {visible.map(card=><HistoryCard key={card.id} card={card} gallery={gallery} openClip={openClip} liked={isLiked(card)} failed={failed.includes(card.id)}
          use={use} reuse={reuse} actions={actions} erase={()=>erase(card)} selected={selected.includes(card.id)} hide={()=>remove([card.id])}
          select={()=>select(ids=>ids.includes(card.id)?ids.filter(id=>id!==card.id):[...ids,card.id])}
          openStudy={()=>{setActiveStudy(card.id);setLayout('list');requestAnimationFrame(()=>document.getElementById('shot-'+card.id)?.scrollIntoView({block:'nearest'}))}}
          toggleLiked={()=>{
            if(liked.includes(card.id)||!playable(card)&&!gallery.states?.[card.id]?.favorite)
              setLiked(ids=>ids.includes(card.id)?ids.filter(id=>id!==card.id):[...ids,card.id])
            else void gallery.run('like',[asClip(card)])
          }}
          onFailure={()=>setFailed(ids=>ids.includes(card.id)?ids:[...ids,card.id])}
          download={()=>setDownloads(ids=>ids.includes(card.id)?ids:[...ids,card.id])}/>)}
      </div></div>:<div className="vc-message"><VideoIcon name="filter"/><h2><Label text="No matching videos"/></h2>
        <button onClick={()=>{setFilters({});hide([]);setDeleted(prev=>prev.filter(id=>!sampleShots.some(shot=>shot.id===id)));try{localStorage.removeItem(deletedKey)}catch{}}}>{!personal.length&&deleted.length?'Restore samples':<Label text="Clear filters"/>}</button></div>}
    </>}
  </>
}
