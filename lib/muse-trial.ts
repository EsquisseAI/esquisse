import type {DatabaseSync} from 'node:sqlite'
import type {Quote} from './types'
import {walletMode,stancerSelected} from './studio-wallet'
import {museModel} from './studio-image-models'

// Separate from Stripe funds. One lifetime grant for the verified trial owner.
const museUnit=4800 // microdollars for a Muse 1K image
const originalHalfUnits=20
// Cumulative provider credits, never an increment applied at startup.
function topUpMicros(){
  const raw=process.env.ESQUISSE_TRIAL_TOPUP_CREDITS?.trim()??''
  return /^[1-9][0-9]{0,7}$/.test(raw)?Number(raw)*5000:0
}
export function trialConfigured(){
  return walletMode()==='test' && !stancerSelected() && !!process.env.ESQUISSE_MUSE_TRIAL_KEY?.trim() &&
    !!process.env.ESQUISSE_MUSE_TRIAL_EMAIL?.trim()
}

export function trialOwner(sql:DatabaseSync,userId:string|null){
  if(!userId||!trialConfigured())return false
  sql.exec(`CREATE TABLE IF NOT EXISTS muse_trial (
    singleton INTEGER PRIMARY KEY CHECK(singleton=1),owner TEXT NOT NULL,
    used INTEGER NOT NULL DEFAULT 0 CHECK(used BETWEEN 0 AND 20)
  ) STRICT;
  CREATE TABLE IF NOT EXISTS studio_trial_slots (
    quote_id TEXT NOT NULL, slot INTEGER NOT NULL CHECK(slot BETWEEN 1 AND 4),
    estimate INTEGER NOT NULL CHECK(estimate>0), PRIMARY KEY (quote_id,slot)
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

// The old Muse counter is read-only. All new requests, including Muse, use
// per-slot reservations so they can exceed the old 20 half-unit SQL limit.
export function remainingMicros(sql:DatabaseSync,owner:string){
  const used=Number(sql.prepare('SELECT used FROM muse_trial WHERE owner=?').get(owner)!.used)
  const slots=sql.prepare(`SELECT coalesce(sum(coalesce(b.usd_micros,s.estimate)),0) AS spent
    FROM studio_trial_slots s LEFT JOIN muse_costs b USING(quote_id,slot)`).get()!
  return Math.max(0,(originalHalfUnits-used)*museUnit/2+topUpMicros()-Number(slots.spent))
}

export function trialRemaining(sql:DatabaseSync,owner:string){
  return trialOwner(sql,owner)?remainingMicros(sql,owner)/museUnit:0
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
  const estimate=cost*museUnit
  if(cost!==quote.trialCredits || cost<=0 || estimate>remainingMicros(sql,owner))return false
  const slots=quote.settings.count
  if(!Number.isInteger(slots)||slots<1||slots>4)return false
  const insert=sql.prepare('INSERT INTO studio_trial_slots(quote_id,slot,estimate) VALUES(?,?,?)')
  for(let slot=1;slot<=slots;slot++)insert.run(quote.id,slot,estimate/slots)
  return true
}
