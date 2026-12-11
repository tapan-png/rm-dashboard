import { useSearchParams } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import { PageHeader } from '@/components/shared/PageHeader'
import { cn } from '@/lib/utils'
import { CLASS_VIEWS, HOUSE_VIEW_ASOF } from '@/mocks/houseView'
import { ASSET_TYPE_LABEL, RESEARCH_CLASS_LABEL, type AssetType, type ResearchAssetClass } from '@/types/research'
import { BlocksSkeleton, EmptyNote, ErrorNote } from './bits'
import { useMockLoad } from './useMockLoad'
import { ByAssetClass } from './ByAssetClass'
import { ByAssetType } from './ByAssetType'
import { MarketView } from './MarketView'

type Mode = 'class' | 'type' | 'market'

const MODES: [Mode, string][] = [
  ['class', 'By asset class'],
  ['type', 'By asset type'],
  ['market', 'Market'],
]

const loadViews = () => CLASS_VIEWS

/**
 * Research › House View: Billions' stance by asset class, the picks behind it
 * by asset type, and the general market view.
 */
export function HouseView() {
  const [params, setParams] = useSearchParams()
  const modeParam = params.get('mode')
  const mode: Mode = modeParam === 'type' || modeParam === 'market' ? modeParam : 'class'
  const classParam = params.get('class') as ResearchAssetClass | null
  const typeParam = params.get('type') as AssetType | null
  const selectedClass: ResearchAssetClass = classParam && classParam in RESEARCH_CLASS_LABEL ? classParam : 'equity'
  const selectedType: AssetType = typeParam && typeParam in ASSET_TYPE_LABEL ? typeParam : 'mf'
  const { data, error, retry } = useMockLoad(loadViews)

  const set = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params)
    Object.entries(patch).forEach(([k, v]) => (v === null ? next.delete(k) : next.set(k, v)))
    setParams(next, { replace: true })
  }

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title="House View"
        description={`Billions’ stance on each asset class and what we recommend within it. Approved by the Investment Committee, updated ${format(parseISO(HOUSE_VIEW_ASOF), 'd MMM yyyy')}. Illustrative.`}
      />

      <div className="mb-5 flex gap-1 border-b" role="tablist" aria-label="House view modes">
        {MODES.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={mode === id}
            onClick={() => set({ mode: id === 'class' ? null : id })}
            className={cn(
              '-mb-px border-b-2 px-3 py-2 text-sm transition-colors',
              mode === id ? 'border-brand-700 font-medium text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {error && !data ? (
        <ErrorNote what="the house view" onRetry={retry} />
      ) : !data ? (
        <BlocksSkeleton />
      ) : data.length === 0 ? (
        <EmptyNote>The Investment Committee hasn’t published a house view yet.</EmptyNote>
      ) : mode === 'market' ? (
        <MarketView />
      ) : mode === 'class' ? (
        <ByAssetClass selected={selectedClass} onSelect={(c) => set({ class: c === 'equity' ? null : c })} />
      ) : (
        <ByAssetType selected={selectedType} onSelect={(t) => set({ type: t === 'mf' ? null : t })} />
      )}
    </div>
  )
}
