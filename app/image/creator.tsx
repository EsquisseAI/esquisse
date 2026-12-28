'use client'
import { useCopy } from '../i18n'
import { Money, useDisplay } from '../display-currency'
import { GenerationPreview, useRoutePrice, useStudioProvider } from '../studio-provider'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { authClient } from '../../lib/auth-client'
import { AuthDialog } from '../auth-dialog'
import { displayReceipt, fileFormats, money, type AttemptStatus, type FileFormat, type Format, type Outcome, type Quote, type Receipt, type ReferenceInfo } from '../../lib/types'
import { defaultImageModel, museModel, museCost, viaToAPIs, museSupplier, creationModels, creationModelId, isCreationModel, type CreationModelId } from '../../lib/studio-image-models'
import { formatSize, type ImageModelId } from '../../lib/image-formats'
import { FormatPicker, SettingPicker } from './format-picker'
import { compatibleSettings, defaults, effortLevels, imageCapabilities, type ImageSettings } from '../../lib/image-settings'
import { Navigation } from '../navigation'
import { examples, GalleryCard, ImageDetails, renderItem, type GalleryItem } from '../gallery'
import './creation.css'
import { importRender, ReferencePicker } from './reference-picker'
import { RenderActions } from './render-actions'
import { RenderViewer } from './render-viewer'
import type {EditRequest} from './render-edit'
import { ModelPicker } from './model-picker'
import { filterChips, filterGallery, GalleryFilterMenu, type GalleryFilters } from './gallery-filters'
import { matchesPeriod } from './gallery-date-filter'
import { defaultView, GalleryViewMenu, groupGallery, readGalleryView, type GalleryView } from './gallery-view'
import { loadLibrary, saveImages, type LibraryImage } from './reference-library'
import { historyPrefix, readGuestRenders } from './render-history'
import {clearMuseDraft,musePath,readMuseDraft,saveMuseDraft,readEditorDraft,saveEditorDraft} from './muse-draft'
import {missingImage,reindexMentions} from '../../lib/image-mentions'
import {ImagePrompt} from './image-prompt'
import {museReferenceLimit,referencePayloadLimit} from '../../lib/studio-image-models'
import {maxReferences} from '../../lib/types'

type StudioQuote = Quote & { trialRemaining?:number; availableMicros?:number; missingKey?: boolean; unavailable?: string; publicDemo?: boolean; museSetup?:{needsKey:boolean;needsPilot:boolean} }
type Saved = { quoteId: string; prompt: string; format: Format; fileFormat?: FileFormat; model?: ImageModelId; references?: ReferenceInfo[]; settings?: ImageSettings }
const qualityDetail = { Auto:'Choose detail for this resolution', Low:'Soft detail', Medium:'Balanced detail',
  High:'Natural detail', 'Very high':'Sharper edges', Max:'Strongest detail and finest encoding' }
async function post<T>(action: string, data: unknown): Promise<T> {
  const url = action === 'generate' ? '/v1/images/generations' : '/api/studio/' + action
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Esquisse-Client':'studio' }, body: JSON.stringify(data) })
  const body = await res.json()
  if (!res.ok) {
    if (/api.key|server key|BFL key/i.test(body.error ?? '')) throw new Error('This model connection is unavailable.')
    throw new Error(body.error || 'Connection interrupted.')
  }
  return body
}
const editQuote=(data:unknown)=>post<StudioQuote>('quote',data)
function attemptMessage(attempt: AttemptStatus) {
  if (attempt.state === 'pending') return 'Generating your image…'
  if (attempt.state === 'review') return 'Delivery is unconfirmed. Check this attempt before generating again.'
  const status = attempt.message.match(/HTTP (\d{3})/)?.[1]
  if (attempt.message.startsWith('Meta ')) {
    if (status==='401' || status==='403') return 'Meta denied access. Check the API key and model permissions.'
    if (status==='402') return 'Check billing on the Meta account before trying again.'
    if (status==='429') return 'Meta has reached its request limit. Wait before trying again.'
    if (attempt.message.includes('moderated')) return 'Meta moderated this request. Revise the prompt or references.'
  }
  if (status === '402' || /insufficient.*balance/i.test(attempt.message)) return 'Generation is unavailable because the model connection has insufficient credit.'
  if (/moderated/i.test(attempt.message)) return 'The image request was moderated.'
  return status ? 'The image request was rejected (HTTP ' + status + ').' : 'The model could not deliver an image.'
}
const inspiration = ['portrait', 'concrete', 'iris', 'coupe'].map(id => examples.find(item => item.id === id)!)
function recentFirst(a: Receipt, b: Receipt) { return b.createdAt.localeCompare(a.createdAt) }

export default function Studio() {
  const ui=useCopy()
  const {data, isPending, error} = authClient.useSession()
  const userId = data?.user.id ?? null
  // Better Auth also marks guest session refreshes as pending during sign-up.
  // Unmounting here would discard the prompt and the verification message.
  const [sessionReady,setSessionReady]=useState(false)
  useEffect(()=>{if(!isPending)setSessionReady(true)},[isPending])
  // Keep the bar mounted while the session resolves, including any open menus.
  return <>
    <Navigation />
    {isPending && !sessionReady ? <main aria-busy="true" aria-label={ui("Image Studio")} /> :
      error && error.status !== 503 ? <main><p role="alert">{ui("Could not load your session. Refresh to try again.")}</p></main> :
      <Workspace key={userId ?? 'guest'} userId={userId} email={data?.user.email} author={data?.user} />}
  </>
}

function Workspace({userId,email,author}: {userId:string | null;email?:string;author?:{name:string;image?:string|null}}) {
  const ui=useCopy()
  const storageKey = userId ? 'esquisse.account.attempt.' + userId : 'esquisse.attempt.v1'
  const [prompt, setPrompt] = useState('')
  const [images, setImages] = useState<LibraryImage[]>([])
  const [references, setReferences] = useState<ReferenceInfo[]>([])
  const [preparing, setPreparing] = useState(false)
  async function refreshLibrary() { setImages(await loadLibrary(userId)) }
  useEffect(() => {
    let active=true
    const hash=new URLSearchParams(location.hash.slice(1))
    const fromCanvas=hash.has('board')
    const recreate=hash.get('recreate')
    if(fromCanvas||recreate)setPreparing(true)
    async function prepare(){
      const library=await loadLibrary(userId)
      if(!active)return
      setImages(library)
      if(!fromCanvas&&!recreate)return
      if((userId?sessionStorage:localStorage).getItem(storageKey)){
        if(recreate)setError('Finish your pending image request before recreating a shot.')
        return
      }
      const {importImage,saveImages}=await import('./reference-library')
      const draft=recreate?await (await import('../community/recreate')).shotDraft(recreate,userId,false):null
      if(!active)return
      if(draft){
        const receipt=draft.shot.asset?.receipt
        setPrompt(draft.prompt)
        chooseModel(creationModelId(receipt?.quote.modelId))
        if(receipt){
          const q=receipt.quote
          setFormat(q.format);setFileFormat(q.fileFormat??'png');setSettings(q.settings??defaults)
          setReferences(q.references??[])
          if(q.references?.some(ref=>!library.some(i=>i.id===ref.id&&i.digest===ref.digest)))
            setError('Some original references are unavailable. Remove or replace them before generating.')
          return
        }
      }
      const files=draft?[draft.file]:await (await import('../canvas/draft')).canvasFiles(userId,'image')
      const refs=await Promise.all(files.map(file=>importImage(file,file.name)))
      if(!active||!refs.length)return
      const unique=refs.filter((ref,i)=>refs.findIndex(r=>r.digest===ref.digest)===i)
      const selected=unique.map(ref=>library.find(i=>i.digest===ref.digest&&i.kind==='Image')??ref)
      await saveImages(selected,userId)
      if(!active)return
      setImages([...selected.filter(i=>!library.includes(i)),...library])
      setReferences(selected.map(({id,name,kind,digest})=>({id,name,kind,digest})))
    }
    void prepare().catch(()=>{if(active)setError(recreate?'Could not load this shot. Check your profile and try again.':'The image reference library is unavailable.')})
      .finally(()=>{if(active&&(fromCanvas||recreate))setPreparing(false)})
    return ()=>{active=false}
  }, [])
  const attachments = references.map(ref => images.find(i => i.id === ref.id && i.digest === ref.digest))
  const [preferredFormat, setFormat] = useState<Format>('1:1')
  const [preferredFile, setFileFormat] = useState<FileFormat>('png')
  const [model, setModel] = useState<CreationModelId>(museModel.id)
  const muse = model===museModel.id
  const missing = muse ? missingImage(prompt,references.length) : undefined
  const limit = muse ? museReferenceLimit : maxReferences
  const sizes = attachments.map(item=>item ? item.data.length-item.data.indexOf(',')-1 : 0)
  const refsError = references.length>limit ? ui('Too many references for this model.','Trop de références pour ce modèle.')+' ('+references.length+'/'+limit+')'
    : sizes.some(n=>n>2_000_000) || sizes.reduce((n,size)=>n+size,0)>referencePayloadLimit
      ? ui('Reference images are too large. Remove or resize photos.','Références trop lourdes. Retire ou réduis des photos.') : ''
  const [unsaved,setUnsaved] = useState(false)
  function changeReferences(next:ReferenceInfo[]) {
    if(next.length < references.length) setPrompt(text => reindexMentions(text,references,next))
    setReferences(next)
  }
  const caps = imageCapabilities[model]
  const [preferredSettings, setSettings] = useState<ImageSettings>(defaults)
  const fileFormat = muse ? 'png' : preferredFile
  const settings = compatibleSettings(model, fileFormat, preferredSettings)
  const {quality, resolution, background, count, effort,exactSize} = settings
  const sizeLabel=exactSize?.replace('x',' × ')
  function changeSetting<K extends keyof ImageSettings>(key: K, value: ImageSettings[K]) {
    setSettings({...settings, [key]:value})
  }
  const format = exactSize ? 'Auto' : formatSize(model, preferredFormat) ? preferredFormat : '1:1'
  const [quote, setQuote] = useState<StudioQuote>()
  const [useTrial,setUseTrial]=useState(true)
  const quotedRefs = quote?.references ?? []
  const sameRefs = quotedRefs.length === references.length && references.every((ref,i) => ref.id === quotedRefs[i].id && ref.digest === quotedRefs[i].digest)
  const sameSettings = quote?.settings?.quality === quality && quote.settings.resolution === resolution &&
    quote.settings.background === background && quote.settings.count === count && quote.settings.effort === effort && quote.settings.exactSize === exactSize
  const price = quote?.format === format && quote.fileFormat === fileFormat && quote.modelId === model && sameRefs && sameSettings ? quote : undefined
  const modelName=creationModels.find(entry=>entry.id===model)!.name
  const fx=useDisplay()
  const museCents=price?.totalCents ?? museCost(resolution,count)
  const museLabel=!price?'…':price.trialCredits?fx.text(0):fx.text(museCents/100,money(museCents,'USD'))
  const short=price?.wallet && (price.availableMicros??0)<Math.round(museCents*10000)
  const trialShort=!!price?.trialCredits && price.trialCredits>(price.trialRemaining??0)
  const trialImages=price?.trialCredits?Math.floor((price.trialRemaining??0)*count/price.trialCredits):0
  function topUp(){
    if(userId && saveMuseDraft({prompt,format,settings,references},{userId}))location.assign('/top-up')
    else window.open('/top-up','_blank','noopener')
  }
  useEffect(()=>{
    if(!price?.wallet)return
    const refresh=()=>setReload(n=>n+1)
    window.addEventListener('focus',refresh)
    return ()=>window.removeEventListener('focus',refresh)
  },[price?.wallet])
  const expires=price?Date.parse(price.expiresAt):0
  const provider=useStudioProvider('image',count,{prompt,size:resolution,ratio:format,model:modelName,pinned:true,
    // Preserve the exact Studio quote for a pinned variant, including its aspect ratio.
    studioQuote:price && price.totalCents!==null && price.currency==='USD' && !price.estimated ? {
      provider:'Esquisse',supplier:price.supplier,model:modelName,id:price.id,kind:'image',balance:null,
      checked:Date.now(),expires,price:price.totalCents/(100*count),quality:parseFloat(resolution)*1024,
      unit:'1 image · '+resolution+' · '+(sizeLabel??format)
    }:undefined
  })
  // Single external accounts keep the compact provider control.
  const showPreview = provider.multiple || (provider.preview && (!provider.route?.provider || provider.route.provider==='Esquisse'))
  const [history, setHistory] = useState<Receipt[]>([])
  const [filters, setFilters] = useState<GalleryFilters>({})
  const [downloads, setDownloads] = useState<Set<string>>(new Set())
  const downloadPrefix = 'esquisse.download.' + (userId ?? 'guest') + '.'
  useEffect(() => {
    function sync() {
      try { setDownloads(new Set(Object.keys(localStorage).filter(key => key.startsWith(downloadPrefix)).map(key => key.slice(downloadPrefix.length)))) }
      catch { /* Downloads can still be tracked for this session. */ }
    }
    function onStorage(e: StorageEvent) { if (!e.key || e.key.startsWith(downloadPrefix)) sync() }
    sync()
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [downloadPrefix])
  function recordDownload(id: string) {
    setDownloads(current => new Set(current).add(id))
    try { localStorage.setItem(downloadPrefix + id, '1') } catch { /* Keep the in-memory mark. */ }
  }
  const viewKey = 'esquisse.gallery-view.' + (userId ?? 'guest')
  const [view,setView] = useState(defaultView)
  useEffect(() => {
    const saved=readGalleryView(viewKey)
    setView({...saved,split:saved.split || !('dateGrouping' in saved)})
  }, [viewKey])
  function changeView(next:GalleryView) {
    setView(next)
    try { localStorage.setItem(viewKey,JSON.stringify({...next,dateGrouping:true})) } catch { /* Keep this session's settings. */ }
  }
  const [detail, setDetail] = useState<GalleryItem>()
  const [panel, setPanel] = useState<'filter' | 'view' | null>(null)
  const toolbar = useRef<HTMLDivElement>(null)
  const [reload, setReload] = useState(0)
  const [busy, setBusy] = useState(false)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  const [tracked, setTracked] = useState('')
  const [retryId, setRetryId] = useState('')
  const [progress, setProgress] = useState('')
  const lock = useRef(false)
  const setup = useRef<HTMLDialogElement>(null)
  const resumedDraft = useRef(false)
  const [signIn,setSignIn] = useState(false)
  const input = useRef<HTMLTextAreaElement>(null)
  const dock = useRef<HTMLFormElement>(null)
  const gallery = useRef<HTMLDivElement>(null)

  // Keep the last gallery row reachable as the fixed composer grows.
  useLayoutEffect(() => {
    const form = dock.current, body = gallery.current
    if (!form || !body) return
    const observer = new ResizeObserver(() => {
      const height = form.offsetHeight + 'px'
      body.style.setProperty('--dock-height', height)
      form.style.setProperty('--dock-height', height)
    })
    observer.observe(form)
    return () => observer.disconnect()
  }, [])

  // Older engines lack field-sizing. Re-measure on edits and width changes.
  useLayoutEffect(() => {
    const field = input.current
    if (!field || CSS.supports('field-sizing', 'content')) return
    let width = 0
    const resize = () => {
      width = field.offsetWidth
      const top = field.scrollTop
      field.style.height = 'auto'
      field.style.height = field.scrollHeight + 'px'
      field.scrollTop = top
    }
    resize()
    const observer = new ResizeObserver(() => { if (field.offsetWidth !== width) resize() })
    observer.observe(field)
    return () => observer.disconnect()
  }, [prompt])

  useEffect(() => {
    if (!panel) return
    function outside(e: PointerEvent) {
      if (!toolbar.current?.contains(e.target as Node)) setPanel(null)
    }
    function escape(e: KeyboardEvent) {
      if (e.key !== 'Escape') return
      toolbar.current?.querySelector<HTMLButtonElement>('[aria-expanded="true"]')?.focus()
      setPanel(null)
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [panel])

  function remember(result: Receipt) {
    const batch = [result, ...(result.variations ?? [])]
    if(result.quote.supplier==='ToAPIs' && batch.length<(result.quote.settings?.count??1))
      setProgress('Some images are missing. Check ToAPIs before trying again.')
    const ids = new Set(batch.map(item => item.id))
    setHistory(items => [...batch, ...items.filter(r => !ids.has(r.id))].sort(recentFirst))
    if (userId) {
      try {
        if (localStorage.getItem('esquisse.account.'+userId+'.auto-publish')==='true') {
          const key='esquisse.portfolio.'+userId
          const portfolio=JSON.parse(localStorage.getItem(key) ?? '{}')
          portfolio.shots=Array.from(new Set([...(portfolio.shots ?? []), ...ids]))
          localStorage.setItem(key,JSON.stringify(portfolio))
        }
      } catch { setError('Your render was saved, but could not be added to your profile.') }
      return
    }
    try { for (const item of batch) localStorage.setItem(historyPrefix + item.id, JSON.stringify(item)) }
    catch { setError('Browser storage is full. Download the image to keep this render.') }
  }
  useEffect(() => {
    if (userId) {
      const controller = new AbortController()
      fetch('/api/studio/gallery', {cache:'no-store', signal:controller.signal}).then(async res => {
        if (!res.ok) throw Error()
        const saved: Receipt[] = await res.json()
        if (!controller.signal.aborted) setHistory(current => {
          const items = new Map([...saved, ...current].map(r => [r.id, r]))
          return Array.from(items.values()).sort(recentFirst)
        })
      }).catch(() => { if (!controller.signal.aborted) setError(ui("Your saved images could not be loaded. Refresh to try again.")) })
      return () => controller.abort()
    }
    function sync() {
      setHistory(readGuestRenders().sort(recentFirst))
    }
    function onStorage(e: StorageEvent) { if (!e.key || e.key.startsWith(historyPrefix)) sync() }
    try { sync() } catch { setError(ui("Local history is unavailable.")) }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const requested = params.get('model')
    const draft = userId && (requested===museModel.id || !requested && !location.search) && !location.hash
      ? readMuseDraft(userId,email) : undefined
    if(draft){
      resumedDraft.current=true
      provider.models.pick()
      setModel(museModel.id); setPrompt(draft.prompt); setFormat(draft.format)
      setSettings(draft.settings); setReferences(draft.references)
      setReady(true)
      return
    }
    try {
      const raw = (userId ? sessionStorage : localStorage).getItem(storageKey)
      if (raw) {
        const saved: Saved = JSON.parse(raw)
        if (saved.model)provider.models.pick()
        setModel(creationModelId(saved.model)); setFormat(saved.format); setPrompt(saved.prompt); setTracked(saved.quoteId)
        setFileFormat(saved.fileFormat ?? 'png')
        setSettings(saved.settings ?? defaults)
        setReferences(saved.references ?? [])
      }
    } catch { setError(ui("Local storage is unavailable.")) }
    const hash = new URLSearchParams(location.hash.slice(1))
    const battlePrompt = hash.get('prompt')
    const editor = readEditorDraft(userId)
    // Keep tracking an older submitted request independently from the editable draft.
    if(editor && !battlePrompt && !hash.has('board') && !hash.has('recreate')){
      setPrompt(editor.prompt); setReferences(editor.references); setUseTrial(editor.useTrial)
      setModel(editor.model); setFormat(editor.format); setFileFormat(editor.fileFormat); setSettings(editor.settings)
    }
    if (battlePrompt) setPrompt(battlePrompt)
    if (params.get('view') === 'mine') setFilters({source:'mine'})
    if (requested) setModel(creationModelId(requested))
    setReady(true)
  }, [])
  useEffect(()=>{
    if(ready && resumedDraft.current){
      clearMuseDraft()
      resumedDraft.current=false
    }
  },[ready])
  // Persist synchronously after a committed edit, even if the next action is Reload.
  useLayoutEffect(()=>{
    if(!ready)return
    setUnsaved(!saveEditorDraft(userId,{prompt,references,model,format,fileFormat,settings,useTrial}))
  },[ready,userId,prompt,references,model,format,fileFormat,quality,resolution,background,count,effort,exactSize,useTrial])
  useEffect(() => {
    if (!tracked) return
    let active = true
    let timer: ReturnType<typeof setTimeout>
    let polls = 0
    async function check() {
      try {
        const result = await post<Outcome>('status', { quoteId: tracked })
        if (!active) return
        if ('state' in result) {
          setProgress(attemptMessage(result))
          if (result.state === 'pending' && ++polls < 90) {
            timer = setTimeout(check, 1600)
            return
          }
          if (result.state === 'pending') setRetryId(tracked)
        } else {
          setProgress(''); remember(result); setRetryId('')
        }
      } catch (err) {
        if (!active) return
        setProgress(''); setError(err instanceof Error ? err.message : 'Status check interrupted.')
        setRetryId(tracked)
      }
      setTracked('')
    }
    void check()
    return () => { active = false; clearTimeout(timer) }
  }, [tracked])
  useEffect(() => {
    if (!ready || refsError) return
    let active = true
    setQuote(undefined)
    post<StudioQuote>('quote', { userId, format, model, fileFormat, references, settings,trial:muse&&useTrial }).then(q => { if (active) setQuote(q) })
      .catch(() => { if (active) setError(ui("The price is unavailable. Try again to refresh it.")) })
    return () => { active = false }
  }, [format, model, fileFormat, references, reload, ready, quality, resolution, background, count, effort,exactSize,useTrial,refsError])

  async function run() {
    if(provider.preview || trialShort || short || missing || refsError)return
    if (lock.current || tracked || preparing || attachments.includes(undefined) || !price || price.missingKey || !prompt.trim()) return
    if (muse) {
      if(price.supplier!==museSupplier) { setQuote(undefined); setReload(n=>n+1); return }
      const question = price.wallet && price.wallet!=='live' ? ui('Simulate Muse using the test balance? No prompt or image will be sent.','Simuler Muse avec le solde de test ? Aucun envoi au fournisseur.')
        : !viaToAPIs ? ui('Send the prompt and attached references to Meta?')
        : references.length ? ui('Send to ToAPIs? Anyone with the upload links can view your references.')
        : ui('Send the prompt to ToAPIs?')
      const cost=price.trialCredits ? museLabel+' · '+ui('Included in the free trial. No card charge.','Inclus dans ton essai gratuit. Aucun débit bancaire.') :
        count+' × '+money(price.totalCents!/count,'USD')+' = '+money(price.totalCents!,'USD')
      if(!window.confirm(question+'\n'+museModel.name+' · '+(sizeLabel?sizeLabel+' px · ':'')+(price.trialCredits?count+' × '+resolution+' · ':'')+cost)) return
    }
    const saved: Saved = { quoteId: price.id, prompt: prompt.trim(), format, fileFormat, model, references, settings:price.settings }
    await submitImage(saved,price,attachments.map(item=>item!.data.split(',')[1]))
  }
  function applyEdit({quote:q,prompt:text,image}:EditRequest) {
    if(lock.current || tracked || preparing || !ready || provider.preview || !isCreationModel(q.modelId) ||
      !detail?.receipt || q.settings?.count!==1 || q.references?.length!==1 || q.references[0].digest!==image.digest ||
      q.references[0].id!==detail.id || Date.parse(q.expiresAt)<=Date.now())return false
    const saved:Saved={quoteId:q.id,prompt:text,format:q.format,fileFormat:q.fileFormat,model:q.modelId,references:q.references,settings:q.settings}
    setDetail(undefined)
    void submitImage(saved,q,[image.data.split(',')[1]],image)
    return true
  }
  async function submitImage(saved:Saved,price:Quote,images:string[],source?:LibraryImage){
    lock.current = true
    setBusy(true)
    setFilters({})
    window.scrollTo({ top: 0 })
    setError('')
    setProgress(''); setRetryId('')
    try {
      if(source){
        await saveImages([source],userId)
        setImages(prev=>[source,...prev.filter(item=>item.id!==source.id)])
      }
      const storage = userId ? sessionStorage : localStorage
      storage.setItem(storageKey, JSON.stringify(saved))
      const result = await post<Outcome>('generate', {...saved, ...(price.trialCredits?{confirmTrial:true}:{}), images})
      if ('state' in result) {
        setProgress(attemptMessage(result))
        if (result.state === 'pending') setTracked(result.id)
      } else { remember(result) }
      setQuote(undefined)
      setReload(value => value + 1)
    } catch (err) { setError(err instanceof Error ? err.message : 'Generation interrupted.'); setRetryId(saved.quoteId) }
    finally { lock.current = false; setBusy(false);if(price.wallet)window.dispatchEvent(new Event('studio-funds')) }
  }
  const running = busy || Boolean(tracked)
  const routePrice=useRoutePrice()
  function chooseModel(next: CreationModelId) {
    provider.models.pick()
    applyModel(next)
  }
  function applyModel(next: CreationModelId) {
    setSettings(compatibleSettings(next, fileFormat, settings))
    setFormat(formatSize(next, format) ? format : '1:1')
    setModel(next); setError(''); setProgress('')
  }
  const [selection,setSelection]=useState<string[]>([])
  const library=new Map(images.map(image=>[image.id,image]))
  const locked=running || preparing || !ready
  function reuseItem(item:GalleryItem) {
    const r=item.receipt
    if(r){
      chooseModel(creationModelId(r.quote.modelId));setFormat(r.quote.format);setFileFormat(r.quote.fileFormat??'png')
      setReferences(r.quote.references??[]);setSettings(r.quote.settings??defaults)
    }
    setPrompt(item.prompt);setDetail(undefined);requestAnimationFrame(()=>input.current?.focus())
  }
  async function useRenders(rows:Receipt[],action:'favorite'|'reference'){
    if(locked)return
    const add=action==='reference'?rows.filter(r=>!references.some(ref=>ref.id===r.id)):rows
    if(action==='reference' && references.length+add.length>limit){
      setError(ui('Reference limit','Limite de références')+' · '+limit);return
    }
    setPreparing(true)
    try {
      const saved:LibraryImage[]=[]
      for(const row of add){
        const image=library.get(row.id)??await importRender(row)
        saved.push(action==='favorite'?{...image,favorite:!image.favorite}:image)
      }
      if(saved.length){
        await saveImages(saved,userId)
        await refreshLibrary()
      }
      if(action==='reference'){
        setReferences(prev=>[...prev,...saved.map(({id,name,kind,digest})=>({id,name,kind,digest}))])
        setSelection([]);setDetail(undefined)
      }
    }catch{setError(ui('Could not save this image. Please try again.','Impossible d’enregistrer cette image. Réessaie.'))}
    finally{setPreparing(false)}
  }
  const chips = filterChips(filters,ui('Archived models')).filter(chip => chip.label)
  const cards = filterGallery(filters.source === 'examples' ? examples : history.map(renderItem),
    filters, new Set(images.filter(image => image.favorite).map(image => image.id)), downloads)
  const visibleRenders=new Map(cards.map(item=>[item.id,item.receipt]))
  const selected=selection.map(id=>visibleRenders.get(id)).filter((row):row is Receipt=>!!row)
  useEffect(()=>{setSelection([])},[filters])
  const filteredEmpty = chips.length > 0 && (history.length > 0 || filters.source === 'examples')
  const showQueue = running && (!filters.source || filters.source === 'mine') &&
    (!filters.models?.length || filters.models.includes(model)) && matchesPeriod(filters.period,new Date().toISOString(),new Date()) && !filters.favorites && !filters.downloaded
  return <>
    <main className="image-workspace" aria-label={ui("Image Studio")}>
      <div className="creation-body" ref={gallery}>
      <div className="creation-toolbar" ref={toolbar} onBlur={e => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setPanel(null)
      }}>
        <div className="gallery-filter-chips">{selected.length?<div className="render-selection">
          <button disabled={locked} onClick={()=>void useRenders(selected,'reference')}>{ui('Use as references','Utiliser comme références')} · {selected.length}</button>
          <button aria-label={ui('Clear selection')} onClick={()=>setSelection([])}>×</button>
        </div>:chips.map(({key,label}) =>
          <button key={key} className="active-filter" aria-label={'Remove filter: ' + label} onClick={() => setFilters({...filters,[key]:undefined})}>
            {label}<span aria-hidden="true">×</span>
          </button>)}</div>
        <div className="gallery-controls">
          <button aria-expanded={panel === 'filter'} aria-controls="creation-filters" onClick={() => setPanel(panel === 'filter' ? null : 'filter')}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h8m4 0h6M3 17h4m4 0h10"/><circle cx="13" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></svg>{ui("Filter")}</button>
          <button aria-expanded={panel === 'view'} aria-controls="creation-view" onClick={() => setPanel(panel === 'view' ? null : 'view')}>
            <i className="grid-icon" aria-hidden="true" /> {ui("View")}</button>
          {panel === 'filter' && <GalleryFilterMenu hasArchived={history.some(r=>!isCreationModel(r.quote.modelId))} filters={filters} change={(next,keepOpen) => {
            setFilters(next)
            if (keepOpen) return
            setPanel(null)
            toolbar.current?.querySelector<HTMLButtonElement>('[aria-controls="creation-filters"]')?.focus()
          }} />}
          {panel === 'view' && <GalleryViewMenu view={view} change={changeView} />}
        </div>
      </div>
      <section className="result-gallery" aria-label={ui("Image gallery")} data-size={view.size}>
        {Array.from(groupGallery(cards,view.split,showQueue), ([key,group]) => <div key={key}>
          {group.title && <h2 className="render-day">
            {group.items[0]?.receipt && <input type="checkbox" aria-label={ui('Select all','Tout sélectionner')+' · '+group.title}
              checked={group.items.every(item=>selection.includes(item.id))}
              ref={el=>{if(el)el.indeterminate=group.items.some(item=>selection.includes(item.id))&&!el.checked}}
              onChange={event=>{
                const ids=new Set(group.items.map(item=>item.id))
                const check=event.target.checked
                setSelection(old=>check?[...new Set([...old,...ids])]:old.filter(id=>!ids.has(id)))
              }}/>}
            {group.title}
          </h2>}
          <div className={'gallery gallery-' + view.layout}>
            {group.queue && <div className="queue-tile" role="status"><i /><strong>{ui("Generating image")}</strong><span>{creationModels.find(entry => entry.id === model)?.name}</span></div>}
            {group.items.map(item => <GalleryCard key={item.id} item={item} open={() => setDetail(item)}>
              {item.receipt && <RenderActions receipt={item.receipt} locked={locked} liked={!!library.get(item.id)?.favorite}
                attached={references.some(ref=>ref.id===item.id)} selected={selection.includes(item.id)}
                select={()=>setSelection(ids=>ids.includes(item.id)?ids.filter(id=>id!==item.id):[...ids,item.id])}
                save={action=>void useRenders([item.receipt!],action)} download={()=>recordDownload(item.id)}
                details={()=>setDetail(item)} reuse={()=>reuseItem(item)} />}
            </GalleryCard>)}
          </div>
        </div>)}
      </section>
      {!cards.length && !showQueue && filteredEmpty && <div className="creation-empty gallery-no-matches">
        <p role="status">{ui("No images match these filters.")}</p>
        <button onClick={() => setFilters({})}>{ui("Clear filters")}</button>
      </div>}
      {!cards.length && !showQueue && !filteredEmpty && <div className="creation-empty">
        <div className="study-fan" aria-label={ui("Example prompts")}>{inspiration.map(item =>
          <button key={item.id} title={item.title} aria-label={'Explore ' + item.title} onClick={() => setDetail(item)}>
            <img src={item.image} alt="" />
          </button>)}</div>
        <h1>{ui("Know the price")}<br />{ui("before you create.")}</h1>
      </div>}
      </div>
    </main>
    <form ref={dock} className="dock creation-dock" data-muse={muse} aria-label={ui("Create an image")} onSubmit={e => { e.preventDefault(); void run() }}>
      <ImagePrompt input={input} prompt={prompt} setPrompt={setPrompt} muse={muse} disabled={running || !ready}
        preparing={preparing} references={references} attachments={attachments} missing={missing}
        remove={id=>changeReferences(references.filter(ref=>ref.id!==id))}/>
      <div className="dock-tools"><ReferencePicker userId={userId} images={images} selected={references} history={history} disabled={running || !ready}
        select={changeReferences} refresh={refreshLibrary} preparing={setPreparing} limit={limit} />
        <ModelPicker creation value={model} onChange={chooseModel} disabled={running || !ready}
          routing={{...provider.models,pick(mode){
            // Leaving a pinned model must never turn Auto into a paid Muse submission.
            if (mode) applyModel(defaultImageModel.id)
            provider.models.pick(mode)
          }}} />
        {!exactSize && !(muse && !viaToAPIs && format==='Auto') && caps.resolution.length > 1 && <SettingPicker label="Resolution" options={caps.resolution} value={resolution}
          onChange={v => changeSetting('resolution', v)} disabled={running || !ready}
          detail={v => v === '1K' ? 'Default size for this aspect ratio' : v === '2K' ? '2048 px on the long edge' : '3840 px on the long edge'} />}
        <FormatPicker value={format} resolution={resolution} exactSize={exactSize}
          onExactSize={size=>{setFormat('Auto'); changeSetting('exactSize',size)}}
          onChange={next=>{setFormat(next); if(exactSize)changeSetting('exactSize',undefined)}}
          model={model} disabled={running || !ready} />
        {caps.background.length > 1 && <SettingPicker label="Background" options={caps.background.filter(v => v !== 'Transparent' || fileFormat !== 'jpeg')}
          value={background} onChange={v => changeSetting('background', v)} disabled={running || !ready}
          detail={v => v === 'Auto' ? 'Keep the source background' : v === 'Opaque' ? 'Flatten transparency to white' : 'Cutout sample or clear reference canvas'} />}
        {!muse && <SettingPicker label="File format" options={fileFormats} value={fileFormat} onChange={next => {
          setFileFormat(next); setSettings(compatibleSettings(model, next, settings))
        }} display={f => f.toUpperCase()} disabled={running || !ready} />}
        {caps.quality.length > 1 && <SettingPicker label="Quality" options={caps.quality} value={quality}
          onChange={v => changeSetting('quality', v)} disabled={running || !ready} detail={v => qualityDetail[v]} />}
        {effort && <SettingPicker label="Reasoning effort" options={effortLevels} value={effort} onChange={v => changeSetting('effort',v)} disabled={running || !ready} />}
        {caps.maxCount > 1 && <div className="image-count" role="group" aria-label={ui("Number of images")}>
          <button type="button" disabled={running || !ready || count === 1} aria-label={ui("Fewer images")} onClick={() => changeSetting('count', count - 1)}>−</button>
          <span className="image-count-value" aria-live="polite" aria-atomic="true" title={`${count} of ${caps.maxCount} images`}>
            {count}<span>/{caps.maxCount}</span>
          </span>
          <button type="button" disabled={running || !ready || count === caps.maxCount} aria-label={ui("More images")} onClick={() => changeSetting('count', count + 1)}>+</button>
        </div>}
        {provider.picker({busy:running||preparing,price:muse ? museLabel : ui('Free demo')})}
      </div>
      {muse && !provider.preview && short ? <button className="generate" type="button" disabled={running||preparing} onClick={topUp}>
        <span>{ui('Top up','Recharger')}</span><b><Money cents={museCents}/></b>
      </button> : muse && !provider.preview && price?.unavailable ? <button className="generate" type="button" aria-haspopup="dialog" onClick={()=>price.unavailable==='Sign in to use your Studio balance.'?setSignIn(true):setup.current?.showModal()}>
        <span>{price.unavailable==='Sign in to use your Studio balance.'?ui('Sign in'):ui('Set up Muse')}</span><b><Money cents={museCents}/></b>
      </button> : showPreview && provider.route ? <GenerationPreview route={provider.route} priority={provider.priority} count={count}
        busy={running||preparing} blocked={!ready||!prompt.trim()||!!missing||!!refsError||attachments.includes(undefined)} edit={provider.editProviders}/> : <button className="generate"
        title={provider.route ? 'Preview only · '+provider.route.detail : muse ? museSupplier : undefined}
        disabled={provider.preview || !price || price.missingKey || trialShort || preparing || !!missing || !!refsError || attachments.includes(undefined) || running || !prompt.trim()}>
        <span>{running ? ui("Generating…") : count > 1 ? ui('Generate')+' '+count : ui("Generate")}</span>
        {muse && !provider.preview ? <b>{museLabel}</b> : <b title={provider.route?.estimate??(price?.totalCents!=null?money(price.totalCents,price.currency):undefined)}>{provider.route ? (provider.route.estimate ? '≈ '+routePrice(provider.route) : ui("Preview only"))
          : ui("Free demo")}</b>}
      </button>}
      {error && <p className="notice" role="alert">{error} <button type="button" onClick={() => { setError(''); setQuote(undefined); setReload(n => n + 1) }}>{ui("Refresh price")}</button></p>}
      {refsError && <p className="notice" role="alert">{refsError}</p>}
      {unsaved && <p className="notice" role="alert">{ui('Draft not saved. Copy your prompt before reloading.','Brouillon non sauvegardé. Copie ton prompt avant de recharger.')}</p>}
      {progress && <p className="notice" role="status">{ui(progress)}</p>}
      {muse && !provider.preview && price?.trialRemaining!==undefined && <div className="notice muse-trial">
        <span>{price.trialCredits ? ui('Live Muse','Muse réel')+' · '+ui('Free trial','Essai gratuit')+' · '+trialImages+' '+(trialImages===1?ui('image left','image restante'):ui('images left','images restantes'))+' ('+resolution+')' : ui('Simulation')}</span>
        <button type="button" disabled={running} onClick={()=>{setQuote(undefined);setError('');setUseTrial(!useTrial)}}>
          {price.trialCredits ? ui('Use simulation','Passer en simulation') : ui('Use live Muse','Utiliser Muse en réel')}
        </button>
        {trialShort && <span role="status">{ui('Trial limit reached for these settings.','Plafond de l’essai atteint pour ces réglages.')}</span>}
      </div>}
      {muse && !userId && references.length>0 && price?.unavailable==='Sign in to use your Studio balance.' &&
        <p className="notice">{ui('Attach your references again after signing in.','Ajoute à nouveau tes références après connexion.')}</p>}
      {muse && !provider.preview && price?.wallet && <p className="notice">
        <a href="/top-up" target="_blank" rel="noopener">{price.wallet==='live'?ui('Studio balance','Solde Studio'):ui('Simulation · Test balance','Simulation · Solde de test')} · {money((price.availableMicros??0)/10000,'USD')} ↗</a>
        {' · '}{ui('Service fee','Frais de service')} {money(price.studioCents,'USD')}
      </p>}
      {!muse && references.length > 1 && <p className="notice">{ui("Your references are combined into one image in the order shown.")}</p>}
      {attachments.includes(undefined) && <p className="notice">{ui("A saved reference is unavailable in this browser. Remove it to generate.")}</p>}
      {retryId && !running && <button type="button" className="notice" onClick={() => { setError(''); setTracked(retryId); setRetryId('') }}>{ui("Check last attempt")}</button>}
      {!muse && !provider.preview && price?.publicDemo && !userId && <p className="notice">{ui("Download your image and receipt to keep them. Demo files are temporary.")}</p>}
    </form>
    {muse && price?.unavailable && <dialog ref={setup} className="muse-setup" aria-labelledby="muse-heading">
      <header><h2 id="muse-heading">{museModel.name}</h2>
        <button type="button" aria-label={ui('Close')} onClick={()=>setup.current?.close()}>×</button></header>
      <p>{price.unavailable==='Sign in to use your Studio balance.'?ui(price.unavailable,'Connecte-toi pour utiliser ton solde Studio.'):ui(price.unavailable)}</p>
      {!userId && <button className="muse-signin" type="button" onClick={()=>{
        setup.current?.close(); setSignIn(true)
      }}>{ui('Sign in')}</button>}
      {price.museSetup && <>
        {price.museSetup.needsKey && <a href={viaToAPIs?'https://toapis.com/dashboard/tokens':'https://dev.meta.ai/api-keys'} rel="noopener noreferrer" target="_blank">{viaToAPIs?'ToAPIs · '+ui('API keys'):ui('Meta API keys')} ↗</a>}
        {price.museSetup.needsPilot && <code>ESQUISSE_MUSE_PILOT_USER_ID={userId}</code>}
        <p>{viaToAPIs ? ui('Restart the local Studio after saving .env.local. ToAPIs charges credits per image.') : ui('Restart the local Studio after saving .env.local. Meta bills each image you receive.')}</p>
      </>}
      {!price.publicDemo && <a href={viaToAPIs?'https://toapis.com/model-guide/muse-image-2':'https://dev.meta.ai/docs/muse-image'} rel="noopener noreferrer" target="_blank">{viaToAPIs?'ToAPIs · Muse Image 2':'Meta Model API'} ↗</a>}
    </dialog>}
    {signIn && <AuthDialog close={()=>setSignIn(false)} returnTo={musePath}
      onEmailSubmit={address=>saveMuseDraft({prompt,format,settings,references:[]},{email:address})}/>}
    {detail?.receipt ? <RenderViewer key={detail.id} receipt={detail.receipt} author={author}
      edit={{userId,useTrial,preview:provider.preview,quote:editQuote,apply:applyEdit}}
      library={library} locked={locked} liked={!!library.get(detail.id)?.favorite}
      attached={references.some(ref=>ref.id===detail.id)} close={()=>setDetail(undefined)}
      download={()=>recordDownload(detail.id)} reuse={()=>reuseItem(detail)}
      save={action=>void useRenders([detail.receipt!],action)} error={error}/>
      :detail && <ImageDetails item={detail} close={() => setDetail(undefined)} running={locked} reuse={()=>reuseItem(detail)} />}
  </>
}
