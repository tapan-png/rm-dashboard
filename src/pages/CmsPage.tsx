import { Link } from 'react-router-dom'
import { LayoutTemplate } from 'lucide-react'
import { PageHeader } from '@/components/shared/PageHeader'
import { Button } from '@/components/ui/button'

/** Placeholder for a dashboard reached from the switcher (CMS, RM Performance) that isn't designed yet. */
export function CmsPage({ title = 'CMS Dashboard', description = 'A separate dashboard in the same app. Its screens haven’t been designed yet.' }: { title?: string; description?: string }) {
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title={title} description={description} />
      <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed px-6 py-16 text-center">
        <span className="flex size-10 items-center justify-center rounded-full bg-brand-100 text-brand-800">
          <LayoutTemplate className="size-5" />
        </span>
        <p className="text-sm text-muted-foreground">Nothing here yet. The RM Dashboard is where work is happening.</p>
        <Button asChild>
          <Link to="/">Back to RM Dashboard</Link>
        </Button>
      </div>
    </div>
  )
}
