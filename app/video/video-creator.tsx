'use client'
import { useCopy } from '../i18n'
import { useStudioProvider } from '../studio-provider'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { authClient } from '../../lib/auth-client'
import {asset} from '../gallery'
import type {WanMode} from '../../lib/happywan'
import { VideoHistory, type HistoryView } from './video-history'
import type { HistoryFilters } from './history-controls'
import { FilePreview, UploadTile, VideoIcon } from './video-media'
import { VideoModelPicker } from './video-model-picker'
import { defaultVideoModel, defaultRatios, happyWan, videoModels, type VideoModel } from './video-models'
import {WanEdit} from './wan-edit'
import {WanSettings} from './wan-settings'
import {forgetInputs,keepInputs,readInputs,type LocalInputs} from './video-inputs'
import {WanControls,useWanFeed} from './happywan'
import { ShotChoice, ShotSettings } from './shot-settings'
import {VideoTabs,useVideoState} from './video-session'

type Settings = {model:string; duration:string; ratio:string; quality:string; sound:boolean; count:number; fast?:boolean}
type InputMode = WanMode
type ClipUse = Exclude<InputMode,'Frames'>
export type Draft = Settings & {id:string; createdAt:string; prompt:string; media:File[]; firstMissing?:boolean; mode:InputMode|'Video edit'}
const initial: Settings = {model:defaultVideoModel.name,duration:'9s',ratio:'9:16',quality:'1080p',sound:true,count:1}

function settingsForModel(previous:Settings, next:VideoModel): Settings {
  if(next===happyWan && previous.model!==happyWan.name)
    return {...previous,model:next.name,duration:'5s',quality:'720p',ratio:'Auto',count:1}
  return {...previous, model:next.name,
    ratio:(next.ratios ?? defaultRatios).includes(previous.ratio) ? previous.ratio : initial.ratio,
    quality:next.qualities.includes(previous.quality) ? previous.quality : next.qualities[next.qualities.length-1],
    duration:Math.max(next.seconds[0],Math.min(next.seconds[1],parseInt(previous.duration) || 9))+'s'}
}

function WanFrames({frames,change,warn}:{
  frames:(File|null)[];change:(value:(File|null)[])=>void;warn:(message:string)=>void
}){
  const ui=useCopy()
  const [target,highlight]=useState<number>()
  const formats=['image/jpeg','image/png','image/webp','image/gif']
  function update(pair:(File|null)[]){
    warn('')
    change(pair)
  }
  function add(index:number,files:File[]){
    if(!files.length)return
    if(files.length>2)return warn(ui('Choose up to two images.','Choisis deux images maximum.'))
    if(files.some(f=>!formats.includes(f.type)||!f.size||f.size>30000000))
      return warn(ui('Choose JPG, PNG, WebP or GIF images up to 30 MB each.','Choisis des images JPG, PNG, WebP ou GIF de 30 Mo maximum chacune.'))
    update(files.length===2?files:frames.map((file,i)=>i===index?files[0]:file))
  }
  const labels=[ui('Start frame','Image de début'),ui('End frame','Image de fin')]
  return <div className="vc-frames wan-frames" role="group" aria-label={ui('Start and end frames','Images de début et de fin')}>
    {frames.some(Boolean)&&<button type="button" className="wan-swap" title={ui('Swap frames','Inverser les images')}
      aria-label={ui('Swap frames','Inverser les images')} onClick={()=>update([frames[1],frames[0]])}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 8h17l-4-4M21 16H4l4 4"/></svg>
    </button>}
    {labels.map((label,i)=>{
      const file=frames[i]
      return <div key={i} className="vc-frame" data-over={target===i}
        onDragOver={e=>{e.preventDefault();e.dataTransfer.dropEffect='copy';highlight(i)}}
        onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))highlight(undefined)}}
        onDrop={e=>{e.preventDefault();highlight(undefined);add(i,Array.from(e.dataTransfer.files))}}
        onPaste={e=>{if(e.clipboardData.files.length){e.preventDefault();add(i,Array.from(e.clipboardData.files))}}}>
        <label title={file?file.name+' · '+ui('Replace image','Remplacer'):ui('Choose or drop one image, or two in order','Choisis ou dépose une image, ou deux dans l’ordre')}>
          <input type="file" accept={formats.join(',')} multiple aria-label={label} onChange={e=>{
            add(i,Array.from(e.target.files??[]));e.target.value=''
          }}/>
          {file?<><FilePreview key={file.name+file.lastModified} file={file}/><strong>{label}</strong></>:<>
            <small>{ui('Optional','Facultatif')}</small>
            <span><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d={i?'M14 4h6v16h-6M3 12h12m-5-5 5 5-5 5':'M10 4H4v16h6M9 12h12m-5-5 5 5-5 5'}/>
            </svg></span>
            <strong>{label}</strong><em>{ui('Image')}</em>
          </>}
        </label>
        {file&&<button type="button" aria-label={ui('Remove ','Supprimer ')+label} onClick={()=>update(frames.map((f,j)=>i===j?null:f))}><VideoIcon name="close"/></button>}
      </div>
    })}
  </div>
}

export function VideoCreator({study}: {study?:string}) {
  const ui=useCopy()
  const search=useSearchParams()
  const shortcut=search.get('model')
  const initialModel=shortcut ? videoModels.find(m=>m.name===shortcut) ?? defaultVideoModel : undefined
  const editShortcut=initialModel===happyWan && search.get('input')==='edit'
  const [settings,setSettings] = useVideoState<Settings>('create.settings',() => settingsForModel(initial,initialModel ?? defaultVideoModel))
  const [mode,saveMode] = useVideoState<InputMode>('create.mode',editShortcut?'Edit':'References')
  useLayoutEffect(()=>{
    const selected=initialModel
    if(selected){
      provider.models.pick()
      setSettings(prev=>prev.model===selected.name?prev:settingsForModel(prev,selected))
      if(editShortcut)saveMode('Edit')
    }
  },[initialModel,setSettings,editShortcut,saveMode])
  function setMode(next:InputMode){
    if(editShortcut && next!=='Edit'){
      const url=new URL(location.href)
      url.searchParams.delete('input')
      history.replaceState(null,'',url)
    }
    saveMode(next)
  }
  const [sourceVideo,setSourceVideo] = useVideoState<File|null>('create.sourceVideo',null)
  const [refs,setRefs] = useVideoState<File[]>('create.refs',[])
  const [editRefs,setEditRefs]=useVideoState<File[]>('create.editRefs',[])
  const [extendRefs,setExtendRefs]=useVideoState<File[]>('create.extendRefs',[])
  const [frames,setFrames] = useVideoState<(File|null)[]>('create.frames',[null,null])
  const [error,setError] = useState('')
  const [prompt,setPrompt] = useVideoState('create.prompt','')
  const session=authClient.useSession()
  const owner=session.data?.user.id??null
  const wan=useWanFeed(owner)
  useEffect(()=>{
    const params=new URLSearchParams(location.hash.slice(1))
    const render=params.get('render')
    if(session.isPending||!render)return
    const controller=new AbortController()
    void fetch(asset('image',render),{signal:controller.signal}).then(async response=>{
      if(!response.ok)throw Error()
      const image=await response.blob()
      if(!image.type.startsWith('image/'))throw Error()
      if(controller.signal.aborted)return
      const file=new File([image],'Esquisse.'+image.type.split('/')[1],{type:image.type})
      const target=params.get('target')
      if(target==='reference'){setMode('References');setRefs([file])}
      else {setMode('Frames');setFrames(target==='last'?[null,file]:[file,null])}
      history.replaceState(null,'',location.pathname+location.search)
    }).catch(()=>{if(!controller.signal.aborted)setError(ui('Could not load this render.','Impossible de charger ce rendu.'))})
    return ()=>controller.abort()
  },[session.isPending,owner])
  useEffect(()=>{
    if(session.isPending||!new URLSearchParams(location.hash.slice(1)).has('board'))return
    let active=true
    void import('../canvas/draft').then(m=>m.canvasFiles(owner,'video')).then(files=>{
      if(active&&files.length)addRefs(files)
    }).catch(()=>{if(active)setError(ui("Could not load Canvas references."))})
    return ()=>{active=false}
  },[session.isPending,owner])
  useEffect(()=>{
    const battlePrompt = new URLSearchParams(window.location.hash.slice(1)).get('prompt')
    if (battlePrompt) setPrompt(battlePrompt)
  },[])
  useEffect(()=>{
    const id=new URLSearchParams(location.hash.slice(1)).get('recreate')
    if(session.isPending||!id)return
    let active=true
    void import('../community/recreate').then(m=>m.shotDraft(id,owner,true)).then(({shot,prompt,file,ratio})=>{
      if(!active)return
      const seconds=shot.seconds??6
      const model=defaultVideoModel
      provider.models.pick()
      setSettings(settingsForModel({...initial,ratio:(model.ratios??defaultRatios).includes(ratio)?ratio:'Auto',duration:seconds+'s',sound:shot.sound??false},model))
      setPrompt(prompt);setMode('References');setRefs([file]);setError('')
    }).catch(()=>{if(active)setError(ui("Could not load this shot. Check your profile and try again."))})
    return ()=>{active=false}
  },[session.isPending,owner])
  const [drafts,setDrafts] = useVideoState<Draft[]>('create.drafts',[])
  const [inputs,setInputs]=useVideoState<LocalInputs[]>('create.inputs',[])
  useEffect(()=>{
    if(!owner)return
    let active=true
    void readInputs(owner).then(saved=>{
      if(active)setInputs(prev=>[...prev,...saved.filter(s=>!prev.some(p=>p.id===s.id))].slice(0,8))
    }).catch(()=>{})
    return ()=>{active=false}
  },[owner,setInputs])
  function saveInputs(item:LocalInputs){
    setInputs(prev=>[item,...prev.filter(p=>p.id!==item.id)].slice(0,8))
    if(owner)void keepInputs(owner,item).catch(()=>setError(ui('References available for this session only.','Références disponibles pour cette session seulement.')))
  }
  function removed(id:string,key?:string){
    setDrafts(list=>list.filter(d=>d.id!==id))
    if(key&&owner&&!wan.feed?.jobs.some(j=>j.id!==id&&(j.batchId??j.id)===key)){
      setInputs(list=>list.filter(d=>d.id!==key))
      void forgetInputs(owner,key).catch(()=>setError(ui('Could not clear local reference files.')))
    }
    if(key)wan.refresh()
  }
  function reran(shot:Draft){
    if(shot.model===happyWan.name){
      saveInputs({id:shot.id,media:shot.media,firstMissing:shot.firstMissing})
      wan.refresh()
    }else setDrafts(list=>[shot,...list])
    showGenerations()
  }
  function remember(id:string){
    const media=videoMode?(sourceVideo?[sourceVideo,...clipRefs]:[]):activeMode==='Frames'?frames.filter((f):f is File=>!!f):refs
    saveInputs({id,media,firstMissing:!frames[0]})
    showGenerations()
  }
  function reuse(text:string,shot?:Draft,missing=false){
    if(shot){
      const next=videoModels.find(m=>m.name===shot.model)
      if(!next)return
      const mode=shot.mode==='Video edit'?'Edit':shot.mode
      changeModel(next)
      if(missing)setError(ui("Original files unavailable on this device. Add references before generating.","Fichiers indisponibles ici. Ajoute les références avant de générer."))
      const {duration,quality,sound,ratio,count}=shot
      setSettings(settingsForModel({model:next.name,duration,quality,sound,ratio,count,fast:shot.fast},next))
      setMode(mode)
      if(mode==='References')setRefs(shot.media)
      if(mode==='Frames')setFrames(shot.firstMissing?[null,shot.media[0]??null]:[shot.media[0]??null,shot.media[1]??null])
      if(mode==='Edit'||mode==='Extend'){
        setSourceVideo(shot.media[0]??null)
        if(mode==='Edit')setEditRefs(shot.media.slice(1))
        else setExtendRefs(shot.media.slice(1))
      }
    }
    setPrompt(text)
    requestAnimationFrame(()=>{
      const field=document.getElementById('vc-prompt')
      field?.focus({preventScroll:true})
      field?.scrollIntoView({block:'nearest'})
    })
  }
  const [view,setView] = useVideoState<HistoryView>('create.view','generations')
  const [filters,setFilters] = useVideoState<HistoryFilters>('create.filters',{})
  const historyPanel = useRef<HTMLElement>(null)
  const model = videoModels.find(item => item.name === settings.model) ?? defaultVideoModel
  const isWan=model===happyWan
  const modes:InputMode[]=model.editing?['References','Frames','Edit','Extend']:['References','Frames']
  const activeMode=modes.includes(mode)?mode:modes[0]
  const edit=activeMode==='Edit'
  const videoMode=edit||activeMode==='Extend'
  const clipRefs=edit?editRefs:extendRefs
  const provider=useStudioProvider('video',settings.count,{prompt,model:model.name,pinned:!!initialModel,operation:edit?'edit':videoMode&&!isWan?'extension':'create'})
  const caps=model.editing?[50,10,10]:[10,5,5]
  const types=['image','video','audio']
  const hint=caps[0]+' images, '+caps[1]+' videos and '+caps[2]+' audio clips'
  const overLimit=activeMode==='References'&&types.some((type,i)=>refs.filter(f=>f.type.startsWith(type+'/')).length>caps[i])
  function chooseClip(file:File,next:ClipUse){
    if(!modes.includes(next))changeModel(defaultVideoModel)
    if(next==='References')addRefs([file])
    else {setSourceVideo(file);setError('')}
    setMode(next)
    if(settings.fast)update('fast',false)
    const panel=historyPanel.current?.closest('main')?.querySelector('.vc-scroll')
    requestAnimationFrame(()=>{
      panel?.scrollTo(0,0)
      if(matchMedia('(max-width:760px)').matches)window.scrollTo(0,0)
    })
  }
  function changeModel(next:VideoModel) {
    provider.models.pick()
    // Keep an existing model shortcut in sync when the picker changes it.
    const url=new URL(location.href)
    if(url.searchParams.has('model')){
      url.searchParams.set('model',next.name)
      if(next!==happyWan)url.searchParams.delete('input')
      history.replaceState(null,'',url)
    }
    setSettings(previous => settingsForModel({...previous,fast:false},next))
    setError('')
  }
  function update<K extends keyof Settings>(key:K,value:Settings[K]) {
    setSettings(previous => ({...previous,[key]:value}))
  }
  function addRefs(files:File[]) {
    const next = [...refs]
    let message = ''
    for (const file of files) {
      const kind = file.type.split('/')[0]
      if (!types.includes(kind)) { message = 'Choose an image, video or audio file.'; continue }
      if (next.filter(f => f.type.startsWith(kind+'/')).length >= caps[types.indexOf(kind)]) {
        message = 'Use up to '+hint+'.'; continue
      }
      next.push(file)
    }
    setRefs(next)
    setError(message)
  }
  const blocked=!prompt.trim() || overLimit || (videoMode && !sourceVideo)
  function preview() {
    if(provider.preview && !(provider.multiple && provider.route?.provider))return
    if (blocked) return
    const entry:Draft = {...settings,id:crypto.randomUUID(),createdAt:new Date().toISOString(),prompt:prompt.trim(),mode:edit ? 'Video edit' : activeMode,duration:edit?'Source duration':settings.duration,
      model:provider.route?.model??model.name,ratio:videoMode ? 'Source ratio' : settings.ratio,
      firstMissing:!frames[0],media:videoMode && sourceVideo ? [sourceVideo] : activeMode === 'References' ? [...refs] : frames.filter((file):file is File => file !== null)}
    setDrafts(previous => [entry,...previous])
    showGenerations()
  }
  function showGenerations(){
    setFilters({})
    setView('generations')
    historyPanel.current?.querySelector('.vc-feed')?.scrollTo(0,0)
    if (window.matchMedia('(max-width: 760px)').matches) {
      requestAnimationFrame(() => historyPanel.current?.scrollIntoView({block:'start'}))
    }
  }

  return <main className="vc" aria-label={ui("Video Studio")}>
    <form className="vc-sidebar" aria-label={ui("Create a video")} onSubmit={event => {event.preventDefault();if(!isWan)preview()}}>
      <VideoTabs active="create"/>
      <div className="vc-scroll">
        <VideoModelPicker routing={isWan||activeMode==='Extend'?undefined:provider.models} model={model} change={changeModel}/>
        <div className="vc-segment" role="group" aria-label={ui("Input mode")} data-count={modes.length}>
          {modes.map(item=><button type="button" key={item} aria-pressed={activeMode===item}
            onClick={()=>{if(item!==activeMode&&settings.fast)update('fast',false);setMode(item);setError('')}}>{ui(item)}</button>)}
        </div>
        {isWan&&videoMode?<WanEdit key={activeMode} extend={!edit} source={sourceVideo} setSource={setSourceVideo} refs={clipRefs} setRefs={edit?setEditRefs:setExtendRefs}
          prompt={prompt} setPrompt={setPrompt} warn={setError} error={error}/>:<>
        {videoMode ? <div className="vc-media-box">{sourceVideo ? <div className="vc-source-video"><FilePreview file={sourceVideo} large/><span>{sourceVideo.name}</span>
          <button type="button" aria-label={ui("Remove source video")} onClick={() => setSourceVideo(null)}><VideoIcon name="close"/></button></div> :
          <UploadTile label="Add source video" accept="video/*" add={files => {
            if (!files.length) return
            if (!files[0].type.startsWith('video/')) {setError(ui("Choose a video to edit."));return}
            setSourceVideo(files[0]);setError('')
          }}/>}</div> : activeMode === 'References' ? <div className={'vc-media-box' + (refs.length ? ' filled' : '')}>
          <UploadTile label="Add references" accept="image/*,video/*,audio/*" multiple hint={'Add up to '+hint+'.'} add={addRefs} small={!!refs.length}/>
          {refs.map((file,index) => <div className="vc-thumb" key={index}><FilePreview file={file}/>
            <button type="button" aria-label={'Remove '+file.name} onClick={() => setRefs(refs.filter((_,i) => i !== index))}><VideoIcon name="close"/></button>
          </div>)}
        </div> : isWan?<WanFrames frames={frames} change={setFrames} warn={setError}/>:<div className="vc-frames">{['First frame','Last frame'].map((label,index) => {
          const file = frames[index]
          return <div key={label} className="vc-frame">{file ? <><FilePreview file={file}/><span>{ui(label)}</span>
            <button type="button" aria-label={'Remove '+label} onClick={() => setFrames(frames.map((f,i) => i === index ? null : f))}><VideoIcon name="close"/></button></> :
            <UploadTile label={label} accept="image/*" add={files => {
              if (!files.length) return
              if (!files[0].type.startsWith('image/')) {setError(ui("Choose an image for this frame."));return}
              setError('');setFrames(frames.map((f,i) => i === index ? files[0] : f))
            }}/>}</div>
        })}</div>}
        {(error||overLimit)&&<p role="alert">{error||'Remove extra references. This model allows '+hint+'.'}</p>}
        <div className="vc-prompt"><label htmlFor="vc-prompt">{ui("Prompt")}</label>
          <textarea id="vc-prompt" maxLength={isWan?25000:undefined} placeholder={edit?ui("Describe what to change in the video…"):videoMode?ui("Describe what happens after the last frame…"):
            isWan&&activeMode==='Frames'?!frames.some(Boolean)?ui('Add a start frame, an end frame or both. Describe the motion…','Ajoute une image de début, de fin ou les deux. Décris le mouvement…'):
              !frames[0]?ui('Describe how the shot reaches this end frame…','Décris le mouvement vers cette image finale…'):
              !frames[1]?ui('Describe what moves from this start frame…','Décris le mouvement à partir de cette image…'):
              ui('Describe the transition between the two frames…','Décris la transition entre les deux images…'):
              ui("Describe the shot, movement and sound…")} value={prompt} onChange={e => setPrompt(e.target.value)}/>
          {!isWan&&<button type="button" aria-label={ui("Generate audio")} aria-pressed={settings.sound} onClick={() => update('sound',!settings.sound)}><VideoIcon name="audio"/>{ui("Sound")} {settings.sound ? 'on' : 'off'}</button>}
        </div>
        </>}
        {!isWan&&<>
        {!edit && <ShotSettings seconds={model.seconds} duration={parseInt(settings.duration)} ratio={settings.ratio}
          ratios={videoMode?[]:model.ratios ?? defaultRatios} onDuration={value => update('duration',value+'s')} onRatio={value => update('ratio',value)}/>}
        <ShotChoice label="Quality" value={settings.quality} options={model.qualities} onChange={v => update('quality',v)}/>
        <div className="vc-count"><button type="button" aria-label={ui("Fewer generations")} disabled={settings.count <= 1} onClick={() => update('count',settings.count-1)}>−</button>
          <span>{settings.count} {ui("generation")}{settings.count > 1 ? 's' : ''}</span><button type="button" aria-label={ui("More generations")} disabled={settings.count >= 4} onClick={() => update('count',settings.count+1)}>+</button></div>
        </>}
      </div>
      <footer>
        {isWan&&<WanSettings mode={activeMode} settings={settings} update={update}/>}
        {isWan?<WanControls provider={provider} owner={owner} account={wan} prompt={prompt} mode={activeMode} settings={settings} source={sourceVideo}
          frames={frames} refs={videoMode?clipRefs:refs} submitted={remember}/>:<>
        <a className="vc-mcp" href="/mcp" target="_blank" rel="noreferrer"><VideoIcon name="code"/>{ui("Try via MCP")}<VideoIcon name="arrow"/></a>
        {provider.picker({price:'Local draft'})}
        {provider.preview ? provider.simulate('vc-primary',{blocked,onPreview:preview}) : <button className="vc-primary" disabled={blocked}><VideoIcon name="film"/>{ui("Preview draft")}</button>}
        </>}
      </footer>
    </form>

    <section ref={historyPanel} className="vc-workspace" aria-label={ui("Video history")}>
      <VideoHistory jobs={wan.feed?.jobs} drafts={drafts} study={study} filters={filters} setFilters={setFilters} view={view} setView={setView} use={chooseClip} reuse={reuse} inputs={inputs} actions={{owner,removed,reran,feed:wan.feed,blocked:provider.preview||wan.offline}}/>
    </section>
  </main>
}
