/**
 * PMS fee models. SEBI lets a PMS charge a fixed fee, a share of profits over a
 * hurdle (with a high-water mark), or a mix, and the client picks one. The
 * PMS's own standard model comes from the product; the other two are the house's
 * usual equivalents.
 */
import { formatPct } from '@/lib/format'
import type { Product } from '@/types/product'

export type FeeModelId = 'fixed' | 'hybrid' | 'performance'

export interface FeeModel {
  id: FeeModelId
  label: string
  /** % of assets a year */
  fixedPct: number
  /** % of profit above the hurdle */
  sharePct: number
  /** % a year */
  hurdlePct: number
  /** The one this PMS quotes by default */
  standard: boolean
}

const GST = 0.18

export function feeModels(p: Product): FeeModel[] {
  const mixed = !!p.profitSharePct
  const hurdle = p.hurdlePct ?? 10
  return [
    { id: 'fixed', label: 'Fixed fee', fixedPct: mixed ? p.costPct + 1 : p.costPct, sharePct: 0, hurdlePct: 0, standard: !mixed },
    { id: 'hybrid', label: 'Fixed fee and profit share', fixedPct: mixed ? p.costPct : Math.max(0.5, p.costPct - 1), sharePct: p.profitSharePct ?? 15, hurdlePct: hurdle, standard: mixed },
    { id: 'performance', label: 'Profit share only', fixedPct: 0, sharePct: 20, hurdlePct: hurdle, standard: false },
  ]
}

const pct = (n: number) => formatPct(n, 2)

export function feeText(m: FeeModel): string {
  const fixed = `${pct(m.fixedPct)} a year`
  const share = `${pct(m.sharePct)} of profits above ${pct(m.hurdlePct)} a year`
  return m.sharePct === 0 ? fixed : m.fixedPct === 0 ? share : `${fixed} + ${share}`
}

/** First-year fee with GST, ₹, if the portfolio returns `returnPct` before fees */
export function feeAt(m: FeeModel, amount: number, returnPct: number): number {
  const fixed = (amount * m.fixedPct) / 100
  const gain = (amount * returnPct) / 100 - fixed
  const share = Math.max(0, gain - (amount * m.hurdlePct) / 100) * (m.sharePct / 100)
  return Math.round((fixed + share) * (1 + GST))
}
