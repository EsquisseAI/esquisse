import {readFile} from 'node:fs/promises'
import {join} from 'node:path'

// Serve the pinned MediaPipe runtime on the Studio origin. Images never enter this route.
const files=new Set(['vision_wasm_internal','vision_wasm_nosimd_internal'].flatMap(name=>[name+'.js',name+'.wasm']))
export async function GET(_:Request,context:{params:Promise<{file:string}>}){
  const {file}=await context.params
  if(!files.has(file))return new Response(null,{status:404})
  const bytes=await readFile(join(process.cwd(),'node_modules','@mediapipe','tasks-vision','wasm',file))
  return new Response(bytes,{headers:{
    'Content-Type':file.endsWith('.wasm')?'application/wasm':'text/javascript',
    'Cache-Control':'public, max-age=86400',
  }})
}
