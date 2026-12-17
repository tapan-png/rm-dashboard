import { lazy, Suspense, type ReactNode } from 'react'
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from '@/components/layout/AppShell'
import { Skeleton } from '@/components/ui/skeleton'
import { useAuth } from '@/hooks/useAuth'
import { canSee, isAdmin } from '@/lib/roles'
import type { UserRole } from '@/types/user'
import { flattenNav } from '@/lib/navigation'
import { CalculatorsPage } from '@/pages/CalculatorsPage'
import { CalendarPage } from '@/pages/CalendarPage'
import { CmsPage } from '@/pages/CmsPage'
import { LoginPage } from '@/pages/LoginPage'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { PlaceholderPage } from '@/pages/PlaceholderPage'
import { ProfilePage } from '@/pages/ProfilePage'
import type { NavNode } from '@/types/navigation'
import { ONBOARDING_TYPES } from '@/types/onboarding'

// Calculators pull in the charting library, so load them only when one is opened
const CalculatorPage = lazy(() => import('@/pages/CalculatorPage').then((m) => ({ default: m.CalculatorPage })))
const ComparePage = lazy(() => import('@/pages/ComparePage').then((m) => ({ default: m.ComparePage })))
const BulkOrdersPage = lazy(() => import('@/pages/BulkOrdersPage').then((m) => ({ default: m.BulkOrdersPage })))
const OrderBookPage = lazy(() => import('@/pages/OrderBookPage').then((m) => ({ default: m.OrderBookPage })))
const ClientsPage = lazy(() => import('@/pages/ClientsPage').then((m) => ({ default: m.ClientsPage })))
const LeadsPage = lazy(() => import('@/pages/LeadsPage').then((m) => ({ default: m.LeadsPage })))
const AllCustomersPage = lazy(() => import('@/pages/AllCustomersPage').then((m) => ({ default: m.AllCustomersPage })))
const Client360Page = lazy(() => import('@/pages/Client360Page').then((m) => ({ default: m.Client360Page })))
const HomePage = lazy(() => import('@/pages/HomePage').then((m) => ({ default: m.HomePage })))
const LeaderboardPage = lazy(() => import('@/pages/LeaderboardPage').then((m) => ({ default: m.LeaderboardPage })))
const InvestmentCommitteePage = lazy(() => import('@/pages/InvestmentCommitteePage').then((m) => ({ default: m.InvestmentCommitteePage })))
const MfPortfolioPage = lazy(() => import('@/pages/MfPortfolioPage').then((m) => ({ default: m.MfPortfolioPage })))
const UsStrategiesPage = lazy(() => import('@/pages/UsStrategiesPage').then((m) => ({ default: m.UsStrategiesPage })))
const ProductPerformancePage = lazy(() => import('@/pages/ProductPerformancePage').then((m) => ({ default: m.ProductPerformancePage })))
const UserManagementPage = lazy(() => import('@/pages/UserManagementPage').then((m) => ({ default: m.UserManagementPage })))
const SipsPage = lazy(() => import('@/pages/SipsPage').then((m) => ({ default: m.SipsPage })))
const HouseViewPage = lazy(() => import('@/pages/HouseViewPage').then((m) => ({ default: m.HouseViewPage })))
const ResourcesPage = lazy(() => import('@/pages/ResourcesPage').then((m) => ({ default: m.ResourcesPage })))
const ResearchProductsPage = lazy(() => import('@/pages/ResearchProductsPage').then((m) => ({ default: m.ResearchProductsPage })))
const ResearchProductPage = lazy(() => import('@/pages/ResearchProductPage').then((m) => ({ default: m.ResearchProductPage })))
const OnboardingPage = lazy(() => import('@/pages/OnboardingPage').then((m) => ({ default: m.OnboardingPage })))
const InboxPage = lazy(() => import('@/pages/InboxPage').then((m) => ({ default: m.InboxPage })))
const ResearchSecurityPage = lazy(() => import('@/pages/ResearchSecurityPage').then((m) => ({ default: m.ResearchSecurityPage })))

function PageSkeleton() {
  return (
    <div className="mx-auto max-w-7xl space-y-4" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-10 w-72" />
      <div className="grid gap-6 lg:grid-cols-[5fr_7fr]">
        <Skeleton className="h-96" />
        <Skeleton className="h-96" />
      </div>
    </div>
  )
}

/**
 * Routes come from the IA in src/lib/navigation.ts. Every page is a
 * placeholder for now; swap in the real page per route as it gets built.
 */
/** Pages that are built, by nav node id. Everything else is still a placeholder. */
const BUILT_PAGES: Record<string, ReactNode> = {
  'house-view': (
    <Suspense fallback={<PageSkeleton />}>
      <HouseViewPage />
    </Suspense>
  ),
  'research-resources': (
    <Suspense fallback={<PageSkeleton />}>
      <ResourcesPage />
    </Suspense>
  ),
  'research-products': (
    <Suspense fallback={<PageSkeleton />}>
      <ResearchProductsPage />
    </Suspense>
  ),
  // One page per research product type; the slug matches the nav path /research/products/<slug>
  ...Object.fromEntries(
    ['mf', 'sif', 'stocks', 'pms', 'private-funds', 'cat-iii', 'bonds', 'gold', 'us-stocks'].map((slug) => [
      `research-${slug}`,
      <Suspense key={slug} fallback={<PageSkeleton />}>
        <ResearchProductPage slug={slug} />
      </Suspense>,
    ]),
  ),
  // One page per onboarding type; the nav id is the type
  ...Object.fromEntries(
    ONBOARDING_TYPES.map((type) => [
      type,
      <Suspense key={type} fallback={<PageSkeleton />}>
        <OnboardingPage key={type} type={type} />
      </Suspense>,
    ]),
  ),
  calendar: <CalendarPage />,
  inbox: (
    <Suspense fallback={<PageSkeleton />}>
      <InboxPage />
    </Suspense>
  ),
  calculators: <CalculatorsPage />,
  'orders-book': (
    <Suspense fallback={<PageSkeleton />}>
      <OrderBookPage />
    </Suspense>
  ),
  'orders-bulk': (
    <Suspense fallback={<PageSkeleton />}>
      <BulkOrdersPage />
    </Suspense>
  ),
  'home': (
    <Suspense fallback={<PageSkeleton />}>
      <HomePage />
    </Suspense>
  ),
  'leaderboard': (
    <Suspense fallback={<PageSkeleton />}>
      <LeaderboardPage />
    </Suspense>
  ),
  'investment-committee': (
    <Suspense fallback={<PageSkeleton />}>
      <InvestmentCommitteePage />
    </Suspense>
  ),
  'mf-portfolio': (
    <Suspense fallback={<PageSkeleton />}>
      <MfPortfolioPage />
    </Suspense>
  ),
  'us-strategies': (
    <Suspense fallback={<PageSkeleton />}>
      <UsStrategiesPage />
    </Suspense>
  ),
  'product-performance': (
    <Suspense fallback={<PageSkeleton />}>
      <ProductPerformancePage />
    </Suspense>
  ),
  'user-management': (
    <Suspense fallback={<PageSkeleton />}>
      <UserManagementPage />
    </Suspense>
  ),
  'orders-sips': (
    <Suspense fallback={<PageSkeleton />}>
      <SipsPage />
    </Suspense>
  ),
  clients: (
    <Suspense fallback={<PageSkeleton />}>
      <ClientsPage />
    </Suspense>
  ),
  leads: (
    <Suspense fallback={<PageSkeleton />}>
      <LeadsPage />
    </Suspense>
  ),
  'all-customers': (
    <Suspense fallback={<PageSkeleton />}>
      <AllCustomersPage />
    </Suspense>
  ),
  compare: (
    <Suspense fallback={<PageSkeleton />}>
      <ComparePage />
    </Suspense>
  ),
}

function routeElement(node: NavNode): ReactNode {
  // Modules and groups without their own page open their first page.
  if (node.children && !node.overview) return <Navigate to={node.children[0].path} replace />
  const page = BUILT_PAGES[node.id] ?? <PlaceholderPage node={node} />
  if (node.adminOnly) return <AdminOnly>{page}</AdminOnly>
  return node.roles ? <RolesOnly roles={node.roles}>{page}</RolesOnly> : page
}

function RolesOnly({ roles, children }: { roles: UserRole[]; children: ReactNode }) {
  const { profile } = useAuth()
  return canSee(profile.role, roles) ? children : <NotFoundPage />
}

function AdminOnly({ children }: { children: ReactNode }) {
  const { profile } = useAuth()
  return isAdmin(profile.role) ? children : <NotFoundPage />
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
          <Route
            path="/tools/calculators/:calcId"
            element={
              <Suspense fallback={<PageSkeleton />}>
                <CalculatorPage />
              </Suspense>
            }
          />
          <Route
            path="/research/security/:securityId"
            element={
              <Suspense fallback={<PageSkeleton />}>
                <ResearchSecurityPage />
              </Suspense>
            }
          />
          <Route
            path="/customers/clients/:clientId"
            element={
              <Suspense fallback={<PageSkeleton />}>
                <Client360Page />
              </Suspense>
            }
          />
          {/* Households moved into Clients as a tab */}
          <Route path="/customers/households" element={<Navigate to="/customers/clients?list=households" replace />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/cms" element={<CmsPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </HashRouter>
  )
}
