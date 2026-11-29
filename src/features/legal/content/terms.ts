import type { LegalDocument } from './legal-types'

/**
 * Provisional Terms of Service (`10 · Legal` / `20818` Desktop Light, `39388` Dark).
 * Preserves FigCraft draft wording verbatim and requires formal legal review before release.
 */
export const TERMS_DOCUMENT: LegalDocument = {
  id: 'terms',
  to: '/terms',
  title: 'Terms of service',
  metaTitle: 'Terms of service — Specenter',
  metaDescription:
    'Provisional Terms of Service outlining acceptable use, AI outputs, subscriptions, and workspace usage for Specenter.',
  updatedAtLabel: 'Last updated —',
  contactPrompt:
    'For questions about this policy, contact Specenter through the available support channel.',
  sections: [
    {
      id: 'about-the-service',
      heading: '1. About the service',
      tocLabel: 'About the service',
      blocks: [
        {
          type: 'paragraph',
          text: 'Specenter is an AI-powered software planning and specification workspace built for greenfield software planning. It helps users organize guided discovery, Feature Canvas hierarchies, Product Requirements Documents, Acceptance Criteria, and dependency-based Task Canvas items before implementation.',
        },
        {
          type: 'paragraph',
          text: 'Specenter produces structured planning documentation and exportable task prompts for external development tools; it is not an autonomous source code generator or hosting platform.',
        },
      ],
    },
    {
      id: 'accounts-and-eligibility',
      heading: '2. Accounts and eligibility',
      tocLabel: 'Accounts and eligibility',
      blocks: [
        {
          type: 'paragraph',
          text: 'Access to certain workspace features requires an account. You are responsible for safeguarding your login credentials and for activity that occurs under your account. Applicable eligibility requirements will be confirmed prior to public launch.',
        },
      ],
    },
    {
      id: 'acceptable-use',
      heading: '3. Acceptable use',
      tocLabel: 'Acceptable use',
      blocks: [
        {
          type: 'paragraph',
          text: 'You agree to use Specenter responsibly and in accordance with applicable law. You must not misuse AI operations, disrupt service availability, or attempt unauthorized access.',
        },
        {
          type: 'unordered-list',
          items: [
            'Do not attempt to bypass usage limits, access controls, or billing checks',
            'Do not submit unlawful, harmful, or infringing content into the workspace',
            'Do not run automated scraping or abusive traffic against Specenter endpoints',
          ],
        },
      ],
    },
    {
      id: 'user-content-and-ai-generated-outputs',
      heading: '4. User content and AI-generated outputs',
      tocLabel: 'User content and AI outputs',
      blocks: [
        {
          type: 'paragraph',
          text: 'You remain responsible for the project inputs you provide and for reviewing generated planning artifacts before relying on them in downstream development. Terms governing content ownership, licensing, and AI output accuracy will be finalized following legal review.',
        },
      ],
    },
    {
      id: 'subscriptions-and-ai-usage',
      heading: '5. Subscriptions and AI usage',
      tocLabel: 'Subscriptions and AI usage',
      blocks: [
        {
          type: 'paragraph',
          text: 'Specenter operates with Free, Pro, and Max subscription plans with monthly AI usage allowances, plus optional one-time extra usage purchases for active Pro and Max subscribers. Applicable billing terms, renewal cycles, usage rules, and cancellation procedures are detailed here and on the Pricing page.',
        },
      ],
    },
    {
      id: 'service-availability-and-limitations',
      heading: '6. Service availability and limitations',
      tocLabel: 'Service availability and limitations',
      blocks: [
        {
          type: 'paragraph',
          text: 'Specenter may undergo scheduled maintenance, feature updates, or temporary interruptions. Specific service availability commitments and technical limitations will be documented prior to general availability.',
        },
      ],
    },
    {
      id: 'account-suspension-and-termination',
      heading: '7. Account suspension and termination',
      tocLabel: 'Account suspension and termination',
      blocks: [
        {
          type: 'paragraph',
          text: 'Conditions under which you may close your account, or Specenter may suspend or terminate access for policy violations or security reasons, will be set out in the final version of these terms.',
        },
      ],
    },
    {
      id: 'liability-and-dispute-resolution',
      heading: '8. Liability and dispute resolution',
      tocLabel: 'Liability and dispute resolution',
      blocks: [
        {
          type: 'paragraph',
          text: 'Applicable warranty disclaimers, limitations of liability, governing law, and dispute resolution procedures will be specified here after formal legal review.',
        },
      ],
    },
    {
      id: 'changes-to-these-terms',
      heading: '9. Changes to these terms',
      tocLabel: 'Changes to these terms',
      blocks: [
        {
          type: 'paragraph',
          text: 'Specenter may update these Terms of Service as the product develops. Notice procedures and effective dates for material changes will be provided in the final terms.',
        },
      ],
    },
  ],
}
