/**
 * Config the backend will hold: Billions' distributor details, and which
 * registrar (RTA) services each fund house, so the right change-of-distributor
 * form is made for each AMC. Fictional values.
 */

export const BILLIONS_DISTRIBUTOR = {
  name: 'Billions Wealth Private Limited',
  arn: 'ARN-299881',
  /** The RM's EUIN goes on each form; this is the firm's fallback */
  euin: 'E299881',
  address: '12th Floor, One Lodha Place, Lower Parel, Mumbai 400013',
  /** "Place" on forms the firm signs */
  city: 'Mumbai',
  email: 'operations@billions.example',
}

export type Rta = 'CAMS' | 'KFintech'

/** Fund house → its full name and registrar */
export const AMC_CONFIG: Record<string, { amc: string; rta: Rta }> = {
  Kestrel: { amc: 'Kestrel Mutual Fund', rta: 'CAMS' },
  Banyan: { amc: 'Banyan Mutual Fund', rta: 'KFintech' },
  Northbridge: { amc: 'Northbridge Mutual Fund', rta: 'CAMS' },
  Sahyadri: { amc: 'Sahyadri Mutual Fund', rta: 'CAMS' },
  Tejas: { amc: 'Tejas Mutual Fund', rta: 'KFintech' },
  Indus: { amc: 'Indus Peak Mutual Fund', rta: 'KFintech' },
  Altiva: { amc: 'Altiva Mutual Fund', rta: 'CAMS' },
  Aster: { amc: 'Aster Mutual Fund', rta: 'KFintech' },
  Meru: { amc: 'Meru Mutual Fund', rta: 'CAMS' },
  Coromandel: { amc: 'Coromandel Mutual Fund', rta: 'KFintech' },
}

/** The AMC for a fund house name as it appears on a holding */
export function amcOf(institution: string): { key: string; amc: string; rta: Rta } {
  const key = Object.keys(AMC_CONFIG).find((k) => institution.startsWith(k)) ?? institution.split(' ')[0]
  return { key, ...(AMC_CONFIG[key] ?? { amc: institution, rta: 'CAMS' as Rta }) }
}
