import { useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Section } from '@/features/client360/bits'
import { formatCompactINR, formatNumber, formatPct } from '@/lib/format'
import { cn } from '@/lib/utils'
import { KraCard } from './bits'
import { CompareChart, Sparkline } from './charts'
import { formatKra, paceText, paceTone, TONE_CHIP, unitSuffix } from './kraFormat'
import { KRA, KRA_LIST, type KraId, type KraResult, type LeaderboardData, type RmStanding } from './types'

type SortKey = 'rank' | 'name' | 'score' | 'clients' | 'leads' | KraId
const PCT_COLUMNS: KraId[] = ['inflows', 'newClients', 'leadsAdded', 'leadsConverted', 'appUsers', 'sipBook']

function sortValue(r: RmStanding, key: SortKey): number | string {
  switch (key) {
    case 'rank':
      return r.rank
    case 'name':
      return r.name
    case 'score':
      return r.score
    case 'clients':
      return r.clients
    case 'leads':
      return r.leads
    case 'aum':
    case 'revenue':
      return r.kras[key].achieved
    default:
      return r.kras[key].pct
  }
}

/** The whole team against its targets, every RM side by side, and a chart to compare them. */
export function TeamView({ data, meId, readOnly, onOpen }: { data: LeaderboardData; meId: string; readOnly?: boolean; onOpen?: (rmId: string) => void }) {
  const { period } = data
  const [kra, setKra] = useState<KraId>('inflows')

  return (
    <div className="space-y-6">
      <section aria-labelledby="team-title">
        <div className="mb-3">
          <h2 id="team-title" className="text-base font-medium">
            Team against target, {period.label}
          </h2>
          <p className="text-xs text-muted-foreground">
            {data.rms.length} RMs. Team targets are the sum of each RM’s; the tick shows where an even pace would be today.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {KRA_LIST.map((k) => (
            <KraCard key={k.id} r={data.team[k.id]} period={period} />
          ))}
        </div>
      </section>

      <Section
        title="RMs"
        description={readOnly ? 'Ranked by score: average pace across the 8 KRAs.' : 'Ranked by score: average pace across the 8 KRAs. Select an RM to see their KRAs, activity and sales, or to set targets.'}
      >
        <TeamTable rms={data.rms} meId={meId} readOnly={readOnly} onOpen={onOpen} />
      </Section>

      <Section
        title="Compare RMs"
        description="Achieved as % of target, against where an even pace would be today"
        action={
          <Select value={kra} onValueChange={(v) => setKra(v as KraId)}>
            <SelectTrigger size="sm" className="w-48" aria-label="KRA to compare">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {KRA_LIST.map((k) => (
                <SelectItem key={k.id} value={k.id}>
                  {k.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      >
        <CompareChart rms={data.rms} kra={kra} />
      </Section>
    </div>
  )
}

function PctCell({ r }: { r: KraResult }) {
  const meta = KRA[r.id]
  return (
    <span
      className={cn('inline-flex h-6 min-w-12 items-center justify-center rounded px-1.5 text-xs font-medium tabular-nums', TONE_CHIP[paceTone(r)])}
      title={`${meta.label}: ${formatKra(meta.unit, r.achieved)} of ${formatKra(meta.unit, r.target)}${unitSuffix(meta.unit)} · ${paceText(r)}`}
    >
      {formatPct(r.pct, 0)}
    </span>
  )
}

function TeamTable({ rms, meId, readOnly, onOpen }: { rms: RmStanding[]; meId: string; readOnly?: boolean; onOpen?: (rmId: string) => void }) {
  const [sort, setSort] = useState<{ key: SortKey; dir: 'asc' | 'desc' }>({ key: 'rank', dir: 'asc' })
  const rows = useMemo(() => {
    const out = [...rms].sort((a, b) => {
      const va = sortValue(a, sort.key)
      const vb = sortValue(b, sort.key)
      const c = typeof va === 'string' && typeof vb === 'string' ? va.localeCompare(vb) : Number(va) - Number(vb)
      return sort.dir === 'asc' ? c : -c
    })
    return out
  }, [rms, sort])

  const toggle = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: key === 'rank' || key === 'name' ? 'asc' : 'desc' }))

  const th = (k: SortKey, label: string, align: 'left' | 'right' | 'center' = 'right', title?: string) => {
    const active = sort.key === k
    const Icon = !active ? ArrowUpDown : sort.dir === 'asc' ? ArrowUp : ArrowDown
    return (
      <th key={k} className={cn('px-2 py-2 font-medium', align === 'left' ? 'text-left' : align === 'center' ? 'text-center' : 'text-right')} aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
        <button type="button" onClick={() => toggle(k)} title={title} className={cn('inline-flex items-center gap-1 whitespace-nowrap hover:text-foreground', active && 'text-foreground')}>
          {label}
          <Icon className={cn('size-3', !active && 'opacity-40')} aria-hidden />
        </button>
      </th>
    )
  }

  return (
    <>
      <div className="-mx-4 overflow-x-auto px-4">
        <table className="w-full min-w-[1080px] text-sm">
          <thead className="text-xs text-muted-foreground">
            <tr className="border-b">
              {th('rank', '#', 'left')}
              {th('name', 'RM', 'left')}
              {th('score', 'Score', 'right', 'Average pace across the 8 KRAs; 100 is exactly on pace')}
              {th('aum', 'AUM')}
              {th('clients', 'Clients')}
              {th('leads', 'Open leads')}
              {th('revenue', 'Revenue')}
              {PCT_COLUMNS.map((k) => th(k, KRA[k].short, 'center', `${KRA[k].label}, % of target`))}
              <th className="px-2 py-2 text-left font-medium">AUM since Apr</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const me = r.rmId === meId
              const open = readOnly || !onOpen ? undefined : () => onOpen(r.rmId)
              return (
                <tr key={r.rmId} onClick={open} className={cn('border-b last:border-0', open && 'cursor-pointer hover:bg-muted/50', me && 'bg-brand-50/60')}>
                  <td className="px-2 py-2.5 font-medium tabular-nums">{r.rank}</td>
                  <td className="px-2 py-2.5">
                    {open ? (
                      <button type="button" onClick={(e) => {
                          e.stopPropagation()
                          open()
                        }} className="text-left font-medium hover:underline">
                        {r.name}
                      </button>
                    ) : (
                      <span className="font-medium">{r.name}</span>
                    )}
                    {me && <span className="text-muted-foreground"> (you)</span>}
                    <span className="block text-xs text-muted-foreground">{r.city}</span>
                  </td>
                  <td className="px-2 py-2.5 text-right">
                    <span className={cn('font-semibold tabular-nums', r.score >= 100 ? 'text-positive-800' : r.score < 85 && 'text-negative-800')}>{r.score}</span>
                  </td>
                  <td className="px-2 py-2.5 text-right">
                    <span className="block font-semibold tabular-nums">{formatCompactINR(r.kras.aum.achieved)}</span>
                    <PctCell r={r.kras.aum} />
                  </td>
                  <td className="px-2 py-2.5 text-right tabular-nums">{formatNumber(r.clients)}</td>
                  <td className="px-2 py-2.5 text-right tabular-nums">{formatNumber(r.leads)}</td>
                  <td className="px-2 py-2.5 text-right">
                    <span className="block font-semibold tabular-nums">{formatCompactINR(r.kras.revenue.achieved)}</span>
                    <PctCell r={r.kras.revenue} />
                  </td>
                  {PCT_COLUMNS.map((k) => (
                    <td key={k} className="px-2 py-2.5 text-center">
                      <PctCell r={r.kras[k]} />
                    </td>
                  ))}
                  <td className="px-2 py-2.5">
                    <Sparkline points={r.history} label={`${r.name}’s AUM by month since April`} />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className={cn('size-2.5 rounded-sm', TONE_CHIP.positive)} /> On or ahead of an even pace
        </span>
        <span className="flex items-center gap-1.5">
          <span className={cn('size-2.5 rounded-sm', TONE_CHIP.caution)} /> Up to 15% behind
        </span>
        <span className="flex items-center gap-1.5">
          <span className={cn('size-2.5 rounded-sm', TONE_CHIP.negative)} /> Further behind
        </span>
      </p>
    </>
  )
}
