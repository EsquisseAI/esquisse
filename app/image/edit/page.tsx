import { redirect } from 'next/navigation'
import { imageTools } from '../../../lib/image-tools'
import { Layers } from './layers'
import '../creation.css'
import './edit.css'
import './panels.css'
import './drawing.css'

export const metadata={title:'Edit Image · Esquisse Layers'}

export default async function EditPage({searchParams}: {searchParams: Promise<{tool?: string,project?:string}>}) {
  const {tool,project} = await searchParams
  if(tool==='face-swap'&&!project)redirect('/image/face-swap')
  const selected = tool==='enhance'||tool==='grade'||tool==='cut'||tool==='angles'||tool==='layers'
    ? tool : imageTools.find(entry => entry.id === tool)?.id
  return <Layers key={tool} initialTool={selected}/>
}
