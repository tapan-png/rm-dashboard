import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ChevronRight, House } from 'lucide-react'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarRail,
  useSidebar,
} from '@/components/ui/sidebar'
import { DashboardSwitcher } from '@/components/layout/DashboardSwitcher'
import { UserMenu } from '@/components/layout/UserMenu'
import { InboxBadge } from '@/features/inbox/InboxBadge'
import { useAuth } from '@/hooks/useAuth'
import { dashboardFor } from '@/lib/dashboards'
import { NAV_SECTIONS, isNodeActive } from '@/lib/navigation'
import { canSee, isAdmin } from '@/lib/roles'
import type { NavNode } from '@/types/navigation'

export function AppSidebar() {
  const { profile } = useAuth()
  const { pathname } = useLocation()
  const dash = dashboardFor(pathname)
  const cms = dash.id !== 'rm'

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <DashboardSwitcher />
      </SidebarHeader>

      <SidebarContent className="gap-2 pt-2">
        {/* The other dashboards have no modules yet, only a home */}
        {cms && (
          <SidebarGroup>
            <SidebarGroupContent>
              <SidebarMenu className="gap-1.5">
                <SidebarMenuItem>
                  <SidebarMenuButton asChild isActive={pathname === dash.home} tooltip={`${dash.name} home`}>
                    <Link to={dash.home}>
                      <House />
                      <span>Home</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
        {!cms && NAV_SECTIONS.map((section) => {
          // Admin-only modules and pages are hidden from RMs
          const allowed = (n: NavNode): boolean => (!n.adminOnly || isAdmin(profile.role)) && canSee(profile.role, n.roles)
          const prune = (n: NavNode): NavNode => (n.children ? { ...n, children: n.children.filter(allowed).map(prune) } : n)
          const items = section.items.filter(allowed).map(prune)
          if (items.length === 0) return null
          return (
            <SidebarGroup key={section.id}>
              {section.label && <SidebarGroupLabel>{section.label}</SidebarGroupLabel>}
              <SidebarGroupContent>
                <SidebarMenu className="gap-1.5">
                  {items.map((node) => (
                    <ModuleItem key={node.id} node={node} pathname={pathname} />
                  ))}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          )
        })}
      </SidebarContent>

      <SidebarFooter>
        <UserMenu />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}

/** A top-level module: a direct link, or a collapsible list of its pages. */
function ModuleItem({ node, pathname }: { node: NavNode; pathname: string }) {
  const active = isNodeActive(node, pathname)
  const { state, peek } = useSidebar()
  // As an icon rail, sub-pages are hidden, so the module icon shows where you are
  const rail = state === 'collapsed' && !peek
  const [open, setOpen] = useState(active)
  // Open the module when navigation lands inside it (e.g. from a link on a page).
  const [wasActive, setWasActive] = useState(active)
  if (active !== wasActive) {
    setWasActive(active)
    if (active) setOpen(true)
  }

  const Icon = node.icon

  if (!node.children) {
    return (
      <SidebarMenuItem>
        <SidebarMenuButton asChild isActive={active} tooltip={node.title}>
          <Link to={node.path}>
            {Icon && <Icon />}
            <span>{node.title}</span>
          </Link>
        </SidebarMenuButton>
        {node.id === 'inbox' && <InboxBadge />}
      </SidebarMenuItem>
    )
  }

  return (
    <Collapsible asChild open={open} onOpenChange={setOpen} className="group/collapsible">
      <SidebarMenuItem>
        <CollapsibleTrigger asChild>
          <SidebarMenuButton tooltip={node.title} isActive={active && (!open || rail)}>
            {Icon && <Icon />}
            <span>{node.title}</span>
            <ChevronRight className="ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
          </SidebarMenuButton>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <SidebarMenuSub className="my-1 gap-1">
            {node.children.map((child) => (
              <SubItem key={child.id} node={child} pathname={pathname} />
            ))}
          </SidebarMenuSub>
        </CollapsibleContent>
      </SidebarMenuItem>
    </Collapsible>
  )
}

/** A page inside a module; pages with children (Research › Products) nest one more level. */
function SubItem({ node, pathname }: { node: NavNode; pathname: string }) {
  return (
    <SidebarMenuSubItem>
      <SidebarMenuSubButton asChild isActive={node.children ? node.path === pathname : isNodeActive(node, pathname)}>
        <Link to={node.path}>
          <span>{node.title}</span>
        </Link>
      </SidebarMenuSubButton>
      {node.children && (
        <SidebarMenuSub className="mr-0">
          {node.children.map((child) => (
            <SidebarMenuSubItem key={child.id}>
              <SidebarMenuSubButton asChild size="sm" isActive={isNodeActive(child, pathname)}>
                <Link to={child.path}>
                  <span>{child.title}</span>
                </Link>
              </SidebarMenuSubButton>
            </SidebarMenuSubItem>
          ))}
        </SidebarMenuSub>
      )}
    </SidebarMenuSubItem>
  )
}
