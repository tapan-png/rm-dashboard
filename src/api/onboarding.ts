/**
 * Fake API for applications: onboarding (demat accounts, AIFs, accreditation)
 * and PMS investments. What the RM starts, sends or moves along is kept in
 * localStorage, on top of the fixtures in src/mocks/onboarding.ts.
 */
import { addDays, addYears, format, parseISO } from 'date-fns'
import { holdingsOf, nudgesOf, profileOf, simulateVerified, updateProfile } from '@/api/customers'
import { change, customerById, KEYS, myCustomers, read, write } from '@/api/customerStore'
import { productById } from '@/api/orders'
import { APPLICATIONS } from '@/mocks/onboarding'
import { seeded } from '@/mocks/products'
import { formatCompactINR } from '@/lib/format'
import type { Client } from '@/types/client'
import { APPLICATION_STEPS, CHANNEL_LABEL, stateOf, type AccreditationFit, type Application, type LinkChannel, type OnboardingRow, type OnboardingType } from '@/types/onboarding'

const delay = () => new Promise((r) => setTimeout(r, 200 + Math.random() * 200))

/** How long a client has to finish their part before the link stops working */
export const LINK_DAYS = 14

type Patch = Partial<Application>

/** Every application, newest first, with what the RM did applied */
export function allApplications(): Application[] {
  const patches = read<Record<string, Patch>>(KEYS.applicationChanges, {})
  return [...APPLICATIONS, ...read<Application[]>(KEYS.applications, [])]
    .map((a) => ({ ...a, ...patches[a.id] }))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

export const applicationsOf = (clientId: string) => allApplications().filter((a) => a.clientId === clientId)
export const applicationById = (id: string) => allApplications().find((a) => a.id === id)

/** Whether the client's link has run out before they finished */
export const linkExpired = (a: Application, now: Date) => !!a.link && stateOf(a) === 'client' && parseISO(a.link.expiresAt) < now

export async function getApplications(): Promise<Application[]> {
  await delay()
  const mine = new Set(myCustomers().map((c) => c.id))
  return allApplications().filter((a) => mine.has(a.clientId))
}

function patch(id: string, fn: (a: Application) => Patch): Application {
  const a = applicationById(id)
  if (!a) throw new Error('This application isn’t here any more.')
  const all = read<Record<string, Patch>>(KEYS.applicationChanges, {})
  // undefined doesn't survive JSON, so a cleared blocker is stored as an empty string
  all[id] = { ...all[id], ...fn(a), updatedAt: new Date().toISOString() }
  write(KEYS.applicationChanges, all)
  return applicationById(id)!
}

const newLink = (channel: LinkChannel) => ({ channel, sentAt: new Date().toISOString(), expiresAt: addDays(new Date(), LINK_DAYS).toISOString() })

export type NewApplication = Pick<Application, 'type' | 'clientId' | 'holder' | 'productId' | 'amount' | 'details'> & {
  channel: LinkChannel
  /** Steps the RM already did with the client */
  step?: number
}

/** Starts an application and sends the client the link for their part. */
export async function startApplication({ channel, step = 0, ...input }: NewApplication): Promise<Application> {
  await delay()
  const seq = read<number>(KEYS.applicationSeq, 1300) + 1
  write(KEYS.applicationSeq, seq)
  const at = new Date().toISOString()
  const a: Application = {
    ...input,
    id: crypto.randomUUID(),
    ref: `${input.type === 'pms' ? 'PMS' : 'ONB'}-26-${seq}`,
    step,
    link: newLink(channel),
    startedAt: at,
    updatedAt: at,
    history: [{ at, text: `You started it and sent the link by ${CHANNEL_LABEL[channel]}` }],
  }
  write(KEYS.applications, [...read<Application[]>(KEYS.applications, []), a])
  return a
}

/** Sends the link again, which also restarts its validity. */
export async function resendLink(id: string, channel: LinkChannel): Promise<Application> {
  await delay()
  return patch(id, (a) => ({ link: newLink(channel), history: [...a.history, { at: new Date().toISOString(), text: `You sent the link again by ${CHANNEL_LABEL[channel]}` }] }))
}

/** The current step is done: by the RM, or (in the demo) by the client or the partner. */
export async function completeStep(id: string): Promise<Application> {
  await delay()
  const before = applicationById(id)
  const a = patch(id, (x) => {
    const steps = APPLICATION_STEPS[x.type]
    const now = new Date().toISOString()
    return {
      step: x.step + 1,
      blocker: '',
      link: x.link && !x.link.openedAt && steps[x.step]?.owner === 'client' ? { ...x.link, openedAt: now } : x.link,
      history: [...x.history, { at: now, text: `Done: ${steps[x.step]?.label ?? 'step'}` }],
    }
  })
  // Doing anything on the link means they verified their mobile, so a lead has joined the app
  const who = customerById(a.clientId)
  if (who?.stage === 'lead' && before && APPLICATION_STEPS[a.type][before.step]?.owner === 'client') await simulateVerified(a.clientId)
  // Finishing changes what the rest of the app knows about them
  if (before && stateOf(before) !== 'done' && stateOf(a) === 'done' && !a.holder) {
    if (a.type === 'accreditation') change(a.clientId, { accredited: true })
    if (a.type === 'individual-demat' || a.type === 'nri-demat') {
      change(a.clientId, { kyc: 'verified' })
      const rnd = seeded('demat-' + a.id)
      const digits = (n: number) => Array.from({ length: n }, () => Math.floor(rnd() * 10)).join('')
      await updateProfile(a.clientId, { demat: { clientId: `19${digits(8)}`, ucc: `B${digits(7)}`, ckycId: digits(14), depository: 'CDSL', segments: ['Equity'], sellAuthorisation: 'Not set up' } })
    }
  }
  return a
}

/** Stops an application; the client's link no longer works. */
export async function stopApplication(id: string): Promise<Application> {
  await delay()
  const at = new Date().toISOString()
  return patch(id, (a) => ({ withdrawnAt: at, history: [...a.history, { at, text: 'You stopped it. The link no longer works' }] }))
}

/* ---------- Accreditation ---------- */

/** Certificates last two years when the client qualifies on last year's numbers */
const CERTIFICATE_YEARS = 2

/** SEBI's tests, ₹. At least half of the net worth has to be in financial assets. */
export const ACCREDITED = { netWorth: 7.5e7, income: 2e7, mixedNetWorth: 5e7, mixedIncome: 1e7, body: 5e8 }

/**
 * Whether someone could be accredited, from the assets they track. Income isn't
 * known here, so those who pass only with a ₹1 Cr income come back as "likely".
 */
export function accreditationFit(c: Client): AccreditationFit | null {
  if (c.accredited || c.stage === 'lead' || c.relation === 'child') return null
  const hs = holdingsOf(c.id)
  const netWorth = hs.reduce((s, h) => s + h.value, 0)
  const financial = hs.filter((h) => h.assetClass !== 'gold').reduce((s, h) => s + h.value, 0)
  if (c.entity === 'company' || c.entity === 'llp') return netWorth >= ACCREDITED.body ? { fit: 'eligible', netWorth, why: 'Net worth of ₹50 Cr or more' } : null
  if (netWorth >= ACCREDITED.netWorth && financial >= ACCREDITED.netWorth / 2) return { fit: 'eligible', netWorth, why: 'Net worth of ₹7.5 Cr or more, at least half in financial assets' }
  if (netWorth >= ACCREDITED.mixedNetWorth && financial >= ACCREDITED.mixedNetWorth / 2) return { fit: 'likely', netWorth, why: 'Net worth of ₹5 Cr or more. Needs a yearly income of ₹1 Cr or more too, so ask them' }
  return null
}

export const accreditationNudged = (clientId: string) =>
  nudgesOf(clientId)
    .filter((n) => n.kind === 'accreditation')
    .sort((a, b) => b.at.localeCompare(a.at))[0]?.at

/** When an accredited client's certificate was issued and runs out. Counted back from the demo's "today", so it doesn't move. */
const DEMO_TODAY = parseISO('2026-12-09')
function certificateOf(c: Client): { issued: string; expires: string } {
  const done = applicationsOf(c.id).find((a) => a.type === 'accreditation' && !a.holder && stateOf(a) === 'done')
  // Issued within the last 2 years, so none has lapsed
  const issued = done ? parseISO(done.updatedAt) : addDays(DEMO_TODAY, -Math.floor(20 + seeded('cert-' + c.id)() * 700))
  return { issued: format(issued, 'yyyy-MM-dd'), expires: format(addYears(issued, CERTIFICATE_YEARS), 'yyyy-MM-dd') }
}

/* ---------- The list on each onboarding page ---------- */

const isPerson = (c: Client) => !c.entity && c.relation !== 'huf'
const isNri = (c: Client) => isPerson(c) && profileOf(c).residency === 'NRI'
const isMinor = (c: Client, now: Date) => isPerson(c) && addYears(parseISO(profileOf(c).dob), 18) > now
/** Demat opened a few days after they joined the app */
const openedOn = (c: Client) => format(addDays(parseISO(c.joinedAt ?? c.assignedAt), 2 + Math.floor(seeded('opened-' + c.id)() * 8)), 'yyyy-MM-dd')

const parentOf = (c: Client) => myCustomers().find((x) => x.householdId && x.householdId === c.householdId && (x.relation === 'self' || x.relation === undefined) && x.id !== c.id)

/** Everyone who is, could be or is being onboarded for this type. */
function rowsFor(type: OnboardingType, now: Date): OnboardingRow[] {
  const people = myCustomers().filter((c) => c.stage !== 'lead')
  const mine = new Set(myCustomers().map((c) => c.id))
  const apps = allApplications().filter((a) => a.type === type && mine.has(a.clientId) && !a.withdrawnAt)
  const open = apps.filter((a) => stateOf(a) !== 'done')
  const role = type === 'minor-demat' ? 'Guardian' : type === 'huf-demat' ? 'Karta' : 'Through'
  const rows: OnboardingRow[] = open.map((a) => {
    const c = customerById(a.clientId)!
    return { id: a.id, clientId: c.id, name: a.holder ?? c.name, via: a.holder ? `${role}: ${c.name}` : undefined, status: 'progress', application: a }
  })
  // Finished here for someone who isn't a customer record of their own yet (a minor, an HUF)
  for (const a of apps.filter((x) => stateOf(x) === 'done' && x.holder))
    rows.push({ id: a.id, clientId: a.clientId, name: a.holder!, via: `${role}: ${customerById(a.clientId)?.name}`, status: 'onboarded', application: a, since: format(parseISO(a.updatedAt), 'yyyy-MM-dd'), detail: 'CDSL, through Dhan' })

  const busy = new Set(open.filter((a) => !a.holder).map((a) => a.clientId))
  const finished = (c: Client) => apps.find((a) => a.clientId === c.id && !a.holder && stateOf(a) === 'done')
  const demat = (list: Client[], extra?: (c: Client) => Partial<OnboardingRow>) => {
    for (const c of list) {
      if (busy.has(c.id)) continue
      const d = profileOf(c).demat
      const done = finished(c)
      if (d) rows.push({ id: c.id, clientId: c.id, name: c.name, status: 'onboarded', application: done, since: done ? format(parseISO(done.updatedAt), 'yyyy-MM-dd') : openedOn(c), detail: `CDSL ••${d.clientId.slice(-4)}, through Dhan`, ...extra?.(c) })
      else rows.push({ id: c.id, clientId: c.id, name: c.name, status: 'not-started', note: c.kyc === 'pending' ? 'KYC isn’t complete; the link covers it' : 'On the app, no demat account yet', ...extra?.(c) })
    }
  }

  if (type === 'individual-demat')
    demat(
      people.filter((c) => isPerson(c) && !isNri(c) && !isMinor(c, now)),
      (c) => (c.relation === 'child' && !profileOf(c).demat ? { note: `Turned 18 on ${format(addYears(parseISO(profileOf(c).dob), 18), 'd MMM yyyy')}, so needs their own account` } : {}),
    )
  if (type === 'minor-demat')
    demat(
      people.filter((c) => isMinor(c, now)),
      (c) => ({ via: parentOf(c) ? `Guardian: ${parentOf(c)!.name}` : undefined, note: `Turns 18 on ${format(addYears(parseISO(profileOf(c).dob), 18), 'd MMM yyyy')}` }),
    )
  if (type === 'huf-demat') demat(people.filter((c) => c.relation === 'huf'), (c) => ({ via: parentOf(c) ? `Karta: ${parentOf(c)!.name}` : undefined }))
  if (type === 'nri-demat') demat(people.filter(isNri), (c) => ({ note: `NRI · ${profileOf(c).address.city} address in India` }))

  if (type === 'aif')
    for (const c of people) {
      const held = holdingsOf(c.id).filter((h) => h.source === 'billions' && (h.assetClass === 'private' || h.assetClass === 'cat3' || (h.assetClass === 'startups' && /fund/i.test(h.name))))
      if (held.length) {
        const value = held.reduce((s, h) => s + h.value, 0)
        rows.push({ id: c.id, clientId: c.id, name: c.name, status: 'onboarded', since: held.map((h) => h.since).sort()[0], detail: `${held.length === 1 ? held[0].name : `${held.length} funds`} · ${formatCompactINR(value)}` })
      } else if (finished(c)) {
        const a = finished(c)!
        rows.push({ id: a.id, clientId: c.id, name: c.name, status: 'onboarded', application: a, since: format(parseISO(a.updatedAt), 'yyyy-MM-dd'), detail: `${productById(a.productId ?? '')?.name ?? 'AIF'} · ${formatCompactINR(a.amount ?? 0)}` })
      } else if (c.accredited && !busy.has(c.id)) rows.push({ id: c.id, clientId: c.id, name: c.name, status: 'not-started', note: 'Accredited, holds no AIF with Billions' })
    }

  if (type === 'accreditation')
    for (const c of people) {
      if (busy.has(c.id)) continue
      if (c.accredited) {
        const cert = certificateOf(c)
        rows.push({ id: c.id, clientId: c.id, name: c.name, status: 'onboarded', since: cert.issued, expires: cert.expires, detail: 'Accredited investor' })
        continue
      }
      const fit = accreditationFit(c)
      if (fit) rows.push({ id: c.id, clientId: c.id, name: c.name, status: 'not-started', accreditation: fit, note: fit.why })
    }
  return rows
}

export async function getOnboardingRows(type: OnboardingType, now: Date): Promise<OnboardingRow[]> {
  await delay()
  return rowsFor(type, now)
}
