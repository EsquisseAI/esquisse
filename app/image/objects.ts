import {useEffect,useState,type RefObject} from 'react'
import type {Box,Found} from './objects.worker'

const french:Record<string,string>={
  person:'Personne',face:'Visage',hair:'Cheveux',clothing:'Vêtements',accessory:'Accessoire',
  background:'Arrière-plan',car:'Voiture',dog:'Chien',cat:'Chat',bicycle:'Vélo',chair:'Chaise',
  handbag:'Sac à main',backpack:'Sac à dos',bottle:'Bouteille',tie:'Cravate',bed:'Lit',couch:'Canapé',
  'cell phone':'Téléphone',book:'Livre',cup:'Tasse',laptop:'Ordinateur',umbrella:'Parapluie',
}
type Item={id:string;box:Box;label:string;fr:string;part?:boolean;mask?:string;thumb:string}

function previews(items:Found[],image:HTMLImageElement,width:number,height:number):Item[]{
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')!
  const seen=new Map<string,number>()
  return items.map(({name,box,part,mask})=>{
    const n=(seen.get(name)??0)+1
    seen.set(name,n)
    const suffix=items.filter(o=>o.name===name).length>1?' '+n:''
    const label=name.charAt(0).toUpperCase()+name.slice(1)
    const {x,y,w,h}=box
    const id=[name,...[x,y,w,h].map(v=>Math.round(v*1000))].join('-')
    const iw=image.naturalWidth,ih=image.naturalHeight
    const size=Math.min(iw,ih,Math.max(w*iw,h*ih)*1.06)
    const left=Math.max(0,Math.min(iw-size,(x+w/2)*iw-size/2))
    const top=Math.max(0,Math.min(ih-size,(y+h/2)*ih-size/2))
    canvas.width=canvas.height=72
    ctx.drawImage(image,left,top,size,size,0,0,72,72)
    // Keep the surroundings faintly visible so a small or irregular crop is identifiable.
    if(mask){
      const pixels=ctx.getImageData(0,0,72,72)
      for(let y=0;y<72;y++)for(let x=0;x<72;x++){
        const row=Math.floor((top+(y+.5)*size/72)*height/ih)
        const column=Math.floor((left+(x+.5)*size/72)*width/iw)
        if(!mask[row*width+column])pixels.data[4*(y*72+x)+3]=48
      }
      ctx.putImageData(pixels,0,0)
    }
    const thumb=canvas.toDataURL('image/webp',.9)
    let overlay:string|undefined
    if(mask){
      canvas.width=width;canvas.height=height
      const pixels=ctx.createImageData(width,height)
      for(let i=0;i<mask.length;i++)if(mask[i])pixels.data[i*4+3]=255
      ctx.putImageData(pixels,0,0)
      overlay=canvas.toDataURL()
    }
    return {id,label:label+suffix,fr:(french[name]??label)+suffix,box,part,mask:overlay,thumb}
  })
}

export function useObjects(active:boolean,key:string,ref:RefObject<HTMLImageElement|null>){
  const [result,setResult]=useState<{key:string;items:Item[]|null}>()
  const ready=result?.key===key
  useEffect(()=>{
    if(!active||!ref.current||ready)return
    const image=ref.current
    let stopped=false,worker:Worker|undefined
    const finish=(items:Item[]|null)=>{
      worker?.terminate()
      if(!stopped)setResult({key,items})
    }
    const fail=()=>finish(null)
    async function scan(){
      try{
        const scale=Math.min(1,640/Math.max(image.naturalWidth,image.naturalHeight))
        const width=Math.max(1,Math.round(image.naturalWidth*scale)),height=Math.max(1,Math.round(image.naturalHeight*scale))
        worker=new Worker(new URL('./objects.worker.ts',import.meta.url))
        worker.onerror=worker.onmessageerror=fail
        worker.onmessage=({data}:MessageEvent<Found[]|null>)=>{
          try{finish(data&&previews(data,image,width,height))}catch{fail()}
        }
        const bitmap=await createImageBitmap(image,{resizeWidth:width,resizeHeight:height})
        if(stopped){bitmap.close();return}
        worker.postMessage(bitmap,[bitmap])
      }catch{fail()}
    }
    if(image.complete)void scan()
    else image.addEventListener('load',scan)
    image.addEventListener('error',fail)
    const timeout=setTimeout(fail,45000)
    return ()=>{
      stopped=true;clearTimeout(timeout);worker?.terminate()
      image.removeEventListener('load',scan);image.removeEventListener('error',fail)
    }
  },[active,key,ref,ready])
  return {items:ready?result.items:undefined,retry:()=>setResult(undefined)}
}
