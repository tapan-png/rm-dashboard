import { formatCompactINR } from '@/lib/format'
import { RISK_PROFILE_LABEL, type Client, type RiskProfile } from '@/types/client'
import { RISK_LABEL, type Product, type ProductType, type RiskLevel } from '@/types/product'

export type ProductAction = 'suggest' | 'invest'

/** Transactions route for each product type */
export const TRANSACTION_SLUG: Record<ProductType, string> = {
  mf: 'mf',
  sif: 'sif',
  pms: 'pms',
  private: 'private-funds',
  cat3: 'cat-iii',
}

const RISK_ORDER: RiskLevel[] = ['low', 'moderate', 'moderately-high', 'high', 'very-high']
/** Highest product risk that fits each client risk profile */
const MAX_RISK: Record<RiskProfile, RiskLevel> = { conservative: 'moderate', moderate: 'high', aggressive: 'very-high' }

/** Checks the RM should see before suggesting or investing. */
export function suitabilityWarnings(client: Client, product: Product, amount: number, action: ProductAction): string[] {
  const w: string[] = []
  if (RISK_ORDER.indexOf(product.risk) > RISK_ORDER.indexOf(MAX_RISK[client.riskProfile])) {
    w.push(
      `${RISK_LABEL[product.risk]} risk is above what suits a ${RISK_PROFILE_LABEL[client.riskProfile].toLowerCase()} risk profile. Record the client’s consent if you go ahead.`,
    )
  }
  if (amount > 0 && amount < product.minInvestment) {
    w.push(`The minimum for this product is ${formatCompactINR(product.minInvestment)}.`)
  }
  if (client.kyc !== 'verified') {
    w.push(client.kyc === 'expiring' ? 'The client’s KYC expires soon. Renew it before they transact.' : 'The client’s KYC isn’t complete yet.')
  }
  if (client.stage === 'lead' && action === 'invest') {
    w.push('This is a lead without an account yet. Onboard them before placing an order.')
  }
  if ((product.type === 'private' || product.type === 'cat3') && amount > 0 && amount < 10000000) {
    w.push(
      client.accredited
        ? 'Below ₹1 Cr is allowed only in schemes open to accredited investors. Check the fund accepts it.'
        : 'AIFs need at least ₹1 Cr unless the client is an accredited investor, and they aren’t.',
    )
  }
  return w
}

