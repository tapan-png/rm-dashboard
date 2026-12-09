/**
 * "Request for Change in Mutual Fund Distributor (MFD)", Annexure-A, in the
 * registrar's layout. One form per fund house and old distributor, prefilled
 * with the client's folios and Billions' details from config. The investor's
 * signature is left blank for them to sign (or eSign in the app).
 */
import { format } from 'date-fns'
import { PdfCanvas } from '@/lib/pdf'
import { BILLIONS_DISTRIBUTOR, type Rta } from '@/mocks/arnConfig'
import type { Client } from '@/types/client'
import type { PortfolioHolding } from '@/types/portfolio'

export interface ArnFormInput {
  client: Client
  /** AMC name without "Mutual Fund", e.g. "Aster" */
  amcShort: string
  rta: Rta
  funds: PortfolioHolding[]
  oldArn: { arn: string; name: string }
  rm: { name: string; designation: string; employeeId: string; euin: string }
  /** Second and third holders' names, when the folios are joint */
  holders?: string[]
}

const L = 40
const R = 555

export function arnFormPdf(f: ArnFormInput): Blob {
  const pdf = new PdfCanvas()
  const today = format(new Date(), 'dd-MM-yyyy')

  // Header
  pdf.text(R, 48, f.rta === 'KFintech' ? 'KFINTECH' : 'CAMS', { size: 15, bold: true, align: 'right' })
  pdf.text(R, 64, 'Annexure -A', { size: 9, align: 'right' })
  pdf.text(297, 88, 'Request for Change in Mutual Fund Distributor (MFD)', { size: 13, bold: true, align: 'center' })

  // Fund house and date
  pdf.text(L + 4, 116, f.amcShort, { size: 10 })
  pdf.line(L, 119, 215, 119)
  pdf.text(222, 116, 'Mutual Fund', { size: 10 })
  pdf.text(R, 116, `Date: ${today}`, { size: 10, align: 'right' })

  // Folios and schemes
  let y = 128
  const split = 200
  const rows = Math.max(7, f.funds.length)
  pdf.rect(L, y, R - L, 20)
  pdf.line(split, y, split, y + 20 + rows * 18)
  pdf.text(L + 40, y + 14, 'Folio No', { size: 9, bold: true })
  pdf.text(L + 82, y + 14, '(Mandatory)', { size: 9, italic: true })
  pdf.text(split + 50, y + 14, 'Scheme Name', { size: 9, bold: true })
  pdf.text(split + 115, y + 14, '(Required if change request is for specific schemes)', { size: 8, italic: true })
  y += 20
  for (let i = 0; i < rows; i++) {
    pdf.rect(L, y, R - L, 18)
    const h = f.funds[i]
    if (h) {
      pdf.text(L + 6, y + 12.5, (h.account ?? '').replace('Folio ', ''), { size: 8.5 })
      pdf.text(split + 6, y + 12.5, `${h.name} - Regular Plan - Growth`, { size: 8.5 })
    }
    y += 18
  }

  // Old and new distributor
  const cols = [L, 105, 235, 305, 430, 495, R]
  const heads = [
    ['Old ARN', 'code'],
    ['Old ARN Name', ''],
    ['New ARN', 'code'],
    ['New ARN Name', ''],
    ['New Sub-', 'ARN code'],
    ['New EUIN', 'code'],
  ]
  const values = [f.oldArn.arn, f.oldArn.name, BILLIONS_DISTRIBUTOR.arn, BILLIONS_DISTRIBUTOR.name, '', f.rm.euin]
  pdf.rect(L, y, R - L, 28)
  pdf.rect(L, y + 28, R - L, 26)
  cols.slice(1, -1).forEach((x) => pdf.line(x, y, x, y + 54))
  heads.forEach(([a, b], i) => {
    pdf.text(cols[i] + 4, y + 12, a, { size: 8.5, bold: true })
    if (b) pdf.text(cols[i] + 4, y + 23, b, { size: 8.5, bold: true })
  })
  values.forEach((v, i) => {
    const w = cols[i + 1] - cols[i] - 8
    pdf.para(cols[i] + 4, y + 39, v, w, { size: 7.5, leading: 9 })
  })
  y += 54
  pdf.text(L, y + 13, 'All fields are mandatory, except New Sub-ARN Code, which may be filled in, only if applicable', { size: 8.5, bold: true, italic: true })

  // Investor declaration
  y += 32
  pdf.text(L, y, 'Declaration by Investor', { size: 9.5, bold: true, italic: true })
  y = pdf.para(
    L,
    y + 15,
    `I/We are having investments with ${f.amcShort} Mutual Fund vide folio/s mentioned above, want to change the MFD ARN code in my folio/s as per the details provided. I confirm that I am not misguided or lured to change the ARN code and submitting this request with full knowledge and understanding of the changes, voluntarily. I also understand and agree that the change request once processed, can't be revoked and a fresh request needs to be raised for reversal of such changes.`,
    R - L,
    { size: 8.5, italic: true, leading: 12 },
  )

  // Investor details: names filled, signatures left for the investor
  y += 4
  const ic = [L, 130, 272, 413, R]
  pdf.rect(L, y, R - L, 18)
  pdf.rect(L, y + 18, R - L, 20)
  pdf.rect(L, y + 38, R - L, 52)
  ic.slice(1, -1).forEach((x) => pdf.line(x, y, x, y + 90))
  pdf.text(L + 4, y + 12.5, 'Investor Details', { size: 9, bold: true })
  ;['1st holder', '2nd holder', '3rd holder'].forEach((h, i) => pdf.text((ic[i + 1] + ic[i + 2]) / 2, y + 12.5, h, { size: 9, bold: true, align: 'center' }))
  pdf.text(L + 4, y + 31, 'Name', { size: 9, bold: true })
  ;[f.client.name, ...(f.holders ?? [])].slice(0, 3).forEach((n, i) => pdf.text((ic[i + 1] + ic[i + 2]) / 2, y + 31, n, { size: 8.5, align: 'center' }))
  pdf.para(L + 4, y + 50, 'Signature (To be signed as per Mode of Holding)', ic[1] - L - 8, { size: 8.5, bold: true, leading: 11 })
  y += 90

  // Distributor declaration and details
  y += 24
  pdf.text(L, y, 'Declaration by MFD (new ARN/EUIN holder)', { size: 9.5, bold: true, italic: true })
  y = pdf.para(
    L,
    y + 15,
    'I hereby affirm that the aforementioned request for the change of ARN in the specified folio\'s/scheme\'s has been initiated with the explicit and informed consent of the investor. The investor has been fully apprised of the nature and implications of this change request. Furthermore, no force, coercion, or inducement of any kind was employed to influence the investor\'s decision.',
    R - L,
    { size: 8.5, italic: true, leading: 12 },
  )

  const field = (x: number, yy: number, label: string, value: string, width: number, note?: string) => {
    pdf.text(x, yy, label, { size: 9.5, bold: label.startsWith('New ARN') })
    // Leave room after the label: bold and wide letters run longer than the average
    const vx = x + label.length * 9.5 * (label.startsWith('New ARN') ? 0.62 : 0.56) + 6
    pdf.text(vx + 2, yy, value, { size: 9.5 })
    pdf.line(vx, yy + 2, x + width, yy + 2)
    if (note) pdf.text(x, yy + 12, note, { size: 7 })
  }
  y += 14
  const RX = 300
  field(L, y, 'New ARN-', BILLIONS_DISTRIBUTOR.arn, 220, '(Mandatory)')
  field(RX, y, 'ARN Name:', BILLIONS_DISTRIBUTOR.name, R - RX, '(Mandatory)')
  y += 36
  field(L, y, "Sub-Distributor's ARN", '', 220, '(If applicable)')
  field(RX, y, "Sub-Distributor's name:", '', R - RX)
  y += 36
  field(L, y, 'EUIN No.:', f.rm.euin, 220, '(Mandatory)')
  field(RX, y, 'EUIN Name:', f.rm.name, R - RX, '(Mandatory)')
  y += 36
  field(L, y, 'Date:', today, 220)
  field(RX, y, 'Signature of ARN/ EUIN Holder:', '', R - RX, '(Mandatory)')
  y += 30
  field(L, y, 'Place:', BILLIONS_DISTRIBUTOR.city, 220)
  pdf.para(RX, y, `(Name, Designation, Employee code of new distributor (if non individual)): ${f.rm.name}, ${f.rm.designation}, ${f.rm.employeeId}`, R - RX, { size: 8.5, leading: 11 })

  return pdf.toBlob()
}
