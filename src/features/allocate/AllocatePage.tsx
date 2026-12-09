import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { getAllocate, type AllocateData } from '@/api/allocate'
import { PageHeader } from '@/components/shared/PageHeader'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ModelsTab } from './ModelsTab'
import { OverviewTab } from './OverviewTab'
import { RebalancingTab } from './RebalancingTab'

export type AllocateTab = 'overview' | 'models' | 'rebalancing'

export interface AllocateCtx {
  data: AllocateData
  /** Re-read after a change */
  reload: () => void
  /** Switch tab; models and rebalancing can open on one model or event */
  goTo: (tab: AllocateTab, params?: Record<string, string>) => void
  params: URLSearchParams
}

/**
 * Billions Allocate: create, manage, monitor and rebalance the MF model
 * portfolios. Frontend only; everything runs on mock data.
 */
export function AllocatePage() {
  const [params, setParams] = useSearchParams()
  const tab = (['overview', 'models', 'rebalancing'].includes(params.get('tab') ?? '') ? params.get('tab') : 'overview') as AllocateTab
  const [data, setData] = useState<AllocateData | null>(null)
  const [error, setError] = useState(false)
  const [version, setVersion] = useState(0)
  const reload = useCallback(() => setVersion((v) => v + 1), [])

  useEffect(() => {
    let live = true
    getAllocate()
      .then((d) => live && (setData(d), setError(false)))
      .catch(() => live && setError(true))
    return () => {
      live = false
    }
  }, [version])

  const goTo = (t: AllocateTab, extra?: Record<string, string>) => setParams({ tab: t, ...extra })

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="MF Portfolio" description="Billions Allocate: build, monitor and rebalance the model portfolios of mutual funds and SIFs." />
      <Tabs value={tab} onValueChange={(v) => goTo(v as AllocateTab)}>
        <TabsList className="mb-4">
          <TabsTrigger value="overview" className="flex-none px-4">
            Overview
          </TabsTrigger>
          <TabsTrigger value="models" className="flex-none px-4">
            Model portfolios
          </TabsTrigger>
          <TabsTrigger value="rebalancing" className="flex-none px-4">
            Rebalancing
          </TabsTrigger>
        </TabsList>
        {error ? (
          <div className="rounded-xl border p-10 text-center text-sm">
            <p>Couldn’t load the model portfolios.</p>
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
            <TabsContent value="models">
              <ModelsTab data={data} reload={reload} goTo={goTo} params={params} />
            </TabsContent>
            <TabsContent value="rebalancing">
              <RebalancingTab data={data} reload={reload} goTo={goTo} params={params} />
            </TabsContent>
          </>
        )}
      </Tabs>
    </div>
  )
}
