import {useRef,type ComponentProps} from 'react'
import {useCopy} from '../i18n'
import {Icon} from './edit/icons'
import type {Adjustment} from './edit/effects'
import {surface} from './edit/projects'

export function temperature(k:number){
  const colors=[[255,118,35],[255,177,106],[255,207,160],[255,228,206],[255,244,237],[245,246,255],[222,235,255],[210,225,255],[201,219,255]]
  const i=Math.min(7,Math.floor(k/1000)-2),t=k/1000-2-i
  return '#'+colors[i].map((c,j)=>Math.round(c+(colors[i+1][j]-c)*t).toString(16).padStart(2,'0')).join('')
}

// Estimate the exposure and put the fill light on the darker side of the frame.
export function analyzeLight(image:HTMLCanvasElement):Partial<Adjustment>{
  const ctx=surface(48,48).getContext('2d')!
  ctx.drawImage(image,0,0,48,48)
  const d=ctx.getImageData(0,0,48,48).data
  let left=0,right=0
  for(let i=0;i<48*48;i++){
    const luminance=(.2126*d[4*i]+.7152*d[4*i+1]+.0722*d[4*i+2])*d[4*i+3]/255
    if(i%48<24)left+=luminance
    else right+=luminance
  }
  const average=(left+right)/(48*48)
  const balance=(right-left)/(right+left||1)
  return {position:{x:.5-Math.max(-.25,Math.min(.25,balance)),y:.36},
    room:Math.round(Math.max(75,Math.min(125,100+(120-average)*.35))),
    level:Math.round(Math.max(15,Math.min(80,78-average*.3)))}
}

type Props={a:Adjustment;patch:(changes:Partial<Adjustment>)=>void;reset:()=>void}
type Mark=ComponentProps<typeof Icon>['name']
export function LightPanel({a,patch,reset}:Props){
  const ui=useCopy()
  const lastKelvin=useRef(a.kelvin??4500)
  const lastColor=useRef('#ffe0ba')
  const label=(icon:Mark,name:string)=><span className="ql-label"><Icon name={icon}/>{name}</span>
  function slider(name:string,value:number,set:(n:number)=>void,min=0,max=100,step=1){
    const unit=max===10000?' K':'%'
    const fill=(value-min)*100/(max-min)+'%'
    return <span className="ql-track" data-temp={unit===' K'} data-align={(value-min)/(max-min)<.4?'end':'start'} style={{background:'linear-gradient(90deg,var(--rv-tint) '+fill+',var(--rv-soft) '+fill+')'}}>
      <b>{value}{unit}</b>
      <input type="range" min={min} max={max} step={step} value={value} aria-label={name}
        aria-valuetext={value+unit} onChange={e=>set(+e.target.value)}/>
    </span>
  }
  function toggle(icon:Mark,name:string,on:boolean,click:()=>void){
    return <button className="ql-row qp-switch" role="switch" aria-checked={on} onClick={click}>{label(icon,name)}<i/></button>
  }
  const room=ui('Room light','Ambiance'),brightness=ui('Brightness','Luminosité'),distance=ui('Distance')
  const color=ui('Color','Couleur')
  return <>
    <section>
      <div className="ql-row">{label('lamp',room)}{slider(room,a.room!,room=>patch({room}),0,150)}</div>
    </section>
    <section>
      <div className="ql-row">{label('grade',color)}
        <div className="qp-scales" role="group" aria-label={ui('Lamp color','Couleur de la lampe')}>
          <button aria-pressed={a.kelvin!==undefined} onClick={()=>patch({kelvin:lastKelvin.current,color:temperature(lastKelvin.current)})}>Kelvin</button>
          <button aria-pressed={a.kelvin===undefined} onClick={()=>patch({kelvin:undefined,color:lastColor.current})}>{color}</button>
        </div>
      </div>
      <div className="ql-row"><span/>
        {a.kelvin?slider(ui('Color temperature','Température de couleur'),a.kelvin,kelvin=>{
          lastKelvin.current=kelvin;patch({kelvin,color:temperature(kelvin)})
        },2000,10000,100):
          <label className="qp-color">{a.color.toUpperCase()}<input aria-label={color} type="color" value={a.color} onChange={e=>{
            lastColor.current=e.target.value;patch({color:e.target.value})
          }}/></label>}
      </div>
      <div className="ql-row">{label('beam',brightness)}{slider(brightness,a.level,level=>patch({level}))}</div>
      <div className="ql-row">{label('distance',distance)}{slider(distance,a.distance!,distance=>patch({distance}))}</div>
      {toggle('shadow',ui('Shadows','Ombres'),!!a.shadows,()=>patch({shadows:!a.shadows}))}
    </section>
    <details>
      <summary>{ui('Advanced settings','Réglages avancés')}<Icon name="down"/></summary>
      {toggle('relight',ui('Hard light','Lumière dure'),a.hard,()=>patch({hard:!a.hard}))}
      {toggle('layers',ui('Backlight','Contre-jour'),a.back,()=>patch({back:!a.back}))}
    </details>
    <div className="qp-title ql-note">
      <small>{ui('Click the image to place the light.','Clique sur l’image pour placer la lumière.')}</small>
      <button onClick={()=>{lastKelvin.current=4500;lastColor.current='#ffe0ba';reset()}}><Icon name="undo"/>{ui('Reset','Réinitialiser')}</button>
    </div>
  </>
}
