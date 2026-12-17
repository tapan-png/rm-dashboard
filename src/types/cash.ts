/**
 * Cash a client can get at: bank accounts, their three Billions wallets and
 * liquid products (arbitrage and liquid funds, liquid ETFs, fixed deposits).
 */
import type { Goal } from '@/types/engagement'

export type WalletKind = 'private' | 'ind' | 'us'
export type CashKind = 'bank' | WalletKind | 'liquid'

export const CASH_KIND_LABEL: Record<CashKind, string> = {
  bank: 'Bank accounts',
  private: 'Private Capital Wallet',
  ind: 'IND Wallet',
  us: 'US Wallet',
  liquid: 'Liquid products',
}

export const CASH_KIND_NOTE: Record<CashKind, string> = {
  bank: 'Linked through Account Aggregator',
  private: 'For private funds, startups and pre-IPO',
  ind: 'For Indian stocks, with Dhan',
  us: 'For US stocks, in dollars under LRS',
  liquid: 'Arbitrage and liquid funds, liquid ETFs, FDs',
}

export const CASH_KINDS = Object.keys(CASH_KIND_LABEL) as CashKind[]
export const WALLET_KINDS: WalletKind[] = ['private', 'ind', 'us']

/** One place the cash sits */
export interface CashLine {
  /** Stays the same across reloads, so a Cash Reserve goal can point at it */
  id: string
  kind: CashKind
  name: string
  detail: string
  /** ₹ today */
  value: number
  /** US Wallet balance, $ */
  usd?: number
  /** How soon it can be used, in words */
  access: string
  /** Part of it set aside by Cash Reserve goals, ₹ */
  reserved: number
  /** Account Aggregator consent has expired, so the balance is old */
  stale?: boolean
}

/** A Cash Reserve goal against the cash it's kept in */
export interface ReserveStatus {
  goal: Goal
  /** ₹ of the goal there is cash for */
  covered: number
  short: number
}

export interface CashPosition {
  /** With something in them, largest kind first in CASH_KINDS order */
  lines: CashLine[]
  byKind: Record<CashKind, number>
  /** Cash Available: every line added up */
  total: number
  /** Kept for Cash Reserve goals */
  reserved: number
  /** Cash Available less the reserve */
  free: number
  reserves: ReserveStatus[]
  /** Wallets the client has opened, even if empty */
  wallets: WalletKind[]
  /** Bank accounts are linked, so bank balances are known */
  banksLinked: boolean
}

export type WalletTxnKind = 'added' | 'withdrawn' | 'bought' | 'sold' | 'dividend' | 'drawdown' | 'distribution' | 'charges'

export const WALLET_TXN_LABEL: Record<WalletTxnKind, string> = {
  added: 'Money added',
  withdrawn: 'Withdrawn',
  bought: 'Bought',
  sold: 'Sold',
  dividend: 'Dividend',
  drawdown: 'Drawdown paid',
  distribution: 'Distribution',
  charges: 'Charges',
}

export interface WalletTxn {
  id: string
  ref: string
  clientId: string
  wallet: WalletKind
  /** ISO */
  at: string
  kind: WalletTxnKind
  text: string
  /** In the wallet's currency (₹, or $ for the US Wallet); negative when money leaves */
  amount: number
  /** Wallet balance after it, same currency */
  balance: number
}
