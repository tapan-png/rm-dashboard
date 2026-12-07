import { Link } from 'react-router-dom'
import { ArrowRight, Sparkles } from 'lucide-react'
import { PageHeader } from '@/components/shared/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { OrderHandoff } from '@/features/actions/OrderHandoff'
import type { NavNode } from '@/types/navigation'

/**
 * Stand-in for a page that hasn't been designed yet. Shows where the page sits
 * in the IA and what it will contain. Replace the route's element with the real
 * page as each one is built.
 */
export function PlaceholderPage({ node }: { node: NavNode }) {
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title={node.pageTitle ?? node.title}
        description={node.description}
        actions={<Badge variant="secondary">In design</Badge>}
      />

      {node.path.startsWith('/transactions/') && <OrderHandoff />}

      {node.planned && node.planned.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Sparkles className="size-4 text-muted-foreground" />
              What this page will have
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2 text-sm">
              {node.planned.map((item) => (
                <li key={item} className="flex gap-2">
                  <span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-muted-foreground" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {node.children && (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {node.children.map((child) => (
            <Link key={child.id} to={child.path} className="group rounded-xl focus-visible:outline-2">
              <Card className="h-full transition-colors group-hover:bg-muted/50">
                <CardHeader>
                  <CardTitle className="flex items-center justify-between text-base">
                    {child.pageTitle ?? child.title}
                    <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                  </CardTitle>
                  <CardDescription>{child.description}</CardDescription>
                </CardHeader>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
