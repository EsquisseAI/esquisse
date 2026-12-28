import type {DatabaseSync} from 'node:sqlite'
import type {Quote} from './types'
import {walletMode,stancerSelected} from './studio-wallet'
import {museModel} from './studio-image-models'

// Separate from Stripe funds. One grant for this installation, in half credits.
const grant=20
export function trialConfigured(){
  return walletMode()==='test' && !stancerSelected() && !!process.env.ESQUISSE_MUSE_TRIAL_KEY?.trim() &&
    !!process.env.ESQUISSE_MUSE_TRIAL_EMAIL?.trim()
}

export function trialOwner(sql:DatabaseSync,userId:string|null){
  if(!userId||!trialConfigured())return false
  sql.exec(`CREATE TABLE IF NOT EXISTS muse_trial (
    singleton INTEGER PRIMARY KEY CHECK(singleton=1),owner TEXT NOT NULL,
    used INTEGER NOT NULL DEFAULT 0 CHECK(used BETWEEN 0 AND 20)
  ) STRICT`)
  return sql.prepare('SELECT owner FROM muse_trial WHERE singleton=1').get()?.owner===userId
}

export function verifiedTrial(sql:DatabaseSync,user:{id:string;email:string;emailVerified:boolean}){
  if(!trialConfigured()||!user.emailVerified||!user.id||
    user.email.toLowerCase()!==process.env.ESQUISSE_MUSE_TRIAL_EMAIL!.trim().toLowerCase())return false
  if(trialOwner(sql,user.id))return true
  // Never transfer the grant to a newly registered account with a recycled address.
  sql.prepare('INSERT OR IGNORE INTO muse_trial(singleton,owner) VALUES(1,?)').run(user.id)
  return trialOwner(sql,user.id)
}

export function trialRemaining(sql:DatabaseSync,owner:string){
  if(!trialOwner(sql,owner))return 0
  return (grant-Number(sql.prepare('SELECT used FROM muse_trial WHERE owner=?').get(owner)!.used))/2
}

export function trialCost(resolution:string,count:number){
  return (resolution==='2K'?1.5:1)*count
}

// Runs in the generation claim transaction. An uncertain upstream request still
// counts toward the ceiling, even after a crash. A replay never claims twice.
export function claimTrial(sql:DatabaseSync,owner:string,quote:Quote){
  if(!quote.settings || quote.modelId!==museModel.id || quote.api || quote.wallet ||
    quote.supplier!=='ToAPIs'||!trialOwner(sql,owner))return false
  const cost=trialCost(quote.settings.resolution,quote.settings.count)
  if(cost!==quote.trialCredits || cost<=0)return false
  return !!sql.prepare('UPDATE muse_trial SET used=used+? WHERE owner=? AND used+?<=?')
    .run(cost*2,owner,cost*2,grant).changes
}
