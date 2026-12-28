import {FilesetResolver,ImageSegmenter,ObjectDetector} from '@mediapipe/tasks-vision'

export type Box={x:number;y:number;w:number;h:number}
export type Found={name:string;box:Box;part?:boolean;mask?:Uint8Array}
const origin=self.location.origin
const clamp=(v:number)=>Math.min(1,Math.max(0,v))
type Runtime=Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>

// EfficientDet Lite0 int8 v1. The input is a reduced copy of the displayed render.
async function detect(runtime:Runtime,image:ImageBitmap){
  const detector=await ObjectDetector.createFromOptions(runtime,{
    baseOptions:{modelAssetPath:origin+'/efficientdet-lite0-v1.tflite',delegate:'CPU'},
    runningMode:'IMAGE',scoreThreshold:.43,maxResults:12,
  })
  try{
    const items:Found[]=[]
    for(const detection of detector.detect(image).detections){
      const b=detection.boundingBox,name=detection.categories[0]?.categoryName
      if(!b||!name)continue
      if(name!=='person'&&detection.categories[0].score<.62)continue
      const x=clamp(b.originX/image.width),y=clamp(b.originY/image.height)
      const w=clamp((b.originX+b.width)/image.width)-x,h=clamp((b.originY+b.height)/image.height)-y
      if(w>0&&h>0)items.push({name,box:{x,y,w,h}})
    }
    return items
  }finally{detector.close()}
}

// Separate disconnected accessories, ignoring tiny flecks around edges.
function accessories(labels:Uint8Array,width:number):Found[]{
  const visited=new Uint8Array(labels.length),queue=new Int32Array(labels.length)
  const height=labels.length/width,parts:Found[]=[]
  for(let i=0;i<labels.length;i++){
    if(labels[i]!==5||visited[i])continue
    let left=width,top=height,right=0,bottom=0,count=1
    queue[0]=i;visited[i]=1
    function visit(n:number){
      if(labels[n]===5&&!visited[n]){visited[n]=1;queue[count++]=n}
    }
    for(let j=0;j<count;j++){
      const p=queue[j],x=p%width,y=Math.floor(p/width)
      left=Math.min(x,left);right=Math.max(x,right);top=Math.min(y,top);bottom=Math.max(y,bottom)
      if(x)visit(p-1)
      if(x<width-1)visit(p+1)
      visit(p-width);visit(p+width)
    }
    if(count<labels.length*.002)continue
    const mask=new Uint8Array(labels.length)
    for(let j=0;j<count;j++)mask[queue[j]]=1
    parts.push({name:'accessory',part:true,mask,box:{x:left/width,y:top/height,
      w:(right-left+1)/width,h:(bottom-top+1)/height}})
    if(parts.length===6)break
  }
  return parts
}

// SelfieMulticlass v1 labels are semantic, not instance masks. Never merge
// several detected people into a single editable portrait.
async function portrait(runtime:Runtime,image:ImageBitmap,known:boolean){
  const engine=await ImageSegmenter.createFromOptions(runtime,{
    baseOptions:{modelAssetPath:origin+'/selfie-multiclass-v1.tflite',delegate:'CPU'},
    runningMode:'IMAGE',outputCategoryMask:true,outputConfidenceMasks:false,
  })
  try{
    const result=engine.segment(image)
    try{
      const m=result.categoryMask
      if(!m||m.width!==image.width||m.height!==image.height)return []
      const labels=m.getAsUint8Array()
      function part(name:string,category:number,min:number):Found|undefined{
        const mask=new Uint8Array(labels.length)
        let left=image.width,top=image.height,right=0,bottom=0,count=0
        for(let i=0;i<labels.length;i++){
          if(category<0?!labels[i]:labels[i]!==category)continue
          const x=i%image.width,y=Math.floor(i/image.width)
          left=Math.min(x,left);right=Math.max(x,right);top=Math.min(y,top);bottom=Math.max(y,bottom)
          mask[i]=1;count++
        }
        if(count<min*labels.length)return
        return {name,part:category>0,mask,box:{x:left/image.width,y:top/image.height,
          w:(right-left+1)/image.width,h:(bottom-top+1)/image.height}}
      }
      const person=part('person',-1,.04),face=part('face',3,.008),hair=part('hair',1,.008)
      if(!person||(!known&&(!face||!hair)))return []
      return [person,face,hair,part('clothing',4,.012),...accessories(labels,image.width),
        part('background',0,.035)].filter((item):item is Found=>!!item)
    }finally{result.close()}
  }finally{engine.close()}
}

self.onmessage=async({data:image}:MessageEvent<ImageBitmap>)=>{
  try{
    const runtime=await FilesetResolver.forVisionTasks(origin+'/api/vision')
    const items=await detect(runtime,image).catch(()=>null)
    const people=items?.filter(item=>item.name==='person').length??0
    if(people===1||!items?.length){
      const parts=await portrait(runtime,image,people===1).catch(()=>null)
      if(parts?.length){
        self.postMessage([...parts,...(items??[]).filter(item=>item.name!=='person')])
        return
      }
    }
    self.postMessage(items)
  }catch{self.postMessage(null)}
  finally{image.close()}
}
