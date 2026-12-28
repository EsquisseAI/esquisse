import {useEffect,useLayoutEffect,useRef,useState,type PointerEvent} from 'react'
import {useCopy} from '../i18n'
import {Icon} from './edit/icons'

type Box={x:number;y:number;w:number;h:number}
const fit={scale:100,x:0,y:0}
const stops=[100,150,200,300,400,600,800]
const limit=(offset:number,extent:number)=>Math.sign(offset)*Math.min(Math.abs(offset),Math.max(0,extent/2))
export function useViewerZoom(active:boolean,full:boolean,toggle:()=>void,box?:Box,drawing=false){
  const ui=useCopy()
  const [view,setView]=useState(fit)
  const [menu,show]=useState(false)
  const viewport=useRef<HTMLDivElement>(null)
  const toolbar=useRef<HTMLDivElement>(null)
  const pan=useRef<{x:number;y:number;id:number}|undefined>(undefined)
  const moved=useRef(false)
  const latest=useRef(view)
  const bounded=(scale:number,x:number,y:number)=>{
    const el=viewport.current,photo=el?.querySelector<HTMLElement>('[data-zoom-media]')
    if(!el||!photo||scale<=100)return fit
    return {scale,x:limit(x,photo.offsetWidth*scale/100-el.clientWidth),y:limit(y,photo.offsetHeight*scale/100-el.clientHeight)}
  }
  function adjust(direction:number,px=0,py=0){
    show(false)
    setView(prev=>{
      if(!direction)return fit
      const scale=direction>0?stops.find(n=>n>prev.scale)??800:stops.findLast(n=>n<prev.scale)??100
      const factor=scale/prev.scale
      return bounded(scale,px+(prev.x-px)*factor,py+(prev.y-py)*factor)
    })
  }
  function frame(){
    show(false)
    const el=viewport.current,photo=el?.querySelector<HTMLElement>('[data-zoom-media]')
    if(!el||!photo||!box){setView(fit);return}
    const w=photo.offsetWidth,h=photo.offsetHeight
    const scale=Math.min(800,Math.max(100,Math.round(90*Math.min(el.clientWidth/(w*box.w),el.clientHeight/(h*box.h)))))
    setView(bounded(scale,(.5-box.x-box.w/2)*w*scale/100,(.5-box.y-box.h/2)*h*scale/100))
  }
  useLayoutEffect(()=>{latest.current=view},[view])
  useLayoutEffect(()=>{
    const el=viewport.current
    if(!active||!el){show(false);return}
    const observer=new ResizeObserver(()=>setView(v=>bounded(v.scale,v.x,v.y)))
    observer.observe(el)
    const photo=el.querySelector<HTMLElement>('[data-zoom-media]')
    if(photo)observer.observe(photo)
    let last=0
    function wheel(e:WheelEvent){
      if(!e.deltaY||drawing)return
      e.preventDefault()
      if(Date.now()-last<90)return
      last=Date.now()
      const rect=el!.getBoundingClientRect()
      adjust(-e.deltaY,e.clientX-rect.left-rect.width/2,e.clientY-rect.top-rect.height/2)
    }
    el.addEventListener('wheel',wheel,{passive:false})
    return ()=>{observer.disconnect();el.removeEventListener('wheel',wheel)}
  },[active,drawing,full])
  useEffect(()=>{
    if(!active)return
    function key(e:KeyboardEvent){
      if(e.defaultPrevented||e.altKey||e.target instanceof Element&&e.target.closest('input,textarea,select,[contenteditable=true]'))return
      if(e.key==='Escape'&&menu){e.preventDefault();show(false);return}
      if(e.key.toLowerCase()==='f'&&!e.ctrlKey&&!e.metaKey){e.preventDefault();frame();return}
      if(!(e.ctrlKey||e.metaKey)||!['+','=','-','0'].includes(e.key))return
      e.preventDefault();adjust(e.key==='0'?0:e.key==='-'?-1:1)
    }
    function outside(e:Event){if(!toolbar.current?.contains(e.target as Node))show(false)}
    window.addEventListener('keydown',key)
    document.addEventListener('pointerdown',outside)
    return ()=>{window.removeEventListener('keydown',key);document.removeEventListener('pointerdown',outside)}
  },[active,box,menu])
  const bindings={
    ref:viewport,'data-pan':view.scale>100&&!drawing,
    onPointerDown(e:PointerEvent<HTMLDivElement>){
      if(!e.currentTarget.contains(e.target as Node))return
      moved.current=false
      if(view.scale<=100||drawing||!e.isPrimary||e.button!==0)return
      pan.current={id:e.pointerId,x:e.clientX-view.x,y:e.clientY-view.y}
    },
    onPointerMove(e:PointerEvent<HTMLDivElement>){
      const p=pan.current
      if(!p||p.id!==e.pointerId||drawing||!(e.buttons&1))return
      const v=latest.current
      if(!moved.current&&Math.hypot(e.clientX-p.x-v.x,e.clientY-p.y-v.y)<3)return
      e.currentTarget.setPointerCapture(e.pointerId);moved.current=true
      setView(bounded(v.scale,e.clientX-p.x,e.clientY-p.y))
    },
    onPointerUp(){pan.current=undefined},onPointerCancel(){pan.current=undefined},
    onClickCapture(e:React.MouseEvent){if(moved.current&&e.currentTarget.contains(e.target as Node))e.stopPropagation()}
  }
  const action=(n:number)=>n===0?ui('Zoom to fit','Ajuster à la fenêtre'):n===1?ui('Zoom in','Agrandir'):ui('Zoom out','Réduire le zoom')
  const fitLabel=box?ui('Frame selection','Cadrer la sélection'):ui('Fit image','Ajuster l’image')
  const expand=full?ui('Show info','Afficher les infos'):ui('Hide info','Masquer les infos')
  const controls=<div className="re-zoom" role="toolbar" aria-label={ui('View controls','Affichage')} ref={toolbar}
    onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))show(false)}}>
    <button aria-label={fitLabel} title={fitLabel+' (F)'} onClick={frame}><Icon name="select"/></button>
    <button aria-label={action(-1)} disabled={view.scale===100} title={action(-1)} onClick={()=>adjust(-1)}><Icon name="minus"/></button>
    <button aria-label="Zoom" className="rz-value" aria-expanded={menu} onClick={()=>show(!menu)}>{view.scale}%</button>
    <button aria-label={action(1)} disabled={view.scale===800} title={action(1)} onClick={()=>adjust(1)}><Icon name="plus"/></button>
    <button aria-label={expand} title={expand} onClick={()=>{show(false);toggle()}}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={full?'M9 3v6H3m12-6v6h6M3 15h6v6m6 0v-6h6':'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5'}/>
      </svg>
    </button>
    {menu&&<div className="rz-menu">{[1,-1,0].map(n=><button key={n} disabled={n===1?view.scale===800:n===-1&&view.scale===100} onClick={()=>adjust(n)}>
      {action(n)}<kbd>Ctrl {n===1?'+':n===-1?'−':'0'}</kbd></button>)}</div>}
  </div>
  return {bindings,controls,transform:'translate('+view.x+'px,'+view.y+'px) scale('+view.scale/100+')'}
}
