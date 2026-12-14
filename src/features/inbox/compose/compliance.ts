/**
 * Compliance checks on an email, run live as the RM types and again before
 * send. Blocking issues must be fixed or acknowledged before the email goes.
 */
import type { ComposeDraft, EmailAttachment } from '@/types/inbox'

export const MF_DISCLAIMER = 'Mutual fund investments are subject to market risks, read all scheme related documents carefully.'

/** Our own domain: internal colleagues, not external recipients */
export const OWN_DOMAIN = 'billions.example'

export type IssueLevel = 'block' | 'warn'

export interface ComplianceIssue {
  id: string
  level: IssueLevel
  title: string
  detail: string
  /** One-click fix compose can apply */
  fix?: 'add-disclaimer' | 'mask-ids'
}

const PROMISES: { re: RegExp; phrase: string }[] = [
  { re: /\bguarantee(d|s)?\b/i, phrase: 'guaranteed' },
  { re: /\bassured\b/i, phrase: 'assured' },
  { re: /\brisk[\s-]?free\b/i, phrase: 'risk-free' },
  { re: /\bno risk\b/i, phrase: 'no risk' },
  { re: /\bdouble your money\b/i, phrase: 'double your money' },
  { re: /\bsure[\s-]?shot\b/i, phrase: 'sure-shot' },
  { re: /\bcan(?:'|’)?t lose\b/i, phrase: 'can’t lose' },
]

/** A future return stated as a number, e.g. "will give 15%", "earn 12% a year", "returns of 18% assured" */
const RETURN_PROMISE = /\b(will|shall|going to|sure to|certain to|expected to)\s+(earn|give|return|deliver|grow|make|generate|fetch)\b[^.\n]{0,40}?\d+(\.\d+)?\s?%|\b\d+(\.\d+)?\s?%\s*(returns?|p\.?a\.?|a year|annually)\b[^.\n]{0,20}\b(guaranteed|assured|fixed|every year|certain)\b/i

const MENTIONS_FUNDS = /\b(mutual funds?|funds?|sips?|nav|schemes?|returns?|xirr|portfolio|invest(ed|ing|ment|ments)?|equity|debt|elss)\b/i

const PAN = /\b[A-Z]{5}[0-9]{4}[A-Z]\b/
const AADHAAR = /\b[2-9][0-9]{3}[\s-]?[0-9]{4}[\s-]?[0-9]{4}\b/

/** Rupee amounts, folio/account numbers: client data */
const CLIENT_DATA = /₹\s?\d|\brs\.?\s?\d|\bfolio\b|\bportfolio\b|\bholdings?\b|\bxirr\b/i

const CLIENT_DOC = /statement|proposal|capital gains|holding/i

/** True when the phrase is used, ignoring negations like "does not guarantee" or "is not risk-free" */
function promised(text: string, re: RegExp) {
  const all = new RegExp(re.source, 'gi')
  for (const m of text.matchAll(all)) {
    const before = text.slice(Math.max(0, m.index - 16), m.index)
    if (!/\b(not|no|never|isn['’]t|aren['’]t|nothing is)\s+(be\s+)?$/i.test(before)) return true
  }
  return false
}

const isExternal = (email: string) => !email.toLowerCase().endsWith('@' + OWN_DOMAIN)

export interface CheckInput {
  subject: string
  body: string
  to: ComposeDraft['to']
  cc?: ComposeDraft['cc']
  attachments: EmailAttachment[]
}

export function checkCompliance(e: CheckInput): ComplianceIssue[] {
  const text = `${e.subject}\n${e.body}`
  const out: ComplianceIssue[] = []

  const found = PROMISES.filter((p) => promised(text, p.re)).map((p) => p.phrase)
  if (found.length)
    out.push({
      id: 'promise-words',
      level: 'block',
      title: `Avoid “${found.join('”, “')}”`,
      detail: 'Investments can’t be described as guaranteed, assured or risk-free. Rephrase, e.g. “has historically been less volatile”.',
    })

  const promise = text.match(RETURN_PROMISE)
  if (promise)
    out.push({
      id: 'return-promise',
      level: 'block',
      title: 'Reads as a promise of returns',
      detail: `“${promise[0].trim()}”. Talk about past performance with its period, or what the plan assumes, not what the client will earn.`,
    })

  if (MENTIONS_FUNDS.test(text) && !e.body.toLowerCase().includes(MF_DISCLAIMER.toLowerCase().slice(0, 50)))
    out.push({
      id: 'disclaimer',
      level: 'block',
      title: 'Add the mutual fund risk disclaimer',
      detail: 'The email mentions funds, investments or returns, so it needs the standard disclaimer.',
      fix: 'add-disclaimer',
    })

  const ids: string[] = []
  if (PAN.test(text)) ids.push('a PAN')
  if (AADHAAR.test(text)) ids.push('an Aadhaar number')
  if (ids.length)
    out.push({
      id: 'ids',
      level: 'block',
      title: `The email contains ${ids.join(' and ')}`,
      detail: 'Don’t send identity numbers by email. Mask them (e.g. ABCPX••••K) or ask the client to check the app.',
      fix: 'mask-ids',
    })

  const outsiders = [...e.to.filter((r) => !r.clientId), ...(e.cc ?? [])].filter((r) => isExternal(r.email))
  const hasClientData = CLIENT_DATA.test(text) || e.attachments.some((a) => CLIENT_DOC.test(a.name))
  if (outsiders.length && hasClientData)
    out.push({
      id: 'external',
      level: 'block',
      title: `${outsiders.length === 1 ? outsiders[0].email + ' isn’t' : `${outsiders.length} recipients aren’t`} your client`,
      detail: 'The email carries client details or documents. Check the client has asked you to share them with this person (e.g. their CA) before you send.',
    })

  const blanks = text.match(/\[[a-z][a-z ]{1,30}\]/g)
  if (blanks)
    out.push({ id: 'blanks', level: 'warn', title: 'Fill in the blanks', detail: `${[...new Set(blanks)].slice(0, 4).join(', ')} still need${blanks.length === 1 ? 's' : ''} a value.` })

  return out
}

/** Masks PANs and Aadhaar numbers in place */
export function maskIds(s: string) {
  return s
    .replace(new RegExp(PAN.source, 'g'), (m) => `${m.slice(0, 4)}••••${m.slice(-1)}`)
    .replace(new RegExp(AADHAAR.source, 'g'), (m) => `•••• •••• ${m.replace(/\D/g, '').slice(-4)}`)
}

export function withDisclaimer(body: string) {
  return `${body.trimEnd()}\n\n${MF_DISCLAIMER}`
}

/** Issues that can't be waved through: the disclaimer must be added */
export const MUST_FIX = new Set(['disclaimer'])

/** Blocking issues not yet fixed or acknowledged */
export const openBlocks = (issues: ComplianceIssue[], acks: Set<string>) => issues.filter((i) => i.level === 'block' && (MUST_FIX.has(i.id) || !acks.has(i.id)))
