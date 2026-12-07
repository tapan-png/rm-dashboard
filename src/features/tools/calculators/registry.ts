import {
  ChartCandlestick,
  Coins,
  Flame,
  HandCoins,
  HeartPulse,
  Hourglass,
  House,
  Percent,
  ReceiptIndianRupee,
  Repeat,
  Target,
  Umbrella,
  type LucideIcon,
} from 'lucide-react'

export type CalcTone = 'teal' | 'green' | 'amber' | 'coral'

export const CALC_GROUPS = [
  { id: 'investing', label: 'Investing' },
  { id: 'retirement', label: 'Retirement and income' },
  { id: 'tax', label: 'Tax' },
  { id: 'loans', label: 'Loans' },
  { id: 'insurance', label: 'Insurance' },
] as const
export type CalcGroup = (typeof CALC_GROUPS)[number]['id']

export interface CalculatorMeta {
  id: string
  title: string
  group: CalcGroup
  /** One line, as in the Billions app */
  description: string
  icon: LucideIcon
  tone: CalcTone
  /** Not in the Billions app: built for RMs */
  rmOnly?: boolean
}

/** Flat list, in the order RMs reach for them on a call. The first 8 mirror the Billions app. */
export const CALCULATORS: CalculatorMeta[] = [
  {
    id: 'sip',
    group: 'investing',
    title: 'SIP',
    description: 'What a SIP grows to if it’s raised every year, or the SIP needed for a goal',
    icon: Repeat,
    tone: 'green',
  },
  {
    id: 'lumpsum',
    group: 'investing',
    title: 'Lumpsum',
    description: 'What a one-time investment grows to, with yearly top-ups like a bonus',
    icon: Coins,
    tone: 'amber',
  },
  {
    id: 'goal',
    group: 'investing',
    title: 'Goal planner',
    description: 'What a child’s education, wedding or home will cost, and the SIP to get there',
    icon: Target,
    tone: 'teal',
    rmOnly: true,
  },
  {
    id: 'delay',
    group: 'investing',
    title: 'Cost of delay',
    description: 'What waiting one, three or five years to start a SIP costs',
    icon: Hourglass,
    tone: 'coral',
    rmOnly: true,
  },
  {
    id: 'withdrawal',
    group: 'retirement',
    title: 'Withdrawal',
    description: 'How long money lasts with a fixed amount taken out every month',
    icon: HandCoins,
    tone: 'teal',
  },
  {
    id: 'retirement',
    group: 'retirement',
    title: 'Retirement',
    description: 'When the client can stop working, including early, with big goals along the way',
    icon: Flame,
    tone: 'amber',
  },
  {
    id: 'home',
    group: 'loans',
    title: 'Home affordability',
    description: 'How much home their income and savings can buy',
    icon: House,
    tone: 'teal',
  },
  {
    id: 'emi',
    group: 'loans',
    title: 'EMI',
    description: 'Monthly payment, total interest and what prepaying saves',
    icon: Percent,
    tone: 'green',
  },
  {
    id: 'term',
    group: 'insurance',
    title: 'Term life insurance',
    description: 'How much life cover the family would need. Refer to Pluto.',
    icon: Umbrella,
    tone: 'coral',
  },
  {
    id: 'health',
    group: 'insurance',
    title: 'Health insurance',
    description: 'The right cover for the family, parents and big bills. Refer to Pluto.',
    icon: HeartPulse,
    tone: 'green',
  },
  {
    id: 'income-tax',
    group: 'tax',
    title: 'Income tax',
    description: 'Old vs new regime for FY 2026-27, and which one saves more',
    icon: ReceiptIndianRupee,
    tone: 'teal',
    rmOnly: true,
  },
  {
    id: 'capital-gains',
    group: 'tax',
    title: 'Capital gains tax',
    description: 'Tax on selling funds, shares, gold or property, and tax-free gains left this year',
    icon: ChartCandlestick,
    tone: 'amber',
    rmOnly: true,
  },
]

export const findCalculator = (id: string | undefined) => CALCULATORS.find((c) => c.id === id)

/** Tailwind classes for each tone's icon tile, from the Meridian feedback and secondary scales. */
export const TONE_CLASSES: Record<CalcTone, string> = {
  teal: 'bg-brand-100 text-brand-800',
  green: 'bg-success-muted text-positive-800',
  amber: 'bg-caution-100 text-caution-800',
  coral: 'bg-negative-100 text-negative-700',
}
