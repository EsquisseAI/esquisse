import {test,expect} from '@playwright/test'
import {wanPrice} from '../lib/happywan'
import {startWan,inspectWan} from '../lib/toapis-happywan'
import {randomUUID} from 'node:crypto'

test('Fast uses Prime only for Edit, pricing counts input and output',async()=>{
  const standard=wanPrice('720p','Edit',5,4,'trial')
  expect(standard.maximum).toBe(640000)
  expect(wanPrice('480p','Edit',5,4,'trial',true).maximum).toBe(391680)
  expect(wanPrice('720p','Edit',5,4,'trial',true).maximum).toBe(806400)
  expect(wanPrice('1080p','Edit',5,4,'trial',true).maximum).toBe(1612800)
  expect(wanPrice('720p','Edit',5,4,'live',true).maximum).toBe(1088600)
  const spec={owner:'test',request:randomUUID(),plan:'trial',quality:'720p',seconds:5,mode:'Edit',fast:true,
    count:1,maximum:806400,ratio:'16:9',sound:false,prompt:'Change the light in @Video 1'} as const
  const body=new FormData()
  body.append('request',JSON.stringify({...spec,mode:'References'}))
  await expect(inspectWan(body,'test')).rejects.toThrow('Fast is only available in Edit.')
  const fetchBefore=global.fetch
  let payload
  try{
    global.fetch=async(_,init)=>{
      payload=JSON.parse(String(init?.body))
      return Response.json({id:'simulated'})
    }
    await startWan('mock','test-task',spec,{video_with_roles:[{role:'reference_video',url:'https://example.test/a.mp4'}]})
    expect(payload).toMatchObject({model:'happywan-prime',reference_task_type:'edit',duration:-1,ratio:'adaptive',resolution:'720p',audio:false})
  }finally{global.fetch=fetchBefore}
})

for(const width of [390,1440])test('Edit source, references, mentions, Fast and reuse at '+width,async({page},info)=>{
  const user={id:'edit-test',name:'Test',email:'edit@example.test'}
  await page.route('**/api/auth/get-session*',route=>route.fulfill({json:{user,session:{id:'local',userId:user.id,expiresAt:'2099-01-01T00:00:00Z'}}}))
  const sent:Record<string,unknown>[]=[]
  await page.route('**/api/video/happywan*',async route=>{
    const req=route.request()
    if(req.url().includes('file='))return route.fulfill({path:'public/media/coupe.mp4',contentType:'video/mp4'})
    if(req.method()==='POST'){
      const form=await new Request('https://example.test',{method:'POST',headers:{'content-type':req.headers()['content-type']},body:new Uint8Array(req.postDataBuffer()!)}).formData()
      sent.push({...JSON.parse(String(form.get('request'))),fields:Array.from(form.keys())})
      return route.fulfill({status:202,json:{id:'wan-fast'}})
    }
    return route.fulfill({json:{plan:'trial',balance:9000000,jobs:sent.length?[{...sent[0],id:'wan-fast',createdAt:'2026-12-30T14:00:00Z',status:'completed',progress:100,charged:806400,referenceCount:2,inputSeconds:4,seconds:4,maximum:806400}]:[]}})
  })
  await page.setViewportSize({width,height:width===1440?820:960})
  await page.goto('/video?model=HappyWan')
  const form=page.getByRole('form',{name:'Create a video'})
  const btn=(name:string)=>form.getByRole('button',{name,exact:true})
  const fast=form.getByRole('switch',{name:'Fast'})
  const prompt=form.locator('textarea')
  await btn('Edit').click()
  await expect(fast).not.toBeChecked()
  await expect(form.locator('.wan-tools > button')).toHaveCount(2)
  await expect(form.locator('.vc-primary')).toBeDisabled()
  await form.getByLabel('Add source video').setInputFiles('public/studies/portrait.webp')
  await expect(form.getByRole('alert')).toContainText('MP4')
  const transfer=await page.evaluateHandle(async()=>{
    const blob=await fetch('/media/coupe.mp4').then(r=>r.blob())
    const files=new DataTransfer()
    files.items.add(new File([blob],'coupe.mp4',{type:'video/mp4'}))
    return files
  })
  await form.locator('.we-source').dispatchEvent('drop',{dataTransfer:transfer})
  await expect(form.locator('.vc-primary')).toHaveText('Generate · $0.64')
  if(width>760)await expect(prompt).toBeInViewport({ratio:0.4})
  await form.screenshot({path:info.outputPath('edit.png')})
  await btn('Preview source video').click()
  await expect(page.getByRole('dialog',{name:'Edit preview'}).locator('video[controls]')).toBeVisible()
  await page.keyboard.press('Escape')
  await form.getByLabel('Add images or audio').setInputFiles(['public/studies/portrait.webp','public/studies/iris.webp'])
  await prompt.fill('Edit @')
  await form.getByRole('button',{name:/@Video 1/}).click()
  await prompt.pressSequentially('with @im')
  await prompt.press('ArrowDown')
  await prompt.press('Enter')
  await expect(prompt).toHaveValue('Edit @Video 1 with @Image 2 ')
  await btn('Remove Image 1').click()
  await expect(prompt).toHaveValue('Edit @Video 1 with @Image 1 ')
  await fast.click()
  await expect(fast).toBeChecked()
  await btn('More generations').click()
  await expect(form.locator('.vc-primary')).toHaveText('Generate · $1.6128')
  await btn('Fewer generations').click()
  await expect(form.locator('.vc-primary')).toHaveText('Generate · $0.8064')
  await expect(form.locator('.vc-primary')).toBeEnabled()
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
  expect(sent).toHaveLength(0)
  await btn('Generate · $0.8064').click()
  const card=page.getByRole('article',{name:'HappyWan · Edit'})
  await expect(card).toContainText('HappyWan · Fast')
  expect(sent[0]).toMatchObject({mode:'Edit',fast:true,maximum:806400,fields:['request','reference_video','reference_image']})
  await btn('References').click()
  await btn('Edit').click()
  await expect(fast).not.toBeChecked()
  await btn('Remove source video').click()
  await expect(form.locator('.vc-primary')).toBeDisabled()
  await card.hover()
  await card.getByRole('button',{name:'Copy',exact:true}).click()
  await expect(fast).toBeChecked()
  await expect(form.locator('.vc-primary')).toHaveText('Generate · $0.8064')
  await expect(form.locator('.we-ref img')).toHaveAttribute('alt','iris.webp')
  await card.hover()
  await card.getByRole('button',{name:'Rerun',exact:true}).click()
  const dialog=page.getByRole('dialog',{name:'Rerun video'})
  await expect(dialog).toContainText('Fast · Prime')
  await expect(dialog).toContainText('$0.8064')
  await dialog.getByRole('button',{name:'Cancel'}).click()
  expect(sent).toHaveLength(1)
})
