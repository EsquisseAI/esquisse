import {useEffect,useLayoutEffect,useRef,useState,type PointerEvent,type RefObject,type ReactNode} from 'react'
import {compatibleSettings,defaults} from '../../lib/image-settings'
import {missingImage} from '../../lib/image-mentions'
import {creationModels,isCreationModel,museModel,museSupplier} from '../../lib/studio-image-models'
import type {Quote,Receipt} from '../../lib/types'
import {formatSize} from '../../lib/image-formats'
import {useDisplay} from '../display-currency'
import type {CreationModelId} from '../../lib/studio-image-models'
import {useCopy} from '../i18n'
import {ModelMark} from './model-mark'
import {Icon} from './edit/icons'
import type {LibraryImage} from './reference-library'
import {importRender} from './reference-picker'
import './render-edit.css'
import {useViewerZoom} from './viewer-zoom'
import {useObjects} from './objects'
import type {Box} from './objects.worker'

type Estimate=Quote & {missingKey?:boolean;unavailable?:string;trialRemaining?:number;availableMicros?:number}
export type EditRequest={quote:Estimate;prompt:string;image:LibraryImage}
export type EditService={
  userId:string|null;useTrial:boolean;preview:boolean
  quote:(body:unknown)=>Promise<Estimate>
  apply:(request:EditRequest)=>boolean
}
type Selection={boxes:Box[];index:number;object?:string}
const empty:Selection={boxes:[],index:-1}
function readSelection(key:string):Selection{
  try{
    const saved=JSON.parse(sessionStorage.getItem(key)??'null') as Selection|null
    if(saved&&Array.isArray(saved.boxes)&&saved.boxes.length<=12&&Number.isInteger(saved.index)&&
      saved.index>=-1&&saved.index<saved.boxes.length&&saved.boxes.every(({x,y,w,h})=>
        [x,y,w,h].every(Number.isFinite)&&x>=0&&y>=0&&w>0&&h>0&&x+w<=1.001&&y+h<=1.001))return saved
  }catch{}
  return empty
}
const clamp=(v:number)=>Math.max(0,Math.min(1,v))
function rectStyle(b:Box){
  return {left:b.x*100+'%',top:b.y*100+'%',width:b.w*100+'%',height:b.h*100+'%'}
}
function coords(e:PointerEvent<HTMLDivElement>){
  const r=e.currentTarget.getBoundingClientRect()
  return {x:clamp((e.clientX-r.left)/r.width),y:clamp((e.clientY-r.top)/r.height)}
}
function editPrompt(text:string,box?:Box,object?:string){
  if(!box)return text.trim()
  const bounds=[box.x,box.y,box.x+box.w,box.y+box.h].map(v=>Math.round(v*1000)/10+'%')
  const focus=object?'Change only the '+object.toLowerCase()+' within this area. Preserve all other elements. ':''
  return 'Edit only the region of @Image1 from ('+bounds.slice(0,2).join(', ')+') to ('+bounds.slice(2).join(', ')+') measured from the top left. Preserve everything outside it. '+focus+text.trim()
}
export const cards=[['upscale','Upscale'],['enhance','Enhancer'],['cut','Remove background'],['grade','Color Grading'],['angles','Angles'],['relight','Relight']] as const
export type QuickTool=typeof cards[number][0]|'layers'
export function useRenderEdit(r:Receipt,service:EditService,active:boolean,library:Map<string,LibraryImage>,locked:boolean,full:boolean,toggle:()=>void,photo:RefObject<HTMLImageElement|null>,tool?:QuickTool){
  const ui=useCopy()
  const {userId,useTrial,preview,quote,apply}=service
  const key='esquisse.edit.'+(userId??'guest')+'.'+r.id
  const [text,setText]=useState(()=>{
    try{return sessionStorage.getItem(key)??''}catch{return ''}
  })
  const [selection,setSelection]=useState(()=>readSelection(key+'.areas'))
  const {boxes,index}=selection
  const {items,retry}=useObjects(active,key,photo)
  const [hover,setHover]=useState<string>()
  const selected=items?.find(item=>item.id===selection.object)
  const box=selected?.box??boxes[index]
  const prompt=editPrompt(text,box,selected?.label)
  const [past,setPast]=useState<Selection[]>([])
  const [future,setFuture]=useState<Selection[]>([])
  const [drawing,setDrawing]=useState(false)
  const [drag,setDrag]=useState<Box>()
  const start=useRef<{x:number;y:number;id:number}>(undefined)
  const header=useRef<HTMLDivElement>(null)
  const zoom=useViewerZoom(active||!!tool,full,toggle,active&&!tool?box:undefined,drawing)
  const [ratio,setRatio]=useState(r.width/r.height)
  const [refresh,setRefresh]=useState(0)
  const [failed,setFailed]=useState(false)
  const [prepared,setPrepared]=useState<{image:LibraryImage;q:Estimate}>()
  const submitted=useRef(false)
  const fx=useDisplay()
  const [model,setModel]=useState<CreationModelId|undefined>(()=>{
    try{
      const saved=sessionStorage.getItem(key+'.model')
      if(isCreationModel(saved))return saved
    }catch{}
    return isCreationModel(r.quote.modelId)?r.quote.modelId:undefined
  })
  const [menu,setMenu]=useState(false)
  const picker=useRef<HTMLDivElement>(null)
  const trigger=useRef<HTMLButtonElement>(null)
  useEffect(()=>{
    if(!menu)return
    function dismiss(e:Event){if(!picker.current?.contains(e.target as Node))setMenu(false)}
    document.addEventListener('pointerdown',dismiss)
    return ()=>document.removeEventListener('pointerdown',dismiss)
  },[menu])
  function choose(id:CreationModelId){
    if(id!==model){
      setPrepared(undefined);setFailed(false);setModel(id)
      try{sessionStorage.setItem(key+'.model',id)}catch{}
    }
    setMenu(false);trigger.current?.focus()
  }
  const available=isCreationModel(model)
  const label=creationModels.find(m=>m.id===model)?.name??r.model
  const muse=model===museModel.id
  const cached=library.get(r.id)
  const input=useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(()=>{
    try{if(text)sessionStorage.setItem(key,text);else sessionStorage.removeItem(key)}catch{}
  },[key,text])
  useLayoutEffect(()=>{
    try{
      if(selection.boxes.length||selection.object)sessionStorage.setItem(key+'.areas',JSON.stringify(selection))
      else sessionStorage.removeItem(key+'.areas')
    }catch{}
  },[key,selection])
  useLayoutEffect(()=>{
    const el=input.current
    if(el){el.style.height='auto';el.style.height=el.scrollHeight+'px'}
  },[text,active,box,full])
  useEffect(()=>{
    if(!active||!available||preview)return
    let stale=false
    let timer:ReturnType<typeof setTimeout>
    setPrepared(undefined);setFailed(false)
    async function prepare(){
      if(!isCreationModel(model))return
      const image=cached??await importRender(r)
      if(stale)return
      const {id,digest,kind,name}=image
      const fileFormat=muse?'png':r.quote.fileFormat??'png'
      const settings=compatibleSettings(model,fileFormat,{...defaults,...r.quote.settings,count:1})
      const format=formatSize(model,r.quote.format)?r.quote.format:'Auto'
      const q=await quote({userId,model,format,fileFormat,settings,trial:muse&&useTrial,references:[{id,digest,kind,name}]})
      if(stale)return
      const remaining=Date.parse(q.expiresAt)-Date.now()
      if(!(remaining>0)||q.modelId!==model||q.settings?.count!==1||q.references?.length!==1||
         q.references[0].digest!==digest||q.references[0].id!==id||q.totalCents==null||(muse&&q.supplier!==museSupplier))throw Error()
      setPrepared({image,q})
      timer=setTimeout(()=>{setPrepared(undefined);setFailed(true)},remaining)
    }
    void prepare().catch(()=>{if(!stale)setFailed(true)})
    return ()=>{stale=true;clearTimeout(timer)}
  },[r,model,available,active,preview,refresh,useTrial,userId,cached,quote,muse])
  function commit(next:Selection){
    setPast([...past.slice(-19),selection]);setFuture([]);setSelection(next);setDrawing(false)
  }
  function undo(redo=false){
    const from=redo?future:past
    if(!from.length)return
    setSelection(from.at(-1)!);setDrawing(false)
    setFuture(redo?future.slice(0,-1):[...future,selection])
    setPast(redo?[...past,selection]:past.slice(0,-1))
  }
  const q=prepared?.q.modelId===model?prepared?.q:undefined
  const simulated=!muse||!!q?.wallet&&q.wallet!=='live'
  const cost=!muse?ui('Free demo','Démo gratuite'):q?.trialCredits?fx.text(0):
    q?.totalCents!=null?fx.text(fx.price(q.totalCents,q.currency)):''
  const problem=!available?ui('This model is archived.','Ce modèle est archivé.'):
    preview?ui('Select Esquisse as provider to edit.','Sélectionne Esquisse pour retoucher.'):
    failed?ui('Could not prepare edit.','Retouche indisponible.'):
    q?.missingKey?ui(q.unavailable??'Model unavailable'):
    q?.trialCredits && q.trialCredits>(q.trialRemaining??0)?ui('Trial limit reached.','Plafond de l’essai atteint.'):
    q?.wallet && (q.availableMicros??0)<Math.round(q.totalCents!*10000)?ui('Insufficient balance','Solde insuffisant'):
    missingImage(text,1)?ui('Only @Image1 is attached.','Seule @Image1 est jointe.'):
    selection.object&&!selected&&items!==undefined?ui('Select another target.','Choisis une autre cible.'):
    prompt.length>2000?ui('Shorten the prompt.','Raccourcis la consigne.'):''
  const disabled=locked||!text.trim()||!!problem||!q||drawing||!!selection.object&&!selected
  function confirmEdit(){
    if(!prepared||!q||disabled||submitted.current)return
    const question=simulated?ui('Run a simulation? No image will be sent to a provider.','Lancer une simulation ? Aucun envoi au fournisseur.'):
      museSupplier==='ToAPIs'?ui('Send the edit prompt and this render to ToAPIs? Anyone with the upload link can view the image.','Envoyer la consigne et ce rendu à ToAPIs ? Le lien de transfert permet de voir l’image.'):
      ui('Send the edit prompt and this render to Meta?','Envoyer la consigne et ce rendu à Meta ?')
    if(!window.confirm(question+'\n'+label+' · '+q.settings?.resolution+' · '+(q.trialCredits?ui('Free trial','Essai gratuit')+' · ':'')+cost))return
    submitted.current=true
    if(!apply({image:prepared.image,quote:q,prompt})){
      submitted.current=false;setFailed(true)
    }
  }
  const zone=(n:number)=>ui('Area','Zone')+' '+(n+1)
  const whole=ui('Whole image','Image entière')
  function objects(src:string,open:(tool:QuickTool)=>void){
    return <>
      <div className="rv-tools">{cards.map(([tool,name])=>
        <button key={tool} onClick={()=>open(tool)}>
          <Icon name={tool}/><Icon name="next"/><span>{ui(name)}</span>
        </button>)}</div>
      <section className="re-objects" aria-label={ui('Objects','Objets')}>
        <div className="rv-label"><Icon name="select"/>{ui('Objects','Objets')}
          <button aria-pressed={drawing} disabled={boxes.length>=12} aria-label={ui('Add area','Ajouter une zone')}
            onClick={()=>setDrawing(!drawing)}><Icon name="plus"/></button></div>
        <button aria-pressed={!box&&!drawing&&!selection.object} onClick={()=>{setSelection({boxes,index:-1});setDrawing(false)}}>
          <img alt="" src={src}/>{whole}</button>
        {boxes.map((b,i)=><div key={i} className="re-row">
          <button aria-pressed={i===index&&!drawing} onClick={()=>{setSelection({boxes,index:i});setDrawing(false)}}>
            <span style={{backgroundImage:'url("'+src+'")',backgroundSize:100/b.w+'% '+100/b.h+'%',backgroundPosition:100*b.x/(1-b.w||1)+'% '+100*b.y/(1-b.h||1)+'%'}}/>
            {zone(i)}</button>
          <button aria-label={ui('Remove','Retirer')+' '+zone(i)} onClick={()=>commit({...selection,boxes:boxes.filter((_,n)=>n!==i),index:i===index?-1:index>i?index-1:index})}><Icon name="close"/></button>
        </div>)}
        {items===undefined&&<div role="status" className="re-scan">{ui('Finding objects…','Détection des objets…')}</div>}
        {items===null&&<button className="re-add" onClick={retry}>{ui('Retry detection','Relancer la détection')}</button>}
        {items?.map(item=><button key={item.id} className="re-object" data-part={item.part}
          aria-pressed={selected===item&&!drawing}
          onPointerEnter={e=>{if(e.pointerType==='mouse')setHover(item.id)}} onPointerLeave={()=>setHover(undefined)}
          onClick={()=>{setSelection({boxes,index:-1,object:item.id});setDrawing(false);setHover(undefined)}}>
          <img alt="" src={item.thumb}/>{ui(item.label,item.fr)}
        </button>)}
        {!boxes.length&&<button className="re-add" onClick={()=>setDrawing(!drawing)}><Icon name="plus"/>{ui('Select an area','Sélectionner une zone')}</button>}
      </section>
    </>
  }
  function stage(src:string,image:RefObject<HTMLImageElement|null>,reference:string,inspect:()=>void,overlay:ReactNode){
    const focus=active&&!tool&&!drawing&&(items?.find(item=>item.id===hover)??selected)
    const target=active&&!tool&&(drag??(focus?focus.box:box))
    const info=!active&&!tool
    const hint=drawing?ui('Drag over the image to select an area','Trace une zone sur la photo'):
      selected?ui('Describe a change to the '+selected.label.toLowerCase(),'Décris la modification · '+selected.fr):
      selection.object?ui('Checking selection…','Vérification de la sélection…'):
      box?ui('Describe a change to','Décris la retouche de')+' '+zone(index):
      ui('Describe a change to the whole image','Décris une modification de l’image')
    return <>
      <div className="re-viewport" {...zoom.bindings}>
        <div className="re-plane">
          <div className="re-photo" data-zoom-media="" style={{transform:zoom.transform}} data-drawing={drawing} onPointerDown={e=>{
            if(!drawing||!e.isPrimary||e.button!==0)return
            e.currentTarget.setPointerCapture(e.pointerId)
            start.current={...coords(e),id:e.pointerId}
          }} onPointerMove={e=>{
            const s=start.current
            if(s?.id!==e.pointerId)return
            const p=coords(e)
            setDrag({x:Math.min(p.x,s.x),y:Math.min(p.y,s.y),w:Math.abs(p.x-s.x),h:Math.abs(p.y-s.y)})
          }} onPointerUp={e=>{
            if(start.current?.id!==e.pointerId)return
            start.current=undefined
            if(drag&&drag.w>.015&&drag.h>.015)commit({boxes:[...boxes,drag],index:boxes.length})
            setDrag(undefined)
          }} onLostPointerCapture={()=>{start.current=undefined;setDrag(undefined)}}>
            <img className="rv-photo" ref={image} alt={r.prompt} src={src} draggable={false} onClick={info?inspect:undefined}
              style={{width:'min(100cqw,'+ratio*100+'cqh)'}} onLoad={e=>setRatio(e.currentTarget.naturalWidth/e.currentTarget.naturalHeight)}/>
            {focus&&focus.mask?<span className="re-mask" style={{maskImage:'url('+focus.mask+')'}}/>:
              target&&<span className="re-box" style={rectStyle(target)}/>}
            {overlay}
          </div>
          {reference&&<img className="re-reference" alt={ui('Reference')} src={reference} onClick={inspect}/>}
        </div>
      </div>
      <div className="re-history" ref={header} data-hidden={info} inert={info}>
        {!tool&&<>
          <button aria-label={ui('Undo')} disabled={!past.length} onClick={()=>undo()}><Icon name="undo"/></button>
          <button aria-label={ui('Redo')} disabled={!future.length} onClick={()=>undo(true)}><Icon name="redo"/></button>
          <button disabled={!boxes.length&&!drawing&&!selection.object} onClick={()=>commit(empty)}>{ui('Clear all','Tout effacer')}</button>
        </>}
        <img alt="" src={src}/>
      </div>
      <div className="re-dock" inert={!active||!!tool} data-hidden={!active||!!tool}>
          {problem&&!drawing&&<div role="status">{problem}{failed&&<button onClick={()=>setRefresh(n=>n+1)}>{ui('Retry','Réessayer')}</button>}</div>}
          {drawing&&<button className="re-hint" onClick={()=>setDrawing(false)}>{hint}<Icon name="close"/></button>}
          <div className="re-input">
            <textarea rows={1} ref={input} disabled={drawing} value={text} maxLength={2000}
              aria-label={ui('Edit prompt','Consigne de retouche')} placeholder={hint} onChange={e=>setText(e.target.value)}/>
            <div className="re-controls">
              <div className="re-picker" ref={picker} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setMenu(false)}}>
                <button className="rv-model" ref={trigger} aria-label={ui('Edit model','Modèle de retouche')+' · '+label}
                  aria-expanded={menu} disabled={locked} onClick={()=>setMenu(!menu)}>
                  {model&&<ModelMark id={model}/>}{label}<Icon name={menu?'up':'down'}/>
                </button>
                {menu&&<div className="re-menu" role="group" aria-label={ui('Edit models','Modèles de retouche')}>
                  {creationModels.map(m=><button key={m.id} aria-pressed={model===m.id} onClick={()=>choose(m.id)}>
                    <ModelMark id={m.id}/>{m.name}<small>{m.id===museModel.id?'Meta':ui('Demo','Démo')}</small>
                    {m.id===model&&<Icon name="check"/>}
                  </button>)}
                </div>}
              </div>
              <button className="re-apply" disabled={disabled} onClick={confirmEdit}>
                {ui('Apply','Appliquer')}<Icon name="enhance"/>{q&&!q.missingKey?cost:problem?'':'…'}
              </button>
            </div>
          </div>
      </div>
      {zoom.controls}
    </>
  }
  return {stage,header,objects,menu,drawing,cancel:()=>{setHover(undefined);setMenu(false);setDrawing(false);setDrag(undefined);start.current=undefined}}
}
