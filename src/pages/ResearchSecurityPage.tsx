import { useParams } from 'react-router-dom'
import { SecurityDetail } from '@/features/research/products/SecurityDetail'

export function ResearchSecurityPage() {
  const { securityId = '' } = useParams()
  return <SecurityDetail key={securityId} id={securityId} />
}
