import { Link } from 'react-router-dom'
import { PageHeader } from '@/components/shared/PageHeader'
import { Button } from '@/components/ui/button'

export function NotFoundPage() {
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title="Page not found" description="This page doesn't exist or has moved." />
      <Button asChild>
        <Link to="/">Go to Home</Link>
      </Button>
    </div>
  )
}
