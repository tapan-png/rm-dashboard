import type { ComponentType } from 'react'
import { useParams } from 'react-router-dom'
import { findCalculator, type CalculatorMeta } from '@/features/tools/calculators/registry'
import { SipCalculator } from '@/features/tools/calculators/calcs/SipCalculator'
import { LumpsumCalculator } from '@/features/tools/calculators/calcs/LumpsumCalculator'
import { GoalCalculator } from '@/features/tools/calculators/calcs/GoalCalculator'
import { DelayCalculator } from '@/features/tools/calculators/calcs/DelayCalculator'
import { WithdrawalCalculator } from '@/features/tools/calculators/calcs/WithdrawalCalculator'
import { RetirementCalculator } from '@/features/tools/calculators/calcs/RetirementCalculator'
import { HomeCalculator } from '@/features/tools/calculators/calcs/HomeCalculator'
import { EmiCalculator } from '@/features/tools/calculators/calcs/EmiCalculator'
import { TermCalculator } from '@/features/tools/calculators/calcs/TermCalculator'
import { HealthCalculator } from '@/features/tools/calculators/calcs/HealthCalculator'
import { IncomeTaxCalculator } from '@/features/tools/calculators/calcs/IncomeTaxCalculator'
import { CapitalGainsCalculator } from '@/features/tools/calculators/calcs/CapitalGainsCalculator'
import { NotFoundPage } from '@/pages/NotFoundPage'

const COMPONENTS: Record<string, ComponentType<{ meta: CalculatorMeta }>> = {
  sip: SipCalculator,
  lumpsum: LumpsumCalculator,
  goal: GoalCalculator,
  delay: DelayCalculator,
  withdrawal: WithdrawalCalculator,
  retirement: RetirementCalculator,
  home: HomeCalculator,
  emi: EmiCalculator,
  term: TermCalculator,
  health: HealthCalculator,
  'income-tax': IncomeTaxCalculator,
  'capital-gains': CapitalGainsCalculator,
}

export function CalculatorPage() {
  const { calcId } = useParams()
  const meta = findCalculator(calcId)
  const Component = calcId ? COMPONENTS[calcId] : undefined
  if (!meta || !Component) return <NotFoundPage />
  // key resets local UI state when switching between calculators
  return <Component key={meta.id} meta={meta} />
}
