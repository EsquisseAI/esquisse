import {test,expect} from '@playwright/test'

test('Touch opens a reference while the date and controls remain visible',async({browser,baseURL})=>{
  const page=await browser.newPage({baseURL,viewport:{width:390,height:844},hasTouch:true,isMobile:true})
  await page.goto('/video?model=HappyWan')
  const sample=page.getByRole('article',{name:'Final Turn'})
  await expect(sample.locator('.vc-caption')).toHaveCSS('opacity','1')
  await expect(sample.locator('.gen-commands')).toHaveCSS('opacity','1')
  await sample.getByRole('button',{name:/Preview Image 1/}).tap()
  const dialog=page.getByRole('dialog',{name:'Reference preview'})
  await expect(dialog.locator('img')).toBeVisible()
  await expect(page.locator('.gen-ref-peek')).toHaveCount(0)
  await dialog.getByRole('button',{name:'Close preview'}).tap()
  await expect(dialog).toHaveCount(0)
  await page.close()
})

test('Publish and remove a private video from local profile Shots',async({page})=>{
  const user={id:'video-owner',name:'Video Owner',email:'video-owner@example.test',createdAt:'2026-01-01T00:00:00Z'}
  await page.route('**/api/auth/get-session*',route=>route.fulfill({json:{user,session:{id:'local',userId:user.id,expiresAt:'2099-01-01T00:00:00Z'}}}))
  await page.route('**/api/studio/gallery',route=>route.fulfill({json:[]}))
  await page.route('**/api/video/happywan*',route=>{
    if(route.request().method()!=='GET')return route.abort()
    if(route.request().url().includes('?file='))return route.fulfill({path:'public/media/coupe.mp4',contentType:'video/mp4'})
    return route.fulfill({json:{plan:'trial',balance:1004800,jobs:[{id:'wan-clip',createdAt:'2026-12-30T14:00:00Z',mode:'References',quality:'720p',seconds:6,ratio:'16:9',prompt:'Golden hour',sound:true,status:'completed',progress:100,charged:480000,maximum:480000}]}})
  })
  const shot=page.getByRole('article',{name:'HappyWan · References'})
  for(const publish of [true,false]){
    await page.goto('/video?model=HappyWan')
    await shot.hover()
    await shot.getByRole('button',{name:'More actions'}).click()
    await shot.getByRole('button',{name:publish?'Publish':'Unpublish',exact:true}).click()
    await page.getByRole('button',{name:publish?'Publish to Shots':'Remove from Shots'}).click()
    await expect(page.getByText(publish?'Published to profile Shots':'Removed from Shots')).toBeVisible()
    await page.goto('/profile')
    await expect(page.getByRole('button',{name:'HappyWan · References.mp4'})).toHaveCount(publish?1:0)
  }
})

for(const width of [390,1440]){
  test('Create Video menu at '+width,async({page,context},info)=>{
    await page.setViewportSize({width,height:820})
    await context.grantPermissions(['clipboard-write','clipboard-read'])
    await page.goto('/video?model=HappyWan')
    const card=page.getByRole('article',{name:'Final Turn'})
    const menu=card.getByRole('group',{name:'Shot actions'})
    const dialog=page.getByRole('dialog')
    const open=async()=>{
      await card.hover()
      await card.getByRole('button',{name:'More actions'}).click()
      await expect(menu).toBeVisible()
    }
    const action=async(name:string)=>{
      await open()
      await menu.getByRole('button',{name,exact:true}).click()
    }
    await expect(card.getByRole('button',{name:'Rerun'})).toHaveText('Rerun')
    await open()
    await expect(menu.getByRole('button')).toHaveText(['Open','Video tools','Reuse','Like','Share','Add to folder','Publish','Download','Delete'])
    await expect.poll(async()=>{
      const r=await menu.boundingBox()
      return !!r&&r.x>=0&&r.y>=0&&r.x+r.width<=width&&r.y+r.height<=820
    }).toBe(true)
    await page.screenshot({path:info.outputPath('actions.jpg')})
    await menu.getByRole('button',{name:'Open',exact:true}).click()
    await expect(dialog.locator('video')).toBeVisible()
    await page.keyboard.press('Escape')
    await action('Like')
    await expect(card.getByRole('button',{name:'Favorite shot'})).toHaveAttribute('aria-pressed','true')
    await page.reload()
    await action('Unlike')
    await expect(card.getByRole('button',{name:'Favorite shot'})).toHaveAttribute('aria-pressed','false')
    await action('Share')
    await dialog.getByRole('button',{name:'Copy local link'}).click()
    expect(await page.evaluate(()=>navigator.clipboard.readText())).toContain('/media/coupe.mp4')
    await action('Add to folder')
    await dialog.getByLabel('Folder name').fill('Review')
    await dialog.getByRole('button',{name:'Create & add'}).click()
    await expect(page.getByText('Added to folder')).toBeVisible()
    await action('Add to folder')
    await expect(dialog.getByRole('button',{name:'Review'})).toBeVisible()
    await page.keyboard.press('Escape')
    await action('Publish')
    await expect(dialog).toContainText('Sign in')
    await page.keyboard.press('Escape')
    const save=page.waitForEvent('download')
    await action('Download')
    expect((await save).suggestedFilename()).toBe('Final Turn.mp4')
    await action('Delete')
    await dialog.getByRole('button',{name:'Cancel'}).click()
    await action('Reuse')
    await expect(page.getByRole('button',{name:'Remove Final Turn.webp'})).toBeVisible()
    await expect(page.getByRole('textbox',{name:'Prompt',exact:true})).toHaveValue(/Track the coupe/)
  })
}
