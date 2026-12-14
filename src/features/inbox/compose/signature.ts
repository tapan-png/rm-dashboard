import { formatMobile } from '@/lib/format'
import type { RmProfile } from '@/types/user'

/** The RM's email signature, with the AMFI details every client email carries */
export function signatureText(rm: RmProfile) {
  return [
    '--',
    rm.name,
    `${rm.designation}, Billions`,
    `${formatMobile(rm.mobile)} · ${rm.email}`,
    `AMFI-registered mutual fund distributor · ${rm.arn}${rm.euin ? ` · EUIN ${rm.euin}` : ''}`,
  ].join('\n')
}

export const withSignature = (body: string, rm: RmProfile) => `${body.trimEnd()}\n\n${signatureText(rm)}`

/** Drops a signature at the end, so reopening a draft doesn't add a second one */
export function stripSignature(body: string, rm: RmProfile) {
  const sig = signatureText(rm)
  const i = body.lastIndexOf('\n--\n' + rm.name)
  if (body.endsWith(sig)) return body.slice(0, -sig.length).trimEnd()
  return i >= 0 ? body.slice(0, i).trimEnd() : body
}
