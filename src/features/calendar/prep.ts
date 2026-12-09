import { differenceInCalendarDays, parseISO } from 'date-fns'
import { PRODUCTS } from '@/mocks/products'
import { formatCompactINR } from '@/lib/format'
import type { Suggestion } from '@/api/suggestions'
import { lastContactOf } from '@/api/meetingLogs'
import type { Client } from '@/types/client'
import type { CalendarEvent } from '@/types/calendar'

export interface PrepPoint {
  tone: 'info' | 'warning' | 'positive'
  text: string
}

export interface PrepLink {
  label: string
  to: string
}

/** Talking points for a client meeting, from what the dashboard knows about the client. */
export function prepPoints(client: Client, event: CalendarEvent, suggestions: Suggestion[], now: Date): PrepPoint[] {
  const pts: PrepPoint[] = []
  if (client.stage === 'lead') {
    pts.push({ tone: 'info', text: 'Still a lead, not on the app yet. Ask them to verify their mobile from the invite SMS.' })
  }
  if (client.stage === 'app') {
    pts.push({ tone: 'info', text: 'On the app but nothing invested through Billions yet. Start with their goals and what they already hold.' })
  }
  if (client.kyc === 'expiring') pts.push({ tone: 'warning', text: 'KYC expires soon. Ask for updated documents on this call.' })
  if (client.kyc === 'pending') pts.push({ tone: 'warning', text: 'KYC isn’t complete. Nothing can be invested until it is.' })
  const last = lastContactOf(client)
  const since = last ? differenceInCalendarDays(now, last) : null
  if (since === null) pts.push({ tone: 'info', text: 'Your first conversation. Introduce yourself and how you can help.' })
  else if (since > 21) pts.push({ tone: 'warning', text: `Last spoke ${since} days ago. Start by catching up.` })
  else pts.push({ tone: 'info', text: `Last spoke ${since === 0 ? 'today' : since === 1 ? 'yesterday' : `${since} days ago`}.` })
  for (const s of suggestions.slice(0, 2)) {
    const p = PRODUCTS.find((x) => x.id === s.productId)
    if (p) {
      const days = differenceInCalendarDays(now, parseISO(s.createdAt))
      pts.push({
        tone: 'info',
        text: `You suggested ${p.name} on their app ${days === 0 ? 'today' : `${days} days ago`}. Check whether they’ve looked at it.`,
      })
    }
  }
  if (client.accredited) pts.push({ tone: 'positive', text: 'Accredited investor: AIF and Cat III options below ₹1 Cr are open to them.' })
  if (client.segment === 'UHNI' && client.stage === 'client')
    pts.push({ tone: 'positive', text: `UHNI with ${formatCompactINR(client.aum)} invested through Billions. Worth discussing PMS or private funds if they aren’t in them.` })
  if (event.agenda) pts.push({ tone: 'info', text: `Agenda: ${event.agenda}` })
  return pts
}

/** Tools worth having open for the meeting's topic. */
export function prepLinks(event: CalendarEvent): PrepLink[] {
  const t = event.title.toLowerCase()
  const links: PrepLink[] = []
  if (t.includes('sip')) links.push({ label: 'SIP calculator', to: '/tools/calculators/sip' })
  if (t.includes('tax')) links.push({ label: 'Capital gains tax', to: '/tools/calculators/capital-gains' })
  if (t.includes('pms')) links.push({ label: 'Compare PMS', to: '/tools/compare?ids=pms-induspeak-leaders,pms-northbridge-quality' })
  if (t.includes('fd')) links.push({ label: 'Compare debt funds', to: '/tools/compare?ids=mf-sahyadri-corpbond,mf-tejas-short' })
  if (t.includes('review') || t.includes('rebalanc')) links.push({ label: 'House view', to: '/research/house-view' })
  if (t.includes('intro') || t.includes('onboarding')) links.push({ label: 'Individual demat onboarding', to: '/onboarding/individual-demat' })
  if (t.includes('proposal')) links.push({ label: 'Goal planner', to: '/tools/calculators/goal' })
  if (links.length === 0) links.push({ label: 'Compare products', to: '/tools/compare' })
  return links
}

const NOTES_KEY = 'rm-dashboard:prep-notes'

export function readPrepNote(eventId: string): string {
  try {
    const raw = localStorage.getItem(NOTES_KEY)
    return raw ? ((JSON.parse(raw) as Record<string, string>)[eventId] ?? '') : ''
  } catch {
    return ''
  }
}

export function savePrepNote(eventId: string, text: string) {
  try {
    const raw = localStorage.getItem(NOTES_KEY)
    const all = raw ? (JSON.parse(raw) as Record<string, string>) : {}
    all[eventId] = text
    localStorage.setItem(NOTES_KEY, JSON.stringify(all))
  } catch {
    // Storage unavailable: the note isn't kept
  }
}
