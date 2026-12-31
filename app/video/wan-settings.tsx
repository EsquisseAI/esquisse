import {useEffect,useId,useRef,type ReactNode} from 'react'
import {useCopy} from '../i18n'
import {wanRatios,wanRates,type WanMode} from '../../lib/happywan'
import './wan-settings.css'

type Values={model:string;duration:string;ratio:string;quality:string;sound:boolean;count:number;fast?:boolean}
type Props={mode:WanMode;settings:Values;update:<K extends keyof Values>(key:K,value:Values[K])=>void}

function Icon({path}:{path:string}){
  return <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.65"><path d={path}/></svg>
}

function Frame({ratio}:{ratio:string}){
  if(!ratio.includes(':'))return <Icon path="M4 10V5h5m6 0h5v5m0 4v5h-5m-6 0H4v-5"/>
  const [w,h]=ratio.split(':').map(Number)
  const scale=18/Math.max(w,h)
  return <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24">
    <rect x={12-w*scale/2} y={12-h*scale/2} width={w*scale} height={h*scale} rx="1.7" fill="none" stroke="currentColor" strokeWidth="1.7"/>
  </svg>
}

function Picker({name,value,icon,locked,children}:{name:string;value:string;icon:ReactNode;locked?:string;children:ReactNode}){
  const id=useId()
  const popup=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    const close=(event:Event)=>{
      if(popup.current?.matches(':popover-open') && event.target!==popup.current)popup.current.hidePopover()
    }
    window.addEventListener('scroll',close,true)
    window.addEventListener('resize',close)
    return ()=>{
      window.removeEventListener('scroll',close,true)
      window.removeEventListener('resize',close)
    }
  },[])
  if(locked)return <button type="button" disabled title={locked} aria-label={locked}>{icon}{value}</button>
  return <>
    <button type="button" popoverTarget={id} title={name} aria-label={name+': '+value}
      onClick={e=>{
        const box=e.currentTarget.parentElement!.getBoundingClientRect()
        const style=popup.current!.style
        style.width=box.width+'px'
        style.left=box.left+'px'
        const above=box.top>210 || box.top>innerHeight-box.bottom
        style.bottom=above?innerHeight-box.top+8+'px':'auto'
        style.top=above?'auto':box.bottom+8+'px'
        style.maxHeight=Math.max(80,(above?box.top:innerHeight-box.bottom)-16)+'px'
      }}>{icon}{value}</button>
    <div ref={popup} id={id} className="wan-picker" popover="auto" role="group" aria-label={name}
      onClick={e=>{if((e.target as Element).closest('.wan-options button'))popup.current?.hidePopover()}}>
      {children}
    </div>
  </>
}

const ticks=[2,10,20,30,45]
const position=(seconds:number)=>(seconds-2)/43*100+'%'

export function WanSettings({mode,settings,update}:Props){
  const ui=useCopy()
  const {duration,ratio,quality,sound,count}=settings
  const seconds=parseInt(duration)
  const edit=mode==='Edit',extend=mode==='Extend'
  const durationLabel=mode==='Extend'?ui('Extension duration','Durée ajoutée'):ui('Total duration','Durée totale')
  return <div className="wan-settings">
    <div className="wan-tools" data-edit={edit} data-extend={extend}>
      {!edit&&
      <Picker name={ui('Duration','Durée')} value={duration}
        icon={<Icon path="M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2"/>}>
        <div className="wan-label">{durationLabel}<strong>{duration}</strong></div>
        <div className="wan-range">
          <div className="wan-track"><span style={{width:position(seconds)}}/>{ticks.map(t=><i key={t} style={{left:position(t)}}/>)}</div>
          <input type="range" min={2} max={45} step={1} value={seconds} aria-label={durationLabel} aria-valuetext={duration}
            onChange={e=>update('duration',e.target.value+'s')}/>
          {ticks.map(t=><button type="button" key={t} aria-label={t+'s'} style={{left:position(t)}} aria-pressed={t===seconds} onClick={()=>update('duration',t+'s')}>{t}</button>)}
        </div>
      </Picker>}
      {!edit&&!extend&&<Picker name={ui('Aspect ratio','Format')} value={ratio} icon={<Frame ratio={ratio}/>}>
        <div className="wan-label">{ui('Aspect ratio','Format')}</div>
        <div className="wan-options wan-ratios">{wanRatios.map(r=><button type="button" key={r} aria-pressed={r===ratio} onClick={()=>update('ratio',r)}><Frame ratio={r}/>{r}</button>)}</div>
      </Picker>}
      <Picker name={ui('Quality','Qualité')} value={quality} icon={<Icon path="M3 9l4-5h10l4 5-9 11L3 9h18M8 9l4 11 4-11-4-5-4 5"/>}>
        <div className="wan-label">{ui('Quality','Qualité')}</div>
        <div className="wan-options">{Object.keys(wanRates).map(q=><button type="button" key={q} aria-pressed={q===quality} onClick={()=>update('quality',q)}>{q}</button>)}</div>
      </Picker>
      <button type="button" className="wan-sound" aria-label={ui('Generate audio','Générer le son')} title={sound?ui('Sound on','Son activé'):ui('Sound off','Son coupé')} aria-pressed={sound} onClick={()=>update('sound',!sound)}>
        <Icon path={'M3 9h4l5-4v14l-5-4H3z '+(sound?'M16 9a5 5 0 0 1 0 6m3-9a9 9 0 0 1 0 12':'M16 10l5 5m0-5-5 5')}/>
        {(edit||extend)&&(sound?ui('On','Activé'):ui('Off','Coupé'))}
      </button>
    </div>
    <div className="wan-batch">
      <span>{ui('Batch size','Nombre de vidéos')}</span>
      <button type="button" aria-label={ui('Fewer generations','Moins de vidéos')} disabled={count<=1} onClick={()=>update('count',count-1)}><Icon path="M5 12h14"/></button>
      <output>{count}<span> / 4</span></output>
      <button type="button" aria-label={ui('More generations','Plus de vidéos')} disabled={count>=4} onClick={()=>update('count',count+1)}><Icon path="M5 12h14M12 5v14"/></button>
    </div>
    {edit&&<button type="button" className="wan-fast" role="switch" aria-label="Fast" aria-checked={!!settings.fast}
      onClick={()=>update('fast',!settings.fast)}>
      <span>Fast</span><small>{ui('Prime · higher price','Prime · tarif supérieur')}</small><i/>
    </button>}
  </div>
}
