import { useLayoutEffect, useRef, useState, type RefObject, type ReactNode } from 'react'
import { imageMention } from '../../lib/image-mentions'
import type { ReferenceInfo } from '../../lib/types'
import { useCopy } from '../i18n'
import type { LibraryImage } from './reference-library'

type Props = {
  input: RefObject<HTMLTextAreaElement|null>
  prompt:string; setPrompt:(value:string)=>void
  muse:boolean; disabled:boolean; preparing:boolean; missing?:string
  references:ReferenceInfo[]; attachments:(LibraryImage|undefined)[]; remove:(id:string)=>void
}

function marks(text:string,count:number,active:number) {
  const parts:ReactNode[]=[]
  let end=0
  for(const match of text.matchAll(imageMention)){
    const n=Number(match[1])
    parts.push(text.slice(end,match.index),
      <mark key={match.index} className={!(n>=1 && n<=count)?'invalid':n===active?'active':''}>{match[0]}</mark>)
    end=match.index+match[0].length
  }
  return [...parts,text.slice(end),'\u200b']
}

export function ImagePrompt({input,prompt,setPrompt,muse,disabled,preparing,missing,references,attachments,remove}:Props) {
  const ui=useCopy()
  const backdrop=useRef<HTMLDivElement>(null)
  const [query,setQuery]=useState<{start:number;end:number}>()
  const [selected,setSelected]=useState(0)
  const [hover,setHover]=useState(0)
  const [tooLong,setTooLong]=useState(false)
  const open=!!query && muse && references.length>0 && !disabled && !preparing
  useLayoutEffect(()=>{
    if(open)document.getElementById('image-option-'+selected)?.scrollIntoView({block:'nearest',inline:'nearest'})
  },[open,selected])

  // Keep the native textarea (selection, IME, clipboard and undo) above a non-interactive highlight layer.
  useLayoutEffect(()=>{
    const field=input.current, layer=backdrop.current
    if(!field || !layer)return
    const sync=()=>{
      layer.style.width=field.clientWidth+'px'
      layer.style.font=getComputedStyle(field).font
      layer.scrollTop=field.scrollTop
    }
    const observer=new ResizeObserver(sync)
    observer.observe(field)
    field.addEventListener('scroll',sync)
    sync()
    return ()=>{observer.disconnect();field.removeEventListener('scroll',sync)}
  },[muse,input])

  function suggest(field:HTMLTextAreaElement){
    setTooLong(false)
    const end=field.selectionStart
    const match=field.value.slice(0,end).match(/(?<![\p{L}\p{N}_@])@(?:i(?:m(?:a(?:g(?:e)?)?)?)?)?$/iu)
    setQuery(muse && references.length && match && end===field.selectionEnd
      ? {start:end-match[0].length,end}:undefined)
    setSelected(0)
  }
  function insert(index:number){
    const field=input.current
    if(!field || !attachments[index])return
    let start=query?.start??field.selectionStart
    let end=query?.end??field.selectionEnd
    // Repair an orphan without silently pointing it at a different photo.
    const orphan=prompt.indexOf('@Image?')
    if(!query && orphan>=0 && start===end){start=orphan;end=start+7}
    const left=prompt.slice(0,start), right=prompt.slice(end)
    const value=(/[\p{L}\p{N}_@]$/u.test(left)?' ':'')+'@Image'+(index+1)+
      (!right || /^[\p{L}\p{N}_@]/u.test(right)?' ':'')
    setQuery(undefined)
    if(left.length+value.length+right.length>field.maxLength){setTooLong(true);return}
    setTooLong(false)
    field.focus({preventScroll:true})
    field.setRangeText(value,start,end,'end')
    setPrompt(field.value)
  }
  const tag=(i:number)=>'@Image'+(i+1)
  return <div className="prompt-row">
    {references.length>0 && <div className="attached-refs" aria-label={ui('Attached references')}>
      {references.map((ref,i)=>{
        const label=ui('Insert','Insérer')+' '+tag(i)
        const preview=<>{attachments[i]?<img src={attachments[i].data} alt=""/>:<span aria-hidden="true">!</span>}
          {ref.kind!=='Image' && <span className="element-name">@{ref.name}</span>}</>
        return <div key={ref.id} className="attached-image" onPointerEnter={()=>setHover(i+1)} onPointerLeave={()=>setHover(0)}>
          {muse?<button type="button" className="ref-preview" title={label} aria-label={label}
            disabled={disabled||preparing||!attachments[i]} onMouseDown={e=>e.preventDefault()} onClick={()=>insert(i)}>
            {preview}<span className="ref-number" aria-hidden="true">{i+1}</span>
          </button>:<div className="ref-preview">{preview}</div>}
          <button type="button" className="remove-ref" disabled={disabled||preparing} aria-label={'Remove '+ref.name}
            onClick={()=>{setHover(0);setQuery(undefined);remove(ref.id)}}>×</button>
        </div>
      })}
    </div>}
    <div className="prompt-field">
      {muse && <div ref={backdrop} aria-hidden="true" className="prompt-marks">{marks(prompt,references.length,hover)}</div>}
      <textarea ref={input} id="prompt" aria-label={ui('Description')} rows={1} spellCheck={false}
        value={prompt} maxLength={2000} disabled={disabled} aria-invalid={!!missing}
        aria-autocomplete={muse?'list':undefined} aria-controls={open?'image-mentions':undefined}
        aria-activedescendant={open?'image-option-'+selected:undefined}
        onChange={e=>{setPrompt(e.target.value);suggest(e.target)}} onBlur={()=>setQuery(undefined)}
        onClick={e=>suggest(e.currentTarget)}
        onKeyDown={e=>{
          if(!open || e.nativeEvent.isComposing)return
          if(e.key==='ArrowDown'||e.key==='ArrowUp'){
            e.preventDefault()
            setSelected((selected+references.length+(e.key==='ArrowDown'?1:-1))%references.length)
          }else if(e.key==='Enter'||(e.key==='Tab'&&!e.shiftKey)){
            e.preventDefault();insert(selected)
          }else if(e.key==='Escape'){e.preventDefault();setQuery(undefined)}
          else if(['Home','End','ArrowLeft','ArrowRight','Tab'].includes(e.key))setQuery(undefined)
        }}
        placeholder={muse ? ui('Describe the image you want to create…') : references.length ? ui('Describe the lighting or framing for your reference…') : ui('Describe the lighting or framing for the demo perfume photo…')}/>
    </div>
    {open && <div id="image-mentions" className="image-mentions" role="listbox" aria-label={ui('Image references','Images de référence')}>
      {references.map((ref,i)=><button type="button" key={ref.id} role="option" tabIndex={-1} aria-selected={selected===i}
        id={'image-option-'+i} disabled={!attachments[i]} onMouseDown={e=>e.preventDefault()} onMouseEnter={()=>setSelected(i)}
        onClick={()=>insert(i)}>{attachments[i] && <img src={attachments[i].data} alt=""/>}{tag(i)}</button>)}
    </div>}
    {missing && <p className="mention-warning" role="status">{missing} · {ui('Choose a matching photo or remove this mention.','Choisis une photo ou retire cette mention.')}</p>}
    {tooLong && <p className="mention-warning" role="status">{ui('Shorten the prompt to insert a reference.','Raccourcis le prompt pour ajouter une référence.')}</p>}
  </div>
}
