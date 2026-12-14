/**
 * The RM's mailbox, standing in for Gmail sync: about three weeks of client
 * emails, family-office mail, prospects, internal mail and a little noise.
 * Times are set relative to today so "unanswered for 2 days" stays true
 * whenever the demo is opened. Fund names, folios, PANs, mobiles and proposal
 * refs match the other mocks, so auto-tagging finds the right client.
 * Every name and address is fictional; this demo is public.
 *
 * Labels and the client match are worked out in src/api/inbox.ts, not here.
 */
import { setHours, setMinutes, startOfDay, subDays, subMinutes } from 'date-fns'
import { CLIENTS, FAMILY_OFFICES } from '@/mocks/clients'
import { CURRENT_USER } from '@/mocks/currentUser'
import type { EmailAttachment, EmailMessage, EmailThread, Folder } from '@/types/inbox'

/** A thread as it arrives from the mail server, before tagging */
export type MockThread = Omit<EmailThread, 'labels' | 'match' | 'confirmedClientId'>

interface Person {
  name: string
  email: string
}

export const RM: Person = { name: CURRENT_USER.name, email: CURRENT_USER.email }
const SIGN = `Riya Kapoor\n${CURRENT_USER.designation}, Billions`

/** A customer, by id, as they appear in the To/From line */
const cl = (id: string): Person => {
  const c = CLIENTS.find((x) => x.id === id)!
  return { name: c.name, email: c.email }
}
const fo = (id: string): Person => {
  const f = FAMILY_OFFICES.find((x) => x.id === id)!
  return { name: f.contact.name, email: f.contact.email }
}
const person = (name: string, email: string): Person => ({ name, email })

const OPS = person('Billions Operations', 'ops@billions.example')
const RESEARCH = person('Billions Research', 'research@billions.example')
const IC = person('Investment Committee', 'ic@billions.example')
const COMPLIANCE = person('Compliance desk', 'compliance@billions.example')
const MANAGER = person('Arjun Malhotra', 'arjun.malhotra@billions.example')

/** Senders whose mail is bulk: newsletters and fund-house updates */
export const BULK_SENDERS = ['brief@marketsmorning.example', 'updates@kestrelmf.example', 'weekly@wealthdesk.example']

const pdf = (name: string, sizeKb: number): EmailAttachment => ({ name, type: 'application/pdf', sizeKb })
const jpg = (name: string, sizeKb: number): EmailAttachment => ({ name, type: 'image/jpeg', sizeKb })

const NOW = new Date()

/** A time `days` ago at hh:mm; never later than now */
function at(days: number, hm: string): string {
  const [h, m] = hm.split(':').map(Number)
  const d = setMinutes(setHours(startOfDay(subDays(NOW, days)), h), m)
  return (d > NOW ? subMinutes(NOW, 5 + days) : d).toISOString()
}

interface MsgSpec {
  /** 'rm' for the RM's own replies */
  from: Person | 'rm'
  d: number
  t: string
  body: string
  attachments?: EmailAttachment[]
  cc?: Person[]
  to?: Person[]
}

interface ThreadSpec {
  id: string
  subject: string
  /** The other side of the conversation */
  with: Person
  msgs: MsgSpec[]
  folder?: Folder
  unread?: boolean
  starred?: boolean
  /** Snoozed until this many hours from now */
  snoozeHours?: number
}

function build(s: ThreadSpec): MockThread {
  const messages: EmailMessage[] = s.msgs.map((m, i) => {
    const outgoing = m.from === 'rm'
    const from = outgoing ? RM : (m.from as Person)
    return {
      id: `${s.id}-m${i + 1}`,
      threadId: s.id,
      from,
      to: m.to ?? (outgoing ? [s.with] : [RM]),
      cc: m.cc,
      at: at(m.d, m.t),
      subject: i === 0 ? s.subject : `Re: ${s.subject}`,
      body: m.body,
      attachments: m.attachments,
      outgoing,
    }
  })
  return {
    id: s.id,
    subject: s.subject,
    messages,
    folder: s.snoozeHours ? 'snoozed' : (s.folder ?? 'inbox'),
    unread: !!s.unread,
    starred: !!s.starred,
    snoozedUntil: s.snoozeHours ? new Date(NOW.getTime() + s.snoozeHours * 3600000).toISOString() : undefined,
  }
}

const SPECS: ThreadSpec[] = [
  /* ---------- Redemptions ---------- */
  {
    id: 'e-01',
    subject: 'Redeem ₹15 lakh for the flat down payment',
    with: cl('c-003'),
    unread: true,
    msgs: [
      {
        from: cl('c-003'),
        d: 1,
        t: '09:40',
        body: `Hi Riya,\n\nGood news: we've finalised the flat in Baner. The builder needs the down payment by 22 December, so I need ₹15 lakh in my HDFC account by then.\n\nCan you redeem it from the Coromandel Flexi Cap Fund (Folio 1120039)? Research had put that fund on hold anyway, so it seems the right one to cut. Please let me know if there's any exit load or tax I should plan for.\n\nThanks,\nRohan Deshpande`,
      },
    ],
  },
  {
    id: 'e-02',
    subject: 'Need ₹3 lakh this week',
    with: cl('c-008'),
    unread: true,
    msgs: [
      {
        from: cl('c-008'),
        d: 0,
        t: '08:50',
        body: `Hi Riya,\n\nMy car's EMI and insurance renewal are both due this week. Could you please withdraw ₹3 lakh from the Banyan Liquid Fund, Folio 3242522? I'd like it in my account by Wednesday if possible.\n\nRegards,\nTanvi Joshi`,
      },
    ],
  },
  {
    id: 'e-03',
    subject: 'Sister’s wedding – need ₹10 L in January',
    with: cl('c-029'),
    msgs: [
      {
        from: cl('c-029'),
        d: 2,
        t: '20:15',
        body: `Hello Riya ben,\n\nMy sister's wedding is on 24 January. I'll need around ₹10 lakh for the venue and jewellery. I was thinking of selling from the Banyan Small Cap Fund since it has done well.\n\nIs that the best one to redeem, or should it come from somewhere else? I don't want to pay unnecessary tax.\n\nYash Thakkar`,
      },
    ],
  },

  /* ---------- Complaints ---------- */
  {
    id: 'e-04',
    subject: 'SIP failed again – very disappointed',
    with: cl('c-017'),
    unread: true,
    starred: true,
    msgs: [
      {
        from: cl('c-017'),
        d: 0,
        t: '08:15',
        body: `Riya,\n\nMy Kestrel Bluechip Fund SIP of ₹93,000 has failed again this month. That is the second time in a row. The money was in my account both times, and my bank says the mandate was never presented.\n\nI am honestly disappointed. I've been with you for years and this should not be my problem to chase. If this keeps happening I will have to think about moving my money elsewhere.\n\nPlease sort it out and call me.\n\nManish Gupta`,
      },
    ],
  },
  {
    id: 'e-05',
    subject: 'SIP debit failed – Banyan Large Cap',
    with: cl('c-014'),
    unread: true,
    msgs: [
      {
        from: cl('c-014'),
        d: 2,
        t: '11:05',
        body: `Hi Riya,\n\nGot an SMS that my Banyan Large Cap Fund SIP of ₹91,000 failed. There was enough balance in the account. Can you check what happened?\n\nZoya`,
      },
      {
        from: 'rm',
        d: 2,
        t: '12:30',
        body: `Hi Zoya,\n\nSorry about this. I've asked our operations team to check with the bank and the RTA, and I'll come back to you with what happened and when the instalment will be retried.\n\n${SIGN}`,
      },
      {
        from: cl('c-014'),
        d: 1,
        t: '18:20',
        body: `Any update on this? I don't want to miss this month's instalment.\n\nZoya Khan`,
      },
    ],
  },
  {
    id: 'e-06',
    subject: 'Redemption still not credited',
    with: cl('c-002'),
    unread: true,
    msgs: [
      {
        from: cl('c-002'),
        d: 1,
        t: '16:45',
        body: `Riya,\n\nI redeemed ₹8 lakh from the Tejas Midcap Opportunities Fund (Folio 2049690) on 7 December. It's now a week and the money is still not credited. Equity redemptions are supposed to come in two or three days.\n\nI'm unhappy with how long this is taking. I need the money for my daughter's college fees.\n\nIshita Bose`,
      },
    ],
  },
  {
    id: 'e-07',
    subject: 'SIP bounce – please help',
    with: person('Farhan Siddiqui', 'farhan.s.hyd@example.com'),
    msgs: [
      {
        from: person('Farhan Siddiqui', 'farhan.s.hyd@example.com'),
        d: 1,
        t: '13:30',
        body: `Hi,\n\nWriting from my personal email. My Banyan Large Cap SIP of ₹1,04,000 bounced for the last two months. My registered mobile is 9849109119 if you need to look it up.\n\nThe bank has started charging me a bounce fee each time. Please help fix the mandate.\n\nThanks`,
      },
    ],
  },
  {
    id: 'e-08',
    subject: 'Thinking of moving my money',
    with: cl('c-022'),
    unread: true,
    msgs: [
      {
        from: cl('c-022'),
        d: 2,
        t: '13:00',
        body: `Hi Riya,\n\nI'll be honest: I'm unhappy with how my portfolio has done this year. My bank's wealth desk has offered to manage everything with lower fees, and I'm thinking of moving my money there.\n\nBefore I decide, I'd like to talk to you. Can we speak this week?\n\nPooja Shetty`,
      },
    ],
  },

  /* ---------- KYC and documents ---------- */
  {
    id: 'e-09',
    subject: 'Address change and KYC documents',
    with: cl('c-004'),
    msgs: [
      {
        from: cl('c-004'),
        d: 3,
        t: '10:20',
        body: `Dear Riya,\n\nAs you reminded me, my KYC is due for renewal. We have also moved from Mylapore to Adyar last month.\n\nI'm attaching my Aadhaar (masked) and the November electricity bill as address proof. Please update the address on all my folios and let me know if anything else is needed.\n\nRegards,\nMeenakshi Iyer`,
        attachments: [pdf('Aadhaar_masked.pdf', 412), pdf('Electricity_bill_Nov2026.pdf', 238)],
      },
    ],
  },
  {
    id: 'e-10',
    subject: 'KYC pending – documents attached',
    with: person('Lakshmi V', 'lakshmi.v.chennai@example.com'),
    unread: true,
    msgs: [
      {
        from: person('Lakshmi V', 'lakshmi.v.chennai@example.com'),
        d: 2,
        t: '09:10',
        body: `Hello,\n\nThe app says my KYC is still pending. I've attached my PAN card and a cancelled cheque. PAN: TDHPV5205S.\n\nPlease confirm once it's done.\n\nLakshmi`,
        attachments: [jpg('PAN_card.jpg', 186), jpg('Cancelled_cheque.jpg', 204)],
      },
    ],
  },
  {
    id: 'e-11',
    subject: 'Your KYC needs a quick re-verification',
    with: cl('c-016'),
    msgs: [
      {
        from: 'rm',
        d: 6,
        t: '11:00',
        body: `Hi Ritika,\n\nYour KYC is due for re-verification this month. It takes about 5 minutes in the Billions app (Profile › KYC) with your PAN and Aadhaar. Until it's done, new SIPs and lump sums can't go through.\n\n${SIGN}`,
      },
      {
        from: cl('c-016'),
        d: 4,
        t: '21:40',
        body: `Hi Riya, thanks for the reminder. I'll do it over the weekend. Is video KYC okay, or do you need the physical documents? Also my Aadhaar still has my old Chandigarh address – is that a problem?\n\nRitika`,
      },
    ],
  },
  {
    id: 'e-12',
    subject: 'Moving to Dubai – NRI status',
    with: cl('c-010'),
    msgs: [
      {
        from: cl('c-010'),
        d: 2,
        t: '18:05',
        body: `Hi Riya,\n\nI've accepted a role in Dubai and will move in March. What happens to my mutual funds and PMS once I become an NRI? Do I need NRE/NRO accounts, and does my residential status need to be updated on the folios?\n\nAlso, how will the tax work on redemptions after I move?\n\nPriya Nair`,
      },
    ],
  },
  {
    id: 'e-13',
    subject: 'Change nominee',
    with: cl('c-023'),
    folder: 'archived',
    msgs: [
      {
        from: cl('c-023'),
        d: 8,
        t: '10:00',
        body: `Hi Riya, I'd like to add my wife as nominee on all my funds. What's the process?\n\nNikhil Jain`,
      },
      {
        from: 'rm',
        d: 7,
        t: '12:20',
        body: `Hi Nikhil,\n\nYou can do it in the app under Profile › Nominees; it applies to every folio held through Billions. I've sent you a link in the app as well.\n\n${SIGN}`,
      },
    ],
  },

  /* ---------- Statements ---------- */
  {
    id: 'e-14',
    subject: 'Capital gains statement before advance tax',
    with: cl('c-009'),
    unread: true,
    msgs: [
      {
        from: cl('c-009'),
        d: 1,
        t: '07:50',
        body: `Hi Riya,\n\nThe third advance tax instalment is due on 15 December. Could you send me the realised capital gains statement for April to date?\n\nAlso, how much unrealised long-term gain do I have? I'd like to book gains up to the ₹1.25 lakh exemption before March.\n\nSiddharth Rao`,
      },
    ],
  },
  {
    id: 'e-15',
    subject: 'Q3 consolidated report – Shah family',
    with: fo('fo-shah'),
    starred: true,
    msgs: [
      {
        from: fo('fo-shah'),
        d: 2,
        t: '14:00',
        body: `Dear Riya,\n\nPlease share the consolidated report for the quarter ending December for Mehul bhai, the HUF and Shah Textiles Pvt Ltd. The board meets on 22 December, so we'd need it by the 20th.\n\nA holding-wise statement in Excel as well, please.\n\nRegards,\nHiren Desai\nFamily CFO, Shah Family Office`,
      },
    ],
  },
  {
    id: 'e-16',
    subject: 'Statement for loan application',
    with: cl('c-007'),
    folder: 'archived',
    msgs: [
      {
        from: cl('c-007'),
        d: 6,
        t: '09:30',
        body: `Riya, the bank needs a statement of holdings for a loan against securities. Could you send one?\n\nVivek Agarwal`,
      },
      {
        from: 'rm',
        d: 6,
        t: '11:45',
        body: `Hi Vivek,\n\nAttached is the statement of holdings as of today. Let me know if the bank needs it on letterhead.\n\n${SIGN}`,
        attachments: [pdf('Holdings_statement_Vivek_Agarwal.pdf', 322)],
      },
    ],
  },
  {
    id: 'e-17',
    subject: 'HUF statement for the CA',
    with: cl('c-045'),
    msgs: [
      {
        from: cl('c-045'),
        d: 4,
        t: '12:10',
        body: `Hi Riya,\n\nOur CA wants the HUF's capital gains statement for last year. Can you send it?\n\nSunita Malhotra`,
      },
      {
        from: 'rm',
        d: 3,
        t: '10:05',
        body: `Hi Sunita,\n\nHere's the HUF's capital gains statement for FY 2025-26. I've copied the format your CA used last year.\n\n${SIGN}`,
        attachments: [pdf('CG_statement_FY2025-26_Malhotra_HUF.pdf', 280)],
      },
    ],
  },

  /* ---------- Meetings ---------- */
  {
    id: 'e-18',
    subject: 'FD maturing – can we meet?',
    with: cl('c-015'),
    unread: true,
    msgs: [
      {
        from: cl('c-015'),
        d: 1,
        t: '19:30',
        body: `Hi Riya,\n\nMy Northbridge SFB fixed deposit of about ₹4.4 crore matures in January. I'd like to sit down and talk about where it should go next.\n\nCan we meet this week? Thursday or Friday afternoon works for me, at my office in Koramangala or on a video call.\n\nAnand Krishnan`,
      },
    ],
  },
  {
    id: 'e-19',
    subject: 'Catch up in Chennai?',
    with: cl('c-028'),
    msgs: [
      {
        from: cl('c-028'),
        d: 2,
        t: '10:40',
        body: `Hi Riya,\n\nWill you be in Chennai in January? My husband and I would like to meet and review our goals for the year – especially our son's education fund.\n\nKavya Srinivasan`,
      },
      {
        from: 'rm',
        d: 1,
        t: '17:40',
        body: `Hi Kavya,\n\nYes, I'll be in Chennai on 8 and 9 January. Would the 9th at 11 am at your home work? I'll bring a goal review for both of you.\n\n${SIGN}`,
      },
    ],
  },
  {
    id: 'e-20',
    subject: 'Family review before year end',
    with: fo('fo-sethi'),
    starred: true,
    msgs: [
      {
        from: fo('fo-sethi'),
        cc: [cl('c-005')],
        d: 1,
        t: '17:20',
        body: `Hi Riya,\n\nKabir and Rhea would like a review of the family's portfolio before year end, including the Sethi Family Trust and KS Ventures LLP.\n\nCould we meet on Tuesday 22 December at 11 am at our office in Golf Links? Please send an agenda beforehand.\n\nBest,\nRohan Bhalla\nChief investment officer, Sethi Family Office`,
      },
    ],
  },
  {
    id: 'e-21',
    subject: 'Re: Moderate model portfolio',
    with: cl('c-035'),
    msgs: [
      {
        from: 'rm',
        d: 4,
        t: '16:00',
        body: `Hi Neha,\n\nAs promised, a short note on the moderate model portfolio we discussed. Would you like to walk through it together this week?\n\n${SIGN}`,
        attachments: [pdf('Moderate_model_portfolio.pdf', 540)],
      },
      {
        from: cl('c-035'),
        d: 3,
        t: '09:15',
        body: `Thanks Riya. Thursday at 11 am works for a walkthrough. Can we do it on a video call?\n\nNeha Bansal`,
      },
      {
        from: 'rm',
        d: 3,
        t: '11:20',
        body: `Perfect, Neha. I've sent a video call invite for Thursday at 11 am.\n\n${SIGN}`,
      },
    ],
  },
  {
    id: 'e-22',
    subject: 'Referred by Kabir Sethi',
    with: cl('c-054'),
    unread: true,
    msgs: [
      {
        from: cl('c-054'),
        d: 0,
        t: '10:30',
        body: `Hi Riya,\n\nKabir Sethi gave me your number and email. I run a logistics business in Delhi and have been meaning to get my investments organised.\n\nWould you have time for a call this week?\n\nVarun Khanna`,
      },
    ],
  },

  /* ---------- Wants to invest ---------- */
  {
    id: 'e-23',
    subject: 'Bonus – ₹40 L to invest',
    with: cl('c-021'),
    unread: true,
    msgs: [
      {
        from: cl('c-021'),
        d: 0,
        t: '09:05',
        body: `Hi Riya,\n\nMy annual bonus came in – about ₹40 lakh after tax. I want to invest it; equity heavy is fine since I won't need it for 7–8 years.\n\nWhat do you suggest: lump sum now, or spread it over a few months?\n\nGaurav Bhatia`,
      },
    ],
  },
  {
    id: 'e-24',
    subject: 'Diwali bonus – start a SIP?',
    with: cl('c-018'),
    msgs: [
      {
        from: cl('c-018'),
        d: 5,
        t: '19:00',
        body: `Hi Riya,\n\nI got ₹6 lakh as a bonus and want to invest it. I'd also like to start a new SIP of ₹25,000 a month. Which fund?\n\nSneha`,
      },
      {
        from: 'rm',
        d: 4,
        t: '11:30',
        body: `Hi Sneha,\n\nGreat to hear. Given your aggressive profile and long horizon, I'd suggest the ₹6 lakh in Northbridge Flexi Cap Fund, and the ₹25,000 SIP split between Northbridge Flexi Cap and Tejas Midcap Opportunities.\n\nShall I send both to your app to approve?\n\n${SIGN}`,
      },
      {
        from: cl('c-018'),
        d: 3,
        t: '08:40',
        body: `Sounds good, please go ahead with Northbridge Flexi Cap for the lump sum and the SIP. I'll approve in the app.\n\nSneha Patil`,
      },
    ],
  },
  {
    id: 'e-25',
    subject: 'Shah Textiles – park ₹2 Cr surplus',
    with: person('Mehul Shah', 'mehul@shahtextiles.example.com'),
    msgs: [
      {
        from: person('Mehul Shah', 'mehul@shahtextiles.example.com'),
        cc: [fo('fo-shah')],
        d: 1,
        t: '12:25',
        body: `Riya,\n\nThe company has about ₹2 crore of surplus that we won't need for 3–6 months. We'd like to invest it somewhere safe – arbitrage or liquid? Hiren will coordinate the paperwork.\n\nRegards,\nMehul Shah\nDirector, Shah Textiles Pvt Ltd`,
      },
    ],
  },
  {
    id: 'e-26',
    subject: 'Account for our daughter',
    with: cl('c-048'),
    msgs: [
      {
        from: cl('c-048'),
        d: 4,
        t: '15:50',
        body: `Hi Riya,\n\nWe'd like to open an account for our daughter Aanya (she's 9) and start a SIP of ₹50,000 a month for her education. What documents do you need?\n\nRhea Sethi`,
      },
    ],
  },
  {
    id: 'e-27',
    subject: 'Private credit deck?',
    with: cl('c-053'),
    unread: true,
    msgs: [
      {
        from: cl('c-053'),
        d: 0,
        t: '11:15',
        body: `Hi Riya,\n\nYou'd mentioned a private credit fund when we spoke. Could you send the deck and the minimum commitment? I'd like to look at it over the weekend.\n\nHarini Raghavan`,
      },
    ],
  },

  /* ---------- Proposal replies ---------- */
  {
    id: 'e-28',
    subject: 'Re: Your proposal TP-26-1041',
    with: cl('c-001'),
    unread: true,
    msgs: [
      {
        from: cl('c-001'),
        d: 0,
        t: '07:30',
        body: `Riya,\n\nWent through the proposal (TP-26-1041). Two questions: why less in mid caps when markets have just corrected? And can we put more into the long-short SIF instead?\n\nHappy to discuss over coffee this week.\n\nAarav Malhotra`,
      },
    ],
  },
  {
    id: 'e-29',
    subject: 'TP-26-1046 – CIO sign-off needed',
    with: fo('fo-kapoor'),
    starred: true,
    msgs: [
      {
        from: fo('fo-kapoor'),
        d: 1,
        t: '15:10',
        body: `Hi Riya,\n\nArjun has seen proposal TP-26-1046. As the lump sum is ₹1 crore, our CIO needs to sign off before he approves it in the app.\n\nCould you send the factsheets of the funds and how much they overlap with the PMS he already holds?\n\nThanks,\nLeena D’Mello\nHead of investments, Kapoor Capital`,
      },
    ],
  },
  {
    id: 'e-30',
    subject: 'Can you resend the plan?',
    with: cl('c-025'),
    msgs: [
      {
        from: cl('c-025'),
        d: 3,
        t: '17:35',
        body: `Hi Riya,\n\nThe proposal link (TP-26-1004) expired before I could look at it properly. Can you resend it? I'm ready to go ahead this month.\n\nRahul Choudhary`,
      },
    ],
  },

  /* ---------- Market and tax questions ---------- */
  {
    id: 'e-31',
    subject: 'Small caps – should I worry?',
    with: cl('c-005'),
    unread: true,
    msgs: [
      {
        from: cl('c-005'),
        d: 1,
        t: '22:10',
        body: `Riya,\n\nSmall caps are down about 12% from the peak and the news is all about a correction. I have a big position in the Banyan Small Cap Fund. Should I book profits or add more?\n\nKabir`,
      },
    ],
  },
  {
    id: 'e-32',
    subject: 'US fund and the LRS limit',
    with: cl('c-006'),
    msgs: [
      {
        from: cl('c-006'),
        d: 4,
        t: '12:00',
        body: `Hi Riya,\n\nDoes the Kestrel US Opportunities FoF count towards my LRS limit? I'm planning to send ₹40 lakh to my daughter in Boston for her tuition and I'm worried about the 20% TCS.\n\nNandini Reddy`,
      },
      {
        from: 'rm',
        d: 3,
        t: '10:15',
        body: `Hi Nandini,\n\nNo, the Kestrel US Opportunities FoF is a domestic fund, so it doesn't use your LRS limit. For the tuition, TCS on education remittances is only 5% above ₹10 lakh (nil if it's funded by an education loan), not 20%, and you can claim it back when you file your return.\n\n${SIGN}`,
      },
    ],
  },
  {
    id: 'e-33',
    subject: 'Portfolio down this quarter?',
    with: cl('c-027'),
    msgs: [
      {
        from: cl('c-027'),
        d: 3,
        t: '08:00',
        body: `Riya,\n\nHaven't heard from you in a while. The app shows my portfolio down about 3% this quarter, mostly the small cap funds. What's happening in the market, and is there anything we should change?\n\nSameer Kohli`,
      },
    ],
  },
  {
    id: 'e-34',
    subject: 'Gold at a record – sell?',
    with: cl('c-020'),
    msgs: [
      {
        from: cl('c-020'),
        d: 6,
        t: '10:25',
        body: `Hi Riya, gold is at a record high. Should I sell my Banyan Gold FoF and book profits?\n\nDeepa`,
      },
      {
        from: 'rm',
        d: 6,
        t: '15:10',
        body: `Hi Deepa,\n\nGold is about 10% of your portfolio, which is right in line with your plan, so I wouldn't sell it all. If it rises above 13% we'll trim it back. Happy to talk it through on a call.\n\n${SIGN}`,
      },
    ],
  },
  {
    id: 'e-35',
    subject: 'Tracking my other mutual funds',
    with: cl('c-044'),
    msgs: [
      {
        from: cl('c-044'),
        d: 1,
        t: '14:55',
        body: `Hi Riya,\n\nI have some mutual funds with another platform. How do I see them in the Billions app? Someone mentioned MF Central.\n\nFatima Sheikh`,
      },
      {
        from: 'rm',
        d: 0,
        t: '09:20',
        body: `Hi Fatima,\n\nIn the app, go to Portfolio › Track all assets and choose MF Central. It finds every folio on your PAN in about a minute. Shall I walk you through it on a quick call?\n\n${SIGN}`,
      },
    ],
  },

  /* ---------- Prospects ---------- */
  {
    id: 'e-36',
    subject: 'Introduction – referred by Anand Krishnan',
    with: person('Karthik Subramanian', 'karthik.subramanian@example.com'),
    unread: true,
    msgs: [
      {
        from: person('Karthik Subramanian', 'karthik.subramanian@example.com'),
        d: 1,
        t: '11:50',
        body: `Dear Ms Kapoor,\n\nAnand Krishnan suggested I get in touch with you. I recently sold a stake in my company and have about ₹12 crore to invest.\n\nI'm interested in portfolio management services and private credit. Could you tell me the minimum investment and how you would approach a portfolio like mine?\n\nBest regards,\nKarthik Subramanian\nFounder, Lumen Robotics`,
      },
    ],
  },
  {
    id: 'e-37',
    subject: 'SIF enquiry from your website',
    with: person('Ishaan Verma', 'ishaan.verma@example.com'),
    msgs: [
      {
        from: person('Ishaan Verma', 'ishaan.verma@example.com'),
        d: 2,
        t: '16:30',
        body: `Hello,\n\nI filled the form on your website about Specialised Investment Funds. I'm interested in a long-short strategy and have around ₹50 lakh. Who can I speak to?\n\nIshaan Verma\nPune`,
      },
    ],
  },
  {
    id: 'e-38',
    subject: 'Looking for a wealth manager for my parents',
    with: person('Ananya Rao', 'ananya.rao.blr@example.com'),
    msgs: [
      {
        from: person('Ananya Rao', 'ananya.rao.blr@example.com'),
        d: 5,
        t: '07:20',
        body: `Hi,\n\nI live in Singapore and I'm looking for someone to help my parents in Bengaluru with their retirement savings (FDs of about ₹3 crore). They want something safe with monthly income.\n\nWould you be able to help?\n\nAnanya Rao`,
      },
    ],
  },

  /* ---------- Internal ---------- */
  {
    id: 'e-39',
    subject: 'Redemption delay – Folio 2049690',
    with: OPS,
    unread: true,
    msgs: [
      {
        from: OPS,
        d: 0,
        t: '10:10',
        body: `Hi Riya,\n\nThe ₹8 lakh redemption on Folio 2049690 (Tejas Midcap Opportunities Fund) was held by the RTA because the bank account on the folio doesn't match the one on the KYC.\n\nWe've raised it with the RTA. Payout is expected in 2 working days once the client confirms the bank account in the app.\n\nBillions Operations`,
      },
    ],
  },
  {
    id: 'e-40',
    subject: 'House view update: neutral on small caps',
    with: RESEARCH,
    msgs: [
      {
        from: RESEARCH,
        to: [RM, person('RM team', 'rm-team@billions.example')],
        d: 3,
        t: '08:30',
        body: `Team,\n\nWe've moved small caps from positive to neutral after the run-up. No forced selling: keep SIPs going, but don't add lump sums above the model weight. Large caps move to positive.\n\nThe full note is attached, with talking points for clients who ask about the correction.\n\nBillions Research`,
        attachments: [pdf('House_view_Dec2026.pdf', 1240)],
      },
    ],
  },
  {
    id: 'e-41',
    subject: 'IC decision: TP-26-1053 approved with changes',
    with: IC,
    msgs: [
      {
        from: IC,
        d: 1,
        t: '18:00',
        body: `Hi Riya,\n\nThe committee approved TP-26-1053 for Kabir Sethi with one change: small caps capped at 10% in line with the new house view. You can send it to the client once you've updated the weights.\n\nInvestment Committee`,
      },
    ],
  },
  {
    id: 'e-42',
    subject: 'Reminder: Q3 attestation due 18 December',
    with: COMPLIANCE,
    msgs: [
      {
        from: COMPLIANCE,
        d: 2,
        t: '09:00',
        body: `Hi Riya,\n\nPlease complete your Q3 conduct attestation in the compliance portal by 18 December. It takes about 10 minutes.\n\nCompliance desk`,
      },
    ],
  },
  {
    id: 'e-43',
    subject: 'Pipeline review – your PMS tickets',
    with: MANAGER,
    msgs: [
      {
        from: MANAGER,
        d: 0,
        t: '08:05',
        body: `Riya,\n\nFor today's pipeline review, can you bring an update on the two PMS tickets and the Kapoor Capital proposal? We're a little behind on the net inflow target for the quarter.\n\nArjun`,
      },
    ],
  },

  /* ---------- Newsletters ---------- */
  {
    id: 'e-44',
    subject: 'Markets Morning: Nifty ends flat as RBI holds rates',
    with: person('Markets Morning', 'brief@marketsmorning.example'),
    msgs: [
      {
        from: person('Markets Morning', 'brief@marketsmorning.example'),
        d: 0,
        t: '06:00',
        body: `Good morning.\n\nThe Nifty ended flat on Friday after the RBI kept the repo rate unchanged. Small caps fell for a fourth session. Gold held near its record.\n\nYou're receiving this because you subscribed. Unsubscribe any time.`,
      },
    ],
  },
  {
    id: 'e-45',
    subject: 'NFO: Kestrel Multi Asset Allocation Fund opens 16 December',
    with: person('Kestrel Mutual Fund', 'updates@kestrelmf.example'),
    msgs: [
      {
        from: person('Kestrel Mutual Fund', 'updates@kestrelmf.example'),
        d: 2,
        t: '07:00',
        body: `Dear Partner,\n\nThe Kestrel Multi Asset Allocation Fund opens for subscription on 16 December and closes on 30 December. Distributor training is on 15 December at 4 pm.\n\nTo stop these updates, unsubscribe here.`,
      },
    ],
  },
  {
    id: 'e-46',
    subject: 'Wealth Desk Weekly: five charts for 2027',
    with: person('Wealth Desk Weekly', 'weekly@wealthdesk.example'),
    folder: 'archived',
    msgs: [
      {
        from: person('Wealth Desk Weekly', 'weekly@wealthdesk.example'),
        d: 7,
        t: '07:00',
        body: `This week: five charts that will shape portfolios in 2027.\n\nUnsubscribe from Wealth Desk Weekly.`,
      },
    ],
  },

  /* ---------- Snoozed ---------- */
  {
    id: 'e-47',
    subject: 'SIP step-up next year',
    with: cl('c-013'),
    snoozeHours: 40,
    msgs: [
      {
        from: cl('c-013'),
        d: 8,
        t: '19:10',
        body: `Hi Riya, my increment comes through in April. Can we step up my SIPs by 15% then? Remind me closer to the date.\n\nHarsh Vardhan`,
      },
    ],
  },
  {
    id: 'e-48',
    subject: 'FD and bond ladder note',
    with: cl('c-036'),
    snoozeHours: 18,
    msgs: [
      {
        from: cl('c-036'),
        d: 6,
        t: '11:45',
        body: `Hello Riya,\n\nThanks for the call. Please send the note on the FD and bond ladder you mentioned. No rush, next week is fine.\n\nSuresh Hegde`,
      },
    ],
  },
  {
    id: 'e-49',
    subject: 'Pre-IPO allocation?',
    with: cl('c-034'),
    snoozeHours: 150,
    msgs: [
      {
        from: cl('c-034'),
        d: 5,
        t: '20:30',
        body: `Riya, is there any pre-IPO deal coming up in January? I'd like ₹50 lakh of allocation if something good comes along.\n\nKunal Arora`,
      },
    ],
  },

  /* ---------- Older, archived ---------- */
  {
    id: 'e-50',
    subject: 'TP-26-1022 accepted – next steps',
    with: cl('c-003'),
    folder: 'archived',
    msgs: [
      {
        from: cl('c-003'),
        d: 20,
        t: '10:00',
        body: `Hi Riya, I've accepted the proposal (TP-26-1022) in the app. What happens next?\n\nRohan`,
      },
      {
        from: 'rm',
        d: 20,
        t: '12:15',
        body: `Hi Rohan,\n\nThe orders go out today; you'll see each one in the app to approve. The SIF units are allotted at the next NAV.\n\n${SIGN}`,
      },
    ],
  },
  {
    id: 'e-51',
    subject: 'ELSS for tax saving',
    with: cl('c-015'),
    folder: 'archived',
    msgs: [
      {
        from: cl('c-015'),
        d: 18,
        t: '09:20',
        body: `Riya, do I still need ELSS for tax saving under the new regime?\n\nAnand`,
      },
      {
        from: 'rm',
        d: 17,
        t: '11:00',
        body: `Hi Anand,\n\nUnder the new regime there's no 80C deduction, so ELSS only makes sense as a regular equity fund with a 3-year lock-in. I'd keep your existing units and not add more.\n\n${SIGN}`,
      },
    ],
  },
  {
    id: 'e-52',
    subject: 'Thanks for the call',
    with: cl('c-026'),
    folder: 'archived',
    msgs: [
      {
        from: cl('c-026'),
        d: 12,
        t: '18:30',
        body: `Thank you for explaining the SIP top-up, Riya. All clear now.\n\nAditi`,
      },
    ],
  },

  /* ---------- Sent by the RM ---------- */
  {
    id: 'e-53',
    subject: 'Your KYC expires on 31 December',
    with: cl('c-024'),
    folder: 'sent',
    msgs: [
      {
        from: 'rm',
        d: 10,
        t: '10:30',
        body: `Hi Shalini,\n\nYour KYC expires on 31 December. Re-verifying takes about 5 minutes in the Billions app (Profile › KYC). Until it's done, new investments can't go through.\n\nHappy to help on a call if that's easier.\n\n${SIGN}`,
      },
    ],
  },
  {
    id: 'e-54',
    subject: 'Welcome to Billions',
    with: cl('c-032'),
    folder: 'sent',
    msgs: [
      {
        from: 'rm',
        d: 6,
        t: '09:45',
        body: `Hi Vikrant,\n\nI'm Riya, your relationship manager at Billions. I'd love a short call to understand your goals and show you how to track all your investments in one place.\n\nWould Wednesday or Thursday work?\n\n${SIGN}`,
      },
    ],
  },
  {
    id: 'e-55',
    subject: 'Getting started on Billions',
    with: cl('c-031'),
    folder: 'sent',
    msgs: [
      {
        from: 'rm',
        d: 5,
        t: '16:20',
        body: `Hi Ananya,\n\nWelcome aboard! The quickest first step is linking your bank and demat accounts through Account Aggregator, so we can see the full picture.\n\n${SIGN}`,
      },
    ],
  },
]

/**
 * Keep the demo inbox realistic but calm: only a few client emails are past
 * their reply time. The rest either got a quick holding reply from the RM or
 * arrived earlier today and are still within the 24-hour target.
 */
const KEEP_OVERDUE = new Set(['e-08', 'e-24', 'e-26'])
const INTERNAL = /@billions\.example$/

function calm(t: MockThread, i: number): MockThread {
  const last = t.messages[t.messages.length - 1]
  const waiting = t.folder === 'inbox' && !last.outgoing && !INTERNAL.test(last.from.email) && !BULK_SENDERS.includes(last.from.email)
  if (!waiting || KEEP_OVERDUE.has(t.id)) return t
  const first = last.from.name.split(' ')[0]
  // About a third got a quick holding reply already
  if (i % 3 === 0) {
    const reply: EmailMessage = {
      id: `${t.id}-m${t.messages.length + 1}`,
      threadId: t.id,
      from: RM,
      to: [last.from],
      at: new Date(Math.max(new Date(last.at).getTime() + 45 * 60000, NOW.getTime() - 60 * 60000)).toISOString(),
      subject: `Re: ${t.subject}`,
      body: `Hi ${first},\n\nThanks for writing in. I'm on it and will come back to you with the details shortly.\n\n${SIGN}`,
      outgoing: true,
    }
    return { ...t, messages: [...t.messages, reply], unread: false }
  }
  // The rest arrived in the last few hours, so they're still within the reply time
  const hoursAgo = 1 + (i % 5) * 0.75
  const at = new Date(NOW.getTime() - hoursAgo * 3600000)
  const earlier = t.messages.slice(0, -1).map((m) => (new Date(m.at) >= at ? { ...m, at: new Date(at.getTime() - 3600000).toISOString() } : m))
  return { ...t, messages: [...earlier, { ...last, at: at.toISOString() }] }
}

export const MOCK_THREADS: MockThread[] = SPECS.map(build).map(calm)
