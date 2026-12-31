import {managedFee} from './usage-pricing'

export const wanRates = {'480p':4,'720p':8,'1080p':16} as const // USD cents per second, each way
// ToAPIs Prime in USD micros per second, input and output respectively.
const primeRates = {'480p':[36720,61200],'720p':[75600,126000],'1080p':[151200,252000]} as const
export const wanRatios=['Auto','21:9','16:9','4:3','1:1','3:4','9:16'] as const
export const wanModes=['References','Frames','Edit','Extend'] as const
export function hasMissingVideo(prompt:string,count:number){
  return Array.from(prompt.matchAll(/@video\s*(\d+)\b/gi)).some(([,i])=>Number(i)<1||Number(i)>count)
}
export type WanMode=typeof wanModes[number]
export type WanQuality=keyof typeof wanRates
export type Plan='trial'|'live'|'pilot'
export type WanStatus='submitting'|'processing'|'completed'|'failed'|'review'
export type WanJob={
  id:string; createdAt:string; prompt:string; quality:WanQuality; mode:WanMode; sound:boolean; fast?:boolean
  ratio:string; seconds:number; status:WanStatus; progress:number; maximum:number; charged:number|null
  inputSeconds?:number; referenceCount?:number; requestedSeconds?:number; requestedRatio?:string
  batchId?:string; batchIndex?:number; batchSize?:number
  message:string
}
export type WanFeed={plan:Plan|null; jobs:WanJob[]; balance:number|null}

export function wanPrice(quality:WanQuality,mode:WanMode,seconds:number,input:number,plan:Plan,fast=false){
  const output=mode==='Edit'?input:seconds
  const [incoming,outgoing]=primeRates[quality]
  const supplier=fast&&mode==='Edit'?incoming*input+outgoing*output:wanRates[quality]*(input+output)*10000
  const maximum=supplier+(plan==='live'?Math.round(managedFee(supplier/10000)*10000):0)
  return {supplier,maximum,output}
}
export const dollars=(micros:number)=>'$'+(micros/1e6).toFixed(6).replace(/(\.\d\d\d*?)0+$/,'$1')
