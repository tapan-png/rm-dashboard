/**
 * Capital gains tax on sales by an Indian resident individual, FY 2026-27.
 * Rules in force for transfers after 23 July 2024 (unchanged by Budget 2026).
 *
 * Not covered: grandfathering of equity bought before 1 Feb 2018, the 20%
 * with-indexation option for land or buildings bought before 23 July 2024,
 * buyback taxation, and exemptions under sections 54 / 54EC / 54F.
 */
import { addMonths, isAfter, parseISO } from 'date-fns'

export type AssetType =
  | 'equity'
  | 'debt-new'
  | 'debt-old'
  | 'gold-listed'
  | 'gold-other'
  | 'sgb-maturity'
  | 'property'
  | 'unlisted-shares'
  | 'listed-bonds'
  | 'unlisted-bonds'
  | 'foreign-shares'

interface AssetRule {
  label: string
  hint: string
  /** Held longer than this many months = long term. null = always slab rate (or exempt). */
  ltAfterMonths: number | null
  /** Short-term gains taxed at a flat 20% (listed equity) instead of the slab rate */
  stFlat20?: boolean
  /** Long-term gains share the ₹1.25 L yearly exemption (listed equity) */
  equityExemption?: boolean
  exempt?: boolean
}

export const ASSET_RULES: Record<AssetType, AssetRule> = {
  equity: {
    label: 'Listed shares, equity funds and ETFs',
    hint: 'Long term after 12 months: 12.5% above ₹1.25 L a year. Short term: 20%.',
    ltAfterMonths: 12,
    stFlat20: true,
    equityExemption: true,
  },
  'debt-new': {
    label: 'Debt funds bought on or after 1 Apr 2023',
    hint: 'Always taxed at the slab rate, however long they are held.',
    ltAfterMonths: null,
  },
  'debt-old': {
    label: 'Debt funds bought before 1 Apr 2023',
    hint: 'Long term after 24 months: 12.5%, no indexation. Short term: slab rate.',
    ltAfterMonths: 24,
  },
  'gold-listed': {
    label: 'Gold ETFs and SGBs sold on the exchange',
    hint: 'Long term after 12 months: 12.5%. Short term: slab rate.',
    ltAfterMonths: 12,
  },
  'gold-other': {
    label: 'Physical gold and gold mutual funds',
    hint: 'Long term after 24 months: 12.5%. Short term: slab rate.',
    ltAfterMonths: 24,
  },
  'sgb-maturity': {
    label: 'SGBs redeemed with RBI',
    hint: 'Gains on redemption at maturity or early redemption with RBI are tax free.',
    ltAfterMonths: null,
    exempt: true,
  },
  property: {
    label: 'Land and buildings',
    hint: 'Long term after 24 months: 12.5%, no indexation. Short term: slab rate.',
    ltAfterMonths: 24,
  },
  'unlisted-shares': {
    label: 'Unlisted shares (including pre-IPO)',
    hint: 'Long term after 24 months: 12.5%. Short term: slab rate.',
    ltAfterMonths: 24,
  },
  'listed-bonds': {
    label: 'Listed bonds and debentures',
    hint: 'Long term after 12 months: 12.5%. Short term: slab rate.',
    ltAfterMonths: 12,
  },
  'unlisted-bonds': {
    label: 'Unlisted bonds and debentures',
    hint: 'Always taxed at the slab rate.',
    ltAfterMonths: null,
  },
  'foreign-shares': {
    label: 'US and other foreign shares',
    hint: 'Long term after 24 months: 12.5%. Short term: slab rate.',
    ltAfterMonths: 24,
  },
}

export interface Sale {
  id: string
  type: AssetType
  /** ISO dates, yyyy-MM-dd */
  boughtOn: string
  soldOn: string
  cost: number
  saleValue: number
}

export interface CapitalGainsInput {
  sales: Sale[]
  /** Client's slab rate, for gains taxed at slab rates */
  slabRatePct: number
  /** Surcharge rate that applies to the client (capped at 15% on special-rate gains) */
  surchargePct: number
}

export type Bucket = 'st-equity' | 'st-slab' | 'lt-equity' | 'lt-other' | 'exempt'

export interface SaleResult {
  sale: Sale
  gain: number
  term: 'short' | 'long' | 'exempt'
  bucket: Bucket
  /** Rate that applies before set-off, % */
  ratePct: number
}

export interface BucketTotals {
  'st-equity': number
  'st-slab': number
  'lt-equity': number
  'lt-other': number
}

export interface CapitalGainsResult {
  rows: SaleResult[]
  /** Net gains per bucket after setting off losses */
  net: BucketTotals
  ltcgExemptionUsed: number
  /** Long-term equity gains that can still be booked tax free this year */
  ltcgExemptionLeft: number
  tax: number
  surcharge: number
  cess: number
  total: number
  carryForward: { shortTerm: number; longTerm: number }
  exemptGains: number
}

export function classify(sale: Sale, slabRatePct: number): SaleResult {
  const rule = ASSET_RULES[sale.type]
  const gain = sale.saleValue - sale.cost
  if (rule.exempt) return { sale, gain, term: 'exempt', bucket: 'exempt', ratePct: 0 }
  let long = false
  if (rule.ltAfterMonths !== null && sale.boughtOn && sale.soldOn) {
    long = isAfter(parseISO(sale.soldOn), addMonths(parseISO(sale.boughtOn), rule.ltAfterMonths))
  }
  if (long) {
    return {
      sale,
      gain,
      term: 'long',
      bucket: rule.equityExemption ? 'lt-equity' : 'lt-other',
      ratePct: 12.5,
    }
  }
  return {
    sale,
    gain,
    term: 'short',
    bucket: rule.stFlat20 ? 'st-equity' : 'st-slab',
    ratePct: rule.stFlat20 ? 20 : slabRatePct,
  }
}

export function capitalGains(input: CapitalGainsInput): CapitalGainsResult {
  const rows = input.sales.map((s) => classify(s, input.slabRatePct))
  const gains: BucketTotals = { 'st-equity': 0, 'st-slab': 0, 'lt-equity': 0, 'lt-other': 0 }
  let stLoss = 0
  let ltLoss = 0
  let exemptGains = 0
  for (const r of rows) {
    if (r.bucket === 'exempt') {
      exemptGains += r.gain
      continue
    }
    if (r.gain >= 0) gains[r.bucket] += r.gain
    else if (r.term === 'short') stLoss += -r.gain
    else ltLoss += -r.gain
  }

  // Set-off: long-term losses only against long-term gains; short-term losses against either.
  // Use losses on the highest-taxed gains first; long-term equity last, as it has the exemption.
  const net = { ...gains }
  const take = (bucket: keyof BucketTotals, loss: number) => {
    const used = Math.min(net[bucket], loss)
    net[bucket] -= used
    return loss - used
  }
  ltLoss = take('lt-other', ltLoss)
  ltLoss = take('lt-equity', ltLoss)
  const stOrder: (keyof BucketTotals)[] =
    input.slabRatePct > 20 ? ['st-slab', 'st-equity'] : ['st-equity', 'st-slab']
  for (const b of [...stOrder, 'lt-other', 'lt-equity'] as (keyof BucketTotals)[]) stLoss = take(b, stLoss)

  const ltcgExemptionUsed = Math.min(net['lt-equity'], 125000)
  const ltcgExemptionLeft = 125000 - ltcgExemptionUsed
  const slabTax = (net['st-slab'] * input.slabRatePct) / 100
  const specialTax =
    (net['st-equity'] * 20) / 100 + ((net['lt-equity'] - ltcgExemptionUsed + net['lt-other']) * 12.5) / 100
  const tax = slabTax + specialTax
  const surcharge =
    (slabTax * input.surchargePct) / 100 + (specialTax * Math.min(input.surchargePct, 15)) / 100
  const cess = ((tax + surcharge) * 4) / 100
  return {
    rows,
    net,
    ltcgExemptionUsed,
    ltcgExemptionLeft,
    tax,
    surcharge,
    cess,
    total: Math.round(tax + surcharge + cess),
    carryForward: { shortTerm: stLoss, longTerm: ltLoss },
    exemptGains,
  }
}
