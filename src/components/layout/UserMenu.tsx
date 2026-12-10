import { useNavigate } from 'react-router-dom'
import { ChevronsUpDown, LogOut, UserCog, UserRound } from 'lucide-react'
import { toast } from 'sonner'
import { signOut, switchRole } from '@/api/auth'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from '@/components/ui/sidebar'
import { useAuth } from '@/hooks/useAuth'
import { initials } from '@/lib/format'
import { ROLE_ORDER, ROLES } from '@/lib/roles'
import type { UserRole } from '@/types/user'

/** The RM's chip at the bottom of the sidebar, with profile and log out. */
export function UserMenu() {
  const { profile } = useAuth()
  const { isMobile, setPeek } = useSidebar()
  const navigate = useNavigate()

  const handleSignOut = async () => {
    await signOut()
    navigate('/login', { replace: true })
  }

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        {/* Closing the menu also closes the hover-opened sidebar */}
        <DropdownMenu onOpenChange={(o) => !o && setPeek(false)}>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton size="lg" className="data-[state=open]:bg-sidebar-accent">
              <Avatar className="size-8">
                <AvatarFallback className="text-xs">{initials(profile.name)}</AvatarFallback>
              </Avatar>
              <span className="flex min-w-0 flex-col leading-tight">
                <span className="truncate text-sm font-medium">{profile.name}</span>
                <span className="truncate text-xs text-muted-foreground">{ROLES[profile.role].label}</span>
              </span>
              <ChevronsUpDown className="ml-auto size-4" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent side={isMobile ? 'top' : 'right'} align="end" className="w-56">
            <DropdownMenuLabel className="flex flex-col">
              <span className="text-sm font-medium">{profile.name}</span>
              <span className="text-xs font-normal text-muted-foreground">{profile.email}</span>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => navigate('/profile')}>
              <UserRound />
              My profile
            </DropdownMenuItem>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                <UserCog />
                View as (demo)
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="w-44">
                <DropdownMenuRadioGroup
                  value={profile.role}
                  onValueChange={(v) => {
                    const p = switchRole(v as UserRole)
                    toast.success(`Now viewing as ${ROLES[p.role].label}.`)
                    // Admin-only pages aren't open to the other roles
                    if ((!ROLES[p.role].admin && /\/(customers\/all|user-management)/.test(location.hash)) || (p.role !== 'ic' && !ROLES[p.role].admin && /\/investment-committee/.test(location.hash))) navigate('/')
                  }}
                >
                  {ROLE_ORDER.map((r) => (
                    <DropdownMenuRadioItem key={r} value={r}>
                      {ROLES[r].label}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={handleSignOut}>
              <LogOut />
              Log out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}
