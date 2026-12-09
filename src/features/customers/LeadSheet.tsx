import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { format, formatDistanceToNowStrict, parseISO } from 'date-fns'
import { CalendarPlus, FlaskConical, Loader2, MessageSquareText, PhoneCall, Save } from 'lucide-react'
import { toast } from 'sonner'
import { customerById } from '@/api/customerStore'
import { resendInvite, simulateVerified, updateLead } from '@/api/customers'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { formatCompactINR, formatMobile } from '@/lib/format'
import { LEAD_SOURCE_LABEL, LEAD_STAGE_LABEL, type Client, type LeadStage } from '@/types/client'

const LOST_REASONS = ['Not interested', 'Too small for now', 'Chose another advisor', 'Couldn’t reach them', 'Not eligible', 'Staying with their bank’s wealth desk']

export function LeadSheet({ lead, onClose }: { lead: Client | null; onClose: () => void }) {
  return (
    <Sheet open={!!lead} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto data-[side=right]:sm:max-w-md" onFocusOutside={(e) => e.preventDefault()}>
        {lead && <Body key={lead.id + (lead.lead?.stage ?? '')} lead={lead} onClose={onClose} />}
      </SheetContent>
    </Sheet>
  )
}

function Body({ lead: c, onClose }: { lead: Client; onClose: () => void }) {
  const navigate = useNavigate()
  const l = c.lead!
  const [stage, setStage] = useState<LeadStage>(l.stage)
  const [nextAction, setNextAction] = useState(l.nextAction ?? '')
  const [nextDate, setNextDate] = useState(l.nextActionDate ?? '')
  const [lostReason, setLostReason] = useState(l.lostReason ?? LOST_REASONS[0])
  const [busy, setBusy] = useState<'save' | 'invite' | 'verify' | null>(null)
  const referrer = c.referredBy ? customerById(c.referredBy) : undefined
  const dirty = stage !== l.stage || nextAction !== (l.nextAction ?? '') || nextDate !== (l.nextActionDate ?? '') || (stage === 'lost' && lostReason !== l.lostReason)

  const run = async (kind: 'save' | 'invite' | 'verify', fn: () => Promise<void>, ok: string) => {
    setBusy(kind)
    try {
      await fn()
      toast.success(ok)
    } catch {
      toast.error('That didn’t go through. Try again.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="flex flex-col gap-5 px-4 pb-6">
      <SheetHeader className="px-0">
        <SheetTitle className="text-lg">{c.name}</SheetTitle>
        <SheetDescription>
          Lead · {LEAD_SOURCE_LABEL[l.source]} · added {formatDistanceToNowStrict(parseISO(l.createdAt), { addSuffix: true })}
        </SheetDescription>
      </SheetHeader>

      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 rounded-lg border p-3 text-sm">
        <dt className="text-muted-foreground">Mobile</dt>
        <dd className="text-right tabular-nums">{formatMobile(c.mobile)}</dd>
        <dt className="text-muted-foreground">Email</dt>
        <dd className="truncate text-right">{c.email || '–'}</dd>
        <dt className="text-muted-foreground">City</dt>
        <dd className="text-right">{c.city}</dd>
        <dt className="text-muted-foreground">Approx. net worth</dt>
        <dd className="text-right font-medium tabular-nums">{c.approxNetWorth ? formatCompactINR(c.approxNetWorth) : '–'}</dd>
        <dt className="text-muted-foreground">Referred by</dt>
        <dd className="text-right">
          {referrer ? (
            <Link to={`/customers/clients/${referrer.id}`} className="text-brand-800 hover:underline">
              {referrer.name}
            </Link>
          ) : (
            '–'
          )}
        </dd>
        <dt className="text-muted-foreground">On the app</dt>
        <dd className="text-right">{l.inviteSentAt ? `Invite sent ${format(parseISO(l.inviteSentAt), 'd MMM')}; mobile not verified` : 'Not invited yet'}</dd>
      </dl>
      {l.notes && <p className="-mt-2 rounded-lg bg-muted/60 p-3 text-sm">{l.notes}</p>}

      <div className="space-y-3">
        <div className="space-y-1.5">
          <Label>Stage</Label>
          <Select value={stage} onValueChange={(v) => setStage(v as LeadStage)}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(LEAD_STAGE_LABEL) as LeadStage[]).map((s) => (
                <SelectItem key={s} value={s}>
                  {LEAD_STAGE_LABEL[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {stage === 'lost' ? (
          <div className="space-y-1.5">
            <Label>Why</Label>
            <Select value={lostReason} onValueChange={setLostReason}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LOST_REASONS.map((r) => (
                  <SelectItem key={r} value={r}>
                    {r}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : (
          <div className="grid grid-cols-[1fr_9rem] gap-2">
            <div className="space-y-1.5">
              <Label htmlFor="lead-next">Next step</Label>
              <Input id="lead-next" value={nextAction} onChange={(e) => setNextAction(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lead-next-date">By</Label>
              <Input id="lead-next-date" type="date" value={nextDate} onChange={(e) => setNextDate(e.target.value)} />
            </div>
          </div>
        )}
        <Button
          size="sm"
          disabled={!dirty || !!busy}
          onClick={() =>
            run(
              'save',
              () => updateLead(c.id, { stage, nextAction: nextAction || undefined, nextActionDate: nextDate || undefined, lostReason: stage === 'lost' ? lostReason : undefined }),
              stage === 'lost' ? 'Marked as lost.' : 'Lead updated.',
            )
          }
        >
          {busy === 'save' ? <Loader2 className="animate-spin" /> : <Save />}
          Save
        </Button>
      </div>

      <div className="flex flex-wrap gap-2 border-t pt-4">
        <Button asChild size="sm" variant="outline">
          <a href={`tel:+91${c.mobile}`}>
            <PhoneCall />
            Call
          </a>
        </Button>
        <Button size="sm" variant="outline" disabled={!!busy} onClick={() => run('invite', () => resendInvite(c.id), `App invite sent again to ${formatMobile(c.mobile)}.`)}>
          {busy === 'invite' ? <Loader2 className="animate-spin" /> : <MessageSquareText />}
          Resend app invite
        </Button>
        <Button size="sm" variant="outline" onClick={() => navigate(`/calendar?with=${c.id}&title=${encodeURIComponent('Intro call')}`)}>
          <CalendarPlus />
          Schedule
        </Button>
      </div>

      <div className="rounded-lg border border-dashed p-3">
        <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <FlaskConical className="size-3.5" />
          Demo only
        </p>
        <p className="mt-1 text-xs text-muted-foreground">See what happens when {c.name.split(' ')[0]} verifies their mobile: they join the app and move to your clients.</p>
        <Button
          size="sm"
          variant="secondary"
          className="mt-2"
          disabled={!!busy}
          onClick={async () => {
            await run('verify', () => simulateVerified(c.id), `${c.name} joined the app and is now in your clients.`)
            onClose()
            navigate(`/customers/clients/${c.id}`)
          }}
        >
          {busy === 'verify' && <Loader2 className="animate-spin" />}
          Lead verifies their mobile
        </Button>
      </div>
    </div>
  )
}
