import { useEffect, useMemo, useState } from 'react'
import { format, parseISO } from 'date-fns'
import { RotateCw } from 'lucide-react'
import { getWalletTxns } from '@/api/cash'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { formatINR } from '@/lib/format'
import { cn } from '@/lib/utils'
import { CASH_KIND_LABEL, WALLET_TXN_LABEL, type CashPosition, type WalletKind, type WalletTxn, type WalletTxnKind } from '@/types/cash'
import { Empty, Section } from '../bits'
import { formatUsd } from './usd'

const PAGE = 10

/** Everything that moved through the client's wallets, newest first. */
export function WalletTransactions({ clientId, first, cash }: { clientId: string; first: string; cash: CashPosition }) {
  const [txns, setTxns] = useState<WalletTxn[] | null>(null)
  const [error, setError] = useState(false)
  const [reload, setReload] = useState(0)
  const [wallet, setWallet] = useState<WalletKind | 'all'>('all')
  const [kind, setKind] = useState<WalletTxnKind | 'all'>('all')
  const [shown, setShown] = useState(PAGE)

  useEffect(() => {
    let live = true
    getWalletTxns(clientId)
      .then((t) => {
        if (!live) return
        setTxns(t)
        setError(false)
      })
      .catch(() => live && setError(true))
    return () => {
      live = false
    }
  }, [clientId, reload])

  const inWallet = useMemo(() => (txns ?? []).filter((t) => wallet === 'all' || t.wallet === wallet), [txns, wallet])
  const list = inWallet.filter((t) => kind === 'all' || t.kind === kind)
  const kinds = (Object.keys(WALLET_TXN_LABEL) as WalletTxnKind[]).filter((k) => inWallet.some((t) => t.kind === k))
  const pickWallet = (w: WalletKind | 'all') => {
    setWallet(w)
    setKind('all')
    setShown(PAGE)
  }
  const money = (t: WalletTxn, n: number) => (t.wallet === 'us' ? formatUsd(n) : formatINR(n))

  return (
    <Section title="Wallet transactions" description="Money in and out of the Private Capital, IND and US wallets.">
      {cash.wallets.length === 0 ? (
        <Empty>{first} has no wallets yet. The IND Wallet opens with their demat account.</Empty>
      ) : error ? (
        <div className="flex flex-col items-center gap-2 rounded-lg bg-muted/50 px-3 py-6 text-center text-sm text-muted-foreground">
          Couldn’t load the transactions.
          <Button size="sm" variant="outline" onClick={() => setReload((n) => n + 1)}>
            <RotateCw />
            Try again
          </Button>
        </div>
      ) : !txns ? (
        <div className="space-y-2" aria-busy="true" aria-label="Loading transactions">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-10" />
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div role="group" aria-label="Wallet" className="flex flex-wrap gap-1.5">
              {(['all', ...cash.wallets] as (WalletKind | 'all')[]).map((w) => (
                <button
                  key={w}
                  type="button"
                  aria-pressed={wallet === w}
                  onClick={() => pickWallet(w)}
                  className={cn('inline-flex h-8 items-center rounded-full border px-3 text-xs transition-colors', wallet === w ? 'border-brand-800 bg-brand-800 text-primary-foreground' : 'hover:bg-muted')}
                >
                  {w === 'all' ? 'All wallets' : CASH_KIND_LABEL[w]}
                </button>
              ))}
            </div>
            <Select
              value={kind}
              onValueChange={(v) => {
                setKind(v as WalletTxnKind | 'all')
                setShown(PAGE)
              }}
            >
              <SelectTrigger size="sm" className="w-40" aria-label="Type of transaction">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All types</SelectItem>
                {kinds.map((k) => (
                  <SelectItem key={k} value={k}>
                    {WALLET_TXN_LABEL[k]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {list.length === 0 ? (
            <Empty>No transactions here yet.</Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <thead className="text-xs text-muted-foreground">
                  <tr className="border-b">
                    <th className="py-2 text-left font-medium">Date</th>
                    <th className="py-2 text-left font-medium">Details</th>
                    <th className="py-2 text-left font-medium">Wallet</th>
                    <th className="py-2 text-right font-medium">Amount</th>
                    <th className="py-2 pl-4 text-right font-medium">Balance after</th>
                  </tr>
                </thead>
                <tbody>
                  {list.slice(0, shown).map((t) => (
                    <tr key={t.id} className="border-b border-dashed last:border-0">
                      <td className="py-2 pr-3 whitespace-nowrap tabular-nums">
                        {format(parseISO(t.at), 'd MMM yyyy')}
                        <span className="block text-xs text-muted-foreground">{format(parseISO(t.at), 'h:mm a')}</span>
                      </td>
                      <td className="py-2 pr-3">
                        {WALLET_TXN_LABEL[t.kind]}
                        <span className="block text-xs text-muted-foreground">
                          {t.text} · <span className="font-mono">{t.ref}</span>
                        </span>
                      </td>
                      <td className="py-2 pr-3 text-xs whitespace-nowrap text-muted-foreground">{CASH_KIND_LABEL[t.wallet]}</td>
                      <td className={cn('py-2 text-right font-medium whitespace-nowrap tabular-nums', t.amount > 0 && 'text-positive-800')}>
                        {t.amount > 0 ? '+' : ''}
                        {money(t, t.amount)}
                      </td>
                      <td className="py-2 pl-4 text-right whitespace-nowrap text-muted-foreground tabular-nums">{money(t, t.balance)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {list.length > shown && (
            <Button size="sm" variant="outline" onClick={() => setShown((n) => n + PAGE)}>
              View more ({list.length - shown})
            </Button>
          )}
        </div>
      )}
    </Section>
  )
}
