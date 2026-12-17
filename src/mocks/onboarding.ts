/**
 * Applications already under way. The ones customers started in the app and got
 * stuck on come from appFlows.ts, so both places tell the same story. Dates sit
 * near the demo's "today" (9 Dec 2026). Fictional.
 */
import { addDays, parseISO } from 'date-fns'
import { INCOMPLETE_FLOWS } from '@/mocks/appFlows'
import type { Application, ApplicationType, LinkChannel } from '@/types/onboarding'

const link = (channel: LinkChannel, sentAt: string, openedAt?: string) => ({ channel, sentAt, openedAt, expiresAt: addDays(parseISO(sentAt), 14).toISOString() })

const fromFlow = (id: string, type: ApplicationType, details: [string, string][]): Application => {
  const f = INCOMPLETE_FLOWS.find((x) => x.id === id)!
  const started = addDays(parseISO(f.since), -6).toISOString()
  return {
    id: f.id,
    ref: `ONB-26-${1180 + Number(f.id.slice(1))}`,
    type,
    clientId: f.clientId,
    step: f.at,
    blocker: f.blocker,
    productId: f.productId,
    amount: f.amount,
    details,
    startedAt: started,
    updatedAt: f.since,
    history: [
      { at: started, text: 'Started in the Billions app' },
      { at: f.since, text: f.blocker },
    ],
  }
}

const app = (n: number, type: ApplicationType, clientId: string, step: number, startedAt: string, updatedAt: string, rest: Partial<Application>): Application => ({
  id: `onb-${n}`,
  ref: `ONB-26-${1200 + n}`,
  type,
  clientId,
  step,
  details: [],
  startedAt,
  updatedAt,
  history: [{ at: startedAt, text: 'You started it and sent the link' }],
  ...rest,
})

export const APPLICATIONS: Application[] = [
  fromFlow('f2', 'aif', [['Accredited', 'Yes']]),
  fromFlow('f3', 'aif', [['Accredited', 'Yes'], ['First drawdown', '₹45 L, 30% of the commitment']]),
  fromFlow('f4', 'individual-demat', [['Depository', 'CDSL, through Dhan']]),

  app(1, 'individual-demat', 'c-031', 1, '2026-12-07T23:05:00', '2026-12-09T09:20:00', {
    link: link('whatsapp', '2026-12-07T23:05:00', '2026-12-09T09:12:00'),
    details: [['Depository', 'CDSL, through Dhan']],
    history: [
      { at: '2026-12-07T23:05:00', text: 'You started it and sent the link' },
      { at: '2026-12-09T09:20:00', text: 'PAN and Aadhaar done' },
    ],
  }),
  app(2, 'individual-demat', 'c-051', 5, '2026-12-01T12:10:00', '2026-12-08T17:45:00', {
    link: link('whatsapp', '2026-12-01T12:10:00', '2026-12-01T19:30:00'),
    details: [['Depository', 'CDSL, through Dhan']],
    history: [
      { at: '2026-12-01T12:10:00', text: 'You started it and sent the link' },
      { at: '2026-12-08T17:45:00', text: 'e-Sign done. With Dhan to open the account' },
    ],
  }),
  app(3, 'individual-demat', 'c-044', 4, '2026-12-02T10:30:00', '2026-12-07T20:15:00', {
    link: link('sms', '2026-12-02T10:30:00', '2026-12-03T08:40:00'),
    details: [['Depository', 'CDSL, through Dhan']],
    history: [
      { at: '2026-12-02T10:30:00', text: 'You started it and sent the link' },
      { at: '2026-12-07T20:15:00', text: 'Nominee added' },
    ],
  }),

  app(4, 'minor-demat', 'c-003', 1, '2026-12-03T15:00:00', '2026-12-08T11:05:00', {
    holder: 'Myra Deshpande',
    blocker: 'The birth certificate photo is blurred. They need to upload it again',
    link: link('whatsapp', '2026-12-03T15:00:00', '2026-12-03T21:10:00'),
    details: [['Guardian', 'Rohan Deshpande (father)'], ['Date of birth', '14 Aug 2016'], ['Turns 18', '14 Aug 2034']],
    history: [
      { at: '2026-12-03T15:00:00', text: 'You started it and sent the link' },
      { at: '2026-12-04T09:00:00', text: 'Guardian’s KYC done' },
      { at: '2026-12-08T11:05:00', text: 'Birth certificate sent back: the photo is blurred' },
    ],
  }),
  app(5, 'minor-demat', 'c-020', 4, '2026-11-28T11:00:00', '2026-12-08T16:30:00', {
    holder: 'Advik Menon',
    link: link('email', '2026-11-28T11:00:00', '2026-11-29T10:00:00'),
    details: [['Guardian', 'Deepa Menon (mother)'], ['Date of birth', '2 Feb 2010'], ['Turns 18', '2 Feb 2028']],
    history: [
      { at: '2026-11-28T11:00:00', text: 'You started it and sent the link' },
      { at: '2026-12-08T16:30:00', text: 'Guardian e-Signed. With Dhan to open the account' },
    ],
  }),

  app(6, 'huf-demat', 'c-007', 3, '2026-12-04T13:20:00', '2026-12-07T18:00:00', {
    holder: 'Vivek Agarwal HUF',
    link: link('whatsapp', '2026-12-04T13:20:00', '2026-12-04T20:00:00'),
    details: [['Karta', 'Vivek Agarwal'], ['Coparceners', '3'], ['Formed', '11 May 2015']],
    history: [
      { at: '2026-12-04T13:20:00', text: 'You started it and sent the link' },
      { at: '2026-12-07T18:00:00', text: 'Coparceners declared' },
    ],
  }),
  app(7, 'huf-demat', 'c-015', 0, '2026-12-08T10:15:00', '2026-12-08T10:15:00', {
    holder: 'Anand Krishnan HUF',
    link: link('email', '2026-12-08T10:15:00'),
    details: [['Karta', 'Anand Krishnan'], ['Coparceners', '4'], ['Formed', '3 Sep 2009']],
  }),

  app(8, 'nri-demat', 'c-019', 3, '2026-11-25T18:40:00', '2026-12-05T14:00:00', {
    holder: 'Aisha Siddiqui',
    link: link('whatsapp', '2026-11-25T18:40:00', '2026-11-26T07:20:00'),
    details: [['Lives in', 'Dubai, UAE'], ['Status', 'NRI'], ['Bank account', 'NRE, money can go back abroad'], ['Referred by', 'Farhan Siddiqui (brother)']],
    history: [
      { at: '2026-11-25T18:40:00', text: 'You started it and sent the link' },
      { at: '2026-12-05T14:00:00', text: 'NRE account verified. The bank is processing the PIS permission' },
    ],
  }),
  app(9, 'nri-demat', 'c-011', 1, '2026-12-06T09:30:00', '2026-12-08T08:10:00', {
    holder: 'Karan Kapoor',
    link: link('email', '2026-12-06T09:30:00', '2026-12-07T06:45:00'),
    details: [['Lives in', 'Singapore'], ['Status', 'OCI'], ['Bank account', 'NRO'], ['Referred by', 'Arjun Kapoor (brother)']],
    history: [
      { at: '2026-12-06T09:30:00', text: 'You started it and sent the link' },
      { at: '2026-12-08T08:10:00', text: 'Passport, visa and PAN done' },
    ],
  }),

  app(10, 'aif', 'c-015', 1, '2026-12-07T16:00:00', '2026-12-08T12:00:00', {
    productId: 'cat3-kestrel-longonly',
    amount: 10000000,
    details: [['Accredited', 'Yes']],
    history: [
      { at: '2026-12-07T16:00:00', text: 'You started it and sent the link' },
      { at: '2026-12-08T12:00:00', text: 'Confirmed interest in the app' },
    ],
  }),

  app(11, 'accreditation', 'c-009', 1, '2026-12-01T17:00:00', '2026-12-04T10:30:00', {
    link: link('whatsapp', '2026-12-01T17:00:00', '2026-12-02T09:15:00'),
    details: [['Qualifies on', 'Net worth'], ['Agency', 'CDSL Ventures']],
    history: [
      { at: '2026-12-01T17:00:00', text: 'You started it and sent the link' },
      { at: '2026-12-04T10:30:00', text: 'Agreed to go ahead' },
    ],
  }),
  app(12, 'accreditation', 'c-006', 3, '2026-11-20T11:30:00', '2026-12-07T15:20:00', {
    link: link('email', '2026-11-20T11:30:00', '2026-11-20T18:00:00'),
    details: [['Qualifies on', 'Net worth'], ['Agency', 'CDSL Ventures']],
    history: [
      { at: '2026-11-20T11:30:00', text: 'You started it and sent the link' },
      { at: '2026-12-07T15:20:00', text: 'You sent the documents to the agency' },
    ],
  }),
  app(13, 'accreditation', 'c-045', 2, '2026-11-30T14:00:00', '2026-12-08T19:00:00', {
    link: link('whatsapp', '2026-11-30T14:00:00', '2026-11-30T20:10:00'),
    details: [['Qualifies on', 'Net worth'], ['Agency', 'NSDL Database Management']],
    history: [
      { at: '2026-11-30T14:00:00', text: 'You started it and sent the link' },
      { at: '2026-12-08T19:00:00', text: 'Uploaded the net worth certificate' },
    ],
  }),
]
