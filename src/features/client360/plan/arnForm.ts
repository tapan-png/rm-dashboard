/**
 * The change-of-distributor (ARN) request for one AMC, prefilled from the
 * client's folios and Billions' config. Layout follows the usual RTA format;
 * swap in the final template when it's shared.
 */
import { format } from 'date-fns'
import { formatINR } from '@/lib/format'
import type { PdfLine } from '@/lib/pdf'
import { BILLIONS_DISTRIBUTOR, type Rta } from '@/mocks/arnConfig'
import type { Client } from '@/types/client'
import type { PortfolioHolding } from '@/types/portfolio'

export function arnFormLines(opts: { client: Client; pan: string; amc: string; rta: Rta; funds: PortfolioHolding[]; euin: string }): PdfLine[] {
  const { client, pan, amc, rta, funds, euin } = opts
  const lines: PdfLine[] = [
    { text: `To: ${amc}`, bold: true, size: 11 },
    { text: `c/o ${rta === 'CAMS' ? 'Computer Age Management Services Ltd (CAMS)' : 'KFin Technologies Ltd (KFintech)'}` },
    { text: 'Request for change of distributor (ARN)', size: 15, bold: true, gap: 10 },
    { text: `Date: ${format(new Date(), 'd MMM yyyy')}` },
    { text: '1. Investor details', bold: true, gap: 10, size: 11 },
    { text: `Name of first holder: ${client.name}` },
    { text: `PAN: ${pan}` },
    { text: `Mobile: +91 ${client.mobile}    Email: ${client.email}` },
    { text: '2. Folios and schemes to move', bold: true, gap: 10, size: 11 },
    { text: 'Folio  |  Scheme, plan and option  |  Existing ARN', bold: true, right: 'Value today' },
  ]
  for (const f of funds) lines.push({ text: `${(f.account ?? '').replace('Folio ', '')}  |  ${f.name} - Regular - Growth  |  ${f.distributor?.arn ?? ''}`, right: formatINR(f.value) })
  lines.push(
    { text: '3. New distributor', bold: true, gap: 10, size: 11 },
    { text: `Name: ${BILLIONS_DISTRIBUTOR.name}` },
    { text: `ARN: ${BILLIONS_DISTRIBUTOR.arn}    EUIN: ${euin}` },
    { text: `Address: ${BILLIONS_DISTRIBUTOR.address}` },
    { text: '4. Declaration', bold: true, gap: 10, size: 11 },
    { text: `I/We request you to change the distributor for the folios above to ${BILLIONS_DISTRIBUTOR.name} (${BILLIONS_DISTRIBUTOR.arn}).` },
    { text: 'All future transactions in these folios, including registered SIPs, STPs and SWPs, will be under the new ARN.' },
    { text: 'I/We have been told about the commission the new distributor earns from the fund house.' },
    { text: 'This request applies to existing units and future transactions; it does not move units or change the plan.' },
    { text: 'Signature of first holder: ____________________', gap: 22 },
    { text: 'Signature of second holder (if any): ____________________', gap: 14 },
    { text: 'Signature of third holder (if any): ____________________', gap: 14 },
    { text: `Place: ${client.city}    Date: ____________`, gap: 14 },
    { text: `Prepared by Billions for ${amc}. Send the signed form to ${BILLIONS_DISTRIBUTOR.email} or sign it with Aadhaar eSign in the app.`, size: 8, gap: 18 },
  )
  return lines
}
