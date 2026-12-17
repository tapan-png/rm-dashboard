import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { getUsStrategies, type UsStrategiesData } from '@/api/usStrategies'
import { PageHeader } from '@/components/shared/PageHeader'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { BasketsTab } from './BasketsTab'
import { OverviewTab } from './OverviewTab'
import { RebalancesTab } from './RebalancesTab'

export type UsTab = 'overview' | 'baskets' | 'rebalances'

export interface UsCtx {
  data: UsStrategiesData
  /** Re-read after a change */
  reload: () => void
  /** Switch tab; baskets and rebalances can open on one basket or event */
  goTo: (tab: UsTab, params?: Record<string, string>) => void
  params: URLSearchParams
}

/**
 * US Strategies: Billions' baskets of US stocks and ETFs, bought under LRS.
 * Performance in dollars and rupees, the baskets themselves, and the IC's
 * rebalances, which apply to every invested client without their approval.
 */
export function UsStrategies() {
  const [params, setParams] = useSearchParams()
  const tab = (['overview', 'baskets', 'rebalances'].includes(params.get('tab') ?? '') ? params.get('tab') : 'overview') as UsTab
  const [data, setData] = useState<UsStrategiesData | null>(null)
  const [error, setError] = useState(false)
  const [version, setVersion] = useState(0)
  const reload = useCallback(() => setVersion((v) => v + 1), [])

  useEffect(() => {
    let live = true
    getUsStrategies()
      .then((d) => live && (setData(d), setError(false)))
      .catch(() => live && setError(true))
    return () => {
      live = false
    }
  }, [version])

  const goTo = (t: UsTab, extra?: Record<string, string>) => setParams({ tab: t, ...extra })
  const pending = data?.events.filter((e) => e.status === 'suggested').length ?? 0

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="US Strategies" description="Billions’ baskets of US stocks and ETFs, invested under LRS. Returns in dollars and rupees; the IC approves every rebalance." />
      <Tabs value={tab} onValueChange={(v) => goTo(v as UsTab)}>
        <TabsList className="mb-4">
          <TabsTrigger value="overview" className="flex-none px-4">
            Overview
          </TabsTrigger>
          <TabsTrigger value="baskets" className="flex-none px-4">
            Baskets
          </TabsTrigger>
          <TabsTrigger value="rebalances" className="flex-none px-4">
            Rebalances
            {pending > 0 && <span className="ml-1 rounded-full bg-caution-100 px-1.5 text-xs tabular-nums text-caution-1000">{pending}</span>}
          </TabsTrigger>
        </TabsList>
        {error ? (
          <div className="rounded-xl border p-10 text-center text-sm">
            <p>Couldn’t load the US strategies.</p>
            <Button variant="outline" size="sm" className="mt-3" onClick={reload}>
              Try again
            </Button>
          </div>
        ) : !data ? (
          <div className="space-y-4" aria-busy="true" aria-label="Loading">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-24" />
              ))}
            </div>
            <Skeleton className="h-80" />
          </div>
        ) : (
          <>
            <TabsContent value="overview">
              <OverviewTab data={data} reload={reload} goTo={goTo} params={params} />
            </TabsContent>
            <TabsContent value="baskets">
              <BasketsTab data={data} reload={reload} goTo={goTo} params={params} />
            </TabsContent>
            <TabsContent value="rebalances">
              <RebalancesTab data={data} reload={reload} goTo={goTo} params={params} />
            </TabsContent>
          </>
        )}
      </Tabs>
    </div>
  )
}
