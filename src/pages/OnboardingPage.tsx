import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { differenceInCalendarDays, format, parseISO } from 'date-fns'
import { BellRing, Loader2, Search, Send, UserPlus } from 'lucide-react'
import { toast } from 'sonner'
import { sendNudge } from '@/api/customers'
import { customerById, subscribeCustomers } from '@/api/customerStore'
import { accreditationNudged, getOnboardingRows, linkExpired, resendLink } from '@/api/onboarding'
import { productById } from '@/api/orders'
import { KpiCard } from '@/components/shared/KpiCard'
import { PageHeader } from '@/components/shared/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { EmptyState, ErrorState } from '@/features/home/bits'
import { ApplicationSheet } from '@/features/onboarding/ApplicationSheet'
import { OnboardDialog } from '@/features/onboarding/OnboardDialog'
import { StateBadge, StepBar } from '@/features/onboarding/OnboardingBits'
import { useNow } from '@/hooks/useNow'
import { formatAgo, formatCompactINR } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Client } from '@/types/client'
import { APPLICATION_STEPS, stateOf, type OnboardingRow, type OnboardingType } from '@/types/onboarding'

interface Copy {
  title: string
  description: string
  /** Status words for this type */
  done: string
  waiting: string
  /** What the "not started" people have in common */
  waitingSub: string
  /** Shown under the list */
  footnote?: string
}

const COPY: Record<OnboardingType, Copy> = {
  'individual-demat': {
    title: 'Individual Demat',
    description: 'Demat accounts for resident individuals: who has one, who’s on the way, and app users who don’t have one yet.',
    done: 'Onboarded',
    waiting: 'Not started',
    waitingSub: 'On the app without a demat account',
    footnote: 'Trusts, LLPs and companies aren’t opened from here yet.',
  },
  'minor-demat': {
    title: 'Minor Demat',
    description: 'Demat accounts for children, run by a guardian until they turn 18.',
    done: 'Onboarded',
    waiting: 'Not started',
    waitingSub: 'Children on the app without an account',
    footnote: 'At 18 the account is frozen until they do their own KYC and open an individual demat.',
  },
  'huf-demat': {
    title: 'HUF Demat',
    description: 'Demat accounts for Hindu Undivided Families, run by the karta.',
    done: 'Onboarded',
    waiting: 'Not started',
    waitingSub: 'HUFs on the app without an account',
  },
  'nri-demat': {
    title: 'NRI Demat',
    description: 'Demat accounts for clients who live abroad, linked to an NRE or NRO bank account.',
    done: 'Onboarded',
    waiting: 'Not started',
    waitingSub: 'NRIs on the app without an account',
  },
  aif: {
    title: 'AIF',
    description: 'Clients investing in alternative investment funds: the agreement, the first drawdown and units allotted.',
    done: 'Invested',
    waiting: 'Not started',
    waitingSub: 'Accredited, but no AIF with Billions',
    footnote: 'AIFs need an accredited investor or a ₹1 Cr commitment. See Accreditation for who else could qualify.',
  },
  accreditation: {
    title: 'Accreditation',
    description: 'Accredited investors can put in less than ₹1 Cr in AIFs open to them. See who’s accredited, who’s on the way, and who qualifies but hasn’t started.',
    done: 'Accredited',
    waiting: 'Eligible, not started',
    waitingSub: 'Nudge them to apply',
    footnote:
      'Who qualifies: net worth of ₹7.5 Cr or more with at least half in financial assets; or income of ₹2 Cr a year; or income of ₹1 Cr with net worth of ₹5 Cr. Companies and LLPs need ₹50 Cr. Worked out from the assets they track, so check income and property with them.',
  },
}

type View = 'all' | 'progress' | 'attention' | 'onboarded' | 'not-started' | 'expiring'

/** Certificates to renew within this many days */
const RENEW_DAYS = 60
const PAGE = 15

export function OnboardingPage({ type }: { type: OnboardingType }) {
  const now = useNow()
  const copy = COPY[type]
  const [params, setParams] = useSearchParams()
  const [rows, setRows] = useState<OnboardingRow[] | null>(null)
  const [error, setError] = useState(false)
  const [version, setVersion] = useState(0)
  const [view, setView] = useState<View>(type === 'accreditation' ? 'not-started' : 'all')
  const [q, setQ] = useState('')
  const [shown, setShown] = useState(PAGE)
  const [onboarding, setOnboarding] = useState<Client | 'anyone' | null>(null)
  const [nudging, setNudging] = useState<string | null>(null)

  // ?app=<id> opens an application, e.g. from Home
  const openId = params.get('app')
  const openApp = (id: string | null) => {
    const next = new URLSearchParams(params)
    if (id) next.set('app', id)
    else next.delete('app')
    setParams(next, { replace: true })
  }

  useEffect(() => subscribeCustomers(() => setVersion((v) => v + 1)), [])
  useEffect(() => {
    let live = true
    getOnboardingRows(type, new Date())
      .then((r) => {
        if (!live) return
        setRows(r)
        setError(false)
      })
      .catch(() => live && setError(true))
    return () => {
      live = false
    }
  }, [type, version])

  // Yours to act on: stuck, waiting on you, or a link that ran out
  const attention = (r: OnboardingRow) => !!r.application && r.status === 'progress' && (['stuck', 'rm'].includes(stateOf(r.application)) || linkExpired(r.application, now))
  const expiring = (r: OnboardingRow) => !!r.expires && differenceInCalendarDays(parseISO(r.expires), now) <= RENEW_DAYS
  const count = (f: (r: OnboardingRow) => boolean) => (rows ?? []).filter(f).length

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const rank = (r: OnboardingRow) => (r.status === 'progress' ? (r.application && stateOf(r.application) === 'stuck' ? 0 : 1) : r.status === 'not-started' ? 2 : 3)
    return (rows ?? [])
      .filter((r) => (view === 'all' ? true : view === 'attention' ? attention(r) : view === 'expiring' ? expiring(r) : r.status === view))
      .filter((r) => !needle || [r.name, r.via ?? '', customerById(r.clientId)?.mobile ?? '', r.application?.ref ?? ''].some((s) => s.toLowerCase().includes(needle)))
      .sort((a, b) => rank(a) - rank(b) || (b.accreditation?.netWorth ?? 0) - (a.accreditation?.netWorth ?? 0) || (a.expires ?? '').localeCompare(b.expires ?? '') || (b.since ?? '').localeCompare(a.since ?? '') || a.name.localeCompare(b.name))
    // `attention` and `expiring` only read `now`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, view, q, now])

  const pick = (v: View) => {
    setView(v === view ? 'all' : v)
    setShown(PAGE)
  }

  const toNudge = (rows ?? []).filter((r) => r.accreditation && !accreditationNudged(r.clientId))
  const nudge = async (targets: OnboardingRow[], key: string) => {
    setNudging(key)
    try {
      for (const r of targets) await sendNudge(r.clientId, 'accreditation')
      toast.success(targets.length === 1 ? `Asked ${targets[0].name.split(' ')[0]} to get accredited, in their Billions app.` : `Asked ${targets.length} clients to get accredited, in their Billions app.`)
    } catch {
      toast.error('Couldn’t send it. Try again.')
    } finally {
      setNudging(null)
    }
  }
  const remind = async (r: OnboardingRow) => {
    const a = r.application!
    setNudging(r.id)
    try {
      await resendLink(a.id, a.link?.channel ?? 'whatsapp')
      toast.success(`Reminded ${customerById(r.clientId)?.name.split(' ')[0]}, with a fresh link.`)
    } catch {
      toast.error('Couldn’t send it. Try again.')
    } finally {
      setNudging(null)
    }
  }

  const acc = type === 'accreditation'
  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title={copy.title}
        description={copy.description}
        actions={
          <Button onClick={() => setOnboarding('anyone')}>
            <UserPlus />
            Onboard a client
          </Button>
        }
      />

      {error && !rows ? (
        <ErrorState what="the onboarding list" onRetry={() => setVersion((v) => v + 1)} />
      ) : (
        <div className="space-y-5">
          <div className={cn('grid gap-3 sm:grid-cols-2', acc ? 'xl:grid-cols-5' : 'xl:grid-cols-4')}>
            <KpiCard label={copy.done} value={count((r) => r.status === 'onboarded')} sub={acc ? 'Certificates last two years' : type === 'aif' ? 'Hold an AIF with Billions' : 'Accounts open'} onClick={() => pick('onboarded')} active={view === 'onboarded'} loading={!rows} />
            <KpiCard label="In progress" value={count((r) => r.status === 'progress')} sub="On the way" onClick={() => pick('progress')} active={view === 'progress'} loading={!rows} />
            <KpiCard label="Needs you" value={count(attention)} sub="Stuck, your turn, or link expired" onClick={() => pick('attention')} active={view === 'attention'} loading={!rows} tone={count(attention) ? 'warn' : undefined} />
            <KpiCard label={copy.waiting} value={count((r) => r.status === 'not-started')} sub={copy.waitingSub} onClick={() => pick('not-started')} active={view === 'not-started'} loading={!rows} />
            {acc && <KpiCard label="Expiring soon" value={count(expiring)} sub={`Certificates to renew in ${RENEW_DAYS} days`} onClick={() => pick('expiring')} active={view === 'expiring'} loading={!rows} />}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={q}
                onChange={(e) => {
                  setQ(e.target.value)
                  setShown(PAGE)
                }}
                placeholder="Name, mobile or reference"
                className="pl-8"
                aria-label="Search this list"
              />
            </div>
            {view !== 'all' && (
              <Button variant="ghost" size="sm" onClick={() => pick('all')}>
                Show everyone
              </Button>
            )}
            {acc && view === 'not-started' && toNudge.length > 1 && (
              <Button variant="outline" className="ml-auto" disabled={!!nudging} onClick={() => nudge(toNudge, 'all')}>
                {nudging === 'all' ? <Loader2 className="animate-spin" /> : <BellRing />}
                Nudge all {toNudge.length} not asked yet
              </Button>
            )}
          </div>

          {!rows ? (
            <div className="space-y-2" aria-busy="true" aria-label="Loading">
              {Array.from({ length: 6 }, (_, i) => (
                <Skeleton key={i} className="h-14" />
              ))}
            </div>
          ) : list.length === 0 ? (
            <EmptyState>{q || view !== 'all' ? 'No one matches this view.' : 'No one here yet. Onboard a client to start.'}</EmptyState>
          ) : (
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-4">Client</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>{acc ? 'Where they are' : 'Progress'}</TableHead>
                    {acc && <TableHead className="text-right">Net worth tracked</TableHead>}
                    <TableHead>{acc ? 'Certificate' : 'Details'}</TableHead>
                    <TableHead>Last update</TableHead>
                    <TableHead>
                      <span className="sr-only">Actions</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {list.slice(0, shown).map((r) => {
                    const c = customerById(r.clientId)
                    const a = r.application
                    const step = a ? APPLICATION_STEPS[a.type][a.step] : undefined
                    const nudgedAt = r.accreditation ? accreditationNudged(r.clientId) : undefined
                    const left = r.expires ? differenceInCalendarDays(parseISO(r.expires), now) : null
                    return (
                      <TableRow key={r.id} className={cn(a && 'cursor-pointer')} onClick={() => a && openApp(a.id)}>
                        <TableCell className="pl-4">
                          <span className="block font-medium">{r.name}</span>
                          <span className="block text-xs text-muted-foreground">{r.via ?? [c?.city, a?.ref].filter(Boolean).join(' · ')}</span>
                        </TableCell>
                        <TableCell>
                          {r.status === 'progress' && a ? (
                            <span className="flex flex-col items-start gap-0.5">
                              <StateBadge application={a} />
                              {linkExpired(a, now) && <span className="text-xs text-destructive">Link expired</span>}
                            </span>
                          ) : r.status === 'onboarded' ? (
                            <Badge variant="secondary" className="bg-success-muted text-xs text-positive-900">
                              {copy.done}
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-xs font-normal text-muted-foreground">
                              {r.accreditation ? (r.accreditation.fit === 'eligible' ? 'Eligible' : 'May be eligible') : 'Not started'}
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="max-w-72 whitespace-normal">
                          {r.status === 'progress' && a ? (
                            <>
                              <StepBar application={a} />
                              {a.blocker && <span className="mt-1 block text-xs text-destructive">{a.blocker}</span>}
                            </>
                          ) : (
                            <span className="text-xs text-muted-foreground">{r.note ?? (r.status === 'onboarded' ? 'All steps done' : '')}</span>
                          )}
                        </TableCell>
                        {acc && <TableCell className="text-right font-medium tabular-nums">{r.accreditation ? formatCompactINR(r.accreditation.netWorth) : '–'}</TableCell>}
                        <TableCell className="max-w-64 text-xs whitespace-normal">
                          {r.expires && left !== null ? (
                            <>
                              Till {format(parseISO(r.expires), 'd MMM yyyy')}
                              <span className={cn('block', left <= RENEW_DAYS ? 'text-caution-1000' : 'text-muted-foreground')}>{left <= RENEW_DAYS ? `Renew in ${left} days` : `Issued ${format(parseISO(r.since!), 'd MMM yyyy')}`}</span>
                            </>
                          ) : a && r.status === 'progress' ? (
                            a.productId ? (
                              <>
                                {productById(a.productId)?.name}
                                <span className="block text-muted-foreground tabular-nums">{formatCompactINR(a.amount ?? 0)}</span>
                              </>
                            ) : (
                              <span className="text-muted-foreground">{a.details.slice(acc ? 1 : 0, 2).map(([k, v]) => `${k}: ${v}`).join(' · ')}</span>
                            )
                          ) : (
                            (r.detail ?? <span className="text-muted-foreground">–</span>)
                          )}
                        </TableCell>
                        <TableCell className="text-xs whitespace-nowrap text-muted-foreground">
                          {r.status === 'progress' && a
                            ? formatAgo(parseISO(a.updatedAt), now)
                            : r.status === 'onboarded' && r.since
                              ? `${acc ? 'Issued' : type === 'aif' ? 'Since' : 'Opened'} ${format(parseISO(r.since), 'd MMM yyyy')}`
                              : nudgedAt
                                ? `Nudged ${formatAgo(parseISO(nudgedAt), now).replace(/^[A-Z]/, (l) => l.toLowerCase())}`
                                : '–'}
                        </TableCell>
                        <TableCell className="pr-4 text-right" onClick={(e) => e.stopPropagation()}>
                          <span className="inline-flex items-center gap-1">
                            {r.status === 'progress' && a ? (
                              <>
                                {step?.owner === 'client' && (
                                  <Button size="sm" variant="outline" disabled={!!nudging} onClick={() => remind(r)}>
                                    {nudging === r.id ? <Loader2 className="animate-spin" /> : <Send />}
                                    {a.link ? 'Remind' : 'Send link'}
                                  </Button>
                                )}
                                <Button size="sm" variant={step?.owner === 'client' ? 'ghost' : 'outline'} onClick={() => openApp(a.id)}>
                                  {step?.owner === 'rm' ? 'Continue' : 'Details'}
                                </Button>
                              </>
                            ) : r.status === 'not-started' ? (
                              <>
                                {r.accreditation && (
                                  <Button size="sm" variant="outline" disabled={!!nudging} onClick={() => nudge([r], r.id)}>
                                    {nudging === r.id ? <Loader2 className="animate-spin" /> : <BellRing />}
                                    {nudgedAt ? 'Nudge again' : 'Nudge'}
                                  </Button>
                                )}
                                <Button size="sm" variant={r.accreditation ? 'ghost' : 'outline'} onClick={() => c && setOnboarding(c)}>
                                  Start
                                </Button>
                              </>
                            ) : a ? (
                              <Button size="sm" variant="ghost" onClick={() => openApp(a.id)}>
                                Details
                              </Button>
                            ) : null}
                          </span>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          )}
          {list.length > shown && (
            <Button variant="outline" size="sm" onClick={() => setShown((n) => n + PAGE)}>
              View more ({list.length - shown})
            </Button>
          )}
          {copy.footnote && <p className="text-xs text-muted-foreground">{copy.footnote}</p>}
        </div>
      )}

      <ApplicationSheet id={openId} onClose={() => openApp(null)} />
      {onboarding && (
        <OnboardDialog
          type={type}
          client={onboarding === 'anyone' ? undefined : onboarding}
          onClose={() => setOnboarding(null)}
          onStarted={(id) => {
            setOnboarding(null)
            setView('all')
            openApp(id)
          }}
        />
      )}
    </div>
  )
}
