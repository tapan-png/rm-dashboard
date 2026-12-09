import { useEffect, useState } from 'react'
import { getCustomers, subscribeCustomers } from '@/api/customers'
import type { Client } from '@/types/client'

/** Every customer, reloaded whenever a lead or note changes. null while loading. */
export function useCustomers() {
  const [customers, setCustomers] = useState<Client[] | null>(null)
  const [error, setError] = useState(false)
  const [version, setVersion] = useState(0)
  useEffect(() => subscribeCustomers(() => setVersion((v) => v + 1)), [])
  useEffect(() => {
    let live = true
    getCustomers()
      .then((c) => live && setCustomers(c))
      .catch(() => live && setError(true))
    return () => {
      live = false
    }
  }, [version])
  return { customers, error, reload: () => setVersion((v) => v + 1) }
}
