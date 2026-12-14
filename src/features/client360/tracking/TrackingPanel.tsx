/**
 * Client 360 › Portfolio: "Track all assets" and "Individual assets". Every
 * asset type the client can track, its status for this client, and the flows
 * the RM runs with the client on a call (as in the app's Track your assets).
 */
import { useState } from 'react'
import { format, parseISO } from 'date-fns'
import { Bell, Loader2, MoreHorizontal, Plus, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { nudgesOf, sendNudge, NUDGE_TEXT, type NudgeKind } from '@/api/customers'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { formatCompactINR } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Client } from '@/types/client'
import { ASSET_CLASS_LABEL, type LinkedAccount, type PortfolioHolding } from '@/types/portfolio'
import { Section } from '../bits'
import { LINKED_TYPES, linkedStatus, MANUAL_TYPES, manualHoldings, lowerLabel, TYPE_LABEL, type TypeStatus } from './assetTypes'
import { refreshType, removeManual, stopTracking } from './discover'
import { ManualAssetDialog } from './ManualAssetDialog'
import { trackingOf, type LinkedTypeId, type ManualTypeId, type TrackTypeId } from './store'
import { TrackFlowDialog, type FlowMode } from './TrackFlowDialog'
import { useTrackingVersion } from './useTrackingVersion'

const day = (iso: string) => format(parseISO(iso), 'd MMM')
const date = (iso: string) => format(parseISO(iso), 'd MMM yyyy')

export function NudgeButton({ client, kind, label, variant = 'outline' }: { client: Client; kind: NudgeKind; label: string; variant?: 'outline' | 'link' }) {
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(() => nudgesOf(client.id).some((n) => n.kind === kind))
  if (sent) return <p className="text-xs text-muted-foreground">Link sent to their app.</p>
  return (
    <Button
      size="sm"
      variant={variant}
      className={cn(variant === 'link' && 'h-auto px-0')}
      disabled={busy}
      onClick={async () => {
        setBusy(true)
        try {
          await sendNudge(client.id, kind)
          setSent(true)
          toast.success(`Sent “${NUDGE_TEXT[kind]}” to ${client.name.split(' ')[0]}’s app.`)
        } catch {
          toast.error('Couldn’t send that. Try again.')
        } finally {
          setBusy(false)
        }
      }}
    >
      {busy ? <Loader2 className="animate-spin" /> : <Bell />}
      {label}
    </Button>
  )
}

export function TrackingPanel({ client, holdings, accounts }: { client: Client; holdings: PortfolioHolding[]; accounts: LinkedAccount[] }) {
  useTrackingVersion()
  const first = client.name.split(' ')[0]
  const state = trackingOf(client.id)
  const statuses = Object.fromEntries(LINKED_TYPES.map((t) => [t.id, linkedStatus(t.id, holdings, accounts, state)])) as Record<LinkedTypeId, TypeStatus>
  const [flow, setFlow] = useState<FlowMode | null>(null)
  const [manual, setManual] = useState<ManualTypeId | null>(null)
  const [stopping, setStopping] = useState<TrackTypeId | null>(null)
  const [refreshing, setRefreshing] = useState<LinkedTypeId | null>(null)

  const linkedCount = LINKED_TYPES.filter((t) => statuses[t.id].state !== 'none').length
  const expired = LINKED_TYPES.filter((t) => statuses[t.id].state === 'expired')
  const consents = LINKED_TYPES.map((t) => statuses[t.id].consentUntil).filter((d): d is string => !!d).sort()
  const allLinked = LINKED_TYPES.every((t) => statuses[t.id].state === 'linked')
  const manualTypes = MANUAL_TYPES.filter((t) => manualHoldings(t.id, holdings).length).length

  const refresh = (t: LinkedTypeId) => {
    setRefreshing(t)
    setTimeout(() => {
      refreshType(client.id, t, statuses[t].accounts.map((a) => a.id))
      setRefreshing(null)
      toast.success(`${TYPE_LABEL[t]} refreshed for ${first}.`)
    }, 900)
  }

  const stopValue = stopping ? holdings.filter((h) => h.source !== 'billions').filter((h) => (stopping in statuses ? statuses[stopping as LinkedTypeId].holdings.includes(h) || statuses[stopping as LinkedTypeId].clientAdded.includes(h) : manualHoldings(stopping as ManualTypeId, holdings).includes(h))) : []

  return (
    <>
      <Section title="Track all assets" description="Linked with an OTP through Account Aggregator, MF Central and EPFO. Run it with the client on a call.">
        <div className="space-y-3">
          <p className="text-sm">
            <span className="font-medium tabular-nums">
              {linkedCount} of {LINKED_TYPES.length}
            </span>{' '}
            asset types linked
            {consents[0] && <span className="text-muted-foreground"> · consent expires {date(consents[0])}</span>}
          </p>
          {expired.length > 0 && (
            <p className="rounded-md bg-negative-100 px-3 py-2 text-xs text-negative-800">
              {expired.map((t) => t.label).join(' and ')}: consent expired, so values are old. Renew it with {first} on a call.
            </p>
          )}
          <div className="space-y-1.5">
            <Button className="w-full" onClick={() => setFlow({ kind: 'all' })} disabled={allLinked}>
              {allLinked ? 'Everything is linked' : 'Track all assets'}
            </Button>
            {!allLinked && (
              <div className="flex flex-wrap items-center justify-center gap-x-1.5 text-xs text-muted-foreground">
                <span>Not on a call?</span>
                <NudgeButton client={client} kind="track-assets" label="Send the client a link instead" variant="link" />
              </div>
            )}
          </div>
          <ul className="divide-y border-t">
            {LINKED_TYPES.map((t) => {
              const st = statuses[t.id]
              const Icon = t.icon
              return (
                <li key={t.id} className="flex items-start gap-3 py-2.5">
                  <Icon className={cn('mt-0.5 size-4 shrink-0', st.state === 'none' ? 'text-muted-foreground' : 'text-brand-700')} />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 text-sm font-medium">
                      {t.label}
                      {st.state === 'linked' && <span className="rounded bg-positive-100 px-1.5 py-px text-xs font-normal text-positive-900">Linked</span>}
                      {st.state === 'expired' && <span className="rounded bg-negative-100 px-1.5 py-px text-xs font-normal text-negative-800">Expired</span>}
                    </p>
                    {st.state === 'none' ? (
                      <p className="text-xs text-muted-foreground">
                        {st.clientAdded.length ? `${formatCompactINR(st.clientAdded.reduce((s, h) => s + h.value, 0))} typed in by ${first}. Link for live values.` : `Not linked · ${t.via}`}
                      </p>
                    ) : (
                      <>
                        <p className="truncate text-xs text-muted-foreground" title={st.institutions.join(', ')}>
                          {st.institutions.length} {st.institutions.length === 1 ? 'institution' : 'institutions'}: {st.institutions.join(', ')}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {t.id === 'insurance' ? (
                            <>{formatCompactINR(st.accounts.reduce((s, a) => s + (a.cover ?? 0), 0))} cover</>
                          ) : (
                            <span className="font-medium text-foreground tabular-nums">{formatCompactINR(st.value)}</span>
                          )}
                          {st.lastSyncAt && <> · synced {day(st.lastSyncAt)}</>}
                          {st.state === 'expired' ? (
                            <span className="text-negative-800"> · consent ended {day(st.accounts.find((a) => a.status === 'expired')?.consentUntil ?? st.lastSyncAt!)}</span>
                          ) : st.consentUntil ? (
                            <> · consent till {format(parseISO(st.consentUntil), 'MMM yyyy')}</>
                          ) : null}
                        </p>
                      </>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5">
                    {st.state === 'none' ? (
                      <Button size="sm" variant="outline" onClick={() => setFlow({ kind: 'type', typeId: t.id })}>
                        Track
                      </Button>
                    ) : st.state === 'expired' ? (
                      <Button size="sm" variant="outline" onClick={() => setFlow({ kind: 'renew', typeId: t.id })}>
                        Renew consent
                      </Button>
                    ) : (
                      <Button size="sm" variant="ghost" onClick={() => refresh(t.id)} disabled={refreshing === t.id} aria-label={`Refresh ${t.label}`}>
                        {refreshing === t.id ? <Loader2 className="animate-spin" /> : <RefreshCw />}
                        Refresh
                      </Button>
                    )}
                    {st.state !== 'none' && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button size="icon-sm" variant="ghost" aria-label={`More for ${t.label}`}>
                            <MoreHorizontal />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem variant="destructive" onSelect={() => setStopping(t.id)}>
                            <Trash2 />
                            Stop tracking
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <ShieldCheck className="size-3.5 shrink-0" />
            Read-only. Powered by MF Central and RBI-regulated Account Aggregator Finvu.
          </p>
        </div>
      </Section>

      <Section title="Individual assets" description={`Added by hand, by ${first} in the app or by you on a call. ${manualTypes ? `${manualTypes} of ${MANUAL_TYPES.length} types added.` : ''}`}>
        <ul className="divide-y">
          {MANUAL_TYPES.map((t) => {
            const items = manualHoldings(t.id, holdings)
            const Icon = t.icon
            const value = items.reduce((s, h) => s + h.value, 0)
            return (
              <li key={t.id} className="py-2.5 first:pt-0">
                <div className="flex items-start gap-3">
                  <Icon className={cn('mt-0.5 size-4 shrink-0', items.length ? 'text-brand-700' : 'text-muted-foreground')} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{t.label}</p>
                    <p className="text-xs text-muted-foreground">
                      {items.length ? (
                        <>
                          <span className="font-medium text-foreground tabular-nums">{formatCompactINR(value)}</span> · {items.length} {items.length === 1 ? 'asset' : 'assets'}
                        </>
                      ) : (
                        t.covers
                      )}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <Button size="sm" variant="outline" onClick={() => setManual(t.id)}>
                      <Plus />
                      Add
                    </Button>
                    {items.length > 0 && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button size="icon-sm" variant="ghost" aria-label={`More for ${t.label}`}>
                            <MoreHorizontal />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem variant="destructive" onSelect={() => setStopping(t.id)}>
                            <Trash2 />
                            Stop tracking
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </div>
                </div>
                {items.length > 0 && (
                  <ul className="mt-1.5 ml-7 space-y-1">
                    {items.map((h) => (
                      <li key={h.id} className="flex items-center gap-2 text-xs">
                        <span className="min-w-0 flex-1 truncate" title={h.name}>
                          {h.name}
                          <span className="text-muted-foreground"> · {h.institution === 'Added by the client' ? `by ${first}` : 'by you'}</span>
                        </span>
                        <span className="font-medium tabular-nums">{formatCompactINR(h.value)}</span>
                        {h.id.startsWith('trk-') ? (
                          <button
                            type="button"
                            className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-destructive"
                            aria-label={`Remove ${h.name}`}
                            onClick={() => {
                              removeManual(client.id, h.id)
                              toast.success(`Removed ${h.name}.`)
                            }}
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        ) : (
                          <span className="size-4.5" />
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            )
          })}
        </ul>
        <p className="mt-3 text-xs text-muted-foreground">Values are the client’s own estimates and count in their net worth.</p>
      </Section>

      <TrackFlowDialog client={client} statuses={statuses} mode={flow} onClose={() => setFlow(null)} />
      <ManualAssetDialog client={client} typeId={manual} onClose={() => setManual(null)} />
      <Dialog open={!!stopping} onOpenChange={(o) => !o && setStopping(null)}>
        <DialogContent className="sm:max-w-md">
          {stopping && (
            <>
              <DialogHeader>
                <DialogTitle>Stop tracking {lowerLabel(stopping)}?</DialogTitle>
                <DialogDescription>
                  {stopValue.length
                    ? `${stopValue.length} ${stopValue.length === 1 ? 'holding' : 'holdings'} worth ${formatCompactINR(stopValue.reduce((s, h) => s + h.value, 0))} leave ${first}’s net worth.`
                    : `It leaves ${first}’s tracked assets.`}{' '}
                  {stopping in statuses ? 'The Account Aggregator consent is revoked in Finvu. ' : ''}
                  {first} can track it again any time.
                </DialogDescription>
              </DialogHeader>
              {stopValue.length > 0 && (
                <ul className="max-h-40 space-y-1 overflow-y-auto rounded-lg bg-muted/50 px-3 py-2 text-xs">
                  {stopValue.map((h) => (
                    <li key={h.id} className="flex justify-between gap-3">
                      <span className="truncate">
                        {h.name} <span className="text-muted-foreground">· {ASSET_CLASS_LABEL[h.assetClass]}</span>
                      </span>
                      <span className="tabular-nums">{formatCompactINR(h.value)}</span>
                    </li>
                  ))}
                </ul>
              )}
              <DialogFooter>
                <Button variant="ghost" onClick={() => setStopping(null)}>
                  Cancel
                </Button>
                <Button
                  variant="destructive"
                  onClick={() => {
                    stopTracking(client.id, stopping)
                    toast.success(`Stopped tracking ${lowerLabel(stopping)} for ${first}.`)
                    setStopping(null)
                  }}
                >
                  Stop tracking
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
