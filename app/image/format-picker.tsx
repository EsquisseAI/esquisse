'use client'

import { useCopy } from '../i18n'
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { formatSize, formats, type Format, type ImageModelId } from '../../lib/image-formats'
import { isNanoRoute } from '../../lib/nano-routes'
import { isFalModel, falModels, falDimensions } from '../../lib/fal-models'
import { outputSize, type Resolution } from '../../lib/image-settings'
import {museSize} from '../../lib/muse-size'

function RatioIcon({ format }: { format: Format }) {
  const [w, h] = format === 'Auto' ? [1, 1] : format.split(':').map(Number)
  const scale = 15 / Math.max(w, h)
  return <i aria-hidden="true" className="format-icon" style={{
    width: w * scale, height: h * scale, borderStyle: format === 'Auto' ? 'dashed' : 'solid'
  }} />
}

type SettingLabel = 'Aspect ratio' | 'Resolution' | 'Quality' | 'Background' | 'File format' | 'Reasoning effort'
function SettingIcon({label, value}: {label: SettingLabel; value: string}) {
  let mark: ReactNode
  switch (label) {
    case 'Resolution':
      mark = <><path d="m3 8 4-5h10l4 5-9 12Z"/><path d="M3 8h18M8 8l4 12 4-12"/></>
      break
    case 'Quality':
      mark = <><path d="m10 3 2.2 6.2L18 12l-5.8 2.5L10 21l-2.2-6.5L2 12l5.8-2.8Z"/><path d="M18 3v5m-2.5-2.5h5"/></>
      break
    case 'Background':
      mark = <><rect x="3" y="3" width="18" height="18" rx="3"/>
        {value === 'Transparent' ? <path fill="currentColor" stroke="none" d="M5 5h4v4H5zm8 0h4v4h-4zM9 9h4v4H9zm8 0h2v4h-2zM5 13h4v4H5zm8 0h4v4h-4zM9 17h4v2H9z"/> :
          value === 'Opaque' ? <rect x="6" y="6" width="12" height="12" rx="1" fill="currentColor" stroke="none"/> :
          <path d="M5 18 18 5v11a2 2 0 0 1-2 2Z" fill="currentColor" stroke="none"/>}</>
      break
    case 'File format':
      mark = <><path d="M6 3h8l4 4v14H6zM14 3v5h4"/><path d="M9 13h6m-6 4h4"/></>
      break
    case 'Reasoning effort':
      mark = <><path d="M4 19v-5m6 5V9m6 10V4" strokeWidth="2.6"/></>
      break
    default: return null
  }
  return <svg className="setting-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">{mark}</svg>
}

type CustomSize = {current?:string; initial:string; apply:(size:string)=>void}

function PixelEditor({custom,close}:{custom:CustomSize;close:()=>void}){
  const ui=useCopy()
  const [[w,h],set]=useState(()=>custom.initial.split('x'))
  const value=w+'x'+h
  const pixels=museSize(value)
  function apply(){
    if(!pixels)return
    custom.apply(value)
    close()
  }
  const problem=!w||!h||!Number(w)||!Number(h)?ui('Enter a width and height.','Indique la largeur et la hauteur.')
    : Math.max(+w,+h)>4*Math.min(+w,+h)?ui('Use a ratio from 1:4 to 4:1.','Choisis un ratio entre 1:4 et 4:1.')
    : Math.ceil(+w/16)*Math.ceil(+h/16)<1024?ui('Too small. Try 512 × 512 or larger.','Trop petit. Essaie 512 × 512 ou plus.')
    : ui('Too large. Try 2048 × 2048 or smaller.','Trop grand. Essaie 2048 × 2048 ou moins.')
  return <div className="pixel-editor" role="dialog" aria-label={ui('Custom size','Dimensions personnalisées')}
    onKeyDown={e=>{
      e.stopPropagation()
      if(e.key==='Escape'){e.preventDefault();close()}
      if(e.key==='Enter' && e.target instanceof HTMLInputElement){e.preventDefault();apply()}
    }}>
    <div className="pixel-fields">
      <label>{ui('Width','Largeur')}<input inputMode="numeric" autoFocus autoComplete="off" value={w} onFocus={e=>e.target.select()}
        onChange={e=>{if(/^\d{0,4}$/.test(e.target.value))set([e.target.value,h])}} /></label>
      <button type="button" className="pixel-swap" aria-label={ui('Swap dimensions','Inverser les dimensions')} onClick={()=>set([h,w])}>
        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 6h14l-3.5-3.5M17 14H3l3.5 3.5"/>
        </svg>
      </button>
      <label>{ui('Height','Hauteur')}<input inputMode="numeric" autoComplete="off" value={h} onFocus={e=>e.target.select()}
        onChange={e=>{if(/^\d{0,4}$/.test(e.target.value))set([w,e.target.value])}} /></label>
    </div>
    <div className="pixel-actions">
      <div className="pixel-info" role="status">{pixels?<><i aria-hidden="true" className="format-icon" style={{width:15*pixels.width/Math.max(+w,+h),height:15*pixels.height/Math.max(+w,+h)}}/>
        {w} × {h} px <b>{pixels.resolution}</b></>:<span>{problem}</span>}</div>
      <button type="button" className="pixel-apply" aria-label={ui('Apply size','Appliquer')} disabled={!pixels} onClick={apply}>{ui('Apply','Appliquer')}</button>
    </div>
  </div>
}

export function FormatPicker({ model, value, resolution, onChange, disabled, exactSize, onExactSize }: {
  model: ImageModelId; value: Format; resolution: Resolution; onChange: (format: Format) => void; disabled: boolean
  exactSize?:string; onExactSize?:(size:string)=>void
}) {
  const options = formats.filter(f => formatSize(model, f))
  const base=formatSize(model,value)
  const initial=exactSize??(base && base!=='reference'?outputSize(base,resolution):resolution==='2K'?[2048,2048]:[1024,1024]).join('x')
  return <SettingPicker label="Aspect ratio" options={options} value={value} onChange={onChange} disabled={disabled}
    custom={model==='muse-image-2.0' && onExactSize ? {current:exactSize,initial,apply:onExactSize}:undefined}
    icon={f => <RatioIcon format={f} />} detail={f => {
      if (model==='muse-image-2.0' && f==='Auto') return 'Automatic framing'
      if (isNanoRoute(model)) return f === 'Auto' ? 'Automatic framing' : resolution
      if (isFalModel(model)) {
        if (falModels[model].family === 'banana') return f === 'Auto' ? 'Automatic framing' : resolution
        const {width,height} = falDimensions(f,resolution)
        return width + ' × ' + height
      }
      const size = formatSize(model, f)
      return !size || size === 'reference' ? 'Reference or square' : outputSize(size, resolution).join(' × ')
    }} />
}

export function SettingPicker<T extends string>({label, options, value, onChange, disabled, display, icon, detail, custom}: {
  custom?: CustomSize
  label: SettingLabel; options: readonly T[]; value: T; onChange: (value: T) => void; disabled: boolean
  display?: (value: T) => string; icon?: (value: T) => ReactNode; detail?: (value: T) => string | undefined
}) {
  const ui=useCopy()
  const [open, setOpen] = useState(false)
  const [editing,setEditing]=useState(false)
  const pixels=museSize(custom?.current)
  const caption=pixels ? pixels.width+' × '+pixels.height : ui(display?.(value) ?? value)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) {setEditing(false);return}
    root.current?.querySelector<HTMLButtonElement>(pixels?'.custom-option':'[aria-checked="true"]')?.focus()
    function outside(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open,!!pixels])

  function close() {
    setOpen(false)
    trigger.current?.focus()
  }
  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') { event.preventDefault(); close(); return }
    const keys = ['ArrowDown', 'ArrowUp', 'Home', 'End']
    if (!keys.includes(event.key)) return
    event.preventDefault()
    const options = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button[role^="menuitem"]'))
    const position = options.indexOf(document.activeElement as HTMLButtonElement)
    let next = position + (event.key === 'ArrowUp' ? -1 : 1)
    if (event.key === 'Home') next = 0
    if (event.key === 'End') next = options.length - 1
    options[(next + options.length) % options.length]?.focus()
  }
  return <div className="format-picker" ref={root} onBlur={e => {
    if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false)
  }}>
    <button ref={trigger} type="button" className="model-trigger format-trigger" disabled={disabled}
      aria-label={ui(label) + ': ' + caption} title={ui(label)} aria-haspopup="menu" aria-expanded={open}
      onClick={() => setOpen(!open)} onKeyDown={e => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setOpen(true) }
      }}>
      {pixels ? <span className="pixel-tier">{pixels.resolution}</span>:icon ? icon(value) : <SettingIcon label={label} value={value}/>}
      {caption}
    </button>
    {open && <div className={'format-panel' + (custom ? ' muse-formats' : icon ? '' : ' setting-panel')} role="menu" aria-label={ui(label)} onKeyDown={navigate}>
      <div aria-hidden="true" className="format-heading">{ui(label)}</div>
      {custom && <div className="custom-section" role="none">
        <button className="custom-option" type="button" role="menuitem" aria-expanded={editing}
          aria-haspopup="dialog" onClick={()=>setEditing(value=>!value)}>
          <svg className="format-shape" width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 8V3h5m4 0h5v5M3 12v5h5m4 0h5v-5M7 13l6-6"/>
          </svg>
          <strong>{ui('Custom size','Sur mesure')}</strong><small>{pixels&&!editing?caption:''}</small>
          <svg className="custom-chevron" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 4l4 4 4-4"/></svg>
        </button>
        {editing && <PixelEditor custom={custom} close={close}/>}
      </div>}
      <div className="format-options" role="none">
      {options.map(format => {
        const name = ui(display?.(format) ?? format)
        return <button type="button" role="menuitemradio" aria-label={name} aria-checked={!pixels && format === value}
          key={format} tabIndex={!pixels && format === value ? 0 : -1} onClick={() => { onChange(format); close() }}>
          <span className="format-shape">{icon ? icon(format) : <SettingIcon label={label} value={format}/>}</span><strong>{name}</strong>
          {detail?.(format) && <small>{ui(detail(format)??'')}</small>}
          <span className="format-check" aria-hidden="true">{!pixels && format === value && '✓'}</span>
        </button>
      })}
      </div>
    </div>}
  </div>
}
