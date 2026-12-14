import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'

export interface ConfirmAction {
  label: string
  variant?: 'default' | 'outline' | 'destructive' | 'ghost'
  onClick: () => void
}

/** A small yes/no (or three-way) question on top of compose */
export function ConfirmDialog({ open, title, children, actions, onCancel }: { open: boolean; title: string; children?: ReactNode; actions: ConfirmAction[]; onCancel: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onCancel()}>
      <DialogContent className="sm:max-w-md" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {children && <DialogDescription>{children}</DialogDescription>}
        </DialogHeader>
        <DialogFooter>
          <Button variant="ghost" onClick={onCancel}>
            Keep editing
          </Button>
          {actions.map((a) => (
            <Button key={a.label} variant={a.variant ?? 'default'} onClick={a.onClick}>
              {a.label}
            </Button>
          ))}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
