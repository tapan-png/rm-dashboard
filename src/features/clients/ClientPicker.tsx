import { useEffect, useState } from 'react'
import { format, parseISO } from 'date-fns'
import { CalendarClock, PhoneCall, Video, Users } from 'lucide-react'
import { getClients, getTodaysMeetings, matchesClient, type MeetingWithClient } from '@/api/clients'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Skeleton } from '@/components/ui/skeleton'
import { formatCompactINR, formatMobile, initials } from '@/lib/format'
import { RISK_PROFILE_LABEL, type Client } from '@/types/client'

/**
 * Pick a client by name or phone number. Anyone the RM is on a call with right
 * now comes first, then today's upcoming meetings, then the whole book.
 */
export function ClientPicker({ onPick }: { onPick: (c: Client) => void }) {
  const [clients, setClients] = useState<Client[] | null>(null)
  const [meetings, setMeetings] = useState<MeetingWithClient[]>([])
  const [error, setError] = useState(false)
  const [query, setQuery] = useState('')

  useEffect(() => {
    let live = true
    Promise.all([getClients(), getTodaysMeetings()])
      .then(([c, m]) => {
        if (!live) return
        setClients(c)
        setMeetings(m)
      })
      .catch(() => live && setError(true))
    return () => {
      live = false
    }
  }, [])

  if (error) return <p className="p-4 text-sm text-destructive">Couldn’t load clients. Close and try again.</p>
  if (!clients)
    return (
      <div className="space-y-2 p-3" aria-busy="true">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-12" />
        ))}
      </div>
    )

  const now = meetings.filter((m) => m.status === 'now' && matchesClient(m.client, query))
  const upcoming = meetings.filter((m) => m.status === 'upcoming' && matchesClient(m.client, query))
  const pinned = new Set([...now, ...upcoming].map((m) => m.client.id))
  const rest = clients.filter((c) => !pinned.has(c.id) && matchesClient(c, query))

  return (
    // Filtering is ours (name or any digits of the number), so cmdk's own filter is off
    <Command shouldFilter={false} className="rounded-lg border">
      <CommandInput placeholder="Search by name or phone number" value={query} onValueChange={setQuery} autoFocus />
      <CommandList className="max-h-80">
        <CommandEmpty>No client or lead matches “{query}”.</CommandEmpty>
        {now.length > 0 && (
          <CommandGroup heading="On a call now">
            {now.map((m) => (
              <ClientRow key={m.id} client={m.client} onPick={onPick} meeting={m} />
            ))}
          </CommandGroup>
        )}
        {upcoming.length > 0 && (
          <CommandGroup heading="Coming up today">
            {upcoming.map((m) => (
              <ClientRow key={m.id} client={m.client} onPick={onPick} meeting={m} />
            ))}
          </CommandGroup>
        )}
        {rest.length > 0 && (
          <CommandGroup heading="All clients and leads">
            {rest.map((c) => (
              <ClientRow key={c.id} client={c} onPick={onPick} />
            ))}
          </CommandGroup>
        )}
      </CommandList>
    </Command>
  )
}

function ClientRow({ client, meeting, onPick }: { client: Client; meeting?: MeetingWithClient; onPick: (c: Client) => void }) {
  const live = meeting?.status === 'now'
  const Icon = meeting?.kind === 'video' ? Video : meeting?.kind === 'in-person' ? Users : PhoneCall
  return (
    <CommandItem value={client.id} onSelect={() => onPick(client)} className="gap-3 py-2">
      <Avatar className="size-8">
        <AvatarFallback className={live ? 'bg-positive-100 text-xs text-positive-900' : 'text-xs'}>
          {initials(client.name)}
        </AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 truncate text-sm font-medium">
          {client.name}
          {client.stage === 'lead' && (
            <Badge variant="outline" className="text-xs">
              Lead
            </Badge>
          )}
        </p>
        <p className="truncate text-xs text-muted-foreground tabular-nums">
          {formatMobile(client.mobile)} · {client.city} · {RISK_PROFILE_LABEL[client.riskProfile]}
          {client.aum ? ` · ${formatCompactINR(client.aum)}` : ''}
        </p>
      </div>
      {meeting && (
        <span
          className={
            live
              ? 'flex shrink-0 items-center gap-1 rounded-full bg-success-muted px-2 py-0.5 text-xs text-positive-900'
              : 'flex shrink-0 items-center gap-1 text-xs text-muted-foreground'
          }
        >
          {live ? <Icon className="size-3" /> : <CalendarClock className="size-3" />}
          {live ? 'On call' : format(parseISO(meeting.start), 'h:mm a')}
        </span>
      )}
    </CommandItem>
  )
}
