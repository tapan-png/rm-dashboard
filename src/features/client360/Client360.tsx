import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useTrackingVersion } from './tracking/useTrackingVersion'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { differenceInMonths, formatDistanceToNowStrict } from 'date-fns'
import { ArrowLeft, CalendarPlus, Mail, MessageCircle, PhoneCall, UsersRound } from 'lucide-react'
import { toast } from 'sonner'
import { getPortfolio, householdOf, markContacted, subscribeCustomers, type Portfolio } from '@/api/customers'
import { customerById, ME } from '@/api/customerStore'
import { rmName } from '@/mocks/team'
import { AUTO_ASSIGN_THRESHOLD } from '@/mocks/appFlows'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useNow } from '@/hooks/useNow'
import { formatCompactINR, formatMobile, formatPct } from '@/lib/format'
import { cn } from '@/lib/utils'
import { ASSIGNED_BY_LABEL, RISK_PROFILE_LABEL, type Client } from '@/types/client'
import { Change, CustomerAvatar, FlagChip, StageBadge } from '@/features/customers/CustomerBits'
import { summarize, type CustomerSummary } from '@/features/customers/insights'
import { ApplicationSheet } from '@/features/onboarding/ApplicationSheet'
import { ActivityTab } from './ActivityTab'
import { AnalysisTab } from './AnalysisTab'
import { CashTab } from './cash/CashTab'
import { GoalsTab } from './GoalsTab'
import { InvestButton } from './InvestButton'
import { OverviewTab } from './OverviewTab'
import { PortfolioTab } from './PortfolioTab'
import { ProductsTab } from './ProductsTab'
import { ProfileTab } from './ProfileTab'
import { ReportsTab } from './reports/ReportsTab'
import { SipsOrdersTab } from './SipsOrdersTab'

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'portfolio', label: 'Portfolio' },
  { id: 'cash', label: 'Cash' },
  { id: 'products', label: 'Products' },
  { id: 'analysis', label: 'Analysis' },
  { id: 'orders', label: 'SIP & Orders' },
  { id: 'goals', label: 'Goals' },
  { id: 'activity', label: 'Activity' },
  { id: 'reports', label: 'Reports' },
  { id: 'profile', label: 'Profile' },
] as const

export type TabId = (typeof TABS)[number]['id']

export interface ClientCtx {
  client: Client
  portfolio: Portfolio
  summary: CustomerSummary
  now: Date
  goTo: (tab: TabId) => void
  /** Opens an application (a PMS investment, an account opening) in the side panel */
  openApp: (id: string) => void
}

export function Client360() {
  const { clientId = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const tab = (TABS.find((t) => t.id === params.get('tab'))?.id ?? 'overview') as TabId
  const now = useNow()
  const [version, setVersion] = useState(0)
  useEffect(() => subscribeCustomers(() => setVersion((v) => v + 1)), [])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const client = useMemo(() => customerById(clientId), [clientId, version])
  const [loaded, setLoaded] = useState<{ id: string; portfolio: Portfolio } | null>(null)
  const [error, setError] = useState(false)
  const [retry, setRetry] = useState(0)
  // Linking or stopping a tracked asset changes holdings and net worth: reload the header and tabs
  const tracked = useTrackingVersion()

  useEffect(() => {
    if (!client) return
    let live = true
    getPortfolio(client)
      .then((p) => live && setLoaded({ id: client.id, portfolio: p }))
      .catch(() => live && setError(true))
    return () => {
      live = false
    }
    // Only reload when the customer or a retry changes, not on every edit to them
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client?.id, retry, tracked])

  const portfolio = loaded?.id === clientId ? loaded.portfolio : null
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const summary = useMemo(() => (client ? summarize(client, now) : null), [client, now, tracked, version])
  const goTo = (t: TabId) => {
    const next = new URLSearchParams(params)
    if (t === 'overview') next.delete('tab')
    else next.set('tab', t)
    setParams(next, { replace: true })
    window.scrollTo({ top: 0 })
  }

  // ?app=<id> opens an application, e.g. from Client updates on Home
  const openApp = (id: string | null) => {
    const next = new URLSearchParams(params)
    if (id) next.set('app', id)
    else next.delete('app')
    setParams(next, { replace: true })
  }

  if (!client)
    return (
      <div className="mx-auto max-w-xl rounded-lg border p-10 text-center">
        <p className="font-medium">Customer not found</p>
        <p className="mt-1 text-sm text-muted-foreground">They may have been reassigned, or the link is wrong.</p>
        <Button asChild variant="outline" size="sm" className="mt-4">
          <Link to="/customers/clients">Back to clients</Link>
        </Button>
      </div>
    )

  if (client.stage === 'lead')
    return (
      <div className="mx-auto max-w-xl rounded-lg border p-10 text-center">
        <p className="font-medium">{client.name} is still a lead</p>
        <p className="mt-1 text-sm text-muted-foreground">Their 360 view opens once they verify their mobile and join the app.</p>
        <Button asChild variant="outline" size="sm" className="mt-4">
          <Link to={`/customers/leads?lead=${client.id}`}>Open the lead</Link>
        </Button>
      </div>
    )

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <Link to="/customers/clients" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" />
        Clients
      </Link>
      <Header client={client} summary={summary!} />
      {error ? (
        <div className="rounded-lg border p-8 text-center text-sm">
          <p>Couldn’t load the portfolio.</p>
          <Button variant="outline" size="sm" className="mt-3" onClick={() => (setError(false), setRetry((r) => r + 1))}>
            Try again
          </Button>
        </div>
      ) : (
        <Tabs value={tab} onValueChange={(v) => goTo(v as TabId)} className="gap-5">
          <div>
            <TabsList variant="line" className="w-full flex-wrap justify-start gap-y-1 border-b group-data-horizontal/tabs:h-auto">
              {TABS.map((t) => (
                <TabsTrigger key={t.id} value={t.id} className="flex-none px-3">
                  {t.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
          {!portfolio ? (
            <div className="grid gap-4 lg:grid-cols-3" aria-busy="true" aria-label="Loading">
              <Skeleton className="h-64 lg:col-span-2" />
              <Skeleton className="h-64" />
            </div>
          ) : (
            <TabBody tab={tab} ctx={{ client, portfolio, summary: summary!, now, goTo, openApp }} />
          )}
        </Tabs>
      )}
      <ApplicationSheet id={params.get('app')} onClose={() => openApp(null)} />
    </div>
  )
}

function TabBody({ tab, ctx }: { tab: TabId; ctx: ClientCtx }) {
  return (
    <TabsContent value={tab}>
      {tab === 'overview' && <OverviewTab {...ctx} />}
      {tab === 'portfolio' && <PortfolioTab {...ctx} />}
      {tab === 'cash' && <CashTab {...ctx} />}
      {tab === 'products' && <ProductsTab {...ctx} />}
      {tab === 'analysis' && <AnalysisTab {...ctx} />}
      {tab === 'orders' && <SipsOrdersTab {...ctx} />}
      {tab === 'goals' && <GoalsTab {...ctx} />}
      {tab === 'activity' && <ActivityTab {...ctx} />}
      {tab === 'reports' && <ReportsTab {...ctx} />}
      {tab === 'profile' && <ProfileTab {...ctx} />}
    </TabsContent>
  )
}

function Header({ client: c, summary: s }: { client: Client; summary: CustomerSummary }) {
  const home = householdOf(c)
  const logCall = async () => {
    await markContacted(c.id)
    toast.success(`Logged a call with ${c.name.split(' ')[0]} today.`)
  }
  return (
    <section className="space-y-4 rounded-xl border bg-card p-5">
      <div className="flex flex-wrap items-start gap-4">
        <CustomerAvatar name={c.name} className="size-12 text-base" />
        <div className="min-w-0 flex-1 basis-64 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold">{c.name}</h1>
            <StageBadge stage={c.stage} />
            <Badge variant="outline" className="font-normal">
              {c.segment}
            </Badge>
            <Badge variant="outline" className="font-normal">
              {RISK_PROFILE_LABEL[c.riskProfile]}
            </Badge>
            {c.accredited && (
              <Badge variant="outline" className="font-normal">
                Accredited
              </Badge>
            )}
          </div>
          <p className="text-sm text-muted-foreground">
            <span className="tabular-nums">{formatMobile(c.mobile)}</span> · {c.email} · {c.city}
          </p>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            {home && (
              <Link to={`/customers/households?h=${home.id}`} className="inline-flex items-center gap-1 text-brand-800 hover:underline">
                <UsersRound className="size-3.5" />
                {home.name}
              </Link>
            )}
            {c.rmId !== ME && <span className="font-medium text-caution-1000">{c.rmId ? `Looked after by ${rmName(c.rmId)}` : 'No RM yet'}</span>}
            <span>
              {ASSIGNED_BY_LABEL[c.assignedBy]} on {new Date(c.assignedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
              {c.assignedBy === 'auto' && (s.netWorth >= AUTO_ASSIGN_THRESHOLD ? `, when they crossed ${formatCompactINR(AUTO_ASSIGN_THRESHOLD)} on Billions` : ', by city')}
              {c.joinedAt && c.assignedAt > c.joinedAt && c.stage === 'client' && differenceInMonths(new Date(c.assignedAt), new Date(c.joinedAt)) >= 3 && ' · invested on their own before that'}
            </span>
            <span>{s.lastContact ? `Last spoke ${formatDistanceToNowStrict(s.lastContact, { addSuffix: true })}` : 'You haven’t spoken yet'}</span>
            {s.lastActive && <span>In the app {formatDistanceToNowStrict(new Date(s.lastActive.at), { addSuffix: true })}</span>}
          </p>
        </div>
        <div className="flex w-full flex-wrap gap-2 lg:w-auto">
          <Button asChild size="sm" variant="outline">
            <a href={`tel:+91${c.mobile}`} onClick={logCall}>
              <PhoneCall />
              Call
            </a>
          </Button>
          <Button asChild size="sm" variant="outline">
            <a href={`https://wa.me/91${c.mobile}`} target="_blank" rel="noreferrer">
              <MessageCircle />
              WhatsApp
            </a>
          </Button>
          <Button asChild size="sm" variant="outline">
            <a href={`mailto:${c.email}`}>
              <Mail />
              Email
            </a>
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link to={`/calendar?with=${c.id}&title=${encodeURIComponent(c.stage === 'app' ? 'Intro call' : 'Portfolio review')}`}>
              <CalendarPlus />
              Schedule
            </Link>
          </Button>
          <InvestButton client={c} />
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 border-t pt-4 sm:grid-cols-3 lg:grid-cols-7">
        <Stat label="With Billions" value={s.billions ? formatCompactINR(s.billions) : '₹0'} />
        <Stat label="External assets" value={s.tracking === 'none' ? 'Not tracking' : formatCompactINR(s.external)} muted={s.tracking === 'none'} />
        <Stat label="Net worth tracked" value={formatCompactINR(s.netWorth)} />
        <Stat label="Billions share" value={s.netWorth ? formatPct(s.share * 100, 0) : '–'} />
        <Stat label="Cash available" value={formatCompactINR(s.cash.total)} note={s.cash.reserved > 0 ? `${formatCompactINR(s.cash.reserved)} in reserve` : undefined} />
        <Stat label="XIRR with Billions" value={<Change value={s.xirr} />} />
        <Stat label="Change this month" value={<Change value={s.change1m} />} />
      </dl>

      {s.flags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {s.flags.map((f) => (
            <FlagChip key={f} flag={f} />
          ))}
        </div>
      )}
    </section>
  )
}

function Stat({ label, value, muted, note }: { label: string; value: ReactNode; muted?: boolean; note?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={cn('text-lg font-semibold tabular-nums', muted && 'text-base font-normal text-muted-foreground')}>
        {value}
        {note && <span className="block text-xs font-normal text-muted-foreground">{note}</span>}
      </dd>
    </div>
  )
}
