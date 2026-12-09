import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Loader2, LogOut, Smartphone } from 'lucide-react'
import { toast } from 'sonner'
import { signOut, updateMobile } from '@/api/auth'
import { PageHeader } from '@/components/shared/PageHeader'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/hooks/useAuth'
import { formatDate, formatMobile, initials } from '@/lib/format'
import { PROFILE_NODE } from '@/lib/navigation'
import { ROLES } from '@/lib/roles'


export function ProfilePage() {
  const { profile } = useAuth()
  const navigate = useNavigate()
  const [editingMobile, setEditingMobile] = useState(false)
  const [signingOut, setSigningOut] = useState(false)

  const handleSignOut = async () => {
    setSigningOut(true)
    await signOut()
    navigate('/login', { replace: true })
  }

  const details: { label: string; value: string }[] = [
    { label: 'Email', value: profile.email },
    { label: 'Mobile', value: formatMobile(profile.mobile) },
    { label: 'Employee ID', value: profile.employeeId },
    { label: 'AMFI ARN', value: profile.arn },
    { label: 'Branch', value: profile.branch },
    { label: 'Reporting manager', value: profile.reportingManager },
    { label: 'Joined', value: formatDate(profile.joinedOn) },
  ]

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title={PROFILE_NODE.title}
        description={PROFILE_NODE.description}
        actions={
          <Button variant="outline" onClick={handleSignOut} disabled={signingOut}>
            {signingOut ? <Loader2 className="animate-spin" /> : <LogOut />}
            Log out
          </Button>
        }
      />

      <Card>
        <CardHeader className="flex flex-row items-center gap-4">
          <Avatar className="size-14">
            <AvatarFallback className="text-base">{initials(profile.name)}</AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <CardTitle className="text-base">{profile.name}</CardTitle>
            <p className="text-sm text-muted-foreground">{profile.designation}</p>
          </div>
          <Badge variant="secondary" className="ml-auto">
            {ROLES[profile.role].label}
          </Badge>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
            {details.map((d) => (
              <div key={d.label}>
                <dt className="text-xs text-muted-foreground">{d.label}</dt>
                <dd className="mt-0.5 flex items-center gap-2 text-sm font-medium tabular-nums">
                  {d.value}
                  {d.label === 'Mobile' && (
                    <Button variant="link" size="sm" className="h-auto p-0" onClick={() => setEditingMobile(true)}>
                      Update
                    </Button>
                  )}
                </dd>
              </div>
            ))}
          </dl>
          <div className="mt-6 border-t pt-4">
            <p className="text-xs text-muted-foreground">What your role allows</p>
            <p className="mt-1 text-sm">{ROLES[profile.role].summary}</p>
          </div>
        </CardContent>
      </Card>

      {/* Mounted only while open so the field starts from the saved number each time. */}
      {editingMobile && (
        <UpdateMobileDialog onOpenChange={setEditingMobile} current={profile.mobile} />
      )}
    </div>
  )
}

function UpdateMobileDialog({
  onOpenChange,
  current,
}: {
  onOpenChange: (open: boolean) => void
  current: string
}) {
  const [mobile, setMobile] = useState(current)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      const updated = await updateMobile(mobile)
      toast.success(`Mobile number updated to ${formatMobile(updated.mobile)}`)
      onOpenChange(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update the number.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <form onSubmit={handleSubmit} noValidate>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Smartphone className="size-4" />
              Update mobile number
            </DialogTitle>
            <DialogDescription>Clients and the Billions team will reach you on this number.</DialogDescription>
          </DialogHeader>
          <div className="my-4 space-y-1.5">
            <Label htmlFor="mobile">Mobile number</Label>
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">+91</span>
              <Input
                id="mobile"
                inputMode="numeric"
                autoComplete="tel-national"
                maxLength={10}
                value={mobile}
                onChange={(e) => setMobile(e.target.value.replace(/\D/g, ''))}
                aria-invalid={error ? true : undefined}
                className="tabular-nums"
              />
            </div>
            {error && <p className="text-xs text-destructive">{error}</p>}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving || mobile === current}>
              {saving && <Loader2 className="animate-spin" />}
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
