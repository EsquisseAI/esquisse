import {test,expect} from '@playwright/test'
import {randomUUID} from 'node:crypto'
import {mkdtempSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'
import sharp from 'sharp'
import {defaults} from '../lib/image-settings'
import {museSize} from '../lib/muse-size'
import {museModel,viaToAPIs} from '../lib/studio-image-models'

test('pixel limits and exact quote pricing are enforced before generation',async({request,baseURL})=>{
  const quote=(exactSize:string,resolution:string,format='Auto',model:string=museModel.id)=>
    request.post('/api/studio/quote',{headers:{Origin:baseURL!},data:{format,model,settings:{...defaults,exactSize,resolution}}})
  for(const size of ['759x645','512x512','2144x2144','1024x256','1536x1024','1024x1536','1537x1024','1024x1537']){
    const tier=size==='2144x2144'||size.includes('1537')?'2K':'1K'
    expect(museSize(size)?.resolution).toBe(tier)
    const r=await quote(size,tier)
    expect(r.status()).toBe(200)
    expect(await r.json()).toMatchObject({settings:{exactSize:size,resolution:tier},providerCents:viaToAPIs?(tier==='1K'?0.48:0.72):1})
  }
  for(const size of ['0x0','1x1','-5x1010','759.5x640','1025x256','2145x2145','9999x9999','512x496','512x512px']){
    expect(museSize(size)).toBeUndefined()
    expect((await quote(size,'1K')).status()).toBe(400)
  }
  expect((await quote('1920x1080','1K')).status()).toBe(400)
  expect((await quote('759x645','1K','16:9')).status()).toBe(400)
  expect((await quote('759x645','1K','Auto','esquisse-bloom')).status()).toBe(400)
})

for(const width of [390,775,1104,1366])test('custom pixel picker, swap, draft and presets at '+width,async({page},info)=>{
  await page.setViewportSize({width,height:840})
  await page.goto('/image?model=muse-image-2.0')
  const dock=page.locator('.creation-dock'), trigger=dock.getByRole('button',{name:/^Aspect ratio:/})
  const editor=dock.getByRole('dialog',{name:'Custom size'})
  const menu=dock.getByRole('menu',{name:'Aspect ratio'})
  const custom=dock.getByRole('menuitem',{name:/Custom size/})
  const open=async()=>{
    await trigger.click()
    await expect(menu).toBeInViewport({ratio:1})
    const box=await menu.boundingBox(), row=await custom.boundingBox()
    await custom.click()
    await expect(editor).toBeInViewport({ratio:1})
    expect(await menu.boundingBox()).toEqual(box)
    expect(await custom.boundingBox()).toEqual(row)
    // Reopening at the last preset may keep the list scrolled to that preset.
    await expect(menu.getByRole('menuitemradio')).toHaveCount(11)
    await expect(menu.locator('.format-options')).toBeInViewport()
  }
  await dock.locator('#prompt').fill('An alpine lake')
  await open()
  await custom.click()
  await expect(editor).toHaveCount(0)
  await expect(menu).toBeVisible()
  await custom.click()
  await editor.getByLabel('Width').fill('12')
  await expect(editor.getByRole('button',{name:'Apply size'})).toBeDisabled()
  await editor.getByLabel('Width').fill('1536')
  await editor.getByLabel('Height').fill('1024')
  await expect(editor.getByRole('status')).toContainText('1K')
  await editor.getByLabel('Width').fill('1537')
  await expect(editor.getByRole('status')).toContainText('2K')
  await editor.getByRole('button',{name:'Swap dimensions'}).click()
  await menu.screenshot({path:info.outputPath('inline-'+width+'.png')})
  await page.screenshot({path:info.outputPath('custom-'+width+'.png')})
  const quoted=page.waitForResponse(r=>r.url().endsWith('/api/studio/quote')&&r.request().postDataJSON().settings?.exactSize==='1024x1537')
  await editor.getByLabel('Height').press('Enter')
  expect((await quoted).ok()).toBe(true)
  await expect(trigger).toContainText('1024 × 1537')
  await expect(dock.getByRole('button',{name:/^Resolution:/})).toHaveCount(0)
  await page.reload()
  await expect(trigger).toContainText('1024 × 1537')
  await expect(dock.locator('#prompt')).toHaveValue('An alpine lake')
  await open()
  await editor.getByLabel('Width').fill('1080')
  await editor.getByLabel('Width').press('Escape')
  await expect(trigger).toContainText('1024 × 1537')
  await trigger.click()
  await dock.getByRole('menuitemradio',{name:'9:16'}).click()
  await expect(trigger).toHaveText('9:16')
  await expect(dock.getByRole('button',{name:'Resolution: 2K'})).toBeVisible()
  await open()
  await dock.getByRole('menuitemradio',{name:'21:9'}).click()
  await expect(trigger).toHaveText('21:9')
  await open()
  await dock.locator('#prompt').click({position:{x:6,y:6}})
  await expect(menu).toHaveCount(0)
  await expect(trigger).toHaveText('21:9')
})

test('exact size is passed verbatim to Muse and returned in the receipt',async()=>{
  const env={...process.env}, original=global.fetch, pilot=randomUUID()
  const png=await sharp({create:{width:759,height:645,channels:3,background:'navy'}}).png().toBuffer()
  let submitted=0
  try{
    Object.assign(process.env,{ESQUISSE_DATA_DIR:mkdtempSync(path.join(tmpdir(),'muse-size-')),ESQUISSE_MUSE_PILOT_USER_ID:pilot,TOAPIS_API_KEY:'fixture',META_MODEL_API_KEY:'fixture'})
    global.fetch=async (input,init)=>{
      if(String(input)==='https://files.toapis.com/pixels.png')return new Response(new Uint8Array(png))
      const body=JSON.parse(String(init?.body))
      expect(body.size).toBe('759x645')
      expect(body.resolution).toBeUndefined()
      submitted++
      return Response.json(viaToAPIs ? {id:'pixels',status:'completed',result:{data:[{url:'https://files.toapis.com/pixels.png'}]}} : {data:[{b64_json:png.toString('base64')}]})
    }
    const {quoteFor,generate}=await import('../lib/server')
    const quote=quoteFor('Auto',museModel.id,'png',[],{...defaults,exactSize:'759x645'},pilot)
    const result=await generate(quote.id,'Lake')
    expect(result).toMatchObject({width:759,height:645,quote:{settings:{exactSize:'759x645'}}})
    expect(await generate(quote.id,'Lake')).toEqual(result)
    expect(submitted).toBe(1)
  }finally{global.fetch=original;process.env=env}
})
