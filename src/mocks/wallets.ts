/**
 * Wallet transactions for each invested client: the Private Capital Wallet, the
 * IND Wallet (Indian stocks) and the US Wallet. Balances come from the
 * transactions, so the two always agree. Money in a wallet isn't invested yet,
 * so it isn't part of AUM or net worth. Fictional.
 */
import { addMinutes, format, subDays } from 'date-fns'
import { CLIENTS } from '@/mocks/clients'
import { HOLDINGS } from '@/mocks/portfolio'
import { seeded } from '@/mocks/products'
import type { WalletKind, WalletTxn, WalletTxnKind } from '@/types/cash'

const TODAY = new Date(2026, 11, 9)
/** ₹ per US dollar, as in US Strategies */
export const WALLET_USD_INR = 84.2
const STOCKS = ['HDFC Bank', 'Reliance Industries', 'Infosys', 'ICICI Bank', 'TCS', 'Larsen & Toubro', 'ITC', 'Titan', 'Bharti Airtel', 'Sun Pharma']
const US = ['NVIDIA', 'Microsoft', 'Apple', 'Alphabet', 'Amazon', 'Vanguard S&P 500 ETF']

const PREFIX: Record<WalletKind, string> = { private: 'PCW', ind: 'INW', us: 'USW' }

type Entry = [WalletTxnKind, string, number]

export const WALLET_TXNS: WalletTxn[] = []
/** Wallets each client has opened */
export const WALLETS_OPEN = new Map<string, WalletKind[]>()

const BALANCES = new Map<string, number>()

/** Plays `n` entries forward over the last `days` days, keeping the balance at zero or more */
function play(clientId: string, wallet: WalletKind, n: number, days: number, next: (balance: number, i: number, rnd: () => number) => Entry) {
  const rnd = seeded(`wallet-${wallet}-${clientId}`)
  const gaps = Array.from({ length: n }, () => 0.3 + rnd())
  const span = gaps.reduce((a, b) => a + b, 0)
  // The last entry lands some time in the past two weeks
  const offset = Math.floor(rnd() * 13)
  let balance = 0
  let gone = 0
  for (let i = 0; i < n; i++) {
    gone += gaps[i]
    const [kind, text, raw] = next(balance, i, rnd)
    const amount = wallet === 'us' ? Math.round(raw * 100) / 100 : Math.round(raw)
    balance = Math.round((balance + amount) * 100) / 100
    const at = addMinutes(subDays(TODAY, offset + Math.round(days * (1 - gone / span))), 560 + Math.floor(rnd() * 340))
    WALLET_TXNS.push({ id: `w-${wallet}-${clientId}-${i}`, ref: `${PREFIX[wallet]}${format(at, 'yyMMdd')}${100 + Math.floor(rnd() * 899)}`, clientId, wallet, at: format(at, "yyyy-MM-dd'T'HH:mm:ss"), kind, text, amount, balance })
  }
  BALANCES.set(`${wallet}-${clientId}`, balance)
}

const step = (n: number, to: number) => Math.max(to, Math.round(n / to) * to)
const of = <T,>(rnd: () => number, list: T[]) => list[Math.floor(rnd() * list.length)]

for (const c of CLIENTS) {
  if (c.stage !== 'client') continue
  const held = HOLDINGS.filter((h) => h.clientId === c.id && h.source === 'billions')
  const bank = HOLDINGS.find((h) => h.clientId === c.id && h.assetClass === 'cash')?.institution ?? 'HDFC Bank'
  const open: WalletKind[] = []

  // Private markets: money goes in before a drawdown and comes back as distributions
  const privates = [...new Set(held.filter((h) => ['private', 'startups', 'preipo'].includes(h.assetClass)).map((h) => h.name))]
  if (c.accredited) {
    open.push('private')
    const base = step(c.aum * 0.012, 100000)
    play(c.id, 'private', privates.length ? 7 : 2, 250, (bal, i, rnd) => {
      if (i === 0 || bal < base * 0.4) return ['added', `From ${bank} by RTGS`, step(base * (0.9 + rnd() * 0.8), 50000)]
      const name = privates.length ? of(rnd, privates) : undefined
      if (name && rnd() < 0.5) return ['drawdown', name, -step(bal * (0.3 + rnd() * 0.4), 10000)]
      if (name && rnd() < 0.5) return ['distribution', name, step(base * (0.06 + rnd() * 0.12), 1000)]
      return ['added', `From ${bank} by RTGS`, step(base * (0.3 + rnd() * 0.4), 50000)]
    })
  }

  // Indian stocks: opens with the demat account
  open.push('ind')
  const lot = Math.min(1500000, Math.max(40000, c.aum * 0.004))
  play(c.id, 'ind', 9 + Math.floor(seeded('wallet-n-' + c.id)() * 8), 200, (bal, i, rnd) => {
    const r = rnd()
    if (i === 0 || bal < lot * 0.25) return ['added', `From ${bank} by ${lot > 200000 ? 'net banking' : 'UPI'}`, step(lot * (0.8 + rnd()), 5000)]
    if (r < 0.4) return ['bought', of(rnd, STOCKS), -(bal * (0.25 + rnd() * 0.5))]
    if (r < 0.6) return ['sold', of(rnd, STOCKS), lot * (0.2 + rnd() * 0.7)]
    if (r < 0.78) return ['dividend', of(rnd, STOCKS), lot * (0.005 + rnd() * 0.02)]
    if (r < 0.84) return ['charges', 'Demat charges and GST', -Math.min(bal, 354)]
    if (r < 0.92) return ['withdrawn', `To ${bank}`, -step(bal * 0.3, 1000)]
    return ['added', `From ${bank} by net banking`, step(lot * (0.4 + rnd() * 0.6), 5000)]
  })

  // US stocks: only for people who invest there (trusts, companies and HUFs can't send money under LRS)
  if (!c.entity && c.relation !== 'huf' && held.some((h) => h.assetClass === 'global')) {
    open.push('us')
    const usd = Math.min(20000, Math.max(800, (c.aum * 0.003) / WALLET_USD_INR))
    play(c.id, 'us', 6 + Math.floor(seeded('wallet-us-n-' + c.id)() * 6), 220, (bal, i, rnd) => {
      const r = rnd()
      const add = step(usd * (0.8 + rnd()), 100)
      if (i === 0 || bal < usd * 0.2) return ['added', `LRS remittance from ${bank}`, add]
      if (r < 0.5) return ['bought', of(rnd, US), -(bal * (0.3 + rnd() * 0.45))]
      if (r < 0.7) return ['sold', of(rnd, US), usd * (0.15 + rnd() * 0.5)]
      return ['dividend', `${of(rnd, US)}, after 25% US tax`, usd * (0.003 + rnd() * 0.012)]
    })
  }
  WALLETS_OPEN.set(c.id, open)
}

WALLET_TXNS.sort((a, b) => b.at.localeCompare(a.at))

/** Balance in the wallet's own currency, after its last transaction */
export const walletBalance = (clientId: string, wallet: WalletKind): number => BALANCES.get(`${wallet}-${clientId}`) ?? 0
