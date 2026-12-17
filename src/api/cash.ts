/**
 * Cash Available for a client: what's in their linked bank accounts, the
 * Private Capital, IND and US wallets, and liquid products they could turn into
 * cash quickly (arbitrage and liquid funds, liquid ETFs, fixed deposits), less
 * what their Cash Reserve goals ask to keep.
 *
 * Wallet money isn't invested, so it sits outside AUM and net worth; bank
 * accounts and liquid products are holdings and are already counted there.
 */
import { differenceInCalendarDays, format, parseISO } from 'date-fns'
import { accountsOf, goalsOf, holdingsOf } from '@/api/customers'
import { PRODUCTS } from '@/mocks/products'
import { WALLET_TXNS, WALLET_USD_INR, walletBalance, WALLETS_OPEN } from '@/mocks/wallets'
import { CASH_KIND_LABEL, CASH_KINDS, WALLET_KINDS, type CashKind, type CashLine, type CashPosition, type ReserveStatus, type WalletTxn } from '@/types/cash'
import type { Client } from '@/types/client'
import { isCashReserve } from '@/types/engagement'
import type { PortfolioHolding } from '@/types/portfolio'

export { WALLET_USD_INR } from '@/mocks/wallets'

const delay = () => new Promise((r) => setTimeout(r, 200 + Math.random() * 200))

const LIQUID_CATEGORY = new Set(['Liquid', 'Money market', 'Arbitrage'])

/** Arbitrage, liquid and money market funds, and liquid ETFs */
function isLiquidFund(h: PortfolioHolding): boolean {
  if (h.assetClass !== 'mf' && h.assetClass !== 'equity') return false
  const p = h.productId ? PRODUCTS.find((x) => x.id === h.productId) : undefined
  return p ? LIQUID_CATEGORY.has(p.category) : /\b(liquid|arbitrage|money market|overnight)\b/i.test(h.name)
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-')

function fdAccess(h: PortfolioHolding): string {
  if (!h.maturity) return 'Can be broken early at a lower rate'
  const days = differenceInCalendarDays(parseISO(h.maturity), new Date())
  if (days < 0) return `Matured ${format(parseISO(h.maturity), 'd MMM yyyy')}`
  return `Matures ${format(parseISO(h.maturity), 'd MMM yyyy')}; about 1% less interest if broken early`
}

const fundAccess = (h: PortfolioHolding) => (/arbitrage/i.test(h.name) ? '2 to 3 working days' : /etf/i.test(h.name) ? 'Next working day after selling' : 'Next working day')

/** The lines before reserves, in the order a reserve uses them when the RM hasn't picked: banks, then liquid products, then wallets */
function linesOf(c: Client): CashLine[] {
  const holdings = holdingsOf(c.id)
  const expired = new Set(accountsOf(c.id).filter((a) => a.kind === 'Bank account' && a.status === 'expired').map((a) => a.institution))
  const out: CashLine[] = []
  const add = (l: Omit<CashLine, 'reserved'>) => {
    // Two deposits can look alike: keep ids unique
    let id = l.id
    for (let n = 2; out.some((x) => x.id === id); n++) id = `${l.id}-${n}`
    if (Math.round(l.value) > 0) out.push({ ...l, id, reserved: 0 })
  }

  for (const h of holdings.filter((x) => x.assetClass === 'cash'))
    add({ id: `bank-${slug(h.name)}`, kind: 'bank', name: h.name, detail: [h.account, h.ratePct ? `${Number(h.ratePct.toFixed(2))}% a year` : ''].filter(Boolean).join(' · '), value: h.value, access: 'Today', stale: expired.has(h.institution) })
  for (const h of holdings.filter(isLiquidFund))
    add({ id: `fund-${slug(h.name)}`, kind: 'liquid', name: h.name, detail: h.source === 'billions' ? 'With Billions' : h.institution, value: h.value, access: fundAccess(h) })
  for (const h of holdings.filter((x) => x.assetClass === 'fd').sort((a, b) => (a.maturity ?? '').localeCompare(b.maturity ?? '')))
    add({ id: `fd-${slug(h.name)}-${h.maturity ?? ''}`, kind: 'liquid', name: h.name, detail: [h.source === 'billions' ? 'With Billions' : '', h.ratePct ? `${Number(h.ratePct.toFixed(2))}% a year` : ''].filter(Boolean).join(' · '), value: h.value, access: fdAccess(h) })
  for (const w of WALLETS_OPEN.get(c.id) ?? []) {
    const bal = walletBalance(c.id, w)
    const usd = w === 'us' ? bal : undefined
    add({ id: `wallet-${w}`, kind: w, name: CASH_KIND_LABEL[w], detail: w === 'private' ? 'Escrow account' : w === 'ind' ? 'With Dhan' : 'With Dhan in GIFT City', value: usd !== undefined ? Math.round(usd * WALLET_USD_INR) : bal, usd, access: w === 'us' ? '3 to 5 working days to reach an Indian bank' : 'Same working day' })
  }
  return out
}

/** Everything about the client's cash. Synchronous, so lists and insights can use it. */
export function cashOf(c: Client): CashPosition {
  const lines = linesOf(c)
  const reserves: ReserveStatus[] = []
  for (const goal of goalsOf(c.id).filter(isCashReserve)) {
    let left = goal.target
    const from = goal.keptIn?.length ? lines.filter((l) => goal.keptIn!.includes(l.id)) : lines
    for (const l of from) {
      const take = Math.min(left, l.value - l.reserved)
      l.reserved += take
      left -= take
    }
    reserves.push({ goal, covered: goal.target - left, short: left })
  }
  const total = lines.reduce((s, l) => s + l.value, 0)
  const reserved = lines.reduce((s, l) => s + l.reserved, 0)
  const byKind = Object.fromEntries(CASH_KINDS.map((k) => [k, lines.filter((l) => l.kind === k).reduce((s, l) => s + l.value, 0)])) as Record<CashKind, number>
  return {
    lines: [...lines].sort((a, b) => CASH_KINDS.indexOf(a.kind) - CASH_KINDS.indexOf(b.kind)),
    byKind,
    total,
    reserved,
    free: total - reserved,
    reserves,
    wallets: WALLET_KINDS.filter((w) => WALLETS_OPEN.get(c.id)?.includes(w)),
    banksLinked: accountsOf(c.id).some((a) => a.kind === 'Bank account'),
  }
}

/** Wallet transactions, newest first */
export async function getWalletTxns(clientId: string): Promise<WalletTxn[]> {
  await delay()
  return WALLET_TXNS.filter((t) => t.clientId === clientId)
}
