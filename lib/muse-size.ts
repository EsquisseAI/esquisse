// Meta checks the padded area, but accepts and returns the original pixel dimensions.
// https://dev.meta.ai/docs/muse-image
export function museSize(value:unknown){
  if(typeof value!=='string'||!/^([1-9]\d{0,3})x([1-9]\d{0,3})$/.test(value))return
  const [width,height]=value.split('x').map(Number)
  const longest=Math.max(width,height)
  if(longest>4*Math.min(width,height))return
  const area=Math.ceil(width/16)*Math.ceil(height/16)*256
  if(area<262144||area>4608000)return
  // ToAPIs prices exact sizes on the unpadded longest edge.
  return {width,height,resolution:longest<=1536?'1K' as const:'2K' as const}
}
