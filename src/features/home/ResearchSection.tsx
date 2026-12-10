import { useState } from 'react'
import { Link } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import { ArrowRight, Share2 } from 'lucide-react'
import { toast } from 'sonner'
import { markResearchRead, readResearchIds, researchShareLink } from '@/api/home'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { cn } from '@/lib/utils'
import { RESEARCH_TYPE_LABEL, type ResearchItem } from '@/mocks/research'
import { EmptyState, ErrorState, HomeSection, RowsSkeleton } from './bits'

async function share(item: ResearchItem) {
  const link = researchShareLink(item)
  try {
    await navigator.clipboard.writeText(link)
    toast.success('Link copied. Paste it into WhatsApp or email to share with a client.', { description: link })
  } catch {
    toast.success('Here’s the client link to share.', { description: link })
  }
}

const meta = (r: ResearchItem) => `${r.author} · ${format(parseISO(r.date), 'd MMM')} · ${r.type === 'webinar' ? `${r.minutes} min session` : `${r.minutes} min read`}`

export function ResearchSection({ items, error, onRetry, className }: { items: ResearchItem[] | null; error: boolean; onRetry: () => void; className?: string }) {
  const [readIds, setReadIds] = useState(readResearchIds)
  const [opened, setOpened] = useState<ResearchItem | null>(null)
  const unread = items?.filter((r) => !readIds.includes(r.id)).length ?? 0

  const setRead = (id: string, isRead: boolean) => {
    markResearchRead(id, isRead)
    setReadIds(readResearchIds())
  }
  const open = (r: ResearchItem) => {
    setOpened(r)
    if (!readIds.includes(r.id)) setRead(r.id, true)
  }

  return (
    <HomeSection className={className} id="home-research" title="From research" count={items ? items.length : null} description={items ? (unread ? `${unread} new from the research team` : 'You’re up to date with the research team') : 'Notes, fund reviews and webinars'}>
      {error && !items ? (
        <ErrorState what="research" onRetry={onRetry} />
      ) : !items ? (
        <RowsSkeleton rows={4} />
      ) : items.length === 0 ? (
        <EmptyState>Nothing shared by the research team yet.</EmptyState>
      ) : (
        <ul className="divide-y">
          {items.map((r) => {
            const isNew = !readIds.includes(r.id)
            return (
              <li key={r.id} className="flex flex-wrap items-start gap-x-3 gap-y-2 py-3 first:pt-0 last:pb-0 sm:flex-nowrap">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    <span className="rounded bg-muted px-1.5 py-px text-foreground">{RESEARCH_TYPE_LABEL[r.type]}</span>
                    {isNew && <span className="rounded bg-brand-800 px-1.5 py-px font-medium text-primary-foreground">New</span>}
                  </p>
                  <button type="button" onClick={() => open(r)} className={cn('mt-1 block text-left text-sm hover:underline', isNew ? 'font-semibold' : 'font-medium')}>
                    {r.title}
                  </button>
                  <p className="mt-0.5 text-xs text-muted-foreground">{meta(r)}</p>
                  <p className="mt-1 flex flex-wrap gap-1">
                    {r.tags.map((tag) => (
                      <span key={tag} className="rounded-full border px-2 py-px text-xs text-muted-foreground">
                        {tag}
                      </span>
                    ))}
                  </p>
                </div>
                <Button size="sm" variant="outline" onClick={() => void share(r)}>
                  <Share2 />
                  Share with client
                </Button>
              </li>
            )
          })}
        </ul>
      )}

      <Sheet open={!!opened} onOpenChange={(o) => !o && setOpened(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          {opened && (
            <>
              <SheetHeader>
                <p className="text-xs text-muted-foreground">{RESEARCH_TYPE_LABEL[opened.type]}</p>
                <SheetTitle className="text-base">{opened.title}</SheetTitle>
                <SheetDescription>{meta(opened)}</SheetDescription>
              </SheetHeader>
              <div className="space-y-4 px-4 pb-6 text-sm">
                <p>{opened.summary}</p>
                <div>
                  <p className="mb-1.5 text-xs font-medium text-muted-foreground">What to tell clients</p>
                  <ul className="list-disc space-y-1 pl-5">
                    {opened.points.map((pt) => (
                      <li key={pt}>{pt}</li>
                    ))}
                  </ul>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => void share(opened)}>
                    <Share2 />
                    Share with client
                  </Button>
                  {opened.to && (
                    <Button size="sm" variant="outline" asChild>
                      <Link to={opened.to}>
                        Open in Research
                        <ArrowRight />
                      </Link>
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setRead(opened.id, false)
                      setOpened(null)
                    }}
                  >
                    Mark as unread
                  </Button>
                </div>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </HomeSection>
  )
}
