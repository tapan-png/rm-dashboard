import { useMemo, useRef, useState } from 'react'
import { BookOpen, FileText, Lightbulb, Paperclip, Plus, Search, Upload } from 'lucide-react'
import { holdingsOf, proposalsOf } from '@/api/customers'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'
import { RESOURCES } from '@/mocks/resources'
import type { EmailTemplate } from '@/mocks/emailTemplates'
import type { Client } from '@/types/client'
import { PROPOSAL_STATUS_LABEL } from '@/types/engagement'
import { hasStatement } from './attachments'
import { nudgesFor, shareableProposal, templatesFor, type AttachRequest } from './clientContext'

const first = (name: string) => name.split(' ')[0]

export interface SidePanelProps {
  client?: Client
  /** Clients among the recipients, to switch between */
  clients: Client[]
  onPickClient: (id: string) => void
  onInsert: (text: string) => void
  onAttach: (req: AttachRequest) => void
  onUpload: (files: FileList) => void
  onTemplate: (t: EmailTemplate) => void
  activeTemplateId?: string
}

export function ComposeSidePanel(p: SidePanelProps) {
  return (
    <Tabs defaultValue={p.client ? 'mention' : 'templates'} className="flex min-h-0 flex-col gap-3">
      <TabsList className="w-full">
        <TabsTrigger value="mention" className="flex-1 text-xs">
          <Lightbulb /> Mention
        </TabsTrigger>
        <TabsTrigger value="templates" className="flex-1 text-xs">
          <FileText /> Templates
        </TabsTrigger>
        <TabsTrigger value="attach" className="flex-1 text-xs">
          <Paperclip /> Attach
        </TabsTrigger>
      </TabsList>
      {p.clients.length > 1 && (
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          For
          <select className="h-7 flex-1 rounded-md border bg-background px-2 text-xs text-foreground" value={p.client?.id} onChange={(e) => p.onPickClient(e.target.value)}>
            {p.clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <TabsContent value="mention" className="min-h-0">
        <Nudges {...p} />
      </TabsContent>
      <TabsContent value="templates" className="min-h-0">
        <Templates {...p} />
      </TabsContent>
      <TabsContent value="attach" className="min-h-0">
        <Attach {...p} />
      </TabsContent>
    </Tabs>
  )
}

function Nudges({ client, onInsert, onAttach }: SidePanelProps) {
  const [now] = useState(() => new Date())
  const nudges = useMemo(() => (client ? nudgesFor(client, now) : []), [client, now])
  if (!client)
    return (
      <Empty icon={<Lightbulb className="size-5" />} title="Add a client in To">
        You’ll see what’s worth mentioning: proposals waiting, maturities, failed SIPs, goals and more.
      </Empty>
    )
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">Worth mentioning to {first(client.name)}. Insert adds a sentence where your cursor is.</p>
      <ul className="space-y-2">
        {nudges.map((n) => (
          <li key={n.id} className={cn('rounded-lg border p-2.5', n.urgent && 'border-caution-200 bg-caution-100/40')}>
            <p className="text-sm font-medium">{n.title}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">{n.detail}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Button size="xs" variant="outline" onClick={() => onInsert(n.sentence)}>
                <Plus /> Insert
              </Button>
              {n.attach && (
                <Button size="xs" variant="ghost" onClick={() => onAttach(n.attach!.request)}>
                  <Paperclip /> {n.attach.label}
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Templates({ client, onTemplate, activeTemplateId }: SidePanelProps) {
  const [now] = useState(() => new Date())
  const list = useMemo(() => templatesFor(client, now), [client, now])
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">{client ? `Filled in from ${first(client.name)}’s data. ` : ''}Picking one replaces the subject and body.</p>
      <ul className="space-y-1.5">
        {list.map(({ template: t, fits }) => (
          <li key={t.id}>
            <button
              type="button"
              onClick={() => onTemplate(t)}
              className={cn('w-full rounded-lg border p-2.5 text-left hover:bg-muted', activeTemplateId === t.id && 'border-brand-300 bg-brand-50', !fits && 'opacity-70')}
            >
              <span className="flex items-center gap-2">
                <span className="text-sm font-medium">{t.name}</span>
                <span className="ml-auto text-xs text-muted-foreground">{t.category}</span>
              </span>
              <span className="mt-0.5 block text-xs text-muted-foreground">
                {t.description}
                {client && !fits && ' · Nothing on file for this client yet'}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Attach({ client, onAttach, onUpload }: SidePanelProps) {
  const [q, setQ] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const proposal = client ? shareableProposal(client.id) : undefined
  const latest = client ? [...proposalsOf(client.id)].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0] : undefined
  const blocked = latest && (latest.status === 'ic-review' || latest.status === 'ic-returned' || latest.status === 'draft') ? latest : undefined
  const held = useMemo(() => new Set(client ? holdingsOf(client.id).flatMap((h) => (h.productId ? [h.productId] : [])) : []), [client])

  const s = q.trim().toLowerCase()
  const factsheets = RESOURCES.filter((r) => r.type === 'factsheet' && r.productId && (!s || r.title.toLowerCase().includes(s)))
    .sort((a, b) => Number(held.has(b.productId ?? '')) - Number(held.has(a.productId ?? '')))
    .slice(0, s ? 8 : 4)
  const notes = RESOURCES.filter((r) => r.shareable && (r.type === 'article' || r.type === 'report') && (!s || r.title.toLowerCase().includes(s))).slice(0, s ? 8 : 4)

  return (
    <div className="space-y-4">
      {client ? (
        <Section title={`${first(client.name)}’s documents`}>
          {hasStatement(client.id) ? (
            <>
              <Row label="Holding statement" sub="Mutual funds, as of today" onClick={() => onAttach({ kind: 'statement', clientId: client.id })} />
              <Row label="Capital gains statement" sub="This financial year, for ITR" onClick={() => onAttach({ kind: 'statement', clientId: client.id, which: 'cg' })} />
            </>
          ) : (
            <p className="text-xs text-muted-foreground">No investments through Billions yet, so no statements.</p>
          )}
          {proposal && <Row label={`Proposal ${proposal.ref}`} sub={PROPOSAL_STATUS_LABEL[proposal.status]} onClick={() => onAttach({ kind: 'proposal', clientId: client.id, proposalId: proposal.id })} />}
          {blocked && (!proposal || blocked.updatedAt > (proposal.sentAt ?? proposal.updatedAt)) && (
            <p className="rounded-md bg-muted px-2 py-1.5 text-xs text-muted-foreground">
              {blocked.ref} is {blocked.status === 'draft' ? 'still a draft' : 'with the Investment Committee'}, so it can’t be shared yet.
            </p>
          )}
        </Section>
      ) : (
        <p className="text-xs text-muted-foreground">Add a client in To to attach their statements and proposal.</p>
      )}
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search factsheets and research" className="h-8 pl-7 text-xs" aria-label="Search factsheets and research" />
      </div>
      <Section title="Factsheets">
        {factsheets.map((r) => (
          <Row key={r.id} label={r.title.replace(/: factsheet.*$/, '')} sub={held.has(r.productId ?? '') ? `${client ? first(client.name) + ' holds this · ' : ''}${r.tags.join(' · ')}` : r.tags.join(' · ')} onClick={() => onAttach({ kind: 'factsheet', productId: r.productId! })} />
        ))}
        {!factsheets.length && <p className="text-xs text-muted-foreground">No factsheets match.</p>}
      </Section>
      <Section title="Research notes">
        {notes.map((r) => (
          <Row key={r.id} icon={<BookOpen />} label={r.title} sub={`${r.author} · ${r.minutes} min`} onClick={() => onAttach({ kind: 'research', resourceId: r.id })} />
        ))}
        {!notes.length && <p className="text-xs text-muted-foreground">No research notes match.</p>}
      </Section>
      <input
        ref={fileRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) onUpload(e.target.files)
          e.target.value = ''
        }}
      />
      <Button variant="outline" size="sm" className="w-full" onClick={() => fileRef.current?.click()}>
        <Upload /> Upload from computer
      </Button>
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-1 text-xs font-medium text-muted-foreground">{title}</p>
      <div className="space-y-1">{children}</div>
    </div>
  )
}

function Row({ label, sub, onClick, icon }: { label: string; sub?: string; onClick: () => void; icon?: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left hover:bg-muted [&_svg]:mt-0.5 [&_svg]:size-3.5 [&_svg]:shrink-0 [&_svg]:text-muted-foreground">
      {icon ?? <FileText />}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm">{label}</span>
        {sub && <span className="block truncate text-xs text-muted-foreground">{sub}</span>}
      </span>
      <Plus />
    </button>
  )
}

function Empty({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-1 rounded-lg border border-dashed px-4 py-8 text-center">
      <span className="text-muted-foreground">{icon}</span>
      <p className="text-sm font-medium">{title}</p>
      <p className="text-xs text-muted-foreground">{children}</p>
    </div>
  )
}
