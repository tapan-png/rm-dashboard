import type { UserRole } from '@/types/user'
import type { LucideIcon } from 'lucide-react'

/**
 * One node in the dashboard's information architecture.
 * Top-level nodes are modules (they carry an icon); nested nodes are pages.
 * A node with `children` and no `overview` only groups its children: visiting
 * its path redirects to the first child.
 */
export interface NavNode {
  id: string
  /** Short label for the sidebar and breadcrumbs */
  title: string
  /** Longer heading for the page itself, when `title` is an abbreviation */
  pageTitle?: string
  /** Hash route, e.g. "/customers/leads" */
  path: string
  /** One line on what the page is for, shown under the page title */
  description: string
  /** What the page will contain once it is built (shown on placeholder pages) */
  planned?: string[]
  icon?: LucideIcon
  children?: NavNode[]
  /** The node has its own landing page in addition to its children */
  overview?: boolean
  /** Only visible to users with the admin role */
  adminOnly?: boolean
  /** Only visible to these roles (and admins) */
  roles?: UserRole[]
}

export interface NavSection {
  id: string
  /** Optional heading shown above the section in the sidebar */
  label?: string
  items: NavNode[]
}
