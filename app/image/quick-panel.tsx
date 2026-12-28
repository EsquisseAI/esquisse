import {useEffect,useId,useLayoutEffect,useRef,useState,type RefObject} from 'react'
import {createPortal} from 'react-dom'
import {useCopy} from '../i18n'
import {storeMedia} from '../assets/media-store'
import {Icon} from './edit/icons'
import {preview,tools,type Adjustment} from './edit/effects'
import {Grading,Orbit} from './edit/tool-panel'
import {surface,asBlob} from './edit/projects'
import {download,separate,exportLayers} from './edit/layer-operations'
import type {QuickTool} from './render-edit'
import './quick-panel.css'
import {UpscalePicker} from './upscale-picker'
import {analyzeLight,LightPanel,temperature} from './light-panel'
import {cutout,personMask,type Portrait} from './cutout'

function RangeHelp({name,help}:{name:string;help:string}){
  const id=useId()
  return <><button type="button" className="rv-i" aria-label={name+' · '+help} popoverTarget={id}>i</button>
    <span id={id} role="tooltip" className="qp-help" popover="auto" onToggle={e=>{
      if(e.newState!=='open')return
      const tip=e.currentTarget,anchor=tip.parentElement!.getBoundingClientRect()
      tip.style.width=anchor.width+'px'
      tip.style.left=anchor.left+'px'
      tip.style.top=(anchor.top>tip.offsetHeight+12?anchor.top-tip.offsetHeight-6:anchor.top+22)+'px'
    }}>{help}</span></>
}
const skins=['Soft skin','Realistic skin','Imperfect skin']
function initial(tool:QuickTool):Adjustment{
  return {tool,scale:1,level:tool==='cut'?60:tool==='relight'?50:85,position:tool==='cut'?{x:0,y:0}:{x:.5,y:.36},
    color:'#fff2dd',text:'',extra:[],size:1024,count:4,fast:false,frame:[0,0,1,1],turn:0,tilt:0,zoom:0,
    sharp:30,denoise:20,face:false,strength:50,creativity:0,engine:'Esquisse Upscale',
    ...(tool==='relight'?{kelvin:4500,room:100,distance:55,shadows:true,color:temperature(4500)}:{}),
    preset:tool==='enhance'?skins[1]:tool==='grade'?'None':'Standard',
    hard:false,back:false,grade:{},grain:1,blend:'Screen'}
}
function bitmap(img:HTMLImageElement,max:number) {
  const scale=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight))
  const c=surface(img.naturalWidth*scale,img.naturalHeight*scale)
  const ctx=c.getContext('2d')!
  ctx.imageSmoothingQuality='high'
  ctx.drawImage(img,0,0,c.width,c.height)
  return c
}

function SkinPreview({image,preset}:{image:HTMLCanvasElement;preset:string}){
  const ref=useRef<HTMLCanvasElement>(null)
  useEffect(()=>{
    const sample=surface(240,240),side=Math.min(image.width,image.height)*.68
    sample.getContext('2d')!.drawImage(image,(image.width-side)/2,(image.height-side)*.33,side,side,0,0,240,240)
    ref.current!.getContext('2d')!.drawImage(preview(sample,{...initial('enhance'),preset}),0,0)
  },[image,preset])
  return <canvas aria-hidden="true" ref={ref} width={240} height={240}/>
}

type Props={tool:QuickTool;src:string;owner:string|null;back:()=>void;source:RefObject<HTMLImageElement|null>
  dialog:HTMLDialogElement;header:RefObject<HTMLDivElement|null>}
export function QuickPanel({tool,src,owner,back,source,dialog,header}:Props){
  const ui=useCopy()
  const title=tool==='layers'?ui('Separate','Séparer'):ui(tools[tool])
  const [a,set]=useState(()=>initial(tool))
  const [sample,setSample]=useState<HTMLCanvasElement>()
  const [original,compare]=useState(false)
  const canvas=useRef<HTMLCanvasElement>(null)
  const [busy,setBusy]=useState(false)
  const [failed,setFailed]=useState(false)
  const [saved,setSaved]=useState(false)
  const [upscaled,setUpscaled]=useState<HTMLCanvasElement>()
  const needsUpscale=tool==='upscale'&&!upscaled
  const [portrait,setPortrait]=useState<Portrait>()
  const [phase,setPhase]=useState<'start'|'person'|'color'|'light'|'pick'>('start')
  const pending=(tool==='cut'||tool==='relight')&&(phase==='start'||phase==='pick')
  const [size,setSize]=useState([0,0])
  useLayoutEffect(()=>{
    const img=source.current!
    function ready(){
      if(!img.naturalWidth){setFailed(true);return}
      setSize([img.naturalWidth,img.naturalHeight])
      setSample(bitmap(img,1200))
    }
    if(img.complete){ready();return}
    img.addEventListener('load',ready)
    img.addEventListener('error',ready)
    return ()=>{img.removeEventListener('load',ready);img.removeEventListener('error',ready)}
  },[source,src])
  const max=Math.max(...size)
  const maxScale=4096/(max||1)
  const factors=[1,2,4,8,16]
  if(max>0&&maxScale>1&&maxScale<16&&!factors.includes(maxScale))factors.splice(factors.findIndex(n=>n>maxScale),0,maxScale)
  const dims=size.map(v=>Math.round(v*Math.min(a.scale,4096/(max||1)))).join(' × ')
  function patch(changes:Partial<Adjustment>){
    if(tool==='upscale'){setUpscaled(undefined);setFailed(false)}
    if(tool==='relight')setPhase('light')
    set(prev=>({...prev,...changes}));setSaved(false);compare(false)
  }
  function reset(){
    patch(initial(tool));setPortrait(undefined);setPhase('start');setFailed(false)
  }
  async function processImage(){
    if(!sample||busy)return
    setBusy(true);setFailed(false)
    try{
      if(tool==='upscale'){
        // Let the busy state paint before the full-resolution canvas work.
        await new Promise<void>(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)))
        if(!source.current)return
        const result=preview(bitmap(source.current,4096),a)
        setUpscaled(result)
        compare(false)
      }else if(tool==='relight'){
        patch(analyzeLight(sample))
      }else{
        const mask=await personMask(sample)
        setPortrait(mask)
        setPhase(mask?'person':'pick')
        patch({level:mask?50:60})
      }
    }catch{setFailed(true);if(tool==='cut')setPhase('pick')}
    finally{setBusy(false)}
  }
  function render(base:HTMLCanvasElement,settings:Adjustment){
    if(pending)return base
    if(tool==='cut')return cutout(base,phase==='person'?portrait:undefined,settings.position,settings.level)
    return preview(base,settings)
  }
  useEffect(()=>{
    if(!sample||original)return
    const handle=requestAnimationFrame(()=>{
      const view=canvas.current
      if(!view)return
      const result=upscaled??render(sample,{...a,scale:1})
      view.width=result.width;view.height=result.height
      view.getContext('2d')!.drawImage(result,0,0)
      view.dataset.ready='true'
    })
    return ()=>cancelAnimationFrame(handle)
  },[sample,original,a,phase,portrait,upscaled])
  async function output(save:boolean){
    if(!sample||busy||pending||needsUpscale||!source.current)return
    setBusy(true);setFailed(false)
    try{
      if(tool==='layers'){
        const full=bitmap(source.current,4096)
        const res=Math.min(a.size,Math.max(full.width,full.height))
        const parts=await separate(full,a.count,res,a.fast)
        const first=await createImageBitmap(parts[0].data)
        const {width,height}=first
        first.close()
        await exportLayers(parts,width,height,false)
      }else{
        const result=upscaled??render(bitmap(source.current,4096),a)
        const blob=await asBlob(result)
        const name='Esquisse-'+tool+'-'+result.width+'x'+result.height+'.png'
        if(save){
          await storeMedia(owner,[{id:crypto.randomUUID(),date:new Date().toISOString(),name,type:'image',blob,enhanced:true}])
          setSaved(true)
        }else download(blob,name)
      }
    }catch{setFailed(true)}
    finally{setBusy(false)}
  }
  function range(name:string,value:number,update:(value:number)=>void,min=0,max=100,step=1,help?:string,unit=''){
    const fill=(value-min)*100/(max-min)+'%'
    return <div className="qp-range">{name}
      {help&&<RangeHelp name={name} help={help}/>}
      <span style={{background:'linear-gradient(90deg, var(--rv-tint) '+fill+', var(--rv-soft) '+fill+')'}}>
        <b>{value}{unit}</b>
        <input type="range" aria-label={name} aria-description={help} min={min} max={max} step={step} value={value} onChange={e=>update(+e.target.value)}/>
      </span>
    </div>
  }
  function toggle(label:string,on:boolean,click:()=>void){
    return <button className="qp-switch" role="switch" aria-checked={on} onClick={click}>{label}<i/></button>
  }
  const positionable=!busy&&(tool==='relight'||tool==='cut'&&phase!=='person')
  return <>
    <canvas className="qp-preview" aria-label={ui('Image preview')} ref={canvas} data-point={positionable}
          data-cut={tool==='cut'&&!pending&&!original}
          data-visible={!original&&!pending&&tool!=='layers'&&(tool!=='angles'||!!(a.turn||a.tilt||a.zoom))}
          onClick={e=>{
            if(!positionable)return
            const b=e.currentTarget.getBoundingClientRect()
            if(tool==='cut'){setPhase('color');setFailed(false)}
            patch({position:{x:(e.clientX-b.left)/b.width,y:(e.clientY-b.top)/b.height}})
          }}/>
    {header.current&&tool!=='layers'&&!pending&&createPortal(
      <button className="qp-compare" aria-pressed={original} onClick={()=>compare(!original)}><Icon name="eye"/>{original?ui('Original'):ui('Compare','Comparer')}</button>,
      header.current)}
    {createPortal(<aside className="qp" aria-label={title}>
      <div className="qp-head">
        <button aria-label={ui('Back','Retour')} onClick={back} autoFocus><Icon name="back"/></button>
        <i><Icon name={tool}/></i><strong>{title}</strong>
      </div>
      <div className="qp-scroll" data-tool={tool} inert={tool==='upscale'&&busy}>
        {tool==='relight'?<LightPanel a={a} patch={patch} reset={reset}/>:tool==='cut'?<>
          <section className="qc-info">
            <div className="qp-title"><span className="rv-i">i</span>{ui('How it works','Fonctionnement')}</div>
            <p>{ui('Remove background keeps people in the photo and makes the background transparent. For objects on a plain background, click the color to remove.',
              'Le détourage conserve les personnes et rend le fond transparent. Pour un objet sur fond uni, clique sur la couleur à retirer.')}</p>
          </section>
          {phase!=='start'&&<section>
            <div className="qp-title">
              {phase==='person'?ui('Portrait'):ui('Background color','Couleur du fond')}
              <button onClick={reset}><Icon name="undo"/>{ui('Reset','Réinitialiser')}</button>
            </div>
            {phase==='pick'?<p role="status">{failed?ui('Automatic cutout unavailable.','Détourage automatique indisponible.'):
              !portrait&&ui('No person detected.','Aucune personne détectée.')} {ui('Click the background to select its color.','Clique sur le fond pour choisir sa couleur.')}</p>:
              range(phase==='person'?ui('Edge threshold','Seuil des contours'):ui('Tolerance','Tolérance'),a.level,level=>patch({level}),0,phase==='person'?100:250)}
            {portrait&&<button className="qc-mode" onClick={()=>{
              const manual=phase==='person'
              setPhase(manual?'pick':'person');patch({level:manual?60:50})
            }}><Icon name={phase==='person'?'grade':'focus'}/>{phase==='person'?ui('Pick background color','Choisir la couleur du fond'):ui('Use portrait mask','Revenir au portrait')}</button>}
          </section>}
        </>:<section>
          <div className="qp-title">{tool==='upscale'?ui('Model'):tool==='enhance'?ui('Enhance type','Type de retouche'):ui('Settings','Réglages')}
            {tool==='upscale'&&<small>{ui('Local · up to 4096 px','Local · 4 096 px max.')}</small>}
            <button onClick={()=>patch(initial(tool))}><Icon name="undo"/>{ui('Reset','Réinitialiser')}</button>
          </div>
          {tool==='enhance'&&<>
            <div className="qp-skins">{skins.map(p=><button key={p} aria-pressed={a.preset===p} onClick={()=>patch({preset:p})}>
              {sample&&<SkinPreview image={sample} preset={p}/>}<span>{ui(p)}</span>{p===a.preset&&<Icon name="check"/>}
            </button>)}</div>
            {range(ui('Strength','Intensité'),a.level,level=>patch({level}))}
          </>}
          {tool==='upscale'&&<UpscalePicker kind="model" value={a.engine} change={engine=>patch({engine})}/>}
          {tool==='grade'&&sample&&<Grading a={a} set={patch} doc={sample}/>}
          {tool==='angles'&&<Orbit a={a} set={patch} doc={src}/>}
          {tool==='layers'&&<>
            <small>{ui('Separate by color into transparent PNG layers.','Sépare les couleurs en calques PNG transparents.')}</small>
            {range(ui('Layers','Calques'),a.count,count=>patch({count}),2,8)}
            <label>{ui('Resolution')}<select value={a.size} onChange={e=>patch({size:+e.target.value})}>
              {[512,1024,2048].map(n=><option key={n} value={n}>{n} px</option>)}</select></label>
            {toggle(ui('Fast mode','Mode rapide'),a.fast,()=>patch({fast:!a.fast}))}
          </>}
        </section>}
        {tool==='upscale'&&<>
          <section><div className="qp-title">{ui('Scale factor','Agrandissement')}<span>{dims} px</span></div>
            <div className="qp-scales">{factors.map(n=>
              <button key={n} disabled={!max||n>maxScale&&n!==1} title={size.map(v=>Math.round(v*n)).join(' × ')+' px'} aria-pressed={a.scale===n}
                onClick={()=>patch({scale:n})}>{[1,2,4,8,16].includes(n)?'×'+n:'Max'}</button>)}</div>
          </section>
          <details open><summary>{ui('Advanced settings','Réglages avancés')}<Icon name="down"/></summary>
            <div className="qp-title">{ui('Preset','Préréglage')}</div>
            <UpscalePicker kind="preset" value={a.preset} change={patch}/>
            {range(ui('Sharpness','Netteté'),a.sharp,sharp=>patch({sharp}),0,100,1,ui('Increases contrast along edges.','Renforce le contraste des contours.'))}
            {range(ui('Denoise','Réduction du bruit'),a.denoise,denoise=>patch({denoise}),0,100,1,ui('Reduces grain and softens fine detail.','Réduit le grain et adoucit les détails fins.'))}
            {toggle(ui('Face enhancement','Amélioration du visage'),a.face,()=>patch({face:!a.face}))}
            {a.face&&<>
              {range(ui('Creativity','Créativité'),a.creativity,creativity=>patch({creativity}),0,100,1,ui('Adds subtle texture to skin tones.','Ajoute de la texture aux tons chair.'),'%')}
              {range(ui('Strength','Intensité'),a.strength,strength=>patch({strength}),0,100,1,ui('Sharpens details in skin tones.','Accentue les détails des tons chair.'),'%')}
            </>}
          </details>
        </>}
      </div>
      <footer>
        {failed&&phase!=='pick'&&<small role="alert">{ui('Could not process this image.','Traitement de l’image impossible.')}</small>}
        {saved&&<small role="status">{ui('Saved on this device in My renders.','Copie enregistrée sur cet appareil dans Mes rendus.')}</small>}
        {pending||needsUpscale?<button className="rv-video" aria-busy={busy} disabled={busy||!sample} onClick={()=>void processImage()}>
          <Icon name={tool==='relight'?'focus':'enhance'}/>{busy?ui('Processing…','Traitement…'):needsUpscale?ui('Upscale'):tool==='relight'?ui('Analyze image','Analyser l’image'):
            phase==='pick'?ui('Retry automatic cutout','Réessayer le détourage'):ui('Remove background','Retirer le fond')}
        </button>:<>
        {tool!=='layers'&&<button disabled={busy||!sample||saved} onClick={()=>void output(true)}>
          <Icon name={saved?'check':'gallery'}/>{ui('Save a copy','Enregistrer une copie')}</button>}
        <button className="rv-video" disabled={busy||!sample} onClick={()=>void output(false)}>
          <Icon name="download"/>{busy?ui('Processing…','Traitement…'):tool==='layers'?ui('Download ZIP','Télécharger le ZIP'):ui('Download PNG','Télécharger le PNG')}</button>
        </>}
      </footer>
    </aside>,dialog)}
  </>
}
