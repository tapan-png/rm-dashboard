import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { requestOtp, signIn } from '@/api/auth'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { useAuth } from '@/hooks/useAuth'
import type { SignInMethod } from '@/types/user'

/**
 * Mock sign-in: no credentials are checked. Google sign-in and any email with
 * any 6-digit OTP both open the dashboard.
 */
export function LoginPage() {
  const { isSignedIn } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from ?? '/'

  const [email, setEmail] = useState('')
  const [otpSentTo, setOtpSentTo] = useState<string | null>(null)
  const [otp, setOtp] = useState('')
  const [pending, setPending] = useState<'google' | 'send-otp' | 'verify' | null>(null)
  const [error, setError] = useState<string | null>(null)

  if (isSignedIn) return <Navigate to={from} replace />

  const finish = async (method: SignInMethod, step: 'google' | 'verify') => {
    setPending(step)
    await signIn(method)
    navigate(from, { replace: true })
  }

  const handleSendOtp = async (e: FormEvent) => {
    e.preventDefault()
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      setError('Enter your work email.')
      return
    }
    setError(null)
    setPending('send-otp')
    const { sentTo } = await requestOtp(email)
    setOtpSentTo(sentTo)
    setPending(null)
  }

  const handleVerify = (e: FormEvent) => {
    e.preventDefault()
    if (!/^\d{6}$/.test(otp)) {
      setError('Enter the 6-digit code.')
      return
    }
    setError(null)
    void finish('otp', 'verify')
  }

  return (
    <div className="flex min-h-svh items-center justify-center bg-muted p-6">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center justify-center gap-2">
          <span className="flex size-9 items-center justify-center rounded-md bg-primary text-base font-semibold text-primary-foreground">
            B
          </span>
          <span className="text-base font-semibold">Billions RM Dashboard</span>
        </div>

        <Card>
          <CardHeader className="text-center">
            <CardTitle className="text-base">Sign in</CardTitle>
            <CardDescription>Use your Billions work account.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <Button
              variant="outline"
              className="w-full"
              disabled={pending !== null}
              onClick={() => void finish('google', 'google')}
            >
              {pending === 'google' && <Loader2 className="animate-spin" />}
              Continue with Google
            </Button>

            <div className="flex items-center gap-3">
              <Separator className="flex-1" />
              <span className="text-xs text-muted-foreground">or</span>
              <Separator className="flex-1" />
            </div>

            {otpSentTo === null ? (
              <form onSubmit={handleSendOtp} className="space-y-3" noValidate>
                <div className="space-y-1.5">
                  <Label htmlFor="email">Work email</Label>
                  <Input
                    id="email"
                    type="email"
                    autoComplete="email"
                    placeholder="name@billions.example"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    aria-invalid={error ? true : undefined}
                  />
                </div>
                {error && <p className="text-xs text-destructive">{error}</p>}
                <Button type="submit" className="w-full" disabled={pending !== null}>
                  {pending === 'send-otp' && <Loader2 className="animate-spin" />}
                  Send OTP
                </Button>
              </form>
            ) : (
              <form onSubmit={handleVerify} className="space-y-3" noValidate>
                <div className="space-y-1.5">
                  <Label htmlFor="otp">Enter the code sent to {otpSentTo}</Label>
                  <Input
                    id="otp"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    placeholder="6-digit code"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                    aria-invalid={error ? true : undefined}
                    className="tabular-nums"
                  />
                </div>
                {error && <p className="text-xs text-destructive">{error}</p>}
                <Button type="submit" className="w-full" disabled={pending !== null}>
                  {pending === 'verify' && <Loader2 className="animate-spin" />}
                  Verify and sign in
                </Button>
                <Button
                  type="button"
                  variant="link"
                  className="w-full"
                  onClick={() => {
                    setOtpSentTo(null)
                    setOtp('')
                    setError(null)
                  }}
                >
                  Use a different email
                </Button>
              </form>
            )}
          </CardContent>
        </Card>

        <p className="mt-4 text-center text-xs text-muted-foreground">
          Demo only: any email and any 6-digit code will sign you in.
        </p>
      </div>
    </div>
  )
}
