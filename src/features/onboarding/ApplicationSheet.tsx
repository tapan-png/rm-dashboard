import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import { Ban, Check, Loader2, PhoneCall, Play, Send, UserRound } from 'lucide-react'
import { toast } from 'sonner'
import { applicationById, completeStep, linkExpired, resendLink, stopApplication } from '@/api/onboarding'
import { customerById, subscribeCustomers } from '@/api/customerStore'
import { productById } from '@/api/orders'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { useNow } from '@/hooks/useNow'
import { formatINR, formatMobile } from '@/lib/format'
import { APPLICATION_LABEL, APPLICATION_STEPS, CHANNEL_LABEL, stateOf, type LinkChannel } from '@/types/onboarding'
import { ChannelPicker, StateBadge, StepList } from './OnboardingBits'

/** One application: where it is, who it waits on, the client's link, and what the RM can do next. */
export function ApplicationSheet({ id, onClose }: { id: string | null; onClose: () => void }) {
  return (
    <Sheet open={!!id} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto data-[side=right]:sm:max-w-md" onFocusOutside={(e) => e.preventDefault()}>
        {id && <Body key={id} id={id} />}
      </SheetContent>
    </Sheet>
  )
}

const when = (iso: string) => format(parseISO(iso), 'd MMM, h:mm a')

function Body({ id }: { id: string }) {
  // Re-read after any change made here or elsewhere
  const [, refresh] = useState(0)
  useEffect(() => subscribeCustomers(() => refresh((n) => n + 1)), [])
  const now = useNow()
  const a = applicationById(id)
  const [busy, setBusy] = useState<'send' | 'step' | 'stop' | null>(null)
  const [channel, setChannel] = useState<LinkChannel>(a?.link?.channel ?? 'whatsapp')
  const [stopping, setStopping] = useState(false)
  const client = a && customerById(a.clientId)

  if (!a || !client)
    return (
      <SheetHeader>
        <SheetTitle>Not found</SheetTitle>
        <SheetDescription>This application isn’t here any more.</SheetDescription>
      </SheetHeader>
    )

  const state = stateOf(a)
  const step = APPLICATION_STEPS[a.type][a.step]
  const first = client.name.split(' ')[0]
  const product = a.productId ? productById(a.productId) : undefined
  const partner = step?.partner === 'the PMS' ? (product?.house ?? 'The PMS') : step?.partner
  const expired = linkExpired(a, now)
  const open = state !== 'done' && state !== 'withdrawn'
  const onClient = open && step?.owner === 'client'

  const run = async (kind: 'send' | 'step' | 'stop', fn: () => Promise<unknown>, done: string) => {
    setBusy(kind)
    try {
      await fn()
      toast.success(done)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'That didn’t go through. Try again.')
    } finally {
      setBusy(null)
    }
  }

  const rows: [string, string][] = [
    ...(product ? ([[a.type === 'pms' ? 'PMS' : 'Fund', product.name]] as [string, string][]) : []),
    ...(a.amount ? ([[a.type === 'aif' ? 'Commitment' : 'Amount', formatINR(a.amount)]] as [string, string][]) : []),
    ...a.details,
    ['Started', when(a.startedAt)],
  ]

  return (
    <div className="flex flex-col gap-5 px-4 pb-6">
      <SheetHeader className="px-0">
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs text-muted-foreground">{a.ref}</span>
          <StateBadge application={a} className="mr-8 ml-auto" />
        </div>
        <SheetTitle className="text-lg">{a.holder ?? client.name}</SheetTitle>
        <SheetDescription>
          {APPLICATION_LABEL[a.type]}
          {a.holder ? ` · through ${client.name}` : ''}
        </SheetDescription>
      </SheetHeader>

      {onClient && (
        <section className="space-y-3 rounded-lg border p-3 text-sm">
          <div>
            <p className="font-medium">{expired ? 'The link has expired' : a.link ? (a.link.openedAt ? `${first} opened the link but hasn’t finished` : `${first} hasn’t opened the link yet`) : 'They’re doing this in the Billions app'}</p>
            {a.link && (
              <p className="text-xs text-muted-foreground">
                Sent by {CHANNEL_LABEL[a.link.channel]} on {when(a.link.sentAt)}
                {a.link.openedAt ? ` · opened ${when(a.link.openedAt)}` : ''} · {expired ? 'expired' : 'works till'} {format(parseISO(a.link.expiresAt), 'd MMM')}
              </p>
            )}
          </div>
          <ChannelPicker value={channel} onChange={setChannel} />
          <Button size="sm" disabled={!!busy} onClick={() => run('send', () => resendLink(a.id, channel), `Link sent to ${first} by ${CHANNEL_LABEL[channel]}.`)}>
            {busy === 'send' ? <Loader2 className="animate-spin" /> : <Send />}
            {a.link ? 'Send the link again' : 'Send a link to finish'}
          </Button>
        </section>
      )}

      {open && step?.owner === 'rm' && (
        <section className="space-y-2 rounded-lg border border-brand-200 bg-brand-50 p-3 text-sm">
          <p className="font-medium">Your turn: {step.todo ?? step.label}</p>
          <Button size="sm" disabled={!!busy} onClick={() => run('step', () => completeStep(a.id), `Done: ${step.label}.`)}>
            {busy === 'step' ? <Loader2 className="animate-spin" /> : <Check />}
            Mark as done
          </Button>
        </section>
      )}

      {open && step?.owner === 'partner' && (
        <p className="rounded-lg bg-muted/60 p-3 text-sm">
          With {partner}. Nothing for you or {first} to do now.
        </p>
      )}

      <section className="space-y-2">
        <h3 className="text-sm font-medium">Steps</h3>
        <StepList application={a} />
      </section>

      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 rounded-lg border p-3 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="text-right font-medium tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>

      <section className="space-y-2">
        <h3 className="text-sm font-medium">What happened</h3>
        <ul className="space-y-1.5 text-sm">
          {[...a.history].reverse().map((h) => (
            <li key={h.at + h.text} className="flex justify-between gap-4">
              <span className="min-w-0">{h.text}</span>
              <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{when(h.at)}</span>
            </li>
          ))}
        </ul>
      </section>

      <div className="flex flex-wrap gap-2">
        <Button asChild size="sm" variant="outline">
          <a href={`tel:+91${client.mobile}`}>
            <PhoneCall />
            Call {formatMobile(client.mobile)}
          </a>
        </Button>
        <Button asChild size="sm" variant="outline">
          <Link to={`/customers/clients/${client.id}`}>
            <UserRound />
            Open profile
          </Link>
        </Button>
        {open && !stopping && (
          <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setStopping(true)}>
            <Ban />
            Stop this
          </Button>
        )}
      </div>
      {open && stopping && (
        <div className="space-y-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">
          <p>Stop this application? {first}’s link won’t work any more, and you’d start again from the first step.</p>
          <div className="flex gap-2">
            <Button size="sm" variant="destructive" disabled={!!busy} onClick={() => run('stop', () => stopApplication(a.id), 'Application stopped.')}>
              {busy === 'stop' && <Loader2 className="animate-spin" />}
              Stop it
            </Button>
            <Button size="sm" variant="outline" onClick={() => setStopping(false)}>
              Keep going
            </Button>
          </div>
        </div>
      )}

      {open && step && step.owner !== 'rm' && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-dashed p-3 text-xs text-muted-foreground">
          <span>Demo: pretend {step.owner === 'client' ? first : partner} finished “{step.label}”.</span>
          <Button size="sm" variant="outline" disabled={!!busy} onClick={() => run('step', () => completeStep(a.id), `Done: ${step.label}.`)}>
            {busy === 'step' ? <Loader2 className="animate-spin" /> : <Play />}
            Finish step
          </Button>
        </div>
      )}
    </div>
  )
}
