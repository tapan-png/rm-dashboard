import { useState } from 'react'
import { Info, Link2, Loader2, Lock, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { WALLET_USD_INR } from '@/api/cash'
import { nudgesOf, sendNudge } from '@/api/customers'
import { Button } from '@/components/ui/button'
import { formatCompactINR, formatPct } from '@/lib/format'
import { cn } from '@/lib/utils'
import { CASH_KIND_LABEL, CASH_KIND_NOTE, CASH_KINDS, type CashKind } from '@/types/cash'
import type { Goal } from '@/types/engagement'
import type { ClientCtx } from '../Client360'
import { Empty, Section } from '../bits'
import { GoalDialog } from '../GoalDialog'
import { ReserveNote } from './ReserveNote'
import { formatUsd } from './usd'
import { WalletTransactions } from './WalletTransactions'

const KIND_COLOR: Record<CashKind, string> = {
  bank: 'var(--chart-1)',
  private: 'var(--chart-3)',
  ind: 'var(--chart-2)',
  us: 'var(--chart-4)',
  liquid: 'var(--m-primary-500)',
}

/**
 * Cash the client can get at, where it sits and how soon it's usable, what a
 * Cash Reserve goal keeps of it, and everything that moved through the wallets.
 */
export function CashTab({ client, summary, now }: ClientCtx) {
  const { cash } = summary
  const first = client.name.split(' ')[0]
  const [reserve, setReserve] = useState<Goal | 'new' | null>(null)
  const kinds = CASH_KINDS.filter((k) => cash.byKind[k] > 0)
  const usd = cash.lines.find((l) => l.kind === 'us')?.usd
  const isOpen = (k: CashKind) => (k === 'bank' ? cash.banksLinked : k === 'liquid' ? true : cash.wallets.includes(k))

  return (
    <div className="space-y-4">
      <Section
        title="Cash available"
        description="Bank accounts, Billions wallets, and liquid products they can turn into cash in a few days."
        action={
          <Button size="sm" variant="outline" onClick={() => setReserve(cash.reserves[0]?.goal ?? 'new')}>
            {cash.reserves.length ? <Lock /> : <Plus />}
            {cash.reserves.length ? 'Edit Cash Reserve' : 'Set a Cash Reserve'}
          </Button>
        }
      >
        {cash.total === 0 ? (
          <Empty>{client.stage === 'client' ? `${first} has no cash in linked accounts or wallets.` : `${first} hasn’t linked a bank account or opened a wallet yet, so there’s no cash to show.`}</Empty>
        ) : (
          <div className="space-y-4">
            <dl className="flex flex-wrap items-end gap-x-10 gap-y-3">
              <div>
                <dt className="sr-only">Cash available</dt>
                <dd className="text-3xl font-semibold tabular-nums">{formatCompactINR(cash.total)}</dd>
              </div>
              {cash.reserved > 0 && (
                <>
                  <div>
                    <dt className="text-xs text-muted-foreground">Kept in Cash Reserve</dt>
                    <dd className="text-lg font-semibold tabular-nums">{formatCompactINR(cash.reserved)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Free to invest</dt>
                    <dd className="text-lg font-semibold tabular-nums">{formatCompactINR(cash.free)}</dd>
                  </div>
                </>
              )}
            </dl>

            <ReserveNote cash={cash} />

            <div className="space-y-3">
              <div className="flex h-3 gap-0.5 overflow-hidden rounded-sm" aria-hidden>
                {kinds.map((k) => (
                  <span key={k} style={{ width: `${(cash.byKind[k] / cash.total) * 100}%`, background: KIND_COLOR[k] }} />
                ))}
              </div>
              <ul className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-5">
                {CASH_KINDS.map((k) => (
                  <li key={k} className="min-w-0">
                    <span className="flex items-center gap-2">
                      <span className="size-2.5 shrink-0 rounded-sm" style={{ background: KIND_COLOR[k] }} />
                      <span className="truncate text-xs text-muted-foreground">{CASH_KIND_LABEL[k]}</span>
                    </span>
                    <span className={cn('block tabular-nums', isOpen(k) ? 'text-base font-semibold' : 'text-sm leading-6 text-muted-foreground')}>
                      {isOpen(k) ? formatCompactINR(cash.byKind[k]) : k === 'bank' ? 'Not linked' : 'Not opened'}
                      {k === 'us' && usd !== undefined && <span className="ml-1.5 text-xs font-normal text-muted-foreground">{formatUsd(usd)}</span>}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {isOpen(k) ? `${formatPct((cash.byKind[k] / cash.total) * 100, 0)} · ` : ''}
                      {CASH_KIND_NOTE[k]}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
        {!cash.banksLinked && <LinkBanks clientId={client.id} first={first} />}
      </Section>

      {cash.lines.length > 0 && (
        <Section title="Where it sits" description="And how soon each part can be used.">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="text-xs text-muted-foreground">
                <tr className="border-b">
                  <th className="py-2 text-left font-medium">Account or product</th>
                  <th className="py-2 text-left font-medium">Usable</th>
                  <th className="py-2 text-right font-medium">Balance</th>
                  <th className="py-2 pl-4 text-right font-medium">In reserve</th>
                  <th className="py-2 pl-4 text-right font-medium">Free</th>
                </tr>
              </thead>
              <tbody>
                {cash.lines.map((l) => (
                  <tr key={l.id} className="border-b border-dashed last:border-0">
                    <td className="max-w-80 py-2 pr-3">
                      <span className="flex items-center gap-2">
                        <span className="size-2.5 shrink-0 rounded-sm" style={{ background: KIND_COLOR[l.kind] }} aria-hidden />
                        <span className="truncate">{l.name}</span>
                        {l.stale && <span className="shrink-0 rounded bg-caution-100 px-1.5 py-px text-xs text-caution-1000">Consent expired, old balance</span>}
                      </span>
                      <span className="block truncate pl-4.5 text-xs text-muted-foreground">{l.detail}</span>
                    </td>
                    <td className="py-2 pr-3 text-xs text-muted-foreground">{l.access}</td>
                    <td className="py-2 text-right font-medium tabular-nums">
                      {formatCompactINR(l.value)}
                      {l.usd !== undefined && <span className="block text-xs font-normal text-muted-foreground">{formatUsd(l.usd)}</span>}
                    </td>
                    <td className="py-2 pl-4 text-right tabular-nums">
                      {l.reserved > 0 ? (
                        <span className="inline-flex items-center gap-1 text-caution-1000">
                          <Lock className="size-3" aria-hidden />
                          {formatCompactINR(l.reserved)}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">–</span>
                      )}
                    </td>
                    <td className="py-2 pl-4 text-right tabular-nums">{formatCompactINR(l.value - l.reserved)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t font-semibold tabular-nums">
                  <td className="py-2" colSpan={2}>
                    Total
                  </td>
                  <td className="py-2 text-right">{formatCompactINR(cash.total)}</td>
                  <td className="py-2 pl-4 text-right">{cash.reserved ? formatCompactINR(cash.reserved) : '–'}</td>
                  <td className="py-2 pl-4 text-right">{formatCompactINR(cash.free)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
          <p className="mt-3 flex items-start gap-1.5 text-xs text-muted-foreground">
            <Info className="mt-px size-3.5 shrink-0" aria-hidden />
            <span>
              Wallet money isn’t invested yet, so it isn’t part of their AUM or net worth. Bank accounts and liquid products are already counted there.
              {usd !== undefined && ` Dollars at ₹${WALLET_USD_INR}.`}
            </span>
          </p>
        </Section>
      )}

      <WalletTransactions clientId={client.id} first={first} cash={cash} />
      {reserve && <GoalDialog client={client} goal={reserve === 'new' ? undefined : reserve} initialKind="cash-reserve" now={now} onClose={() => setReserve(null)} />}
    </div>
  )
}

function LinkBanks({ clientId, first }: { clientId: string; first: string }) {
  const [busy, setBusy] = useState(false)
  const sent = nudgesOf(clientId).some((n) => n.kind === 'track-assets')
  const send = async () => {
    setBusy(true)
    try {
      await sendNudge(clientId, 'track-assets')
      toast.success(`Asked ${first} to link their bank accounts in the app.`)
    } catch {
      toast.error('Couldn’t send it. Try again.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="mt-4 flex flex-wrap items-center gap-3 rounded-lg bg-muted/50 px-3 py-2.5 text-sm">
      <Link2 className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      <span className="min-w-0 flex-1 basis-60">Their bank accounts aren’t linked, so they may have more cash than this.</span>
      <Button size="sm" variant="outline" onClick={send} disabled={busy || sent}>
        {busy && <Loader2 className="animate-spin" />}
        {sent ? 'Asked to link' : 'Ask to link banks'}
      </Button>
    </div>
  )
}
