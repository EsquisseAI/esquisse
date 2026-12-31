import { managedPrice } from '../../../lib/usage-pricing'
import { mediaNames, models } from '../../../lib/catalog'
import { imageFeatures, imageToolUrl } from '../../../lib/image-tools'
import { catalogModels, playgroundUrl } from '../../../lib/language-models'
import { videoModels } from '../../video/video-models'

export const categories = ['Image', 'Video', 'Workflow', 'Audio', 'Models'] as const
export type Category = typeof categories[number]
export type Entry = {id:string; name:string; category:Category; provider:string; description:string; art:string; href:string; rate:string; supplierCents?:number; unit?:string}

const artwork = ['portrait', 'wave', 'chrome', 'concrete', 'iris', 'coupe']
const studyArt = (name:string) => '/studies/' + name + '.webp'
const seriesArt = {Horizon:'wave', Atlas:'chrome', Nova:'coupe',Wan:'portrait'}
export const providerMarks: Record<string,string> = {
  ...Object.fromEntries(catalogModels.map(model=>[model.provider,'/model-creators/'+model.icon])),
  ByteDance:'/model-creators/bytedance.svg',
  'Black Forest Labs':'/model-creators/flux.svg', Google:'/model-creators/google.svg', Esquisse:'/esquisse-logo.png',
  'Google Cloud':'/competitors/cloud.google.com.png', 'GetVibe White':'/competitors/getvibeapi.com.png',
  Rendergrid:'/competitors/rendergrid.io.png', fal:'/competitors/fal.ai.png',
}

export const entries: Entry[] = [
  ...models.map((model,i) => ({
    ...model, category:mediaNames[model.medium], description:model.description,
    art:model.art,
    supplierCents:undefined,
    rate:model.price.includes('$') ? 'Supplier · ' + model.price + ' / ' + model.unit : model.price,
  })),
  ...videoModels.map(model => ({
    id:model.name, name:model.name, category:'Video' as const, provider:'Esquisse',
    description:(model.series==='Wan'?'Studio · ':'Local demo · ') + model.seconds.join('–') + ' seconds · ' + model.qualities.join(' / '),
    art:studyArt(seriesArt[model.series]), href:'/video?model=' + encodeURIComponent(model.name), rate:model.series==='Wan'?'See Studio price':'Local draft',
  })),
  ...imageFeatures.map((tool,i) => ({
    id:tool.id, name:tool.name, category:'Workflow' as const, provider:'Esquisse',
    description:tool.hint, art:studyArt(artwork[i % artwork.length]), href:imageToolUrl(tool.id), rate:'Local editor',
  })),
  ...catalogModels.map(model=>({
    id:model.id, name:model.name, category:'Models' as const, provider:model.provider,
    description:model.effort ? 'LLM · '+model.effort+' effort' : 'LLM',
    art:'/model-creators/'+model.icon, href:playgroundUrl(model.id), rate:'Catalog',
  })),
]
