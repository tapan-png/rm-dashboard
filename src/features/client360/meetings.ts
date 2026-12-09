/**
 * Meeting notes the client sees on the RM page in their app: a short summary
 * and a to-do list. Each to-do is a feature, an action and (often) a product,
 * so the app can open the right screen, e.g. Invest › Express interest › a PMS.
 */
import { PRODUCTS } from '@/mocks/products'
import type { Product } from '@/types/product'

export type Feature = 'invest' | 'track' | 'allocate' | 'profile' | 'documents' | 'meet'

export interface ActionDef {
  id: string
  label: string
  /** What the item reads like in the app, before the product name */
  verb: string
  /** Product choices for this action, if it needs one */
  products?: () => { id: string; name: string }[]
}

const shelf = (types: Product['type'][]) => () => PRODUCTS.filter((p) => types.includes(p.type) && p.houseView !== 'negative').map((p) => ({ id: p.id, name: p.name }))
const assets = (list: string[]) => () => list.map((a) => ({ id: a, name: a }))

export const FEATURES: Record<Feature, { label: string; actions: ActionDef[] }> = {
  invest: {
    label: 'Invest',
    actions: [
      { id: 'lumpsum', label: 'Lump sum', verb: 'Invest in', products: shelf(['mf', 'sif']) },
      { id: 'sip', label: 'Start a SIP', verb: 'Start a SIP in', products: shelf(['mf']) },
      { id: 'switch', label: 'Switch', verb: 'Switch into', products: shelf(['mf']) },
      { id: 'interest', label: 'Express interest', verb: 'Express interest in', products: shelf(['pms', 'private', 'cat3']) },
    ],
  },
  track: {
    label: 'Track',
    actions: [
      { id: 'aa', label: 'Link with Account Aggregator', verb: 'Track your', products: assets(['Stocks & ETFs', 'Bank accounts', 'NPS']) },
      { id: 'mfc', label: 'Link with MF Central', verb: 'Track your', products: assets(['Mutual funds']) },
      { id: 'manual', label: 'Add by hand', verb: 'Add your', products: assets(['Real estate', 'Gold', 'EPF and PPF', 'Unlisted shares']) },
    ],
  },
  allocate: {
    label: 'Allocate',
    actions: [
      { id: 'review', label: 'Review tailored plan', verb: 'Review your tailored plan' },
      { id: 'rebalance', label: 'Approve rebalance', verb: 'Approve the rebalance' },
    ],
  },
  profile: {
    label: 'Profile',
    actions: [
      { id: 'risk', label: 'Retake risk profile', verb: 'Retake your risk profile' },
      { id: 'nominee', label: 'Add a nominee', verb: 'Add a nominee' },
      { id: 'fatca', label: 'Complete FATCA', verb: 'Complete your FATCA declaration' },
      { id: 'income', label: 'Update income range', verb: 'Update your income range' },
    ],
  },
  documents: {
    label: 'Documents',
    actions: [
      { id: 'sign-pms', label: 'Sign PMS agreement', verb: 'Sign the agreement for', products: shelf(['pms']) },
      { id: 'sign-aif', label: 'Sign AIF documents', verb: 'Sign the fund documents for', products: shelf(['private', 'cat3']) },
      { id: 'form16', label: 'Upload Form 16', verb: 'Upload your Form 16' },
    ],
  },
  meet: {
    label: 'Meet',
    actions: [{ id: 'book', label: 'Book next meeting', verb: 'Book our next meeting' }],
  },
}

export const FEATURE_ORDER = Object.keys(FEATURES) as Feature[]

export interface ActionItem {
  id: string
  /** The client acts in the app; the RM's own items are reminders the client can see */
  owner: 'client' | 'rm'
  feature?: Feature
  action?: string
  product?: string
  /** For the RM's own items, or extra words on a client item */
  text: string
  status: 'open' | 'done'
  doneAt?: string
}

export interface MeetingNote {
  id: string
  clientId: string
  /** Calendar event, or a call logged here without one */
  eventId?: string
  title: string
  at: string
  mode: 'call' | 'video' | 'in-person'
  summary: string
  items: ActionItem[]
  sharedAt?: string
  updatedAt: string
}

/** The line the client reads, e.g. "Express interest in Indus Peak Focused Leaders" */
export function itemLabel(i: ActionItem): string {
  if (i.owner === 'rm' || !i.feature) return i.text
  const a = FEATURES[i.feature].actions.find((x) => x.id === i.action)
  const product = a?.products?.().find((p) => p.id === i.product)?.name
  const base = a ? `${a.verb}${product ? ` ${product}` : ''}` : i.text
  return i.text ? `${base}: ${i.text}` : base
}

/** Feature › action › product, as a breadcrumb */
export function itemPath(i: ActionItem): string | null {
  if (!i.feature) return null
  const a = FEATURES[i.feature].actions.find((x) => x.id === i.action)
  const product = a?.products?.().find((p) => p.id === i.product)?.name
  return [FEATURES[i.feature].label, a?.label, product].filter(Boolean).join(' › ')
}
