import {useEffect,useLayoutEffect,useRef,useState} from 'react'
import {useCopy} from '../i18n'
import {VideoIcon,FilePreview} from './video-media'
import './wan-edit.css'

type Props={
  extend:boolean
  source:File|null;setSource:(file:File|null)=>void
  refs:File[];setRefs:(files:File[])=>void
  prompt:string;setPrompt:(text:string)=>void
  warn:(message:string)=>void;error:string
}
const videoTypes=['video/mp4','video/quicktime']
const imageTypes=['image/jpeg','image/webp','image/png','image/gif']
const audioTypes=['audio/mpeg','audio/wav','audio/x-wav']
function Preview({file,close}:{file:File;close:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const el=dialog.current!
    el.showModal()
    return ()=>el.close()
  },[])
  return <dialog ref={dialog} className="gen-viewer" aria-label="Edit preview" onCancel={close}
    onClick={e=>{if(e.target===dialog.current)close()}}>
    <header><strong>{file.name}</strong><button type="button" aria-label="Close preview" onClick={close}><VideoIcon name="close"/></button></header>
    <div className="gen-source"><FilePreview file={file} large/></div>
  </dialog>
}

export function WanEdit({extend,source,setSource,refs,setRefs,prompt,setPrompt,warn,error}:Props){
  const ui=useCopy()
  const [preview,show]=useState<File>()
  const [drag,over]=useState<string>()
  const [duration,time]=useState('')
  const field=useRef<HTMLTextAreaElement>(null)
  const caret=useRef<number|null>(null)
  useLayoutEffect(()=>{
    if(caret.current===null||!field.current)return
    const position=caret.current
    caret.current=null
    field.current.focus()
    field.current.setSelectionRange(position,position)
  })
  const [mention,setMention]=useState<{from:number;to:number;query:string}>()
  const [active,focus]=useState(0)
  const list=useRef<HTMLDivElement>(null)
  let images=0,audios=0
  const files=refs.map((file,i)=>({file,tag:extend?'Video '+(i+2):file.type.startsWith('image/')?'Image '+(++images):'Audio '+(++audios)}))
  const options=(source?[{file:source,tag:'Video 1'},...files]:files).filter(o=>o.tag.toLowerCase().replace(' ','').startsWith(mention?.query??''))
  const total=(source?.size??0)+refs.reduce((sum,f)=>sum+f.size,0)
  useEffect(()=>{list.current?.children[active]?.scrollIntoView({block:'nearest'})},[active,mention])
  function add(incoming:File[],video:boolean){
    over(undefined)
    if(!incoming.length)return
    if(video){
      const file=incoming[0]
      if(incoming.length!==1||!videoTypes.includes(file.type)||!file.size||file.size>50000000)
        return warn(ui('Choose one MP4 or MOV up to 50 MB.','Choisis une vidéo MP4 ou MOV de 50 Mo maximum.'))
      if(total-(source?.size??0)+file.size>100000000)return warn(ui('Use up to 100 MB total.','100 Mo maximum au total.'))
      time('');setSource(file)
    }else{
      const next=[...refs,...incoming]
      if(extend&&next.length>9)
        return warn(ui('Add up to 9 reference videos in addition to the source.','Ajoute jusqu’à 9 vidéos en plus de la source.'))
      if(extend&&incoming.some(f=>!videoTypes.includes(f.type)||!f.size||f.size>50000000))
        return warn(ui('Use MP4 or MOV videos up to 50 MB each.','Utilise des vidéos MP4 ou MOV de 50 Mo maximum chacune.'))
      if(!extend&&next.some(f=>![...imageTypes,...audioTypes].includes(f.type)||!f.size||f.size>(f.type.startsWith('audio/')?15000000:30000000)))
        return warn(ui('Use JPG, PNG, GIF or WebP up to 30 MB, or MP3 or WAV up to 15 MB.','JPG, PNG, GIF ou WebP de 30 Mo maximum, MP3 ou WAV de 15 Mo maximum.'))
      if(next.filter(f=>f.type.startsWith('image/')).length>50||next.filter(f=>f.type.startsWith('audio/')).length>10)
        return warn(ui('Use up to 50 images and 10 audio clips.','50 images et 10 extraits audio maximum.'))
      if(total+incoming.reduce((sum,f)=>sum+f.size,0)>100000000)return warn(ui('Use up to 100 MB total.','100 Mo maximum au total.'))
      setRefs(next)
    }
    warn('')
  }
  function drop(video:boolean){
    const target=video?'source':'refs'
    return {
      'data-over':drag===target,
      onDragOver:(e:React.DragEvent)=>{e.preventDefault();e.dataTransfer.dropEffect='copy';over(target)},
      onDragLeave:(e:React.DragEvent)=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))over(undefined)},
      onDrop:(e:React.DragEvent)=>{e.preventDefault();add(Array.from(e.dataTransfer.files),video)}
    }
  }
  function insert(tag:string){
    if(!mention||!field.current)return
    const before=prompt.slice(0,mention.from)
    const after=prompt.slice(mention.to)
    const prefix=before+(before&&!/\s$/.test(before)?' ':'')+'@'+tag+(/^\s/.test(after)?'':' ')
    if(prefix.length+after.length>25000)return
    caret.current=prefix.length
    setPrompt(prefix+after);setMention(undefined)
  }
  function suggest(el:HTMLTextAreaElement){
    const pos=el.selectionStart
    const match=el.value.slice(0,pos).match(/@([a-z]*\s?\d*)$/i)
    focus(0)
    setMention(match?{from:pos-match[0].length,to:pos,query:match[1].toLowerCase().replace(' ','')}:undefined)
  }
  function remove(index:number){
    const [kind,num]=files[index].tag.split(' ')
    const next=prompt.replace(/@(video|image|audio)\s*(\d+)\b/gi,(original,type,n)=>{
      if(type.toLowerCase()!==kind.toLowerCase()||Number(n)<Number(num))return original
      return Number(n)===Number(num)?'':'@'+kind+' '+(Number(n)-1)
    })
    setPrompt(next);setRefs(refs.filter((_,i)=>i!==index));warn('')
  }
  return <>
    <div className="we-box we-source" {...drop(true)}>
      {source?<div className="vc-source-video">
        <button type="button" className="we-card" aria-label={ui('Preview source video','Voir la vidéo source')} onClick={()=>show(source)}
          onPointerEnter={e=>{if(e.pointerType==='mouse')void e.currentTarget.querySelector('video')?.play().catch(()=>{})}}
          onPointerLeave={e=>e.currentTarget.querySelector('video')?.pause()}
          onLoadedMetadataCapture={e=>{const el=e.target as HTMLVideoElement;if(Number.isFinite(el.duration))time(el.duration.toFixed(1)+'s')}}>
          <FilePreview file={source}/><small>{extend?'Video 1 · ':''}{duration}</small>
        </button>
        <span title={source.name} style={{pointerEvents:'none'}}>{source.name}</span>
        <div className="we-actions">
          <label title={ui('Replace video','Remplacer la vidéo')}><VideoIcon name="rerun"/><input aria-label="Replace source video" type="file" accept={videoTypes.join(',')} onChange={e=>{add(Array.from(e.target.files??[]),true);e.target.value=''}}/></label>
          <button type="button" aria-label={ui('Remove source video','Retirer la vidéo source')} onClick={()=>{setSource(null);warn('');time('')}}><VideoIcon name="close"/></button>
        </div>
      </div>:<label className="we-empty">
        <input aria-label={ui('Add source video','Ajouter la vidéo source')} type="file" accept={videoTypes.join(',')} onChange={e=>{add(Array.from(e.target.files??[]),true);e.target.value=''}}/>
        <span><i><VideoIcon name="camera"/></i></span>
        <strong>{ui('Add source video','Ajouter la vidéo source')}</strong><small>MP4, MOV · 2–45 s · 50 MB</small>
      </label>}
    </div>
    <div className="we-box we-refs" data-extend={extend} data-filled={!!refs.length} {...drop(false)}>
      <label className="we-empty">
        <input type="file" aria-label={extend?ui('Add reference videos','Ajouter des vidéos de référence'):ui('Add images or audio','Ajouter des images ou du son')} multiple accept={(extend?videoTypes:[...imageTypes,...audioTypes]).join(',')}
          onChange={e=>{add(Array.from(e.target.files??[]),false);e.target.value=''}}/>
        {refs.length?<><VideoIcon name="plus"/>{extend&&<small>{refs.length} / 9</small>}</>:extend?<><span><i><VideoIcon name="camera"/></i></span>
          <strong>{ui('Add reference videos','Ajouter des vidéos de référence')}</strong>
          <small>{ui('Up to 9 videos, 45 seconds in total with the source','Jusqu’à 9 vidéos, 45 secondes au total avec la source')}</small>
        </>:<>
          <span><i><VideoIcon name="photo"/></i><i><VideoIcon name="audio"/></i></span>
          <strong>{ui('Add references','Ajouter des références')}</strong>
          <small>{ui('Add up to 50 images and 10 audio clips','Jusqu’à 50 images et 10 extraits audio')}</small>
        </>}
      </label>
      {files.map(({file,tag},i)=><div key={i} className="we-ref">
        <button type="button" title={file.name} aria-label={'Preview '+tag} onClick={()=>show(file)}
          onPointerEnter={e=>{if(extend&&e.pointerType==='mouse')void e.currentTarget.querySelector('video')?.play().catch(()=>{})}}
          onPointerLeave={e=>e.currentTarget.querySelector('video')?.pause()}>
          <FilePreview file={file}/><small>{tag}</small>
        </button>
        <button type="button" aria-label={'Remove '+tag} onClick={()=>remove(i)}><VideoIcon name="close"/></button>
      </div>)}
    </div>
    {error&&<p role="alert">{error}</p>}
    <div className="vc-prompt we-prompt" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setMention(undefined)}}>
      <label htmlFor="vc-prompt">{ui('Prompt')}</label>
      <button type="button" className="we-at" aria-label={ui('Mention reference','Mentionner une référence')} disabled={!source&&!refs.length}
        onClick={()=>{
          const el=field.current!
          focus(0);setMention(mention?undefined:{from:el.selectionStart,to:el.selectionEnd,query:''});el.focus()
        }}>@</button>
      <textarea id="vc-prompt" ref={field} value={prompt} maxLength={25000}
        placeholder={extend?ui('Say what happens next. Use @ to mention a video, e.g. “Extend @Video 1 as the camera turns toward the coast in @Video 2.”','Décris la suite avec @, par exemple « Prolonge @Video 1 avec un mouvement de caméra vers la côte de @Video 2. »'):ui('Describe what to change in the video.\nMention a reference using @','Décris les changements à apporter.\nMentionne une référence avec @')}
        onChange={e=>{setPrompt(e.target.value);suggest(e.target)}} onClick={e=>suggest(e.currentTarget)}
        onKeyDown={e=>{
          if(!mention||!options.length||e.nativeEvent.isComposing)return
          if(e.key==='ArrowDown'||e.key==='ArrowUp'){
            e.preventDefault();focus((active+(e.key==='ArrowDown'?1:-1)+options.length)%options.length)
          }else if(e.key==='Enter'&&options[active]){e.preventDefault();insert(options[active].tag)}
          else if(e.key==='Escape'||e.key==='ArrowLeft'||e.key==='ArrowRight')setMention(undefined)
        }}/>
      {mention&&!!options.length&&<div className="we-mentions" ref={list} role="group" aria-label="References to mention">
        {options.map(({file,tag},i)=><button type="button" key={tag} data-active={active===i} onMouseDown={e=>e.preventDefault()} onClick={()=>insert(tag)}>
          <FilePreview file={file}/><span>@{tag}</span><small>{file.name}</small>
        </button>)}
      </div>}
    </div>
    {preview&&<Preview file={preview} close={()=>show(undefined)}/>}
  </>
}
