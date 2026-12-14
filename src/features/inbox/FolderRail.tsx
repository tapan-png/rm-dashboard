import { Archive, Clock, FileText, Inbox as InboxIcon, Reply, Send, SquarePen, Star, TriangleAlert, type LucideIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { EMAIL_LABEL, type EmailLabel, type Folder } from '@/types/inbox'
import { FOLDER_LABEL, FOLDERS, LABELS, SMART_LABEL, type SmartView, type View } from './views'

const FOLDER_ICON: Record<Folder, LucideIcon> = { inbox: InboxIcon, starred: Star, snoozed: Clock, sent: Send, drafts: FileText, archived: Archive }
const SMART_ICON: Record<SmartView, LucideIcon> = { 'needs-reply': Reply, overdue: TriangleAlert }

export interface RailCounts {
  folders: Partial<Record<Folder, number>>
  smart: Record<SmartView, number>
  labels: Partial<Record<EmailLabel, number>>
  clients: { id: string; name: string; unread: number }[]
}

function RailItem({ icon: Icon, label, count, active, onClick, strong }: { icon?: LucideIcon; label: string; count?: number; active: boolean; onClick: () => void; strong?: boolean }) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        aria-current={active ? 'page' : undefined}
        className={cn('flex h-8 w-full items-center gap-2.5 rounded-md px-2.5 text-left text-sm hover:bg-muted', active && 'bg-accent font-medium text-accent-foreground hover:bg-accent')}
      >
        {Icon && <Icon className="size-4 shrink-0" aria-hidden />}
        <span className="min-w-0 flex-1 truncate">{label}</span>
        {!!count && <span className={cn('text-xs tabular-nums', strong ? 'font-semibold text-foreground' : 'text-muted-foreground')}>{count}</span>}
      </button>
    </li>
  )
}

/** Compose, folders, labels, smart views and clients with unread mail */
export function FolderRail({
  view,
  label,
  clientId,
  counts,
  onView,
  onLabel,
  onClient,
  onCompose,
  className,
}: {
  view: View
  label: EmailLabel | null
  clientId: string | null
  counts: RailCounts
  onView: (v: View) => void
  onLabel: (l: EmailLabel | null) => void
  onClient: (id: string | null) => void
  onCompose: () => void
  className?: string
}) {
  return (
    <nav aria-label="Mail folders" className={cn('flex-col gap-4 overflow-y-auto overscroll-contain p-3', className)}>
      <Button onClick={onCompose} className="w-full justify-start">
        <SquarePen />
        Compose
      </Button>
      <ul className="space-y-0.5">
        {FOLDERS.map((f) => (
          <RailItem key={f} icon={FOLDER_ICON[f]} label={FOLDER_LABEL[f]} count={counts.folders[f]} strong={f === 'inbox'} active={view === f && !label && !clientId} onClick={() => onView(f)} />
        ))}
      </ul>
      <div>
        <h3 className="px-2.5 pb-1 text-xs font-medium text-muted-foreground">Smart views</h3>
        <ul className="space-y-0.5">
          {(Object.keys(SMART_LABEL) as SmartView[]).map((s) => (
            <RailItem key={s} icon={SMART_ICON[s]} label={SMART_LABEL[s]} count={counts.smart[s]} strong={s === 'overdue'} active={view === s && !label && !clientId} onClick={() => onView(s)} />
          ))}
        </ul>
      </div>
      <div>
        <h3 className="px-2.5 pb-1 text-xs font-medium text-muted-foreground">Labels</h3>
        <ul className="space-y-0.5">
          {LABELS.map((l) => (
            <RailItem key={l} label={EMAIL_LABEL[l]} count={counts.labels[l]} active={label === l} onClick={() => onLabel(label === l ? null : l)} />
          ))}
        </ul>
      </div>
      {counts.clients.length > 0 && (
        <div>
          <h3 className="px-2.5 pb-1 text-xs font-medium text-muted-foreground">Clients with unread</h3>
          <ul className="space-y-0.5">
            {counts.clients.map((c) => (
              <RailItem key={c.id} label={c.name} count={c.unread} strong active={clientId === c.id} onClick={() => onClient(clientId === c.id ? null : c.id)} />
            ))}
          </ul>
        </div>
      )}
    </nav>
  )
}
