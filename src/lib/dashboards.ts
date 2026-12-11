/**
 * The dashboards an internal user can switch between from the sidebar header.
 * RM is the one being built; CMS is a placeholder until it is designed.
 */
export interface DashboardDef {
  id: 'rm' | 'cms'
  name: string
  description: string
  /** Where switching to it lands */
  home: string
}

export const DASHBOARDS: DashboardDef[] = [
  { id: 'rm', name: 'RM Dashboard', description: 'Clients, calendar, research and tools', home: '/' },
  { id: 'cms', name: 'CMS Dashboard', description: 'Not designed yet', home: '/cms' },
]

/** Which dashboard a route belongs to. Everything outside the other dashboards' homes is the RM dashboard. */
export const dashboardFor = (pathname: string): DashboardDef =>
  DASHBOARDS.find((d) => d.id !== 'rm' && (pathname === d.home || pathname.startsWith(d.home + '/'))) ?? DASHBOARDS[0]
