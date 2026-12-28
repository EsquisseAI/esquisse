import {useEffect,useId,useLayoutEffect,useRef,useState} from 'react'
import {imageMention} from '../../lib/image-mentions'
import {isCreationModel} from '../../lib/studio-image-models'
import {ModelMark} from './model-mark'
import type {Receipt} from '../../lib/types'
import {Money} from '../display-currency'
import {asset} from '../gallery'
import {useCopy} from '../i18n'
import {VideoIcon} from '../video/video-media'
import {Icon} from './edit/icons'
import {ReferenceIcon} from './reference-icon'
import type {LibraryImage} from './reference-library'
import './render-viewer.css'
import {useRenderEdit,type EditService,type QuickTool} from './render-edit'
import {QuickPanel} from './quick-panel'

type Props={
  edit:EditService
  receipt:Receipt; author?:{name:string;image?:string|null}
  library:Map<string,LibraryImage>;locked:boolean;liked:boolean;attached:boolean;error:string
  save:(action:'favorite'|'reference')=>void;close:()=>void;download:()=>void;reuse:()=>void
}
const tabs=['Info','Edit'] as const
const tools=[['Edit','enhance','inpaint'],['Resize','crop','resize'],['Upscale','upscale','upscale'],['Relight','relight','relight']] as const

function Prompt({receipt:r,library,preview}:{receipt:Receipt;library:Props['library'];preview:(src:string)=>void}){
  const ui=useCopy()
  const prompt=useRef<HTMLParagraphElement>(null)
  const [expanded,expand]=useState(false)
  const [long,setLong]=useState(false)
  const [copy,setCopy]=useState('')
  const refs=r.quote.references??[]
  useLayoutEffect(()=>{
    const p=prompt.current!
    const measure=()=>setLong(p.scrollHeight>161)
    const observer=new ResizeObserver(measure)
    observer.observe(p);measure()
    return ()=>observer.disconnect()
  },[])
  useEffect(()=>{
    if(!copy)return
    const id=setTimeout(()=>setCopy(''),1800)
    return ()=>clearTimeout(id)
  },[copy])
  const parts=[]
  let cursor=0
  for(const match of r.prompt.matchAll(imageMention)){
    parts.push(r.prompt.slice(cursor,match.index),<mark key={match.index}>{match[0]}</mark>)
    cursor=match.index+match[0].length
  }
  parts.push(r.prompt.slice(cursor))
  return <>
    <div className="rv-label"><VideoIcon name="sliders"/>{ui('Prompt')}
      <button onClick={async()=>{
        try{await navigator.clipboard.writeText(r.prompt);setCopy(ui('Copied','Copié'))}
        catch{setCopy(ui('Copy failed','Échec'))}
      }}><VideoIcon name="copy"/>{copy||ui('Copy','Copier')}</button>
    </div>
    <div className="rv-prompt">
      {!!refs.length&&<div className="rv-thumbs">{refs.map((ref,i)=>{
        const local=library.get(ref.id)
        const src=local?.digest===ref.digest?local.data:undefined
        return <button key={ref.id} disabled={!src} onClick={()=>src&&preview(src)}
          title={src?ref.name:ui('Reference unavailable in this browser','Référence indisponible sur ce navigateur')}
          aria-label={'@Image'+(i+1)}>{src?<><img src={src} alt=""/><VideoIcon name="open"/></>:'@Image'+(i+1)}</button>
      })}</div>}
      <p className={long&&!expanded?'rv-fade':''} ref={prompt}>{parts}</p>
      {long&&<button className="rv-expand" aria-expanded={expanded} onClick={()=>expand(!expanded)}>
        {expanded?ui('See less','Réduire'):ui('See all','Tout voir')}<Icon name={expanded?'up':'down'}/></button>}
    </div>
  </>
}

export function RenderViewer({receipt:r,author,library,locked,liked,attached,close,save,download,reuse,error,edit}:Props){
  const ui=useCopy()
  const id=useId()
  const dialog=useRef<HTMLDialogElement>(null)
  const image=useRef<HTMLImageElement>(null)
  const [tab,setTab]=useState<typeof tabs[number]>('Info')
  const editing=tab==='Edit'
  const [tool,setTool]=useState<QuickTool>()
  const [full,setFull]=useState(false)
  const toggle=()=>setFull(v=>!v)
  const editor=useRenderEdit(r,edit,editing,library,locked,full,toggle,image,tool)
  function openTool(next:QuickTool){
    editor.cancel();setResize(false);setMore(false);setTool(next)
  }
  const [preview,setPreview]=useState('')
  const [more,setMore]=useState(false)
  const [resize,setResize]=useState(false)
  const [width,setWidth]=useState(String(r.width))
  const [height,setHeight]=useState(String(r.height))
  const [notice,setNotice]=useState('')
  const [busy,setBusy]=useState(false)
  const src=asset('image',r.id)
  const name=author?.name||ui('You','Toi')
  const file='Esquisse.'+(r.quote.fileFormat??'png')
  const options=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    const el=dialog.current!
    el.showModal()
    return ()=>el.close()
  },[])
  useEffect(()=>{
    if(!more)return
    function outside(e:PointerEvent){if(!options.current?.contains(e.target as Node))setMore(false)}
    document.addEventListener('pointerdown',outside)
    return ()=>document.removeEventListener('pointerdown',outside)
  },[more])
  useEffect(()=>{
    if(!notice)return
    const timer=setTimeout(()=>setNotice(''),2500)
    return ()=>clearTimeout(timer)
  },[notice])
  function back(){
    if(tool&&full)setFull(false)
    else if(tool)setTool(undefined)
    else if(editor.menu)editor.cancel()
    else if(more)setMore(false)
    else if(editing&&editor.drawing)editor.cancel()
    else if(editing&&resize)setResize(false)
    else if(preview)setPreview('')
    else if(full)setFull(false)
    else close()
  }
  async function exportImage(action:'resize'|'share'){
    setBusy(true)
    try{
      const img=image.current!
      if(!img.naturalWidth||preview)throw Error()
      const canvas=document.createElement('canvas')
      canvas.width=action==='resize'?Number(width):img.naturalWidth
      canvas.height=action==='resize'?Number(height):img.naturalHeight
      const ctx=canvas.getContext('2d')!
      ctx.imageSmoothingQuality='high'
      ctx.drawImage(img,0,0,canvas.width,canvas.height)
      const png=new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error()),'image/png'))
      if(action==='resize'){
        const url=URL.createObjectURL(await png)
        const link=document.createElement('a')
        link.href=url;link.download='Esquisse-'+width+'x'+height+'.png';link.click()
        setTimeout(()=>URL.revokeObjectURL(url),10000)
      }else if(navigator.share&&navigator.canShare?.({files:[new File([],'Esquisse.png',{type:'image/png'})]})){
        await navigator.share({files:[new File([await png],'Esquisse.png',{type:'image/png'})]})
      }else{
        await navigator.clipboard.write([new ClipboardItem({'image/png':png})])
        setNotice(ui('Image copied','Image copiée'))
      }
    }catch(e){if(!(e instanceof DOMException&&e.name==='AbortError'))setNotice(ui('Export unavailable. Try Download.','Export indisponible. Essaie Télécharger.'))}
    finally{setBusy(false)}
  }
  const shortcuts=tools.map(([label,icon,tool])=>tool==='resize'||tool==='inpaint'?
    <button key={tool} onClick={()=>{setResize(tool==='resize');setTab('Edit')}}><Icon name={icon}/>{tool==='resize'?ui(label,'Redimensionner'):ui(label)}</button>:
    <button key={tool} onClick={()=>openTool(tool)}><Icon name={icon}/>{ui(label)}</button>)
  const created=new Date(r.createdAt)
  const quality=r.quote.settings?.resolution??r.quote.settings?.quality??r.quote.format
  return <dialog className="rv" ref={dialog} data-full={full} data-edit={editing} aria-label={ui('Image details','Détails de l’image')}
    onCancel={e=>{e.preventDefault();back()}}>
    <div className="rv-blur" aria-hidden="true"><img src={src} alt=""/></div>
    <section className="rv-stage" onClick={e=>{if(e.target===e.currentTarget)back()}}>
      {editor.stage(src,image,preview,()=>preview?setPreview(''):toggle(),tool&&dialog.current&&<QuickPanel key={tool} tool={tool} src={src} source={image}
        owner={edit.userId} back={back} dialog={dialog.current} header={editor.header}/>)}
      {!editing&&!tool&&!full&&!preview&&<nav aria-label={ui('Image tools','Outils image')}>{shortcuts}</nav>}
      {preview&&<button className="rv-back" onClick={()=>setPreview('')}><Icon name="back"/>{ui('Back to render','Retour au rendu')}</button>}
      {!editing&&!tool&&<button className="rv-full" aria-label={full?ui('Show info','Afficher les infos'):ui('Hide info','Masquer les infos')}
        onClick={toggle}><Icon name={full?'down':'upscale'}/></button>}
    </section>
    <button className="rv-close" onClick={close} aria-label={ui('Close')}><Icon name="close"/></button>
    {!tool&&<aside>
      <header><div>{author?.image?<img alt="" src={author.image}/>:Array.from(name)[0].toUpperCase()}</div>
        <div><strong>{name}</strong><small>{ui('Author','Auteur')}</small></div></header>
      <div className="rv-tabs" role="group" aria-label={ui('Image details','Détails de l’image')}>
        {tabs.map(t=><button key={t} aria-pressed={tab===t} onClick={()=>{setTab(t);setPreview('');setResize(false);editor.cancel()}}>
          {t==='Info'?<span className="rv-i" aria-hidden="true">i</span>:<VideoIcon name="prompt"/>}{ui(t)}</button>)}
      </div>
      <div className="rv-scroll" key={tab}>
        {tab==='Info'?<>
          <Prompt receipt={r} library={library} preview={setPreview}/>
          <details open><summary className="rv-label"><span className="rv-i">i</span>{ui('Details','Détails')}<Icon name="up"/></summary>
            <dl>
              <div><dt>{ui('Model')}</dt><dd className="rv-model">{isCreationModel(r.quote.modelId)&&<ModelMark id={r.quote.modelId}/>}{r.model}</dd></div>
              <div><dt>{ui('Quality')}</dt><dd>{quality}</dd></div>
              <div><dt>{ui('Size','Taille')}</dt><dd>{r.width}x{r.height}</dd></div>
              <div><dt>{ui('Created','Création')}</dt><dd><time dateTime={r.createdAt}>{created.toLocaleString(ui('en-US','fr-FR'),{dateStyle:'long',timeStyle:'short'})}</time></dd></div>
            </dl>
          </details>
        </>:<>
          {resize&&<div className="rv-tools re-size"><form onSubmit={event=>{event.preventDefault();void exportImage('resize')}}>
            <label>{ui('Width','Largeur')}<input type="number" min="1" max="8192" required value={width}
              onChange={e=>{setWidth(e.target.value);setHeight(String(Math.round(+e.target.value*r.height/r.width)))}}/></label>
            <label>{ui('Height','Hauteur')}<input type="number" min="1" max="8192" required value={height}
              onChange={e=>{setHeight(e.target.value);setWidth(String(Math.round(+e.target.value*r.width/r.height)))}}/></label>
            <button disabled={busy||+width*+height>33554432}><VideoIcon name="download"/>{ui('Download')} PNG</button>
          </form></div>}
          {editor.objects(src,openTool)}
        </>}
      </div>
      <footer>
        {(notice||error)&&<small role="status">{notice||error}</small>}
        {editing?<div>
          <button onClick={()=>openTool('layers')}><Icon name="layers"/>{ui('Separate','Séparer')}</button>
          <button aria-pressed={resize} onClick={()=>{setResize(!resize);dialog.current?.querySelector('.rv-scroll')?.scrollTo(0,0)}}><Icon name="crop"/>{ui('Resize','Redimensionner')}</button>
        </div>:<>
        <a className="rv-video" target="_blank" rel="noopener" href={'/video#render='+encodeURIComponent(r.id)}><VideoIcon name="camera"/>{ui('Turn to video','Transformer en vidéo')}</a>
        <div><button disabled={locked} onClick={reuse} title={ui('Reuse settings')}><VideoIcon name="rerun"/>{ui('Recreate','Recréer')}</button>
          <button disabled={locked||attached} onClick={()=>save('reference')}><VideoIcon name={attached?'check':'photo'}/>{attached?ui('Attached','Ajoutée'):ui('Reference','Référence')}</button></div>
        </>}
        <div><a href={asset('image',r.id,true)} download={file} onClick={download} aria-label={ui('Download')+' '+(r.quote.fileFormat??'png').toUpperCase()}><VideoIcon name="download"/>{ui('Download')}</a>
          <div className="rv-buttons" ref={options}>
            <button aria-pressed={liked} aria-label={liked?ui('Remove from favorites'):ui('Add to favorites')} disabled={locked} onClick={()=>save('favorite')}><ReferenceIcon name="Heart" filled={liked}/></button>
            <button aria-label={ui('Share image','Partager l’image')} title={ui('Share or copy image','Partager ou copier l’image')} disabled={busy||!!preview} onClick={()=>void exportImage('share')}><VideoIcon name="share"/></button>
            <button aria-controls={id} aria-expanded={more} aria-label={ui('More actions')} onClick={()=>setMore(!more)}><Icon name="more"/></button>
            {more&&<div className="rv-more" id={id}>
              {editing&&<a href={'/image/edit?tool=inpaint#render='+encodeURIComponent(r.id)} target="_blank" rel="noopener"><Icon name="inpaint"/>{ui('Inpaint')}</a>}
              <dl><div><dt>{r.simulated?ui('Simulated quote'):ui('Estimate before tax')}</dt><dd>{r.quote.totalCents===null?'—':<Money cents={r.quote.totalCents} source={r.quote.currency}/>}</dd></div>
                <div><dt>{r.quote.api?ui('API cost','Coût API'):ui('Collected by Esquisse')}</dt><dd><Money cents={r.chargedCents} source={r.quote.currency}/></dd></div></dl>
              <a href={asset('receipt',r.id,true)} download onClick={()=>setMore(false)}><VideoIcon name="download"/>{ui('JSON receipt')}</a>
            </div>}
          </div>
        </div>
      </footer>
    </aside>}
  </dialog>
}
