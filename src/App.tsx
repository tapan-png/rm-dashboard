import type { ReactNode } from 'react'
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from '@/components/layout/AppShell'
import { useAuth } from '@/hooks/useAuth'
import { flattenNav } from '@/lib/navigation'
import { LoginPage } from '@/pages/LoginPage'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { PlaceholderPage } from '@/pages/PlaceholderPage'
import { ProfilePage } from '@/pages/ProfilePage'
import type { NavNode } from '@/types/navigation'

/**
 * Routes come from the IA in src/lib/navigation.ts. Every page is a
 * placeholder for now; swap in the real page per route as it gets built.
 */
function routeElement(node: NavNode): ReactNode {
  // Modules and groups without their own page open their first page.
  if (node.children && !node.overview) return <Navigate to={node.children[0].path} replace />
  const page = <PlaceholderPage node={node} />
  return node.adminOnly ? <AdminOnly>{page}</AdminOnly> : page
}

function AdminOnly({ children }: { children: ReactNode }) {
  const { profile } = useAuth()
  return profile.role === 'admin' ? children : <NotFoundPage />
}

export default function App() {
  return (
    <HashRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route element={<AppShell />}>
          {flattenNav().map(({ node }) => (
            <Route key={node.id} path={node.path} element={routeElement(node)} />
          ))}
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </HashRouter>
  )
}
