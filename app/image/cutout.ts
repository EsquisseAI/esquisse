import {surface} from './edit/projects'
import type {Point} from './edit/effects'

// Google MediaPipe SelfieMulticlass, float32 v1. Only the model and runtime are fetched.
export async function personMask(image:HTMLCanvasElement){
  const {FilesetResolver,ImageSegmenter}=await import('@mediapipe/tasks-vision')
  const engine=await ImageSegmenter.createFromOptions(await FilesetResolver.forVisionTasks('/api/vision'),{
    baseOptions:{modelAssetPath:'/selfie-multiclass-v1.tflite',delegate:'CPU'},
    runningMode:'IMAGE',outputConfidenceMasks:true,outputCategoryMask:false,
  })
  try{
    const result=engine.segment(image)
    try{
      const mask=result.confidenceMasks?.[0] // background, including pixels between hair and clothing
      if(!mask)return
      const scores=mask.getAsFloat32Array().map(background=>1-background)
      let foreground=0
      for(const score of scores)if(score>.65)foreground++
      if(foreground<scores.length*.012||foreground>scores.length*.995)return
      return {width:mask.width,height:mask.height,scores}
    }finally{result.close()}
  }finally{engine.close()}
}
export type Portrait=Awaited<ReturnType<typeof personMask>>

// Only clear pixels connected to the selected background, preserving matching colours inside the subject.
function clearArea(image:ImageData,point:Point,tolerance:number){
  const {data,width:w,height:h}=image
  const seed=Math.min(h-1,Math.floor(point.y*h))*w+Math.min(w-1,Math.floor(point.x*w))
  const r=data[4*seed],g=data[4*seed+1],b=data[4*seed+2]
  const queue=new Uint32Array(w*h),seen=new Uint8Array(w*h)
  let end=0
  function visit(i:number){
    if(seen[i])return
    seen[i]=1
    const p=i*4
    if((data[p]-r)**2+(data[p+1]-g)**2+(data[p+2]-b)**2>tolerance*tolerance)return
    data[p+3]=0
    queue[end++]=i
  }
  visit(seed)
  for(let n=0;n<end;n++){
    const i=queue[n]
    if(i%w)visit(i-1)
    if(i%w<w-1)visit(i+1)
    if(i>=w)visit(i-w)
    if(i<w*(h-1))visit(i+w)
  }
}

export function cutout(base:HTMLCanvasElement,portrait:Portrait,point:Point,level:number){
  const w=base.width,h=base.height,view=surface(w,h)
  const ctx=view.getContext('2d')!
  ctx.drawImage(base,0,0)
  if(portrait){
    const {width,height,scores}=portrait
    const mask=surface(width,height),paint=mask.getContext('2d')!
    const pixels=paint.createImageData(width,height)
    const threshold=.2+level*.006
    for(let i=0;i<scores.length;i++)pixels.data[4*i+3]=255*((scores[i]-threshold)*2.5+.5)
    paint.putImageData(pixels,0,0)
    ctx.globalCompositeOperation='destination-in'
    ctx.imageSmoothingQuality='high'
    ctx.drawImage(mask,0,0,w,h)
  }else{
    const pixels=ctx.getImageData(0,0,w,h)
    clearArea(pixels,point,level)
    ctx.putImageData(pixels,0,0)
  }
  return view
}
