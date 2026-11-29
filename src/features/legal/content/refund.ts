import type { LegalDocument } from './legal-types'

/**
 * Provisional Refund Policy (`10 · Legal` / `21204` Desktop Light, `39784` Dark).
 * Preserves FigCraft draft wording verbatim and requires formal legal review before release.
 */
export const REFUND_DOCUMENT: LegalDocument = {
  id: 'refund',
  to: '/refund',
  title: 'Refund policy',
  metaTitle: 'Refund policy — Specenter',
  metaDescription:
    'Provisional Refund Policy explaining billing inquiries, subscription payments, and extra usage handling for Specenter.',
  updatedAtLabel: 'Last updated —',
  contactPrompt:
    'For questions about this policy, contact Specenter through the available support channel.',
  contactTopic: 'billing',
  sections: [
    {
      id: 'scope-of-this-policy',
      heading: '1. Scope of this policy',
      tocLabel: 'Scope of this policy',
      blocks: [
        {
          type: 'paragraph',
          text: 'This Refund Policy explains how billing and refund inquiries are handled for paid Specenter transactions once commercial billing is enabled.',
        },
        {
          type: 'unordered-list',
          items: [
            'Subscription plan payments',
            'Optional one-time extra usage purchases for active Pro and Max subscribers',
            'Duplicate or incorrect billing charges',
          ],
        },
      ],
    },
    {
      id: 'refund-eligibility',
      heading: '2. Refund eligibility',
      tocLabel: 'Refund eligibility',
      blocks: [
        {
          type: 'paragraph',
          text: 'Specific eligibility criteria, review windows, and any mandatory consumer protection rights under applicable law will be published here prior to launch.',
        },
      ],
    },
    {
      id: 'subscription-payments',
      heading: '3. Subscription payments',
      tocLabel: 'Subscription payments',
      blocks: [
        {
          type: 'paragraph',
          text: 'Rules covering initial subscription purchases, recurring renewals, plan changes, and subscription cancellations will be detailed in this section once billing policies are finalized.',
        },
      ],
    },
    {
      id: 'extra-usage-purchases',
      heading: '4. Extra usage purchases',
      tocLabel: 'Extra usage purchases',
      blocks: [
        {
          type: 'paragraph',
          text: 'If one-time extra usage purchases are made by active Pro or Max subscribers, the refund treatment for unused or partially consumed extra usage will be specified here.',
        },
      ],
    },
    {
      id: 'requesting-a-refund',
      heading: '5. Requesting a refund',
      tocLabel: 'Requesting a refund',
      blocks: [
        {
          type: 'paragraph',
          text: 'To request a billing review, contact Specenter through the Contact page and select the Billing & usage topic. Please include only the details needed to locate the charge:',
        },
        {
          type: 'ordered-list',
          items: [
            'Your account email address or workspace identifier',
            'The relevant transaction reference or invoice number',
            'A brief description of the billing or payment issue',
          ],
        },
        {
          type: 'paragraph',
          text: 'Never include passwords, API keys, or full payment card numbers in any support message.',
        },
      ],
    },
    {
      id: 'refund-processing',
      heading: '6. Refund processing',
      tocLabel: 'Refund processing',
      blocks: [
        {
          type: 'paragraph',
          text: 'Approved refund review steps, payment method handling, and expected processing timeframes will be documented here once payment provider arrangements are confirmed.',
        },
      ],
    },
  ],
}
