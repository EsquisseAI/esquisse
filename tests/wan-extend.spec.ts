import {test,expect} from '@playwright/test'
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import {inspectWan,uploadWan,startWan} from '../lib/toapis-happywan'

test('Extend accepts 45s and preserves source-first order, rejects extra input',async({},info)=>{
  const form=(paths:string[],mode='Extend',prompt='Extend @Video 1')=>{
    const data=new FormData()
    data.set('request',JSON.stringify({owner:'local',request:randomUUID(),plan:'trial',quality:'720p',seconds:5,mode,
      count:1,maximum:4000000,ratio:'16:9',sound:true,prompt}))
    paths.forEach((path,i)=>data.append('reference_video',new File([readFileSync(path)],i+'.mp4',{type:'video/mp4'})))
    return inspectWan(data,'local')
  }
  const src='public/media/coupe.mp4',long=info.outputPath('41s.mp4')
  execFileSync('ffmpeg',['-loglevel','error','-f','lavfi','-i','color=size=320x240:rate=24:duration=41','-c:v','libx264','-preset','ultrafast','-y',long])
  expect((await form([src,long])).input).toBe(45)
  await expect(form([src,long,src])).rejects.toThrow('45 seconds')
  await expect(form(Array(11).fill(src))).rejects.toThrow('Too many video')
  await expect(form([src,src],'Edit')).rejects.toThrow('Too many video')
  await expect(form([src],'Extend','Use @Video 2')).rejects.toThrow('missing video')
  const {req,media,input}=await form(Array(10).fill(src),'Extend','Extend @Video 1 toward @Video 10')
  expect(input).toBe(40)
  const prior=global.fetch
  let payload:any,uploads=0
  try{
    global.fetch=async(_,init)=>{
      if(init?.body instanceof FormData){
        const n=++uploads
        if(n===1)await new Promise(r=>setTimeout(r,15))
        return Response.json({data:{url:'https://files.toapis.com/'+n}})
      }
      payload=JSON.parse(String(init?.body))
      return Response.json({id:'simulated'})
    }
    await startWan('mock','local',req,await uploadWan('mock',media))
    expect(payload).toMatchObject({model:'happywan',reference_task_type:'extend',ratio:'adaptive',duration:5,
      video_with_roles:Array.from({length:10},(_,i)=>({role:'reference_video',url:'https://files.toapis.com/'+(i+1)}))})
  }finally{global.fetch=prior}
})

for(const width of [390,1440])test('Extend references and replay at '+width,async({page},info)=>{
  const user={id:'extend-test',name:'Test',email:'local@example.test'}
  await page.route('**/api/auth/get-session*',route=>route.fulfill({json:{user,session:{id:'local',userId:user.id,expiresAt:'2099-01-01T00:00:00Z'}}}))
  const sent:any[]=[]
  await page.route('**/api/video/happywan*',async route=>{
    const req=route.request()
    if(req.url().includes('file='))return route.fulfill({path:'public/media/coupe.mp4',contentType:'video/mp4'})
    if(req.method()==='POST'){
      const form=await new Request('https://example.test',{method:'POST',headers:{'content-type':req.headers()['content-type']},body:new Uint8Array(req.postDataBuffer()!)}).formData()
      sent.push({...JSON.parse(String(form.get('request'))),files:form.getAll('reference_video').map(f=>(f as File).name)})
      return route.fulfill({status:202,json:{id:'wan-extend'}})
    }
    return route.fulfill({json:{plan:'trial',balance:9000000,jobs:sent.length?[{...sent[0],id:'wan-extend',createdAt:'2026-12-30T14:00:00Z',status:'completed',progress:100,charged:1040000,referenceCount:2,inputSeconds:8,seconds:5,maximum:1040000}]:[]}})
  })
  await page.setViewportSize({width,height:960})
  await page.goto('/video?model=HappyWan')
  const form=page.getByRole('form',{name:'Create a video'})
  const btn=(name:string)=>form.getByRole('button',{name,exact:true})
  const submit=form.locator('.vc-primary')
  const prompt=form.locator('textarea')
  const refs=form.getByLabel('Add reference videos',{exact:true})
  const clip='public/media/coupe.mp4'
  await btn('Extend').click()
  await expect(form.locator('.wan-tools > button')).toHaveCount(3)
  await expect(form.getByRole('switch',{name:'Fast'})).toHaveCount(0)
  await expect(submit).toBeDisabled()
  await form.getByLabel('Add source video').setInputFiles(clip)
  await expect(submit).toHaveText('Generate · $0.72')
  await form.screenshot({path:info.outputPath('extend.png')})
  await refs.setInputFiles('public/studies/portrait.webp')
  await expect(form.getByRole('alert')).toContainText('MP4')
  await refs.setInputFiles(Array(9).fill(clip))
  await expect(form.locator('.we-ref')).toHaveCount(9)
  await expect(form.locator('.vc-wan')).toContainText('40 / 45 s')
  await expect(submit).toHaveText('Generate · $3.60')
  await refs.setInputFiles(clip)
  await expect(form.getByRole('alert')).toContainText('9 reference')
  for(let n=10;n>=3;n--)await btn('Remove Video '+n).click()
  await refs.setInputFiles('public/media/wave.mp4')
  await prompt.fill('Extend @')
  await form.getByRole('button',{name:/@Video 1/}).click()
  await prompt.pressSequentially('towards @')
  await form.getByRole('button',{name:/@Video 3/}).click()
  await btn('Remove Video 2').click()
  await expect(prompt).toHaveValue('Extend @Video 1 towards @Video 2 ')
  await expect(submit).toHaveText('Generate · $1.04')
  await btn('Preview Video 2').click()
  await expect(page.getByRole('dialog').locator('video[controls]')).toBeVisible()
  await page.keyboard.press('Escape')
  await btn('Edit').click()
  await expect(form.locator('.we-ref')).toHaveCount(0)
  await form.getByLabel('Add images or audio').setInputFiles('public/studies/portrait.webp')
  await btn('Extend').click()
  await expect(form.locator('.we-ref video')).toHaveCount(1)
  await btn('More generations').click()
  await expect(submit).toHaveText('Generate · $2.08')
  await btn('Fewer generations').click()
  expect(sent).toHaveLength(0)
  await btn('Generate · $1.04').click()
  const card=page.getByRole('article',{name:'HappyWan · Extend'})
  await expect(card).toBeVisible()
  expect(sent[0]).toMatchObject({mode:'Extend',maximum:1040000,files:['coupe.mp4','wave.mp4']})
  await page.reload()
  await expect(card.getByRole('button',{name:/Preview Video 2/})).toBeVisible()
  await card.hover()
  await card.getByRole('button',{name:'Copy',exact:true}).click()
  await expect(btn('Extend')).toHaveAttribute('aria-pressed','true')
  await expect(btn('Preview Video 2')).toHaveAttribute('title','wave.mp4')
  await expect(submit).toHaveText('Generate · $1.04')
  await card.hover()
  await card.getByRole('button',{name:'Rerun',exact:true}).click()
  await page.getByRole('dialog').getByRole('button',{name:'Rerun · $1.04'}).click()
  await expect.poll(()=>sent.length).toBe(2)
  expect(sent[1].files).toEqual(sent[0].files)
  await btn('Remove source video').click()
  await expect(submit).toBeDisabled()
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
})
