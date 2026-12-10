import { useEffect, useState } from 'react'
import { format } from 'date-fns'
import { subscribeCustomers } from '@/api/customers'
import { getHomeSnapshot, getMarketOverview, getResearch, type HomeSnapshot, type MarketOverview } from '@/api/home'
import type { ResearchItem } from '@/mocks/research'

interface Loadable<T> {
  data: T | null
  error: boolean
  reload: () => void
}

/** Loads once per call to `reload` (and `key`), keeping the last result while it reloads. */
function useLoad<T>(load: () => Promise<T>, key: string): Loadable<T> {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState(false)
  const [version, setVersion] = useState(0)
  useEffect(() => {
    let live = true
    load()
      .then((d) => {
        if (!live) return
        setData(d)
        setError(false)
      })
      .catch(() => live && setError(true))
    return () => {
      live = false
    }
    // `load` is a fresh closure each render; `key` and `version` decide when to load again
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, version])
  return { data, error, reload: () => setVersion((v) => v + 1) }
}

/** The RM's book for today; reloads when the day changes or a customer record changes. */
export function useHomeSnapshot(now: Date): Loadable<HomeSnapshot> {
  const [changes, setChanges] = useState(0)
  useEffect(() => subscribeCustomers(() => setChanges((n) => n + 1)), [])
  const day = format(now, 'yyyy-MM-dd')
  return useLoad(() => getHomeSnapshot(now), `${day}-${changes}`)
}

export const useMarket = (): Loadable<MarketOverview> => useLoad(getMarketOverview, 'market')
export const useResearch = (): Loadable<ResearchItem[]> => useLoad(getResearch, 'research')
