import { useLocation, useNavigate } from 'react-router-dom'
import { Check, ChevronsUpDown } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from '@/components/ui/sidebar'
import { DASHBOARDS, dashboardFor } from '@/lib/dashboards'
import { cn } from '@/lib/utils'

/** Billions logo and the current dashboard's name; opens a menu to switch to another dashboard. */
export function DashboardSwitcher() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { isMobile, setPeek } = useSidebar()
  const current = dashboardFor(pathname)

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        {/* Closing the menu also closes the hover-opened sidebar */}
        <DropdownMenu onOpenChange={(o) => !o && setPeek(false)}>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton size="lg" className="data-[state=open]:bg-sidebar-accent" aria-label={`${current.name}. Switch dashboard`}>
              <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary text-sm font-semibold text-primary-foreground">
                B
              </span>
              <span className="flex min-w-0 flex-1 flex-col leading-tight">
                <span className="text-sm font-semibold">Billions</span>
                <span className="truncate text-xs text-muted-foreground">{current.name}</span>
              </span>
              <ChevronsUpDown className="ml-auto size-4 text-muted-foreground" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-64" side={isMobile ? 'bottom' : 'right'} align="start" sideOffset={4}>
            <DropdownMenuLabel className="text-xs text-muted-foreground">Switch dashboard</DropdownMenuLabel>
            {DASHBOARDS.map((d) => (
              <DropdownMenuItem key={d.id} onSelect={() => d.id !== current.id && navigate(d.home)} className="items-start gap-2.5 py-2">
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-sm font-medium">{d.name}</span>
                  <span className="text-xs text-muted-foreground">{d.description}</span>
                </span>
                <Check className={cn('mt-0.5 size-4 text-primary', d.id !== current.id && 'invisible')} />
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}
