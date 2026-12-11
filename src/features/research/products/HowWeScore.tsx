import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { FACTOR_DEFS } from '@/api/research'
import { cn } from '@/lib/utils'
import type { AssetType } from '@/types/research'

const KIND: Record<AssetType, keyof typeof FACTOR_DEFS> = { mf: 'fund', sif: 'fund', pms: 'fund', aif: 'fund', stocks: 'stock', global: 'stock', bonds: 'bond', gold: 'tracker' }

/** Collapsible note on how the composite score, stars and calls are worked out */
export function HowWeScore({ assetType, defaultOpen = false }: { assetType: AssetType; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen)
  const defs = FACTOR_DEFS[KIND[assetType]]
  return (
    <section className="rounded-lg border bg-secondary">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-sm font-medium text-brand-900">
        How we score
        <ChevronDown className={cn('size-4 transition-transform', open && 'rotate-180')} aria-hidden />
      </button>
      {open && (
        <div className="grid gap-4 px-4 pb-4 text-sm text-brand-1000 md:grid-cols-[2fr_1fr]">
          <ul className="grid gap-2 sm:grid-cols-2">
            {defs.map((d) => (
              <li key={d.key}>
                <span className="font-medium">
                  {d.label} · {Math.round(d.weight * 100)}%
                </span>
                <span className="block text-xs text-brand-900">{d.what}</span>
              </li>
            ))}
          </ul>
          <p className="text-xs leading-relaxed text-brand-900">
            Each factor is scored 0–100 against the rest of the category, then weighted into a composite. Rank is within the category. Stars follow the rank: the top fifth get 5 stars. The call (Buy, Accumulate, Hold, Watch, Sell) comes from the stars and the change in rank since last month. Billions picks are the best Buy or Accumulate calls in each category.
          </p>
        </div>
      )}
    </section>
  )
}
