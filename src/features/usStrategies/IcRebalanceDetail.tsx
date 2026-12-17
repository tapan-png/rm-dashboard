import { US_INVESTMENTS } from '@/mocks/usStrategies'
import { formatDate, formatNumber } from '@/lib/format'
import type { UsBasket, UsRebalanceEvent } from '@/types/usStrategies'
import { basketColor, RiskScale } from './bits'
import { ChangesTable, TalkingPoints, turnoverOf } from './RebalanceParts'

/** A US basket rebalance as the IC sees it in its queue */
export function IcRebalanceDetail({ event: e, basket }: { event: UsRebalanceEvent; basket?: UsBasket }) {
  const holders = new Set(US_INVESTMENTS.filter((i) => i.basketId === e.basketId).map((i) => i.clientId)).size
  return (
    <div className="space-y-5 text-sm">
      {basket && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5 text-sm font-medium text-foreground">
            <span className="size-2.5 rounded-full" style={{ background: basketColor(basket.id) }} aria-hidden />
            {basket.name}
          </span>
          <RiskScale level={basket.riskLevel} label={basket.riskLabel} />
          <span>Last rebalanced {formatDate(basket.lastRebalancedOn)}</span>
          <span className="tabular-nums">{formatNumber(holders)} clients invested</span>
        </div>
      )}
      <p>{e.summary}</p>
      <p className="rounded-lg bg-caution-100 px-3 py-2 text-xs text-caution-1000">No client approval: approving trades this change in every invested client’s account straight away.</p>
      <section className="space-y-2">
        <h3 className="text-sm font-medium">Changes · {turnoverOf(e)}% of the basket moves</h3>
        <ChangesTable e={e} />
      </section>
      <TalkingPoints points={e.talkingPoints} />
    </div>
  )
}
