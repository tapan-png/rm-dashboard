import { useEffect, useMemo, useRef, useState } from 'react'
import { addDays, format, nextMonday, parseISO, setHours, setMinutes, startOfDay } from 'date-fns'
import { BellRing, Clock, Paperclip, Send, Trash2, Users, X } from 'lucide-react'
import { toast } from 'sonner'
import { allCustomers, customerById } from '@/api/customers'
import { deleteDraft, readDraft, saveDraft, sendEmail } from '@/api/compose'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Switch } from '@/components/ui/switch'
import { useAuth } from '@/hooks/useAuth'
import { cn } from '@/lib/utils'
import type { EmailTemplate } from '@/mocks/emailTemplates'
import type { Client } from '@/types/client'
import type { ComposeDraft } from '@/types/inbox'
import { buildAttachment, formatSize, fromFile, type BuiltAttachment } from './attachments'
import { BulkCompose } from './BulkCompose'
import { fillTemplate, shareableProposal, templateValues, type AttachRequest } from './clientContext'
import { checkCompliance, maskIds, openBlocks, withDisclaimer, type ComplianceIssue } from './compliance'
import { ComplianceList } from './ComplianceList'
import { ComposeSidePanel } from './ComposeSidePanel'
import { ConfirmDialog, type ConfirmAction } from './ConfirmDialog'
import { RecipientInput, type Recipient } from './RecipientInput'
import { signatureText, stripSignature, withSignature } from './signature'

/**
 * CONTRACT: the compose window. Open it for a new email (no draft), a reply
 * (draft.threadId + to + subject "Re: …"), or with a client preselected.
 * onSent is called after the email is sent or saved as a draft.
 */
export interface ComposeProps {
  open: boolean
  draft?: Partial<ComposeDraft>
  /** Preselect a client as the recipient */
  clientId?: string
  onClose: () => void
  onSent?: (kind: 'sent' | 'draft') => void
}

export function ComposeDialog({ open, draft, clientId, onClose, onSent }: ComposeProps) {
  // The body decides whether closing needs a "save or discard?" question
  const requestClose = useRef<() => void>(onClose)
  return (
    <Dialog open={open} onOpenChange={(o) => !o && requestClose.current()}>
      <DialogContent
        className="flex h-[min(94svh,860px)] w-[calc(100%-1.5rem)] max-w-none flex-col gap-0 overflow-hidden p-0 sm:max-w-6xl"
        onFocusOutside={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
      >
        {open && <ComposeBody draft={draft} clientId={clientId} onClose={onClose} onSent={onSent} registerClose={(fn) => {
              requestClose.current = fn
            }} />}
      </DialogContent>
    </Dialog>
  )
}

type Confirm = { kind: 'close' } | { kind: 'discard' } | { kind: 'template'; template: EmailTemplate } | null

const recipientsOf = (draft: Partial<ComposeDraft> | undefined, clientId: string | undefined): Recipient[] => {
  const to: Recipient[] = [...(draft?.to ?? [])]
  const c = clientId ? customerById(clientId) : undefined
  if (c && c.email && !to.some((r) => r.clientId === c.id || r.email.toLowerCase() === c.email.toLowerCase())) to.unshift({ name: c.name, email: c.email, clientId: c.id })
  // Tag known clients that came in as bare addresses (e.g. a reply)
  return to.map((r) => {
    if (r.clientId) return r
    const match = allCustomers().find((c) => c.email && c.email.toLowerCase() === r.email.toLowerCase())
    return match ? { ...r, clientId: match.id } : r
  })
}

function ComposeBody({ draft, clientId, onClose, onSent, registerClose }: Omit<ComposeProps, 'open'> & { registerClose: (fn: () => void) => void }) {
  const { profile } = useAuth()
  const [saved] = useState(() => (draft?.id ? readDraft(draft.id) : undefined))
  const [init] = useState(() => {
    const base = { ...draft, ...(saved ?? {}) }
    return {
      to: recipientsOf(base, clientId),
      cc: (base.cc ?? []) as Recipient[],
      subject: base.subject ?? '',
      body: stripSignature(base.body ?? '', profile),
      attachments: (base.attachments ?? []).map((attachment): BuiltAttachment => ({ attachment })),
    }
  })
  const isReply = !!draft?.threadId
  const kindLabel = isReply ? (/^fwd?:/i.test(init.subject) ? 'Forward' : 'Reply') : saved ? 'Draft' : 'New email'

  const [mode, setMode] = useState<'single' | 'bulk'>('single')
  const [to, setTo] = useState<Recipient[]>(init.to)
  const [cc, setCc] = useState<Recipient[]>(init.cc)
  const [showCc, setShowCc] = useState(init.cc.length > 0)
  const [subject, setSubject] = useState(init.subject)
  const [body, setBody] = useState(init.body)
  const [attachments, setAttachments] = useState<BuiltAttachment[]>(init.attachments)
  const [templateId, setTemplateId] = useState(draft?.templateId)
  const [lastFilled, setLastFilled] = useState<string | undefined>()
  const [acks, setAcks] = useState<Set<string>>(new Set())
  const [signature, setSignature] = useState(true)
  const [remind, setRemind] = useState(!!saved?.remindAfterDays)
  const [remindDays, setRemindDays] = useState(saved?.remindAfterDays ?? 3)
  const [laterOpen, setLaterOpen] = useState(false)
  const [laterAt, setLaterAt] = useState(() => format(setMinutes(setHours(addDays(startOfDay(new Date()), 1), 9), 0), "yyyy-MM-dd'T'HH:mm"))
  const [laterError, setLaterError] = useState('')
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState<Confirm>(null)
  const [focusId, setFocusId] = useState<string | undefined>(clientId)

  const bodyRef = useRef<HTMLTextAreaElement>(null)
  const cursor = useRef<number | null>(null)

  const clients = useMemo(() => to.flatMap((r) => (r.clientId ? [customerById(r.clientId)].filter((c): c is Client => !!c) : [])), [to])
  const client = clients.find((c) => c.id === focusId) ?? clients[0]

  const dirty =
    JSON.stringify({ to, cc, subject, body, a: attachments.map((a) => a.attachment.name) }) !==
    JSON.stringify({ to: init.to, cc: init.cc, subject: init.subject, body: init.body, a: init.attachments.map((a) => a.attachment.name) })

  const issues: ComplianceIssue[] = useMemo(
    () => checkCompliance({ subject, body, to, cc, attachments: attachments.map((a) => a.attachment) }),
    [subject, body, to, cc, attachments],
  )
  const blocks = openBlocks(issues, acks)

  const errors = {
    to: tried && !to.length ? 'Add at least one recipient.' : undefined,
    subject: tried && !subject.trim() ? 'Add a subject.' : undefined,
    body: tried && !body.trim() ? 'Write a message.' : undefined,
  }

  const close = () => {
    if (busy) return
    if (dirty) setConfirm({ kind: 'close' })
    else onClose()
  }
  useEffect(() => {
    registerClose(close)
  })

  /* ---------- Editing ---------- */

  const rememberCursor = () => {
    if (bodyRef.current) cursor.current = bodyRef.current.selectionStart
  }

  const insert = (text: string) => {
    const at = cursor.current ?? body.length
    const before = body.slice(0, at)
    const after = body.slice(at)
    const lead = !before.trim() ? '' : before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n'
    const trail = !after.trim() ? '' : after.startsWith('\n') ? '\n' : '\n\n'
    const next = before.replace(/[ \t]+$/, '') + lead + text + trail + after
    const end = (before.replace(/[ \t]+$/, '') + lead + text).length
    setBody(next)
    cursor.current = end
    requestAnimationFrame(() => {
      const el = bodyRef.current
      if (!el) return
      el.focus()
      el.setSelectionRange(end, end)
    })
  }

  const addAttachments = (list: BuiltAttachment[]) => {
    setAttachments((cur) => [...cur, ...list.filter((a) => !cur.some((c) => c.attachment.name === a.attachment.name))])
  }

  const attach = (req: AttachRequest) => {
    const built = buildAttachment(req, profile)
    if (!built) {
      toast.error('Couldn’t prepare that document. Try another one.')
      return
    }
    if (attachments.some((a) => a.attachment.name === built.attachment.name)) {
      toast.info(`${built.attachment.name} is already attached.`)
      return
    }
    addAttachments([built])
    toast.success(`Attached ${built.attachment.name}.`)
  }

  const applyTemplate = (t: EmailTemplate) => {
    const filled = fillTemplate(t, templateValues(client, profile.name, new Date()))
    // Replies keep their "Re:" subject
    if (!isReply) setSubject(filled.subject)
    setBody(filled.body)
    setLastFilled(filled.body)
    setTemplateId(t.id)
    setAcks(new Set())
    cursor.current = null
    if (t.suggestAttach && client) {
      const req: AttachRequest | undefined =
        t.suggestAttach === 'statement' ? { kind: 'statement', clientId: client.id } : t.suggestAttach === 'house-view' ? { kind: 'research', resourceId: 'rs-1201-hv' } : undefined
      const proposalReq = t.suggestAttach === 'proposal' ? proposalRequest(client.id) : undefined
      const r = req ?? proposalReq
      if (r) toast(`${t.name} usually goes with an attachment.`, { action: { label: 'Attach it', onClick: () => attach(r) } })
    }
  }

  const pickTemplate = (t: EmailTemplate) => {
    if (body.trim() && body !== lastFilled) setConfirm({ kind: 'template', template: t })
    else applyTemplate(t)
  }

  const fix = (f: NonNullable<ComplianceIssue['fix']>) => {
    if (f === 'add-disclaimer') setBody((b) => withDisclaimer(b))
    else {
      setBody((b) => maskIds(b))
      setSubject((s) => maskIds(s))
    }
  }

  /* ---------- Sending ---------- */

  const buildDraft = (forSend: boolean): ComposeDraft => ({
    id: saved?.id ?? draft?.id,
    threadId: draft?.threadId,
    to,
    cc: cc.length ? cc : undefined,
    subject: subject.trim(),
    body: forSend && signature ? withSignature(body, profile) : body,
    attachments: attachments.map((a) => a.attachment),
    templateId,
  })

  const who = () => (to.length === 1 ? to[0].name : `${to[0].name} and ${to.length - 1} other${to.length > 2 ? 's' : ''}`)

  const ready = (): boolean => {
    setTried(true)
    if (!to.length || !subject.trim() || !body.trim()) {
      toast.error('Add a recipient, a subject and a message first.')
      return false
    }
    if (blocks.length) {
      toast.error(blocks.length === 1 ? `Fix or acknowledge the compliance check first: ${blocks[0].title.toLowerCase()}.` : `Fix or acknowledge ${blocks.length} compliance checks first.`)
      return false
    }
    return true
  }

  const send = async () => {
    if (!ready()) return
    setBusy(true)
    try {
      await sendEmail(buildDraft(true), { remindAfterDays: remind ? remindDays : undefined })
      toast.success(`Email sent to ${who()}.${remind ? ` We’ll remind you on ${format(addDays(new Date(), remindDays), 'd MMM')} if there’s no reply.` : ''}`)
      onSent?.('sent')
      onClose()
    } catch {
      toast.error('Couldn’t send that. Try again.')
      setBusy(false)
    }
  }

  const sendLater = async () => {
    const when = laterAt ? parseISO(laterAt) : null
    if (!when || Number.isNaN(when.getTime()) || when <= new Date()) {
      setLaterError('Pick a time in the future.')
      return
    }
    if (!ready()) return
    setBusy(true)
    try {
      await sendEmail(buildDraft(true), { scheduledFor: when.toISOString(), remindAfterDays: remind ? remindDays : undefined })
      toast.success(`Scheduled for ${format(when, 'EEE d MMM, h:mm a')}. It waits in Drafts until then.`)
      onSent?.('draft')
      onClose()
    } catch {
      toast.error('Couldn’t schedule that. Try again.')
      setBusy(false)
    }
  }

  const save = async () => {
    setBusy(true)
    try {
      await saveDraft(buildDraft(false), { remindAfterDays: remind ? remindDays : undefined })
      toast.success('Saved to Drafts.')
      onSent?.('draft')
      onClose()
    } catch {
      toast.error('Couldn’t save the draft. Try again.')
      setBusy(false)
    }
  }

  const discard = async () => {
    const id = saved?.id ?? draft?.id
    if (id) await deleteDraft(id)
    toast(id ? 'Draft deleted.' : 'Email discarded.')
    onClose()
  }

  /* ---------- Layout ---------- */

  const confirmActions: ConfirmAction[] =
    confirm?.kind === 'close'
      ? [
          { label: 'Discard', variant: 'destructive', onClick: () => void discard() },
          { label: 'Save draft', onClick: () => void save() },
        ]
      : confirm?.kind === 'discard'
        ? [{ label: saved || draft?.id ? 'Delete draft' : 'Discard', variant: 'destructive', onClick: () => void discard() }]
        : confirm?.kind === 'template'
          ? [
              {
                label: 'Replace',
                onClick: () => {
                  applyTemplate(confirm.template)
                  setConfirm(null)
                },
              },
            ]
          : []

  return (
    <>
      <div className="flex items-center gap-3 border-b px-4 py-2.5 pr-12">
        <DialogTitle className="text-base">{mode === 'bulk' ? 'Bulk send' : kindLabel}</DialogTitle>
        <DialogDescription className="sr-only">Write an email to clients with templates, nudges, attachments and compliance checks.</DialogDescription>
        {!isReply && !saved && (
          <div className="ml-auto inline-flex rounded-lg bg-muted p-0.5 text-xs" role="radiogroup" aria-label="Compose mode">
            {(['single', 'bulk'] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={mode === m}
                onClick={() => setMode(m)}
                className={cn('flex items-center gap-1 rounded-md px-2.5 py-1', mode === m ? 'bg-background font-medium text-foreground shadow-sm' : 'text-muted-foreground')}
              >
                {m === 'bulk' && <Users className="size-3.5" />}
                {m === 'single' ? 'One email' : 'Bulk send'}
              </button>
            ))}
          </div>
        )}
      </div>

      {mode === 'bulk' ? (
        <BulkCompose
          onCancel={() => setMode('single')}
          onDone={() => {
            onSent?.('sent')
            onClose()
          }}
        />
      ) : (
        <>
          <div className="min-h-0 flex-1 overflow-y-auto lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:overflow-hidden">
            <div className="flex min-h-0 flex-col gap-2 px-4 py-3 lg:overflow-y-auto">
              <div className="relative">
                <RecipientInput label="To" value={to} onChange={setTo} autoFocus={!to.length} error={errors.to} />
                {!showCc && (
                  <button type="button" className="absolute top-2 right-0 text-xs text-muted-foreground hover:text-foreground" onClick={() => setShowCc(true)}>
                    Cc
                  </button>
                )}
              </div>
              {showCc && <RecipientInput label="Cc" value={cc} onChange={setCc} />}
              <div className={cn('flex items-center border-b focus-within:border-ring', errors.subject && 'border-destructive')}>
                <label htmlFor="compose-subject" className="w-10 shrink-0 text-sm text-muted-foreground">
                  Subject
                </label>
                <input
                  id="compose-subject"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="h-9 min-w-0 flex-1 bg-transparent pl-4 text-sm font-medium outline-none"
                  aria-invalid={!!errors.subject}
                  autoComplete="off"
                />
              </div>
              {errors.subject && <p className="text-xs text-destructive">{errors.subject}</p>}
              <textarea
                ref={bodyRef}
                value={body}
                autoFocus={to.length > 0}
                onChange={(e) => {
                  setBody(e.target.value)
                  cursor.current = e.target.selectionStart
                }}
                onSelect={rememberCursor}
                onKeyUp={rememberCursor}
                onClick={rememberCursor}
                aria-label="Message"
                aria-invalid={!!errors.body}
                placeholder={client ? `Write to ${client.name.split(' ')[0]}… or pick a template on the right` : 'Write your message… or pick a template'}
                className={cn('min-h-56 flex-1 resize-none rounded-md bg-transparent py-1 text-sm leading-relaxed outline-none placeholder:text-muted-foreground', errors.body && 'ring-1 ring-destructive')}
              />
              {errors.body && <p className="text-xs text-destructive">{errors.body}</p>}

              <div className="rounded-md border border-dashed px-3 py-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-muted-foreground">Signature</span>
                  <Switch size="sm" checked={signature} onCheckedChange={setSignature} aria-label="Add signature" className="ml-auto" />
                </div>
                {signature && <pre className="mt-1 font-sans text-xs whitespace-pre-wrap text-muted-foreground">{signatureText(profile)}</pre>}
              </div>

              {attachments.length > 0 && (
                <ul className="flex flex-wrap gap-1.5" aria-label="Attachments">
                  {attachments.map((a) => (
                    <li key={a.attachment.name} className="flex max-w-full items-center gap-1.5 rounded-md border bg-muted/40 py-1 pr-1 pl-2 text-xs">
                      <Paperclip className="size-3 shrink-0 text-muted-foreground" />
                      <button
                        type="button"
                        className="truncate hover:underline disabled:no-underline"
                        disabled={!a.blob}
                        title={a.blob ? 'Open' : a.attachment.name}
                        onClick={() => a.blob && window.open(URL.createObjectURL(a.blob), '_blank', 'noopener')}
                      >
                        {a.attachment.name}
                      </button>
                      <span className="shrink-0 text-muted-foreground tabular-nums">{formatSize(a.attachment.sizeKb)}</span>
                      <button type="button" className="rounded p-0.5 hover:bg-foreground/10" aria-label={`Remove ${a.attachment.name}`} onClick={() => setAttachments((cur) => cur.filter((x) => x !== a))}>
                        <X className="size-3" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <ComplianceList
                issues={issues}
                acks={acks}
                highlight={tried && blocks.length > 0}
                onFix={fix}
                onAck={(id, on) =>
                  setAcks((cur) => {
                    const next = new Set(cur)
                    if (on) next.add(id)
                    else next.delete(id)
                    return next
                  })
                }
              />
            </div>
            <aside className="border-t px-3 py-3 lg:overflow-y-auto lg:border-t-0 lg:border-l" aria-label="Help for this email">
              <ComposeSidePanel client={client} clients={clients} onPickClient={setFocusId} onInsert={insert} onAttach={attach} onUpload={(files) => addAttachments([...files].map(fromFile))} onTemplate={pickTemplate} activeTemplateId={templateId} />
            </aside>
          </div>

          {laterOpen && (
            <div className="flex flex-wrap items-center gap-2 border-t bg-muted/40 px-4 py-2 text-sm">
              <Clock className="size-4 text-muted-foreground" />
              <span className="text-muted-foreground">Send at</span>
              <Button size="xs" variant="outline" onClick={() => setLaterAt(format(setMinutes(setHours(addDays(startOfDay(new Date()), 1), 9), 0), "yyyy-MM-dd'T'HH:mm"))}>
                Tomorrow 9 am
              </Button>
              <Button size="xs" variant="outline" onClick={() => setLaterAt(format(setMinutes(setHours(nextMonday(startOfDay(new Date())), 9), 0), "yyyy-MM-dd'T'HH:mm"))}>
                Monday 9 am
              </Button>
              <input
                type="datetime-local"
                value={laterAt}
                onChange={(e) => {
                  setLaterAt(e.target.value)
                  setLaterError('')
                }}
                aria-label="Send at"
                aria-invalid={!!laterError}
                className={cn('h-7 rounded-md border bg-background px-2 text-xs', laterError && 'border-destructive')}
              />
              {laterError && <span className="text-xs text-destructive">{laterError}</span>}
              <div className="ml-auto flex gap-2">
                <Button size="sm" variant="ghost" onClick={() => setLaterOpen(false)}>
                  Cancel
                </Button>
                <Button size="sm" onClick={() => void sendLater()} disabled={busy}>
                  Schedule
                </Button>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 border-t px-4 py-2.5">
            <Button onClick={() => void send()} disabled={busy}>
              <Send /> Send
            </Button>
            <Button variant="outline" onClick={() => setLaterOpen((o) => !o)} disabled={busy} aria-expanded={laterOpen}>
              <Clock /> Send later
            </Button>
            <Button variant="ghost" onClick={() => void save()} disabled={busy}>
              Save draft
            </Button>
            <div className="flex items-center gap-2 text-xs text-muted-foreground sm:ml-2">
              <BellRing className="size-3.5" />
              <label htmlFor="compose-remind">Remind me if no reply in</label>
              <select
                className="h-7 rounded-md border bg-background px-1.5 text-xs text-foreground disabled:opacity-50"
                value={remindDays}
                onChange={(e) => setRemindDays(Number(e.target.value))}
                disabled={!remind}
                aria-label="Days to wait for a reply"
              >
                {[1, 2, 3, 5, 7, 14].map((d) => (
                  <option key={d} value={d}>
                    {d} {d === 1 ? 'day' : 'days'}
                  </option>
                ))}
              </select>
              <Switch id="compose-remind" size="sm" checked={remind} onCheckedChange={setRemind} />
            </div>
            <Button variant="ghost" size="icon" className="ml-auto text-muted-foreground" aria-label="Discard" title="Discard" onClick={() => (dirty || saved ? setConfirm({ kind: 'discard' }) : onClose())} disabled={busy}>
              <Trash2 />
            </Button>
          </div>
        </>
      )}

      <ConfirmDialog
        open={!!confirm}
        title={confirm?.kind === 'template' ? `Replace your message with “${confirm.template.name}”?` : confirm?.kind === 'discard' ? 'Discard this email?' : 'Save this email as a draft?'}
        actions={confirmActions}
        onCancel={() => setConfirm(null)}
      >
        {confirm?.kind === 'template'
          ? 'What you’ve written so far will be replaced by the template.'
          : confirm?.kind === 'discard'
            ? saved || draft?.id
              ? 'The saved draft will be deleted. This can’t be undone.'
              : 'What you’ve written will be lost.'
            : 'You can finish it later from Drafts.'}
      </ConfirmDialog>
    </>
  )
}

function proposalRequest(clientId: string): AttachRequest | undefined {
  const p = shareableProposal(clientId)
  return p ? { kind: 'proposal', clientId, proposalId: p.id } : undefined
}
