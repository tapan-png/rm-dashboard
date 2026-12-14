import { useSyncExternalStore } from 'react'
import { subscribeTracking, trackingVersion } from './store'

/** Re-renders whenever anything is tracked, renewed or stopped */
export function useTrackingVersion() {
  return useSyncExternalStore(subscribeTracking, trackingVersion)
}
