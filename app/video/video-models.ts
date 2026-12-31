import {wanRatios} from '../../lib/happywan'
type Series = 'Horizon' | 'Atlas' | 'Nova' | 'Wan'

export type VideoModel = {
  name: string
  series: Series
  qualities: readonly string[]
  seconds: readonly [number, number]
  ratios?: readonly string[]
  editing?: boolean
}

// Only the explicit HappyWan selection has a server route.
export const happyWan:VideoModel={name:'HappyWan',series:'Wan',editing:true,qualities:['480p','720p','1080p'],seconds:[2,45],ratios:wanRatios}
export const videoModels: VideoModel[] = [
  {name:'Horizon Demo', series:'Horizon', editing:true, qualities:['480p','720p','1080p'], seconds:[2,45], ratios:['Auto','21:9','16:9','4:3','1:1','3:4','9:16']},
  {name:'Atlas Demo', series:'Atlas', qualities:['480p','720p'], seconds:[4,30]},
  {name:'Nova Demo', series:'Nova', qualities:['720p','1080p'], seconds:[4,30], ratios:['16:9','21:9','4:3','1:1','3:4','9:16']},
  happyWan,
]

export const defaultVideoModel = videoModels[0]
export const videoSeries = Array.from(new Set(videoModels.map(model => model.series)))
export const defaultRatios = ['16:9','1:1','9:16']
