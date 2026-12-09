/**
 * Profile details for each customer, made up but stable (seeded by id).
 * Fictional throughout; PANs and account numbers are not real.
 */
import { addMonths, format, parseISO } from 'date-fns'
import { ANSWERS_FOR, levelOf, scoreOf } from '@/features/client360/risk'
import { seeded } from '@/mocks/products'
import { lifeDates } from '@/mocks/reminders'
import { SIPS } from '@/mocks/sips'
import type { Client } from '@/types/client'
import { GENDERS, INCOME_RANGES, OCCUPATIONS, RELATIONS, type ClientProfile } from '@/types/profile'

const LETTERS = 'ABCDEFGHJKLMNPRSTUVWXYZ'
const BANKS: [string, string][] = [
  ['HDFC Bank', 'HDFC0000240'],
  ['ICICI Bank', 'ICIC0000104'],
  ['Axis Bank', 'UTIB0000012'],
  ['Kotak Mahindra Bank', 'KKBK0000631'],
  ['State Bank of India', 'SBIN0001234'],
]
const AREAS: Record<string, string> = { Mumbai: 'Worli', Delhi: 'Vasant Vihar', Bengaluru: 'Indiranagar', Pune: 'Koregaon Park', Chennai: 'Adyar', Kolkata: 'Ballygunge', Hyderabad: 'Banjara Hills', Gurugram: 'DLF Phase 5' }
const FEMALE = /a$|i$|Zoya|Kavya|Tanvi|Ritika|Sneha|Shalini|Aditi|Deepa|Neha|Tara|Meera|Harini|Sunita|Rhea|Lalitha|Kinjal|Fatima|Sonal|Ananya|Ishita|Nandini|Priya|Lakshmi|Meenakshi|Pooja|Radhika|Pallavi/

export function baseProfile(c: Client): ClientProfile {
  const rnd = seeded('profile-' + c.id)
  const [first, ...rest] = c.name.split(' ')
  const last = rest.at(-1) ?? first
  const entity = !!c.entity || c.relation === 'huf'
  const pan = `${LETTERS[Math.floor(rnd() * 23)]}${LETTERS[Math.floor(rnd() * 23)]}${LETTERS[Math.floor(rnd() * 23)]}${entity ? (c.entity === 'trust' ? 'T' : c.entity ? 'F' : 'H') : 'P'}${last[0]}${1000 + Math.floor(rnd() * 8999)}${LETTERS[Math.floor(rnd() * 23)]}`
  const life = lifeDates(c.id)
  const age = c.relation === 'child' ? 12 + Math.floor(rnd() * 10) : 32 + Math.floor(rnd() * 30)
  const dob = `${2026 - age}-${life.birthday}`
  const female = FEMALE.test(first)
  const hasDemat = c.stage === 'client'
  const bankCount = 1 + Math.floor(rnd() * 2)
  const banks = [...BANKS].sort(() => rnd() - 0.5).slice(0, bankCount)
  const sipBank = SIPS.find((s) => s.clientId === c.id)?.mandate
  const answers = ANSWERS_FOR[c.riskProfile][Math.floor(rnd() * 2)]
  // Most profiles were taken in the last two years; a few have run out
  const monthsAgo = c.id === 'c-001' || c.id === 'c-024' ? 26 : 1 + Math.floor(rnd() * 20)
  const joined = c.joinedAt ? parseISO(c.joinedAt) : new Date(2026, 11, 1)
  const assessedRaw = addMonths(new Date(2026, 11, 9), -monthsAgo)
  const assessed = assessedRaw < joined ? joined : assessedRaw
  const spouse = c.relation === 'self' || c.relation === 'spouse' || (!entity && age > 30 && rnd() < 0.7)
  return {
    displayName: entity ? c.name : first,
    nameAsPerPan: c.name.toUpperCase(),
    dob,
    pan,
    gender: entity ? 'Other' : female ? 'Female' : GENDERS[0],
    maritalStatus: spouse || life.anniversary ? 'Married' : 'Unmarried',
    incomeRange: c.segment === 'Emerging' ? INCOME_RANGES[3] : INCOME_RANGES[4],
    occupation: entity ? 'Business' : OCCUPATIONS[Math.floor(rnd() * 5)],
    anniversary: life.anniversary,
    address: { line1: `${10 + Math.floor(rnd() * 80)}, ${AREAS[c.city] ?? 'MG Road'}`, city: c.city, pincode: String(400001 + Math.floor(rnd() * 90000)) },
    residency: c.id === 'c-019' ? 'NRI' : 'Resident Indian',
    fatca: c.stage === 'client' || rnd() < 0.5 ? 'Declared' : 'Not declared',
    demat: hasDemat
      ? {
          clientId: String(1100000000 + Math.floor(rnd() * 899999999)),
          ucc: `B${Math.floor(rnd() * 9000000 + 1000000)}`,
          ckycId: String(Math.floor(rnd() * 9e13 + 1e13)),
          depository: 'CDSL',
          segments: ['Equity', 'F&O'],
          sellAuthorisation: rnd() < 0.6 ? 'DDPI · Fast Sell' : 'TPIN',
        }
      : null,
    banks: banks.map(([bank, ifsc], i) => ({
      bank: sipBank && i === 0 ? sipBank.bank : bank,
      account: `••••${sipBank && i === 0 ? sipBank.last4 : 1000 + Math.floor(rnd() * 8999)}`,
      ifsc,
      primaryFor: i === 0 ? ['IND Stocks', 'Mutual Funds', 'AIF'] : ['US Stocks'],
    })),
    nominees: entity
      ? []
      : spouse
        ? [{ id: 'n1', name: `${female ? 'Rahul' : 'Anjali'} ${last}`, relation: 'Spouse', dob: `${2026 - age - 2}-0${1 + Math.floor(rnd() * 9)}-1${Math.floor(rnd() * 9)}`, share: 100 }]
        : rnd() < 0.6
          ? [{ id: 'n1', name: `${['Sushma', 'Ramesh'][Math.floor(rnd() * 2)]} ${last}`, relation: RELATIONS[3 + Math.floor(rnd() * 2)], dob: `${2026 - age - 28}-05-14`, share: 100 }]
          : [],
    risk: { level: levelOf(scoreOf(answers)), answers, assessedAt: format(assessed, 'yyyy-MM-dd'), by: 'client' },
  }
}
