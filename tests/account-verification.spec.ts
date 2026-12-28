import {expect,test} from '@playwright/test'

for(const width of [1440,320]){
  test('signed-in email verification at '+width+'px', async({page,baseURL},testInfo)=>{
    await page.setViewportSize({width,height:860})
    let verified=false, attempts=0
    const email='profile@example.test'
    const fr=width===320
    if(fr)await page.addInitScript(()=>localStorage.setItem('esquisse.profile.language','fr'))
    const sends:unknown[]=[]
    await page.route('**/api/**',route=>{
      const path=new URL(route.request().url()).pathname
      if(path==='/api/auth/get-session')return route.fulfill({json:{
        user:{id:'profile',name:'Alex',email,emailVerified:verified},
        session:{id:'profile',userId:'profile',expiresAt:'2099-01-01T00:00:00Z'}
      }})
      if(path==='/api/auth/providers')return route.fulfill({json:{mail:true,deletion:true}})
      if(path==='/api/auth/list-accounts')return route.fulfill({json:[]})
      if(path==='/api/auth/send-verification-email'){
        sends.push(route.request().postDataJSON())
        if(++attempts===1)return route.fulfill({status:503,json:{message:'Offline'}})
        return route.fulfill({json:{status:true}})
      }
      return route.fulfill({status:401,json:{}})
    })
    await page.goto('/me/settings')
    const identity=page.locator('.ms-identity')
    const button=identity.getByRole('button',{name:fr?/Renvoyer l’e-mail de vérification/:/Resend verification email/})
    await expect(button).toBeVisible()
    await expect(identity.locator('.ms-verified')).toHaveText(fr?'Non vérifiée':'Unverified')
    expect(sends).toHaveLength(0)
    expect(await identity.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true)
    await identity.screenshot({path:testInfo.outputPath('identity.png')})
    await button.click()
    await expect(identity.getByRole('alert')).toBeVisible()
    await button.click()
    await expect(identity.getByRole('status')).toBeVisible()
    await expect(identity.locator('.ms-resend')).toBeDisabled()
    expect(sends).toEqual(Array(2).fill({email,callbackURL:baseURL+'/me/settings'}))
    await page.reload()
    await expect(identity.locator('.ms-resend')).toBeDisabled()
    verified=true
    await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
    await expect(identity.locator('.ms-verified')).toHaveText(fr?'Vérifiée':'Verified')
    await expect(identity.locator('.ms-resend')).toHaveCount(0)
    expect(sends).toHaveLength(2)
  })
}
