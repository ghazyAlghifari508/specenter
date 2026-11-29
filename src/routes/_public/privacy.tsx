import { createFileRoute } from '@tanstack/react-router'
import { LegalDocumentLayout } from '@/features/legal/components/legal-document-layout'
import { PRIVACY_DOCUMENT } from '@/features/legal/content/privacy'

export const Route = createFileRoute('/_public/privacy')({
  head: () => ({
    meta: [
      { title: PRIVACY_DOCUMENT.metaTitle },
      { name: 'description', content: PRIVACY_DOCUMENT.metaDescription },
    ],
  }),
  component: PrivacyRouteComponent,
})

function PrivacyRouteComponent() {
  return <LegalDocumentLayout document={PRIVACY_DOCUMENT} />
}
