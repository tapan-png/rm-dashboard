import type { AssetClass } from '@/types/portfolio'

/** Statements the client can also pull in the app (Reports & Statements) */
export type PeriodKind = 'today' | 'fy' | 'fy-custom' | 'deal'

export interface StatementDef {
  id: string
  name: string
  description: string
  period: PeriodKind
}

export interface StatementGroup {
  id: string
  name: string
  /** Asset classes held through Billions that make this group show */
  classes: AssetClass[]
  reports: StatementDef[]
}

export interface StatementLog {
  id: string
  clientId: string
  name: string
  group: string
  period: string
  via: 'email' | 'download'
  at: string
}

/** Reports the RM writes to analyse a portfolio; private until shared */
export type ReportType = 'health-check' | 'quarterly-review' | 'tax-planning' | 'family-review'

export interface PortfolioReport {
  id: string
  clientId: string
  type: ReportType
  title: string
  classes: AssetClass[]
  includeExternal: boolean
  period: { label: string; from: string; to: string }
  sections: string[]
  note: string
  createdAt: string
  /** Shared reports show in Documents on the RM page in the client's app */
  sharedAt?: string
  emailedAt?: string
}
