import { useCallback, useEffect, useState } from 'react'

/**
 * Loads mock data behind a short fake delay, so loading states show, with a
 * retry for the error state. Stands in for an API call until there is one.
 */
export function useMockLoad<T>(load: () => T): { data: T | null; error: boolean; retry: () => void } {
  const [state, setState] = useState<{ data: T | null; error: boolean }>({ data: null, error: false })
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let live = true
    const t = setTimeout(() => {
      if (!live) return
      try {
        setState({ data: load(), error: false })
      } catch {
        setState({ data: null, error: true })
      }
    }, 200 + ((attempt * 97) % 200))
    return () => {
      live = false
      clearTimeout(t)
    }
    // Pass a module-level `load`, so only a retry reloads
  }, [attempt, load])
  const retry = useCallback(() => {
    setState({ data: null, error: false })
    setAttempt((a) => a + 1)
  }, [])
  return { ...state, retry }
}
