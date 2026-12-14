import { useEffect, useState } from 'react'
import { SidebarMenuBadge } from '@/components/ui/sidebar'
import { subscribeInbox, unreadInboxCount } from '@/api/inboxStore'

/** Unread mail in the Inbox, beside the module in the sidebar */
export function InboxBadge() {
  const [count, setCount] = useState(() => unreadInboxCount(new Date()))
  useEffect(() => {
    const update = () => setCount(unreadInboxCount(new Date()))
    const unsub = subscribeInbox(update)
    // Snoozes end and other tabs change the mailbox: check again every minute
    const id = setInterval(update, 60000)
    return () => {
      unsub()
      clearInterval(id)
    }
  }, [])
  if (!count) return null
  return (
    <SidebarMenuBadge className="tabular-nums" aria-label={`${count} unread`}>
      {count}
    </SidebarMenuBadge>
  )
}
