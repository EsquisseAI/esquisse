import type { ReferenceInfo } from './types'

// Muse numbers references in upload order. Do not treat email addresses as mentions.
export const imageMention = /(?<![\p{L}\p{N}_@])@image(\d+(?![\p{L}\p{N}_])|\?)/giu
export function missingImage(prompt:string, count:number) {
  for (const [token,n] of prompt.matchAll(imageMention)) {
    if (!Number.isInteger(+n) || +n < 1 || +n > count) return token
  }
}

export function canonicalMentions(prompt:string) {
  return prompt.replace(imageMention, (token,n) => n === '?' ? token : '@Image' + Number(n))
}

export function reindexMentions(prompt:string, before:ReferenceInfo[], after:ReferenceInfo[]) {
  return prompt.replace(imageMention, (token,n) => {
    const ref = before[+n-1]
    if (!ref) return token
    const next = after.findIndex(item => item.id === ref.id && item.digest === ref.digest)
    if (next === +n-1) return token
    return next < 0 ? '@Image?' : '@Image' + (next+1)
  })
}
