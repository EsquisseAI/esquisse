import {isCreationModel,museModel,museReferenceLimit,type CreationModelId} from '../../lib/studio-image-models'
import {compatibleSettings, type ImageSettings} from '../../lib/image-settings'
import {formatSize} from '../../lib/image-formats'
import {elementKinds,fileFormats,type FileFormat,type Format,type ReferenceInfo} from '../../lib/types'

export const musePath='/image?model='+museModel.id
const key='esquisse.muse.draft.v1'
type Draft={prompt:string;format:Format;settings:ImageSettings;references:ReferenceInfo[]}

// Separate from the one-shot handoff for sign-in and checkout. Image bytes stay in IndexedDB.
type EditorDraft = Draft & {model:CreationModelId;fileFormat:FileFormat;useTrial:boolean}
const editorKey = (userId:string|null) => 'esquisse.image.editor.v1.'+(userId ? 'user.'+userId : 'guest')

export function saveEditorDraft(userId:string|null,draft:EditorDraft){
  try {
    sessionStorage.setItem(editorKey(userId),JSON.stringify(draft))
    return true
  } catch {return false}
}

export function readEditorDraft(userId:string|null):EditorDraft|undefined{
  try {
    const raw=sessionStorage.getItem(editorKey(userId))
    if(!raw)return
    const d:EditorDraft=JSON.parse(raw)
    if(!isCreationModel(d.model)||!fileFormats.includes(d.fileFormat)||!formatSize(d.model,d.format)
      ||typeof d.prompt!=='string'||d.prompt.length>2000||typeof d.useTrial!=='boolean'
      ||!Array.isArray(d.references)||d.references.length>museReferenceLimit
      ||!d.references.every(r=>typeof r.id==='string'&&typeof r.name==='string'&&typeof r.digest==='string'
        &&(r.kind==='Image'||elementKinds.includes(r.kind))))return
    return {...d,settings:compatibleSettings(d.model,d.fileFormat,d.settings)}
  } catch {return}
}

// Only this tab can resume a draft. Never persist image bytes, prices or an accepted quote.
export function saveMuseDraft(draft:Draft,owner:{userId:string}|{email:string}){
  try{
    sessionStorage.setItem(key,JSON.stringify({...draft,...owner,expires:Date.now()+3600000}))
    return true
  }catch{return false}
}

export function readMuseDraft(userId:string,email?:string):Draft|undefined{
  try{
    const raw=sessionStorage.getItem(key)
    if(!raw)return
    const draft=JSON.parse(raw)
    if(!(draft.expires>Date.now())){sessionStorage.removeItem(key);return}
    if(draft.userId ? draft.userId!==userId : !email || draft.email!==email.toLowerCase())return
    if(typeof draft.prompt!=='string'||!formatSize(museModel.id,draft.format)||!Array.isArray(draft.references))return
    return {prompt:draft.prompt,format:draft.format,references:draft.references,
      settings:compatibleSettings(museModel.id,'png',draft.settings)}
  }catch{return}
}

export function clearMuseDraft(){
  try{sessionStorage.removeItem(key)}catch{}
}
