/**
 * Email templates for the RM's compose window. Placeholders in {{double
 * braces}} are filled from the client (see features/inbox/compose/clientContext.ts);
 * anything we can't fill stays as [square brackets] for the RM to complete.
 * Wording avoids return promises: compliance checks run on the result.
 */

export type TemplateCategory = 'Portfolio' | 'Action needed' | 'Personal' | 'Market' | 'Relationship'

export interface EmailTemplate {
  id: string
  name: string
  /** One line on when to use it */
  description: string
  category: TemplateCategory
  subject: string
  body: string
  /** Something the template refers to that's worth attaching */
  suggestAttach?: 'statement' | 'proposal' | 'house-view'
}

export const TEMPLATE_PLACEHOLDERS = [
  'firstName',
  'fullName',
  'rmFirstName',
  'aum',
  'quarter',
  'proposalRef',
  'proposalSentOn',
  'rebalanceTitle',
  'kycDate',
  'sipFund',
  'sipAmount',
  'sipReason',
  'maturityWhat',
  'maturityAmount',
  'maturityDate',
  'occasion',
  'houseView',
  'houseViewDate',
  'meetingDate',
  'meetingTime',
  'meetingMode',
  'statementPeriod',
] as const

export type TemplatePlaceholder = (typeof TEMPLATE_PLACEHOLDERS)[number]

export const EMAIL_TEMPLATES: EmailTemplate[] = [
  {
    id: 'quarterly-review',
    name: 'Quarterly review',
    description: 'Invite the client to review the quarter together',
    category: 'Portfolio',
    subject: 'Your {{quarter}} portfolio review',
    body: `Dear {{firstName}},

I hope you're well. As the quarter comes to a close, I'd like to set aside 30 minutes to go through your portfolio with you. Your investments with Billions are currently valued at {{aum}}.

We'll look at how each holding has done against its benchmark, whether your mix still suits your goals, and anything coming up that you'd like to plan for.

Would a call later this week or early next week suit you? Let me know a time and I'll send an invite.`,
    suggestAttach: 'statement',
  },
  {
    id: 'proposal-follow-up',
    name: 'Proposal follow-up',
    description: 'A nudge on a proposal they haven’t acted on',
    category: 'Action needed',
    subject: 'Your portfolio proposal {{proposalRef}}',
    body: `Dear {{firstName}},

On {{proposalSentOn}} I sent you a portfolio proposal ({{proposalRef}}) in the Billions app. It sets out the mix I'd suggest for your goals and the steps to get there from your current holdings.

When you have a few minutes, you can open it from the Billions app under Notifications. I've also attached a copy here. I'm happy to walk you through it on a short call if that's easier.`,
    suggestAttach: 'proposal',
  },
  {
    id: 'rebalance-reminder',
    name: 'Rebalance reminder',
    description: 'Ask them to approve a pending rebalance in the app',
    category: 'Action needed',
    subject: 'A rebalance is waiting for your approval',
    body: `Dear {{firstName}},

A rebalance for your model portfolio ("{{rebalanceTitle}}") is waiting for your approval in the Billions app. It brings your holdings back in line with the plan you chose.

You can review the changes and approve them in the app in a couple of minutes. If you have any questions before you do, just reply here or give me a call.`,
  },
  {
    id: 'kyc-reminder',
    name: 'KYC reminder',
    description: 'KYC is due to expire; ask for fresh documents',
    category: 'Action needed',
    subject: 'Please update your KYC before {{kycDate}}',
    body: `Dear {{firstName}},

Your KYC with Billions is due for renewal on {{kycDate}}. After that date you won't be able to make new investments until it's updated, though your existing investments are not affected.

Updating it takes about five minutes in the Billions app (Profile > KYC). You'll need your PAN card and a current address proof. Please don't send copies of your documents by email; the app upload is the secure route.`,
  },
  {
    id: 'sip-failed',
    name: 'SIP debit failed',
    description: 'A SIP instalment didn’t go through',
    category: 'Action needed',
    subject: 'Your SIP instalment in {{sipFund}} didn’t go through',
    body: `Dear {{firstName}},

This month's SIP instalment of {{sipAmount}} in {{sipFund}} could not be debited. The bank's reason was: {{sipReason}}.

Nothing else changes and your SIP stays active. To avoid missing next month too, please make sure the account has enough balance a day before the debit date. If you'd like to make up this month's instalment, I can set up a one-time purchase for you.`,
  },
  {
    id: 'fd-maturing',
    name: 'FD maturing: reinvest options',
    description: 'Plan for a deposit or bond that matures soon',
    category: 'Portfolio',
    subject: 'Your {{maturityWhat}} of {{maturityAmount}} matures on {{maturityDate}}',
    body: `Dear {{firstName}},

Your {{maturityWhat}} of {{maturityAmount}} matures on {{maturityDate}}, and the money will come back to your bank account. Rather than let it sit idle, here are three options we can discuss:

1. Short-duration debt funds, for money you may need in one to three years.
2. A high-quality corporate bond fund, if you can leave it for three years or more.
3. Adding it to your existing plan, in line with your goals.

Each has different risks, costs and tax treatment, so let's pick what fits. Shall we speak before the maturity date?`,
  },
  {
    id: 'wishes',
    name: 'Birthday / anniversary wishes',
    description: 'Warm wishes, nothing to sell',
    category: 'Personal',
    subject: 'Warm wishes on your {{occasion}}',
    body: `Dear {{firstName}},

Wishing you a very happy {{occasion}}! I hope the day is full of good moments with family and friends.

Thank you for your trust over the years. Have a wonderful celebration.`,
  },
  {
    id: 'market-update',
    name: 'Market update with house view',
    description: 'Share Billions’ current stance',
    category: 'Market',
    subject: 'Markets and our view, {{houseViewDate}}',
    body: `Dear {{firstName}},

A short note on how we're thinking about markets. Here is Billions' current house view (updated {{houseViewDate}}):

{{houseView}}

None of this calls for hurried changes to a well-planned portfolio. If you'd like to see how your holdings line up with this view, I'm happy to go through it with you.`,
    suggestAttach: 'house-view',
  },
  {
    id: 'welcome',
    name: 'Welcome / introduction',
    description: 'First email to a newly assigned client',
    category: 'Relationship',
    subject: 'Introducing your relationship manager at Billions',
    body: `Dear {{firstName}},

I'm {{rmFirstName}}, and I'll be your relationship manager at Billions from now on. My job is to help you make the most of the app and your investments: planning for your goals, reviewing your portfolio and answering any questions along the way.

I'd love to set up a short introductory call to understand what matters to you. Do let me know a time that works, or reply with any questions in the meantime.`,
  },
  {
    id: 'meeting-confirmation',
    name: 'Meeting confirmation',
    description: 'Confirm a meeting time and agenda',
    category: 'Relationship',
    subject: 'Confirming our meeting on {{meetingDate}}',
    body: `Dear {{firstName}},

Thank you for your time. I'm confirming our {{meetingMode}} on {{meetingDate}} at {{meetingTime}}.

I'll cover a review of your portfolio, any changes to your goals, and what's coming up in the next few months. If there's anything specific you'd like to discuss, reply and I'll add it to the agenda.`,
  },
  {
    id: 'statement-enclosed',
    name: 'Statement enclosed',
    description: 'Send a statement they asked for',
    category: 'Portfolio',
    subject: 'Your statement for {{statementPeriod}}',
    body: `Dear {{firstName}},

As requested, please find your statement for {{statementPeriod}} attached. It's password protected with your PAN in capital letters.

If anything in it doesn't look right, or you'd like a different period or format, just let me know.`,
    suggestAttach: 'statement',
  },
]

export const templateById = (id: string | undefined) => EMAIL_TEMPLATES.find((t) => t.id === id)
