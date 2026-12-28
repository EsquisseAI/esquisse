import {test,expect,type Page} from '@playwright/test'
import {randomUUID} from 'node:crypto'
import {readFileSync} from 'node:fs'
import path from 'node:path'
import Stripe from 'stripe'
import sharp from 'sharp'
import {viaToAPIs} from '../lib/studio-image-models'

test('verified account → Stripe return and duplicate hooks → private Muse draft and gallery',async({page,browser,baseURL})=>{
  test.skip(process.env.ESQUISSE_TEST_WALLET!=='stripe'||!viaToAPIs)
  const headers={Origin:baseURL!}
  const wallet=async(p:Page)=>await (await p.request.get('/api/account/wallet')).json()
  const prompt='Light through an amber glass'
  const password='local-studio-test-password'
  const signUp=async(p:Page)=>{
    const email=randomUUID()+'@example.test'
    await p.goto('/image?model=muse-image-2.0')
    const dock=p.locator('.creation-dock')
    if(p===page){
      await dock.locator('#prompt').fill(prompt)
      await dock.getByRole('button',{name:'More images'}).click()
    }
    await dock.getByRole('button',{name:/Sign in/}).click()
    const dialog=p.getByRole('dialog')
    await dialog.getByRole('button',{name:'Create an account'}).click()
    await dialog.getByLabel('Display name').fill('Trial')
    await dialog.getByLabel('Email address').fill(email)
    await dialog.getByLabel('Password').fill(password)
    const signup=p.waitForResponse(r=>r.url().endsWith('/api/auth/sign-up/email'))
    await dialog.getByRole('button',{name:'Create account',exact:true}).click()
    expect((await signup).status()).toBe(200)
    await expect(dialog.getByRole('status')).toBeVisible()
    expect((await p.request.get('/api/account/wallet')).status()).toBe(401)
    await expect(dock.locator('#prompt')).toHaveValue(p===page?prompt:'')
    await expect(dialog.getByRole('status')).toContainText('Check your email')
    const messages=readFileSync(path.join(process.env.ESQUISSE_TEST_DATA_DIR!,'mail.jsonl'),'utf8')
      .trim().split('\n').map(line=>JSON.parse(line))
    const url=new URL(messages.find(m=>m.to[0]===email).text.split('\n\n')[1])
    expect(url.origin).toBe(baseURL)
    await p.goto(url.href)
    await expect(dock.getByRole('button',{name:/Top up/})).toBeVisible()
    expect(await wallet(p)).toMatchObject({available:0,provider:'stripe',mode:'test'})
    return email
  }
  const email=await signUp(page)
  await expect(page.locator('#prompt')).toHaveValue(prompt)
  await page.getByRole('button',{name:'References',exact:true}).click()
  const buffer=await sharp({create:{width:96,height:64,channels:3,background:'#bf6810'}}).png().toBuffer()
  await page.getByLabel('Import reference images').setInputFiles({name:'amber.png',mimeType:'image/png',buffer})
  const attached=page.locator('.attached-refs').getByRole('button',{name:'Remove amber.png'})
  await expect(attached).toBeVisible()
  await page.keyboard.press('Escape')
  await page.route('https://checkout.stripe.com/**',r=>r.fulfill({contentType:'text/html',body:'Offline Checkout'}))
  await page.locator('.creation-dock .generate').click()
  await expect(page.getByRole('link',{name:/Resume my creation/})).toBeVisible()
  const checkout=page.waitForRequest(r=>r.url().endsWith('/api/account/wallet')&&r.method()==='POST')
  await page.getByRole('button',{name:'Stripe · Test'}).click()
  const order=(await checkout).postDataJSON().id
  await expect(page).toHaveURL('https://checkout.stripe.com/cs_test_'+order)
  const data=JSON.stringify({type:'checkout.session.completed',livemode:false,
    data:{object:{metadata:{studio_order:order},payment_status:'paid'}}})
  const signature=new Stripe('rk_test_fixture').webhooks.generateTestHeaderString({payload:data,secret:'whsec_fixture'})
  const hook=(sig:string)=>page.request.post('/api/stripe/webhook',{data,headers:{'stripe-signature':sig}})
  expect((await hook('bad')).status()).toBe(400)
  expect((await wallet(page)).available).toBe(0)
  expect((await hook(signature)).ok()).toBe(true)
  expect((await wallet(page)).available).toBe(5000000)
  await page.goto('/top-up?order='+order)
  await expect(page.getByText(/Test payment confirmed/)).toBeVisible()
  expect((await hook(signature)).ok()).toBe(true)
  expect((await wallet(page)).available).toBe(5000000)
  await page.getByRole('link',{name:/Resume my creation/}).click()
  await expect(page.locator('#prompt')).toHaveValue(prompt)
  await expect(attached).toBeVisible()
  await expect(page.getByRole('button',{name:'Insert @Image1'}).locator('img')).toBeVisible()
  const generate=page.locator('.creation-dock .generate')
  await expect(generate).toContainText('Generate 2')
  page.once('dialog',d=>d.dismiss())
  await generate.click()
  expect((await wallet(page)).available).toBe(5000000)
  page.once('dialog',d=>d.accept())
  await generate.click()
  await expect(page.getByRole('link',{name:'Download PNG'})).toHaveCount(2)
  expect(await wallet(page)).toMatchObject({available:4987000,held:0})
  const gallery=async(p:Page)=>await (await p.request.get('/api/studio/gallery')).json()
  const results=await gallery(page)
  expect(results).toHaveLength(2)
  const other=await browser.newContext({baseURL})
  try{
    const visitor=await other.newPage()
    await signUp(visitor)
    await expect(visitor.locator('#prompt')).toHaveValue('')
    expect(await gallery(visitor)).toEqual([])
    const confirm=await visitor.request.post('/api/account/wallet',{headers,data:{action:'confirm',id:order}})
    expect(await confirm.json()).toMatchObject({paid:false})
    for(const {id} of results){
      for(const field of ['image','receipt'])
        expect((await visitor.request.get('/api/studio/'+field+'?id='+id)).status()).toBe(404)
    }
    expect((await wallet(visitor)).available).toBe(0)
  }finally{await other.close()}
  await page.request.post('/api/auth/sign-out',{headers,data:{}})
  expect((await page.request.get('/api/account/wallet')).status()).toBe(401)
  expect((await page.request.post('/api/auth/sign-in/email',{headers,data:{email,password}})).ok()).toBe(true)
  expect(await wallet(page)).toMatchObject({available:4987000,held:0})
  expect(await gallery(page)).toEqual(results)
  for(const {id} of results){
    const file=await page.request.get('/api/studio/image?download=1&id='+id)
    expect((await file.body()).subarray(1,4).toString()).toBe('PNG')
  }
  // An existing user signs back in from the mobile editor with a fresh draft.
  await page.request.post('/api/auth/sign-out',{headers,data:{}})
  await page.setViewportSize({width:390,height:844})
  await page.goto('/image?model=muse-image-2.0')
  const dock=page.locator('.creation-dock')
  await dock.locator('#prompt').fill('Evening light')
  await dock.getByRole('button',{name:'Resolution: 1K'}).click()
  await dock.getByRole('menuitemradio',{name:'2K'}).click()
  await dock.getByRole('button',{name:/Sign in/}).click()
  const login=page.getByRole('dialog')
  await login.getByLabel('Email address').fill(email)
  await login.getByLabel('Password').fill(password)
  await login.getByRole('button',{name:'Sign in',exact:true}).click()
  await expect(dock.getByRole('button',{name:/^Generate/})).toBeEnabled()
  await expect(dock.locator('#prompt')).toHaveValue('Evening light')
  await expect(dock.getByRole('button',{name:'Resolution: 2K'})).toBeVisible()
  expect((await wallet(page)).available).toBe(4987000)
})
