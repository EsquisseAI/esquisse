// Playwright server only. Keep the Stripe SDK's serialization and signature checks.
const https=require('node:https')
const {Writable,Readable}=require('node:stream')
const original=https.request
const sessions=new Map()

https.request=function(options,...rest){
  if(options.host!=='api.stripe.com')return original.call(this,options,...rest)
  const headers=new Headers(options.headers)
  if(headers.get('authorization')!=='Bearer rk_test_fixture')throw Error('Unexpected Stripe key')
  let body=''
  const request=new Writable({
    write(chunk,encoding,next){body+=chunk;next()},
    final(done){
      const {pathname}=new URL(options.path,'https://api.stripe.com')
      let result
      if(options.method==='POST' && pathname==='/v1/checkout/sessions'){
        const form=new URLSearchParams(body)
        const order=form.get('client_reference_id')
        const id='cs_test_'+order,intent='pi_'+order
        const amount=Number(form.get('line_items[0][price_data][unit_amount]'))
        if(form.get('metadata[studio_order]')===order && headers.get('idempotency-key')==='studio-'+order &&
          form.get('line_items[0][price_data][currency]')==='usd' && form.get('mode')==='payment' &&
          form.get('success_url')?.endsWith('/top-up?order='+order)){
          result={id,livemode:false,url:'https://checkout.stripe.com/'+id}
          sessions.set(id,{...result,client_reference_id:order,metadata:{studio_order:order},mode:'payment',
            status:'complete',payment_status:'paid',currency:'usd',amount_total:amount,
            payment_intent:{id:intent,status:'succeeded',amount_received:amount,currency:'usd',
              latest_charge:{paid:true,payment_intent:intent,amount_refunded:0}}})
        }
      }else if(options.method==='GET')result=sessions.get(pathname.split('/').pop())
      const response=Readable.from([JSON.stringify(result??{error:{message:'Unexpected Checkout request'}})])
      Object.assign(response,{statusCode:result?200:400,headers:{'content-type':'application/json'},complete:true})
      queueMicrotask(()=>request.emit('response',response))
      done()
    }
  })
  request.setTimeout=()=>request
  return request
}
