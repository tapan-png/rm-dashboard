import { useSyncExternalStore } from 'react'
import { getProfile, getSession, subscribeAuth } from '@/api/auth'

/** The current mock session and RM profile; re-renders when either changes. */
export function useAuth() {
  const session = useSyncExternalStore(subscribeAuth, getSession)
  const profile = useSyncExternalStore(subscribeAuth, getProfile)
  return { isSignedIn: session !== null, session, profile }
}
