'use client'
import {useEffect,useRef,useState,type FormEvent} from 'react'
import {authClient} from '../../lib/auth-client'
import {useCopy} from '../i18n'
import {AccountIcon} from '../account-icon'
import './reset.css'

function SecretField({name,label,hint,disabled}:{name:string;label:string;hint?:string;disabled:boolean}){
  const t=useCopy()
  const [shown,show]=useState(false)
  return <div className="reset-field">
    <label htmlFor={name}>{label}</label>
    <div className="reset-input">
      <input id={name} name={name} type={shown?'text':'password'} required minLength={10} maxLength={128}
        autoComplete="new-password" spellCheck={false} disabled={disabled} aria-describedby={hint?name+'-hint':undefined}/>
      <button type="button" aria-label={(shown?t('Hide','Masquer'):t('Show','Afficher'))+' · '+label}
        onClick={()=>show(!shown)} aria-controls={name}>
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
          <path d="M2 12Q12 -2 22 12Q12 26 2 12Z"/><circle cx="12" cy="12" r="3"/>
          {shown&&<path d="M3 3l18 18"/>}
        </svg>
      </button>
    </div>
    {hint&&<small id={name+'-hint'}>{hint}</small>}
  </div>
}

type Step='loading'|'request'|'reset'|'sent'|'done'
export default function ResetForm(){
  const t=useCopy()
  const [step,setStep]=useState<Step>('loading')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [expired,setExpired]=useState(false)
  const token=useRef('')
  const title=useRef<HTMLHeadingElement>(null)
  useEffect(()=>{
    const query=new URLSearchParams(location.search)
    token.current=query.get('token')||''
    setExpired(query.has('error'))
    setStep(token.current?'reset':'request')
  },[])
  useEffect(()=>{if(step==='done'||step==='sent')title.current?.focus()},[step])
  function changeStep(next:Step){
    token.current=''
    history.replaceState(null,'','/reset-password')
    setError('');setStep(next)
  }
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    if(busy)return
    const form=new FormData(event.currentTarget)
    setError('')
    const newPassword=String(form.get('password'))
    if(step==='reset'&&newPassword!==form.get('confirm')){
      setError(t('The passwords don’t match.','Les mots de passe ne correspondent pas.'))
      event.currentTarget.querySelector<HTMLInputElement>('#confirm')?.focus()
      return
    }
    setBusy(true)
    try{
      if(step==='request'){
        const result=await authClient.requestPasswordReset({email:String(form.get('email')).trim(),redirectTo:location.origin+'/reset-password'})
        if(result.error)throw Error()
        changeStep('sent')
      }else if(step==='reset'){
        const result=await authClient.resetPassword({token:token.current,newPassword})
        if(result.error){
          if(result.error.code==='INVALID_TOKEN'||result.error.status===400){
            setExpired(true);changeStep('request');return
          }
          throw Error()
        }
        changeStep('done')
      }
    }catch{setError(t('Something went wrong. Try again shortly.','La demande a échoué. Réessaie dans un instant.'))}
    finally{setBusy(false)}
  }
  const [heading,description]={
    loading:['',''],
    reset:[t('New password','Nouveau mot de passe'),t('Choose a new password for your Esquisse account.','Choisis un nouveau mot de passe pour ton compte Esquisse.')],
    request:expired?[t('Link expired','Lien expiré'),t('This link is invalid or has expired. Enter your email to get a new one.','Ce lien est invalide ou expiré. Indique ton e-mail pour en recevoir un nouveau.')]:
      [t('Forgot password?','Mot de passe oublié ?'),t('Enter your account email to receive a reset link.','Indique l’adresse de ton compte pour recevoir un lien de réinitialisation.')],
    sent:[t('Check your inbox','Vérifie tes e-mails'),t('If this email belongs to an account, you’ll receive a reset link. Check your spam folder too.','Si cette adresse est associée à un compte, tu recevras un lien. Pense à vérifier tes spams.')],
    done:[t('Password updated','Mot de passe modifié'),t('You can now sign in with your new password.','Tu peux maintenant te connecter avec ton nouveau mot de passe.')]
  }[step]
  return <main className="reset-shell">
    <div className="reset-wrap">
      <a className="reset-brand" href="/"><img src="/esquisse-logo.png" alt="" width="34" height="34"/>Esquisse</a>
      <section className="reset-panel" aria-labelledby="reset-heading" aria-busy={step==='loading'||busy}>
        <div className="reset-icon"><AccountIcon name={step==='done'||step==='sent'?'check':'keys'}/></div>
        <h1 id="reset-heading" tabIndex={-1} ref={title}>{heading}</h1>
        <p>{description}</p>
        {(step==='request'||step==='reset')&&<form key={step} onSubmit={submit} onInput={()=>setError('')}>
          {step==='reset'?<>
            <SecretField name="password" label={t('New password','Nouveau mot de passe')} hint={t('At least 10 characters','10 caractères minimum')} disabled={busy}/>
            <SecretField name="confirm" label={t('Confirm password','Confirme le mot de passe')} disabled={busy}/>
          </>:<div className="reset-field">
            <label htmlFor="email">{t('Email address','Adresse e-mail')}</label>
            <div className="reset-input"><input id="email" name="email" type="email" autoComplete="email" required maxLength={254} disabled={busy}/></div>
          </div>}
          {error&&<p role="alert">{error}</p>}
          <button type="submit" className="reset-action" disabled={busy}>{busy?t('Please wait…','Un instant…'):step==='reset'?t('Update password','Modifier le mot de passe'):t('Send reset link','Envoyer le lien')} <span aria-hidden="true">→</span></button>
        </form>}
        {step==='done'&&<a className="reset-action" href="/image?model=muse-image-2.0">{t('Return to Studio','Retour au Studio')} →</a>}
        {step==='sent'&&<button className="reset-secondary" onClick={()=>{setExpired(false);changeStep('request')}}>{t('Use another email','Utiliser une autre adresse')}</button>}
      </section>
      {step!=='done'&&<a className="reset-secondary" href="/image">← {t('Back to Studio','Retour au Studio')}</a>}
    </div>
  </main>
}
