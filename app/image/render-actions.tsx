import {useEffect,useId,useRef,useState} from 'react'
import type {Receipt} from '../../lib/types'
import {asset} from '../gallery'
import {useCopy} from '../i18n'
import {VideoIcon} from '../video/video-media'
import {ReferenceIcon} from './reference-icon'
import './render-actions.css'

function positionPopup(box:HTMLDivElement,trigger:HTMLButtonElement|null){
  if(!box.matches(':popover-open')||!trigger)return
  const anchor=trigger.getBoundingClientRect()
  box.style.left=Math.max(8,Math.min(innerWidth-box.offsetWidth-8,anchor.right-box.offsetWidth))+'px'
  box.style.top=Math.max(8,anchor.bottom+box.offsetHeight+12>innerHeight?anchor.top-box.offsetHeight-5:anchor.bottom+5)+'px'
}

type Props={
  receipt:Receipt; locked:boolean; liked:boolean; attached:boolean; selected:boolean
  select:()=>void; save:(action:'favorite'|'reference')=>void
  download:()=>void; details:()=>void; reuse:()=>void
}

export function RenderActions({receipt,locked,liked,attached,selected,select,save,download,details,reuse}:Props){
  const ui=useCopy()
  const id=useId()
  const more=useRef<HTMLButtonElement>(null)
  const popup=useRef<HTMLDivElement>(null)
  const animation=useRef<HTMLButtonElement>(null)
  const [notice,notify]=useState('')
  useEffect(()=>{
    if(!notice)return
    const timer=setTimeout(()=>notify(''),1800)
    return ()=>clearTimeout(timer)
  },[notice])
  async function copy(){
    try{await navigator.clipboard.writeText(receipt.prompt);notify(ui('Prompt copied','Prompt copié'))}
    catch{notify(ui('Copy failed','Échec de la copie'))}
  }
  const favorite=liked?ui('Remove from favorites','Retirer des favoris'):ui('Add to favorites','Ajouter aux favoris')
  const file=ui('Download')+' '+(receipt.quote.fileFormat??'png').toUpperCase()
  const copyLabel=ui('Copy prompt','Copier le prompt')
  const refLabel=attached?ui('Attached','Ajoutée'):ui('Reference','Référence')
  const animate=ui('Animate','Animer')
  const video='/video#render='+encodeURIComponent(receipt.id)
  const url=asset('image',receipt.id,true)
  const moreLabel=ui('More actions','Autres actions')
  const heart=<ReferenceIcon name="Heart" filled={liked}/>
  return <div className="render-overlay" data-selected={selected}>
    <input type="checkbox" className="render-select" aria-label={ui('Select image','Sélectionner l’image')} checked={selected} onChange={select}/>
    <div className="render-rail">
      <button disabled={locked} aria-pressed={liked} title={favorite} aria-label={favorite} onClick={()=>save('favorite')}>{heart}</button>
      <a aria-label={file} title={file} href={url} download onClick={download}><VideoIcon name="download"/></a>
      <button title={copyLabel} aria-label={copyLabel} onClick={copy}><VideoIcon name="copy"/></button>
      <button ref={more} popoverTarget={id} title={moreLabel} aria-label={moreLabel}><VideoIcon name="more"/></button>
    </div>
    <div className="render-shortcuts">
      <button disabled={locked||attached} onClick={()=>save('reference')} title={refLabel} aria-label={refLabel}>
        <VideoIcon name={attached?'check':'photo'}/><span>{refLabel}</span></button>
      <div className="render-animate">
        <a href={video} target="_blank" rel="noopener" title={animate} aria-label={animate}><VideoIcon name="camera"/><span>{animate}</span></a>
        <button ref={animation} aria-label={ui('Animation options','Options d’animation')} popoverTarget={id+'-video'}><VideoIcon name="arrow"/></button>
      </div>
      <button className="render-reuse" disabled={locked} onClick={reuse}><VideoIcon name="prompt"/>{ui('Reuse settings')}</button>
    </div>
    <div className="render-popover" popover="auto" id={id+'-video'} onToggle={event=>positionPopup(event.currentTarget,animation.current)}
      onClick={e=>e.currentTarget.hidePopover()}>
      <a href={video} target="_blank" rel="noopener"><VideoIcon name="videoPlay"/>{ui('First frame','Première image')}</a>
      <a href={video+'&target=last'} target="_blank" rel="noopener"><VideoIcon name="videoPlay"/>{ui('Last frame','Dernière image')}</a>
      <a href={video+'&target=reference'} target="_blank" rel="noopener"><VideoIcon name="photo"/>{ui('Video reference','Référence vidéo')}</a>
    </div>
    {notice && <span className="render-notice" role="status">{notice}</span>}
    <div className="render-popover" popover="auto" id={id} ref={popup} onClick={()=>popup.current?.hidePopover()}
      onToggle={event=>positionPopup(event.currentTarget,more.current)}>
      <button onClick={details}><VideoIcon name="eye"/>{ui('View details','Voir les détails')}</button>
      <button disabled={locked} onClick={reuse}><VideoIcon name="prompt"/>{ui('Reuse settings')}</button>
      <button className="compact-action" disabled={locked||attached} onClick={()=>save('reference')}><VideoIcon name="photo"/>{refLabel}</button>
      <a className="compact-action" href={video} target="_blank" rel="noopener"><VideoIcon name="camera"/>{animate}</a>
      <button className="compact-action" disabled={locked} onClick={()=>save('favorite')}>{heart}{favorite}</button>
      <button className="compact-action" onClick={copy}><VideoIcon name="copy"/>{copyLabel}</button>
      <a className="compact-action" href={url} download onClick={download}><VideoIcon name="download"/>{file}</a>
      <a href={asset('receipt',receipt.id,true)} download><VideoIcon name="download"/>{ui('JSON receipt','Reçu JSON')}</a>
    </div>
  </div>
}
