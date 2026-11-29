import { createFileRoute } from '@tanstack/react-router'
import { LegalDocumentLayout } from '@/features/legal/components/legal-document-layout'
import { TERMS_DOCUMENT } from '@/features/legal/content/terms'

export const Route = createFileRoute('/_public/terms')({
  head: () => ({
    meta: [
      { title: TERMS_DOCUMENT.metaTitle },
      { name: 'description', content: TERMS_DOCUMENT.metaDescription },
    ],
  }),
  component: TermsRouteComponent,
})

function TermsRouteComponent() {
  return <LegalDocumentLayout document={TERMS_DOCUMENT} />
}
