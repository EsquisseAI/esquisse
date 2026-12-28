import {useEffect,useId,useRef,useState,type ComponentProps} from 'react'
import {useCopy} from '../i18n'
import {Icon} from './edit/icons'

type Choice={name:string;icon:ComponentProps<typeof Icon>['name'];hint:string;fr:string}
const models:Choice[]=[
  {name:'Esquisse Upscale',icon:'upscale',hint:'Balanced detail and softness',fr:'Rendu naturel et équilibré'},
  {name:'Esquisse Soft',icon:'grade',hint:'Gentler edges for portraits',fr:'Contours doux pour les portraits'},
  {name:'Esquisse Detail',icon:'layers',hint:'Sharper lines and textures',fr:'Traits et textures plus nets'},
]
const presets:(Choice&{sharp:number;denoise:number})[]=[
  {name:'Standard',icon:'select',hint:'Everyday photos',fr:'Photos du quotidien',sharp:30,denoise:20},
  {name:'High fidelity',icon:'eye',hint:'Preserve fine textures',fr:'Préserve les textures fines',sharp:55,denoise:10},
  {name:'Text refine',icon:'text',hint:'Crisp letters and logos',fr:'Lettres et logos plus nets',sharp:85,denoise:5},
  {name:'Art & CG',icon:'canvas',hint:'Illustrations and 3D renders',fr:'Illustrations et rendus 3D',sharp:60,denoise:30},
  {name:'Low resolution',icon:'gallery',hint:'Smooth noisy images',fr:'Atténue le bruit des images',sharp:45,denoise:65},
]

type Props={value:string}&(
  {kind:'model';change:(engine:string)=>void}|
  {kind:'preset';change:(settings:{preset:string;sharp:number;denoise:number})=>void}
)
export function UpscalePicker(props:Props){
  const ui=useCopy()
  const id=useId()
  const button=useRef<HTMLButtonElement>(null)
  const menu=useRef<HTMLDivElement>(null)
  const model=props.kind==='model'
  const label=model?ui('Upscale model','Modèle d’agrandissement'):ui('Preset','Préréglage')
  const items=model?models:presets
  const selected=Math.max(0,items.findIndex(item=>item.name===props.value))
  const [active,highlight]=useState<number>()
  const open=active!==undefined
  function move(i:number){
    highlight(i)
    const list=menu.current!,row=list.children[i] as HTMLElement
    if(row.offsetTop<list.scrollTop)list.scrollTop=row.offsetTop
    else if(row.offsetTop+row.offsetHeight>list.scrollTop+list.clientHeight)
      list.scrollTop=row.offsetTop+row.offsetHeight-list.clientHeight
  }
  function show(){
    const list=menu.current!,anchor=button.current!.getBoundingClientRect()
    list.style.width=anchor.width+'px'
    list.style.left=anchor.left+'px'
    list.showPopover()
    const below=window.innerHeight-anchor.bottom-14,above=anchor.top-14
    const up=below<list.scrollHeight+2&&above>below
    list.style.maxHeight=(up?above:below)+'px'
    list.style.top=(up?anchor.top-list.offsetHeight-6:anchor.bottom+6)+'px'
    move(selected)
  }
  function hide(){
    menu.current?.hidePopover()
    highlight(undefined)
  }
  useEffect(()=>{
    if(!open)return
    const list=menu.current!
    // A scroll queued by focusing the trigger can arrive after it opens.
    const top=button.current!.getBoundingClientRect().top
    function dismiss(e:Event){
      if(e.target!==list&&button.current?.getBoundingClientRect().top!==top)hide()
    }
    window.addEventListener('resize',hide)
    window.addEventListener('scroll',dismiss,true)
    return ()=>{
      window.removeEventListener('resize',hide)
      window.removeEventListener('scroll',dismiss,true)
    }
  },[open])
  function choose(i:number){
    if(props.kind==='model')props.change(models[i].name)
    else{
      const {name,sharp,denoise}=presets[i]
      props.change({preset:name,sharp,denoise})
    }
    hide()
    button.current?.focus({preventScroll:true})
  }
  function content(item:Choice){
    return <><span className="qp-symbol"><Icon name={item.icon}/></span>
      <span className="qp-copy"><strong>{model?item.name:ui(item.name)}</strong>
        <small>{ui(item.hint,item.fr)}</small></span></>
  }
  return <div className="qp-choice">
    <button type="button" ref={button} role="combobox" aria-label={label} aria-controls={id} aria-expanded={open}
      aria-activedescendant={open?id+'-'+active:undefined} className="qp-choice-row"
      onClick={()=>open?hide():show()} onKeyDown={e=>{
        if(e.key==='Tab'){if(open)hide();return}
        if(e.key==='Escape'&&open){e.preventDefault();hide();return}
        if(e.key==='Enter'||e.key===' '){e.preventDefault();if(open)choose(active);else show();return}
        if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return
        e.preventDefault()
        if(!open)show()
        if(e.key==='Home')move(0)
        else if(e.key==='End')move(items.length-1)
        else if(open)move((active+(e.key==='ArrowDown'?1:-1)+items.length)%items.length)
      }}>
      {content(items[selected])}<Icon name={open?'up':'down'}/>
    </button>
    <div popover="auto" ref={menu} id={id} role="listbox" aria-label={label} className="qp-choice-list"
      onToggle={e=>{if(e.newState==='closed')highlight(undefined)}} onMouseDown={e=>{if(e.target!==e.currentTarget)e.preventDefault()}}>
      {items.map((item,i)=><div id={id+'-'+i} key={item.name} role="option" aria-selected={selected===i}
        data-active={active===i} className="qp-choice-row" onPointerMove={()=>highlight(i)} onClick={()=>choose(i)}>
        {content(item)}{i===selected&&<Icon name="check"/>}
      </div>)}
    </div>
  </div>
}
