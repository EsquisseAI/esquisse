import {test,expect} from '@playwright/test'
test('Review portrait HappyWan shot and reuse with no submission',async({page,context})=>{
  await context.grantPermissions(['clipboard-write','clipboard-read'])
  const api='/api/video/happywan'
  const posts:string[]=[]
  await page.route('**/api/auth/get-session*',route=>route.fulfill({json:{user:{id:'local-test',name:'Test',email:'test@example.test'},session:{id:'mock',userId:'local-test'}}}))
  const prompt='Track @Video 1 through the park. Keep the warm sunset light from @Image 2 and preserve the original camera movement.'
  await page.route('**/api/video/happywan*',route=>{
    if(route.request().method()==='POST'){posts.push(api);return route.abort()}
    if(route.request().url().includes('?file='))return route.fulfill({path:'public/motion/glide.mp4',contentType:'video/mp4'})
    return route.fulfill({json:{plan:'trial',balance:1004800,jobs:[{id:'wan-test',createdAt:'2026-12-30T14:00:00Z',mode:'References',quality:'720p',seconds:6,ratio:'Auto',prompt,sound:true,status:'completed',progress:100,charged:480000,maximum:480000}]}})
  })
  await page.goto('/video?model=HappyWan')
  const card=page.getByRole('article',{name:'HappyWan · References'})
  await expect(card).toContainText('9:16')
  for(const width of [1440,940,390]){
    await page.setViewportSize({width,height:900})
    await card.scrollIntoViewIfNeeded()

    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    const panel=(await card.locator('aside').boundingBox())!
    const stage=(await card.locator('.vc-stage').boundingBox())!
    if(width>760)expect(panel.x).toBeGreaterThan(stage.x+stage.width-1)
    else expect(panel.y).toBeGreaterThan(stage.y+stage.height-1)
  }
  await card.hover()
  await card.getByRole('button',{name:'More actions'}).click()
  await card.getByRole('button',{name:'Video tools'}).click()
  await card.getByRole('button',{name:'Copy prompt text',exact:true}).click()
  await expect(card.getByText('Prompt copied')).toBeVisible()
  expect(await page.evaluate(()=>navigator.clipboard.readText())).toBe(prompt)
  await card.hover()
  await card.getByRole('button',{name:'Copy',exact:true}).click()
  await expect(page.locator('#vc-prompt')).toHaveValue(prompt)
  expect(posts).toHaveLength(0)
})
