import { useState } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import { AppSidebar } from '@/components/layout/AppSidebar'
import { TopBar } from '@/components/layout/TopBar'
import { useAuth } from '@/hooks/useAuth'

const PIN_KEY = 'rm-dashboard:sidebar-pinned'

function readPinned(): boolean {
  try {
    return localStorage.getItem(PIN_KEY) === 'true'
  } catch {
    return false
  }
}

/**
 * Sidebar + top bar around every signed-in page. Sends signed-out users to Login.
 * The sidebar sits as an icon rail and opens over the page on hover; the top-bar
 * button (or Ctrl/⌘ B) pins it open, and that choice is remembered.
 */
export function AppShell() {
  const { isSignedIn } = useAuth()
  const location = useLocation()
  const [pinned, setPinned] = useState(readPinned)

  if (!isSignedIn) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }

  return (
    <SidebarProvider
      open={pinned}
      onOpenChange={(o) => {
        setPinned(o)
        try {
          localStorage.setItem(PIN_KEY, String(o))
        } catch {
          // Not remembered without storage
        }
      }}
    >
      <AppSidebar />
      <SidebarInset className="min-w-0">
        <TopBar />
        <div className="flex-1 p-6 lg:p-8">
          <Outlet />
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}
