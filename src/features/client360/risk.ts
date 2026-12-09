/**
 * The risk profile questionnaire, as in the Billions app (Allocate). Each
 * option carries a score; the total sets one of five levels. The scoring is
 * illustrative until the final rubric is shared.
 */
import type { RiskProfile } from '@/types/client'
import type { RiskLevel } from '@/types/profile'

export interface RiskQuestion {
  id: string
  question: string
  short: string
  options: { label: string; score: number; detail?: string }[]
}

export const RISK_QUESTIONS: RiskQuestion[] = [
  {
    id: 'objective',
    question: 'What is your investment objective?',
    short: 'Objective',
    options: [
      { label: 'Capital Appreciation', score: 4 },
      { label: 'Regular Income', score: 2 },
      { label: 'Capital Appreciation & Regular Income', score: 3 },
      { label: 'Capital Preservation', score: 1 },
    ],
  },
  {
    id: 'experience',
    question: 'Since how long have you been investing?',
    short: 'Investing for',
    options: [
      { label: 'Less than 1 year', score: 1 },
      { label: '1–3 years', score: 2 },
      { label: '3–5 years', score: 3 },
      { label: 'More than 5 years', score: 4 },
    ],
  },
  {
    id: 'style',
    question: 'What is your investment style?',
    short: 'Style',
    options: [
      { label: 'Active', score: 4, detail: 'You track markets and buy or sell often to beat them.' },
      { label: 'Passive', score: 2, detail: 'You invest regularly, hold for years and rarely make changes.' },
    ],
  },
  {
    id: 'fall',
    question: 'How would you react if a well diversified portfolio fell by 20% in line with the market?',
    short: 'If markets fall 20%',
    options: [
      { label: 'Accumulate more', score: 4 },
      { label: 'Continue to hold', score: 3 },
      { label: 'Reduce', score: 2 },
      { label: 'Exit Position - Or sell the portfolio', score: 1 },
    ],
  },
  {
    id: 'equity',
    question: 'How much do you currently invest in equity in your overall portfolio?',
    short: 'In equity today',
    options: [
      { label: 'Less than 5%', score: 1 },
      { label: '5–20%', score: 2 },
      { label: '20–40%', score: 3 },
      { label: 'More than 40%', score: 4 },
    ],
  },
]

export const RISK_LEVELS: Record<RiskLevel, { label: string; meaning: string }> = {
  1: { label: 'Conservative', meaning: 'You prefer protecting capital over growth. Mostly debt, with a little equity.' },
  2: { label: 'Moderately Conservative', meaning: 'You accept small swings for modest growth. Debt-heavy mixes suit you best.' },
  3: { label: 'Moderate', meaning: 'You balance growth and stability. A mix of equity and debt fits your goals.' },
  4: { label: 'Moderately Aggressive', meaning: 'You’re comfortable with market swings for higher long-term growth. Equity leads your mix.' },
  5: { label: 'Aggressive', meaning: 'You seek maximum growth and can stay invested through deep corrections.' },
}

/** Valid for two years from the assessment */
export const RISK_VALID_YEARS = 2

export function scoreOf(answers: number[]) {
  return answers.reduce((s, a, i) => s + (RISK_QUESTIONS[i]?.options[a]?.score ?? 0), 0)
}

export function levelOf(score: number): RiskLevel {
  if (score <= 8) return 1
  if (score <= 11) return 2
  if (score <= 14) return 3
  if (score <= 17) return 4
  return 5
}

/** The dashboard's three broad profiles, used for models and suitability */
export const BROAD_PROFILE: Record<RiskLevel, RiskProfile> = { 1: 'conservative', 2: 'conservative', 3: 'moderate', 4: 'aggressive', 5: 'aggressive' }

/** Answers that land on a given broad profile, for generating demo data */
export const ANSWERS_FOR: Record<RiskProfile, number[][]> = {
  conservative: [
    [3, 0, 1, 2, 0],
    [1, 1, 1, 2, 1],
  ],
  moderate: [
    [2, 2, 1, 1, 2],
    [2, 3, 1, 1, 1],
  ],
  aggressive: [
    [0, 3, 0, 0, 3],
    [0, 2, 1, 0, 3],
  ],
}
