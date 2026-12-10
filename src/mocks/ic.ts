/**
 * Investment Committee fixtures: when seeded requests reached the IC (where
 * the source record doesn't say), and a few recent decisions so the history
 * and turnaround have something to show. Names are fictional.
 */
import type { IcDecisionRecord } from '@/api/ic'

/** When a seeded request without its own submitted date reached the IC, by request key */
export const IC_SUBMITTED: Record<string, string> = {
  'tilt:ov-4': '2026-12-07T11:20:00+05:30',
}

/** Recent decisions made before this demo's session */
export const IC_HISTORY: IcDecisionRecord[] = [
  {
    id: 'icd-h1',
    key: 'proposal:pr-1050',
    kind: 'proposal',
    ref: 'TP-26-1050',
    title: 'Anand Krishnan',
    subtitle: 'Balanced · ₹1.8 Cr ticket',
    clientId: 'c-015',
    approve: true,
    note: 'Approved. The skipped gold fund is fine given the physical gold they hold.',
    by: 'Farah Siddiqui',
    at: '2026-12-08T16:10:00+05:30',
    submittedAt: '2026-12-07T10:05:00+05:30',
    ticket: 18000000,
  },
  {
    id: 'icd-h2',
    key: 'proposal:pr-1049',
    kind: 'proposal',
    ref: 'TP-26-1049',
    title: 'Ritika Chawla',
    subtitle: 'Moderately Conservative · ₹36 L ticket',
    clientId: 'c-016',
    approve: false,
    note: 'Drops debt to 10% for a goal three years away. Keep at least the model’s debt weight and resend.',
    by: 'Farah Siddiqui',
    at: '2026-12-05T12:30:00+05:30',
    submittedAt: '2026-12-03T17:45:00+05:30',
    ticket: 3600000,
  },
  {
    id: 'icd-h3',
    key: 'proposal:pr-1047',
    kind: 'proposal',
    ref: 'TP-26-1047',
    title: 'Ishita Bose',
    subtitle: 'Balanced · ₹1.2 Cr ticket',
    clientId: 'c-002',
    approve: true,
    note: 'Approved as proposed.',
    by: 'Vikram Shenoy',
    at: '2026-12-02T11:00:00+05:30',
    submittedAt: '2026-11-30T15:20:00+05:30',
    ticket: 12000000,
  },
  {
    id: 'icd-h4',
    key: 'proposal:pr-1043',
    kind: 'proposal',
    ref: 'TP-26-1043',
    title: 'Vivek Agarwal',
    subtitle: 'Growth · ₹2.4 Cr ticket',
    clientId: 'c-007',
    approve: true,
    note: 'Approved. Stage the lump sum over three months given where mid caps are.',
    by: 'Farah Siddiqui',
    at: '2026-11-26T18:00:00+05:30',
    submittedAt: '2026-11-24T09:40:00+05:30',
    ticket: 24000000,
  },
]
