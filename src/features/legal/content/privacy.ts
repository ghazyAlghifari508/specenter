import type { LegalDocument } from './legal-types'

/**
 * Provisional Privacy Policy (`10 · Legal` / `20427` Desktop Light, `38987` Dark).
 * Preserves FigCraft draft wording verbatim and requires formal legal review before release.
 */
export const PRIVACY_DOCUMENT: LegalDocument = {
  id: 'privacy',
  to: '/privacy',
  title: 'Privacy policy',
  metaTitle: 'Privacy policy — Specenter',
  metaDescription:
    'Provisional Privacy Policy describing how Specenter collects, uses, and handles workspace and account information.',
  updatedAtLabel: 'Last updated —',
  contactPrompt:
    'For questions about this policy, contact Specenter through the available support channel.',
  sections: [
    {
      id: 'information-we-collect',
      heading: '1. Information we collect',
      tocLabel: 'Information we collect',
      blocks: [
        {
          type: 'paragraph',
          text: 'This Privacy Policy describes the categories of information Specenter may collect when you register an account, configure a workspace, or create software planning artifacts.',
        },
        {
          type: 'subheading',
          text: 'Account information',
        },
        {
          type: 'paragraph',
          text: 'When you create an account or contact support, you may provide basic details such as your name, email address, and workspace preferences.',
        },
        {
          type: 'subheading',
          text: 'Project content',
        },
        {
          type: 'paragraph',
          text: 'Planning inputs and structured outputs you create within Specenter, including guided discovery answers, Feature Canvas hierarchies, Product Requirements Documents, Acceptance Criteria, and Task Canvas items.',
        },
        {
          type: 'unordered-list',
          items: [
            'Account profile details and workspace settings',
            'User-submitted project descriptions and specification artifacts',
            'Service usage and technical diagnostic signals needed for reliability',
          ],
        },
      ],
    },
    {
      id: 'how-information-is-used',
      heading: '2. How information is used',
      tocLabel: 'How information is used',
      blocks: [
        {
          type: 'paragraph',
          text: 'Specenter uses collected information to operate the planning workspace, maintain saved projects, and support users.',
        },
        {
          type: 'unordered-list',
          items: [
            'Operating saved projects, diff previews, and version history',
            'Generating and revising planning artifacts in response to user actions',
            'Responding to support inquiries submitted through the Contact page',
            'Maintaining workspace security, reliability, and abuse prevention',
          ],
        },
      ],
    },
    {
      id: 'ai-processing-and-service-providers',
      heading: '3. AI processing and service providers',
      tocLabel: 'AI processing and service providers',
      blocks: [
        {
          type: 'paragraph',
          text: 'Specenter relies on AI-assisted operations for project discovery, requirements drafting, and task planning. Relevant project inputs may be processed by third-party AI and cloud infrastructure providers strictly to deliver requested workspace functionality.',
        },
        {
          type: 'paragraph',
          text: 'Specific disclosures covering third-party processors, data handling terms, and model training practices will be published in this section prior to general release.',
        },
      ],
    },
    {
      id: 'data-storage-retention-and-deletion',
      heading: '4. Data storage, retention, and deletion',
      tocLabel: 'Data storage, retention, and deletion',
      blocks: [
        {
          type: 'paragraph',
          text: 'Project artifacts and account records are stored to support ongoing workspace access and version history. Specific storage locations, retention durations, and account or project deletion timelines will be documented here once finalized.',
        },
      ],
    },
    {
      id: 'cookies-and-similar-technologies',
      heading: '5. Cookies and similar technologies',
      tocLabel: 'Cookies and similar technologies',
      blocks: [
        {
          type: 'paragraph',
          text: 'Specenter may use essential session technologies to keep you signed in and maintain workspace state. Any optional analytics or preference technologies used in production will be detailed in this section.',
        },
      ],
    },
    {
      id: 'your-privacy-rights',
      heading: '6. Your privacy rights',
      tocLabel: 'Your privacy rights',
      blocks: [
        {
          type: 'paragraph',
          text: 'Depending on your jurisdiction, you may have rights to access, correct, export, or request deletion of your personal information. Instructions for submitting privacy requests will be made available here upon launch.',
        },
      ],
    },
    {
      id: 'changes-to-this-policy',
      heading: '7. Changes to this policy',
      tocLabel: 'Changes to this policy',
      blocks: [
        {
          type: 'paragraph',
          text: 'We may update this Privacy Policy as Specenter evolves. Any updates will be reflected by revising the Last updated indicator at the top of this page.',
        },
      ],
    },
  ],
}
