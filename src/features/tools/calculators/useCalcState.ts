import { useCallback, useEffect, useState } from 'react'

const PREFIX = 'rm-dashboard:calc:'

/**
 * Calculator inputs, remembered per calculator in localStorage so an RM can
 * hop between calculators on a call without losing numbers. Falls back to the
 * defaults when storage is unavailable.
 */
export function useCalcState<T extends object>(id: string, defaults: T) {
  const key = PREFIX + id
  const [state, setState] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key)
      return raw ? { ...defaults, ...(JSON.parse(raw) as Partial<T>) } : defaults
    } catch {
      return defaults
    }
  })

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(state))
    } catch {
      // Storage unavailable: values just won't be remembered.
    }
  }, [key, state])

  const set = useCallback(<K extends keyof T>(k: K, v: T[K]) => setState((s) => ({ ...s, [k]: v })), [])
  const reset = useCallback(() => setState(defaults), [defaults])

  return { state, set, setState, reset }
}

/** Clears every remembered calculator (used by Reset demo data later). */
export function clearCalcState() {
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith(PREFIX))
      .forEach((k) => localStorage.removeItem(k))
  } catch {
    // ignore
  }
}
