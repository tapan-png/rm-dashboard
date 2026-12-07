import { Fragment } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Bell, Search } from 'lucide-react'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Separator } from '@/components/ui/separator'
import { SidebarTrigger } from '@/components/ui/sidebar'
import { findNavEntry } from '@/lib/navigation'

export function TopBar() {
  const { pathname } = useLocation()
  const entry = findNavEntry(pathname)

  return (
    <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center gap-3 border-b bg-background px-4">
      <SidebarTrigger className="-ml-1" />
      <Separator orientation="vertical" className="data-vertical:h-4 data-vertical:self-center" />

      {entry && (
        <Breadcrumb className="hidden min-w-0 md:block">
          <BreadcrumbList>
            {entry.trail.map((n) => (
              <Fragment key={n.id}>
                <BreadcrumbItem>
                  {/* Modules without an overview page just redirect, so show them as plain text. */}
                  {n.overview ? (
                    <BreadcrumbLink asChild>
                      <Link to={n.path}>{n.title}</Link>
                    </BreadcrumbLink>
                  ) : (
                    <span>{n.title}</span>
                  )}
                </BreadcrumbItem>
                <BreadcrumbSeparator />
              </Fragment>
            ))}
            {entry.leaf ? (
              <>
                <BreadcrumbItem>
                  <BreadcrumbLink asChild>
                    <Link to={entry.node.path}>{entry.node.title}</Link>
                  </BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator />
                <BreadcrumbItem>
                  <BreadcrumbPage>{entry.leaf}</BreadcrumbPage>
                </BreadcrumbItem>
              </>
            ) : (
              <BreadcrumbItem>
                <BreadcrumbPage>{entry.node.title}</BreadcrumbPage>
              </BreadcrumbItem>
            )}
          </BreadcrumbList>
        </Breadcrumb>
      )}

      <div className="ml-auto flex items-center gap-2">
        <div className="relative w-56 lg:w-80">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            placeholder="Search customers, products, research"
            aria-label="Search"
            className="pl-8"
          />
        </div>
        <Button variant="ghost" size="icon" aria-label="Notifications">
          <Bell />
        </Button>
      </div>
    </header>
  )
}
