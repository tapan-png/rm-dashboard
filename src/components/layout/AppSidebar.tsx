import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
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
import { UserMenu } from '@/components/layout/UserMenu'
import { useAuth } from '@/hooks/useAuth'
import { NAV_SECTIONS, isNodeActive } from '@/lib/navigation'
import type { NavNode } from '@/types/navigation'

export function AppSidebar() {
  const { profile } = useAuth()
  const { pathname } = useLocation()

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild>
              <Link to="/">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary text-sm font-semibold text-primary-foreground">
                  B
                </span>
                <span className="flex flex-col leading-tight">
                  <span className="text-sm font-semibold">Billions</span>
                  <span className="text-xs text-muted-foreground">RM Dashboard</span>
                </span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent className="gap-2 pt-2">
        {NAV_SECTIONS.map((section) => {
          const items = section.items.filter((n) => !n.adminOnly || profile.role === 'admin')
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
