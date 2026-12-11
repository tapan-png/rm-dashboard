import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import { categoriesOf, recommendedIn, securitiesOf } from '@/api/research'
import { ASSET_TYPE_LABEL, RESEARCH_CLASS_LABEL, type AssetType, type ResearchAssetClass, type Security } from '@/types/research'
import { ActionPill, Block, EmptyNote, RankCell, SignedPct, StanceChip, Stars } from './bits'
import { productsPath, reasonFor, securityPath, subViewFor } from './universe'

const ASSET_TYPES = Object.keys(ASSET_TYPE_LABEL) as AssetType[]

/** How each asset type is split, for the heading over its segments */
const SEGMENT_NOUN: Record<AssetType, string> = {
  mf: 'category',
  sif: 'strategy',
  stocks: 'sector',
  pms: 'style',
  aif: 'strategy',
  bonds: 'issuer type',
  gold: 'form',
  global: 'sector',
}

const CLASS_ORDER: ResearchAssetClass[] = ['equity', 'hybrid', 'debt', 'gold', 'alternatives', 'international']

interface Segment {
  category: string
  assetClass: ResearchAssetClass
  total: number
  picks: Security[]
}

function segmentsOf(type: AssetType): Segment[] {
  return categoriesOf(type).map((category) => {
    const all = securitiesOf(type, category)
    return { category, assetClass: all[0]?.assetClass ?? 'equity', total: all.length, picks: recommendedIn(type, category, 5) }
  })
}

export function ByAssetType({ selected, onSelect }: { selected: AssetType; onSelect: (t: AssetType) => void }) {
  const segments = segmentsOf(selected)
  const groups = CLASS_ORDER.map((c) => ({ c, items: segments.filter((s) => s.assetClass === c) })).filter((g) => g.items.length > 0)

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Asset types">
        {ASSET_TYPES.map((t) => {
          const n = categoriesOf(t).length
          const on = t === selected
          return (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => onSelect(t)}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors',
                on ? 'border-brand-800 bg-brand-800 text-primary-foreground' : 'hover:bg-muted',
              )}
            >
              {ASSET_TYPE_LABEL[t]}
              {n > 0 && <span className={cn('text-xs tabular-nums', on ? 'text-primary-foreground/80' : 'text-muted-foreground')}>{n}</span>}
            </button>
          )
        })}
      </div>

      <p className="text-sm text-muted-foreground">
        Only the few {ASSET_TYPE_LABEL[selected].toLowerCase()} Billions recommends in each {SEGMENT_NOUN[selected]}, best first. Rank and score are within the {SEGMENT_NOUN[selected]}.
      </p>

      {segments.length === 0 ? (
        <EmptyNote>
          Research hasn’t published its {ASSET_TYPE_LABEL[selected].toLowerCase()} coverage yet. Picks appear here as soon as the universe is ranked.
        </EmptyNote>
      ) : (
        groups.map((g) => (
          <div key={g.c} className="space-y-4">
            {groups.length > 1 && <h3 className="text-sm font-semibold text-muted-foreground">{RESEARCH_CLASS_LABEL[g.c]}</h3>}
            {g.items.map((s) => (
              <SegmentBlock key={s.category} type={selected} seg={s} />
            ))}
          </div>
        ))
      )}
    </div>
  )
}

function SegmentBlock({ type, seg }: { type: AssetType; seg: Segment }) {
  const view = subViewFor(type, seg.category)
  return (
    <Block
      id={`seg-${type}-${seg.category}`}
      title={seg.category}
      description={view ? view.sub.view : `${seg.total} covered by research`}
      action={
        <div className="flex items-center gap-2">
          {view && <StanceChip stance={view.sub.stance} />}
          <Button size="sm" variant="ghost" asChild>
            <Link to={productsPath(type, seg.category)}>
              All {seg.total}
              <ArrowRight />
            </Link>
          </Button>
        </div>
      }
    >
      {seg.picks.length === 0 ? (
        <EmptyNote>Nothing on the recommended list in {seg.category.toLowerCase()} right now.</EmptyNote>
      ) : (
        <div className="-mx-4 overflow-x-auto">
          <Table className="min-w-[760px]">
            <TableHeader>
              <TableRow>
                <TableHead className="w-14 pl-4">Rank</TableHead>
                <TableHead>Name</TableHead>
                <TableHead className="text-right">Score</TableHead>
                <TableHead>Rating</TableHead>
                <TableHead>Action</TableHead>
                <TableHead className="text-right">1Y vs benchmark</TableHead>
                <TableHead className="pr-4 text-right">3Y vs benchmark</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {seg.picks.map((p) => (
                <TableRow key={p.id} className="align-top">
                  <TableCell className="pl-4">
                    <RankCell rank={p.rank} prev={p.prevRank} />
                  </TableCell>
                  <TableCell className="max-w-[360px] whitespace-normal">
                    <Link to={securityPath(p)} className="text-sm font-medium hover:underline">
                      {p.name}
                    </Link>
                    <p className="text-xs text-muted-foreground">{p.house}</p>
                    <p className="mt-0.5 text-xs">{reasonFor(p)}</p>
                  </TableCell>
                  <TableCell className="text-right text-sm font-semibold tabular-nums">
                    {p.score}
                    <span className="text-xs font-normal text-muted-foreground">/100</span>
                  </TableCell>
                  <TableCell>
                    <Stars rating={p.rating} />
                  </TableCell>
                  <TableCell>
                    <ActionPill action={p.action} />
                  </TableCell>
                  <TableCell className="text-right">
                    <ReturnVs value={p.returns.y1} bench={p.benchmarkReturns.y1} />
                  </TableCell>
                  <TableCell className="pr-4 text-right">
                    <ReturnVs value={p.returns.y3} bench={p.benchmarkReturns.y3} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </Block>
  )
}

function ReturnVs({ value, bench }: { value: number | null; bench: number }) {
  if (value === null) return <span className="text-xs text-muted-foreground">Too new</span>
  return (
    <span className="flex flex-col items-end">
      <SignedPct value={value} className="text-sm font-semibold" />
      <span className="text-xs text-muted-foreground tabular-nums">
        vs {bench > 0 ? '+' : bench < 0 ? '−' : ''}
        {Math.abs(bench).toFixed(1)}%
      </span>
    </span>
  )
}
