import { formatCompactINR } from '@/lib/format'
import { RISK_PROFILE_LABEL, type Client, type RiskProfile } from '@/types/client'
import { RISK_LABEL, type Product, type RiskLevel } from '@/types/product'

export type ProductAction = 'suggest' | 'invest'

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


export interface ClientCheck {
  /** Reasons the order can't go to this client at all */
  block: string[]
  /** Things to look at; the RM decides */
  warn: string[]
  /** The product's risk is above the client's profile; needs recorded consent */
  riskMismatch: boolean
}

/** Checks for one client in a bulk order. */
export function checkClient(
  client: Client,
  product: Product,
  amount: number,
  type: 'lumpsum' | 'sip' | 'stp' | 'swp' | 'switch' | 'interest',
  holding: number,
  /** Switches: the fund the money moves into */
  switchTo?: Product,
): ClientCheck {
  const block: string[] = []
  const warn: string[] = []
  // For a switch the risk that matters is the target's, and only if it's higher than what they hold now
  const target = switchTo ?? product
  const above = RISK_ORDER.indexOf(target.risk) > RISK_ORDER.indexOf(MAX_RISK[client.riskProfile])
  const riskMismatch = above && (!switchTo || RISK_ORDER.indexOf(switchTo.risk) > RISK_ORDER.indexOf(product.risk))

  if (type !== 'interest') {
    if (client.stage === 'lead') block.push('Not onboarded yet')
    else if (client.kyc === 'pending') block.push('KYC isn’t complete')
  }
  if (type === 'lumpsum' && amount < product.minInvestment) block.push(`Below the ${formatCompactINR(product.minInvestment)} minimum`)
  if (type === 'sip' && amount < (product.minSip ?? 500)) block.push(`Below the ${formatCompactINR(product.minSip ?? 500)} minimum SIP`)
  if (type === 'switch' || type === 'stp' || type === 'swp') {
    if (holding <= 0) block.push('Doesn’t hold this fund')
    else if (type === 'switch' && amount > holding) block.push(`More than they hold (${formatCompactINR(holding)})`)
    // Monthly transfers and withdrawals should last at least six months
    else if (type !== 'switch' && amount * 6 > holding) block.push(`Holding (${formatCompactINR(holding)}) lasts under six months at this amount`)
    if (type !== 'switch' && amount < 1000) block.push('Below the ₹1,000 monthly minimum')
  }
  if (type === 'interest') {
    const aif = product.type === 'private' || product.type === 'cat3'
    if (aif && amount < 10000000 && !client.accredited) block.push('Not accredited, so needs a ₹1 Cr ticket')
    if (amount < product.minInvestment) block.push(`Below the ${formatCompactINR(product.minInvestment)} minimum`)
  }
  if (amount <= 0) block.push('No amount')

  if (riskMismatch) warn.push(`${RISK_LABEL[target.risk]} risk; their profile is ${RISK_PROFILE_LABEL[client.riskProfile].toLowerCase()}`)
  if (type !== 'interest' && client.kyc === 'expiring') warn.push('KYC expires soon')
  if ((type === 'lumpsum' || type === 'sip') && holding > 0) warn.push(`Already holds ${formatCompactINR(holding)}`)
  if (client.aum > 0 && (type === 'lumpsum' || type === 'sip' || type === 'interest') && amount * (type === 'sip' ? 12 : 1) > client.aum * 0.2)
    warn.push(`Large: ${Math.round(((amount * (type === 'sip' ? 12 : 1)) / client.aum) * 100)}% of their assets with Billions`)
  return { block, warn, riskMismatch }
}
