import {test,expect,type Page} from '@playwright/test'
import {randomUUID} from 'node:crypto'
import {existsSync,readFileSync} from 'node:fs'
import path from 'node:path'
import {viaToAPIs,museModel} from '../lib/studio-image-models'
import {defaults} from '../lib/image-settings'

test.skip(process.env.ESQUISSE_TEST_WALLET!=='stripe'||!viaToAPIs,'Requires the offline Stripe and mail fixtures')
const local=(name:string)=>path.join(process.env.ESQUISSE_TEST_DATA_DIR!,name)
const calls=()=>existsSync(local('trial-calls.txt'))?readFileSync(local('trial-calls.txt'),'utf8').trim().split('\n').length:0
const password='Only-for-local-tests'

function mailbox(email:string,baseURL:string){
  const mail=readFileSync(local('mail.jsonl'),'utf8').trim().split('\n').map(l=>JSON.parse(l)).reverse().find(m=>m.to[0]===email)
  const url=new URL(mail.text.split('\n\n')[1])
  expect(url.origin).toBe(baseURL)
  return url.href
}
async function signup(page:Page,baseURL:string,email:string){
  const result=await page.request.post('/api/auth/sign-up/email',{headers:{Origin:baseURL,'X-Forwarded-For':email==='trial@example.test'?'192.0.2.151':'192.0.2.152'},
    data:{email,password,name:'Trial',callbackURL:baseURL+'/image?model='+museModel.id}})
  expect(result.status()).toBe(200)
}

test('only the verified trial owner can confirm, never double charge or exceed ten credits',async({page,browser,baseURL},info)=>{
  const email='trial@example.test'
  const headers={Origin:baseURL!}
  const quote=async(p:Page,count=1,resolution='1K')=>(await p.request.post('/api/studio/quote',{headers,
    data:{trial:true,model:museModel.id,format:'1:1',settings:{...defaults,count,resolution}}})).json()
  const submit=(p:Page,id:string,confirmTrial=true)=>p.request.post('/api/studio/generate',{headers,data:{quoteId:id,confirmTrial,prompt:'Glass'}})
  await signup(page,baseURL!,email)
  expect((await quote(page)).trialCredits).toBeUndefined()
  await page.goto(mailbox(email,baseURL!))
  const dock=page.locator('.creation-dock')
  await expect(dock).toContainText('Live Muse · Free trial · 10 images left (1K)')
  const exact=async(exactSize:string,resolution:string)=>page.request.post('/api/studio/quote',{headers,
    data:{trial:true,model:museModel.id,format:'Auto',settings:{...defaults,exactSize,resolution}}})
  expect((await (await exact('1536x1024','1K')).json()).trialCredits).toBe(1)
  expect((await (await exact('1537x1024','2K')).json()).trialCredits).toBe(1.5)
  expect((await exact('1537x1024','1K')).status()).toBe(400)
  await dock.getByRole('button',{name:'Use simulation'}).click()
  await expect(dock).toContainText('Simulation · Test balance')
  await dock.locator('#prompt').fill('Evening sun')
  await page.reload()
  await expect(dock.locator('#prompt')).toHaveValue('Evening sun')
  await expect(dock).toContainText('Simulation · Test balance')
  await dock.getByRole('button',{name:'Use live Muse'}).click()
  await dock.locator('#prompt').fill('Glass from @image1')
  await expect(dock.locator('.generate')).toBeDisabled()
  await dock.locator('#prompt').fill('Glass')
  await expect(dock.locator('.generate')).toContainText('$0.00')
  await expect(dock).toContainText('10 images left')
  await dock.screenshot({path:info.outputPath('trial.png')})
  page.once('dialog',async d=>{await d.dismiss();expect(d.message()).toContain('$0.00')})
  await dock.locator('.generate').click()
  const q=await quote(page)
  expect(q).toMatchObject({trialCredits:1,trialRemaining:10})
  expect((await page.request.post('/api/studio/generate',{headers,data:{quoteId:q.id,confirmTrial:true,prompt:'Glass from @image1'}})).status()).toBe(400)
  expect((await quote(page)).trialRemaining).toBe(10)
  expect((await submit(page,q.id,false)).status()).toBe(403)
  const other=await browser.newContext({baseURL})
  try{
    const visitor=await other.newPage()
    const second=randomUUID()+'@example.test'
    await signup(visitor,baseURL!,second)
    await visitor.goto(mailbox(second,baseURL!))
    const testQuote=await quote(visitor)
    expect(testQuote.wallet).toBe('test')
    expect(testQuote.trialCredits).toBeUndefined()
    expect((await submit(visitor,q.id)).status()).toBe(404)
    expect((await submit(visitor,testQuote.id)).status()).toBe(402)
  }finally{await other.close()}
  expect(calls()).toBe(0)
  page.once('dialog',d=>d.accept())
  await dock.locator('.generate').click()
  await expect(dock).toContainText('Live Muse · Free trial · 9 images left (1K)')
  expect(calls()).toBe(1)
  const results=await Promise.all([submit(page,q.id),submit(page,q.id)])
  expect(results.every(r=>r.ok())).toBe(true)
  expect(calls()).toBe(2)
  const big=await Promise.all([quote(page,4,'2K'),quote(page,4,'2K')])
  const simultaneous=await Promise.all(big.map(q=>submit(page,q.id)))
  expect(simultaneous.map(r=>r.status()).sort()).toEqual([200,402])
  expect(calls()).toBe(6)
  expect((await quote(page)).trialRemaining).toBe(2)
  const last=await quote(page,2)
  expect((await submit(page,last.id)).ok()).toBe(true)
  expect((await submit(page,(await quote(page)).id)).status()).toBe(402)
  expect(calls()).toBe(8)
  expect(await (await page.request.get('/api/account/wallet')).json()).toMatchObject({available:0,held:0,mode:'test'})
})

test('reset link, matching passwords, sign in, expired link and recovery',async({page,baseURL},info)=>{
  await page.context().setExtraHTTPHeaders({'X-Forwarded-For':'192.0.2.153'})
  const email=randomUUID()+'@example.test'
  const headers={Origin:baseURL!}
  await signup(page,baseURL!,email)
  await page.request.get(mailbox(email,baseURL!))
  await page.request.post('/api/auth/sign-out',{headers,data:{}})
  await page.goto('/reset-password')
  await page.getByLabel('Email address').fill(email)
  await page.getByRole('button',{name:'Send reset link'}).click()
  await expect(page.getByRole('heading')).toHaveText('Check your inbox')
  await page.goto(mailbox(email,baseURL!))
  await expect(page.locator('#password')).toBeVisible()
  const original=page.url()
  await page.reload()
  await expect(page.locator('#password')).toBeVisible()
  await page.screenshot({path:info.outputPath('desktop.png')})
  await page.setViewportSize({width:360,height:740})
  await page.screenshot({path:info.outputPath('mobile.png')})
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
  const next=password+'-changed'
  const reset=async()=>{
    await page.locator('#password').fill(next)
    await page.locator('#confirm').fill(password)
    await page.getByRole('button',{name:'Update password'}).click()
    await expect(page.locator('form').getByRole('alert')).toHaveText(/don’t match/)
    await page.locator('#confirm').fill(next)
    await page.getByRole('button',{name:'Update password'}).click()
  }
  await reset()
  await expect(page.getByRole('heading')).toHaveText('Password updated')
  await expect(page).toHaveURL(baseURL+'/reset-password')
  await page.goto(original)
  await reset()
  await expect(page.getByRole('heading')).toHaveText('Link expired')
  const signin=(pw:string)=>page.request.post('/api/auth/sign-in/email',{headers,data:{email,password:pw}})
  expect((await signin(password)).ok()).toBe(false)
  expect((await signin(next)).ok()).toBe(true)
})
