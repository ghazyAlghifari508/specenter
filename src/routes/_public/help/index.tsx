import { createFileRoute } from '@tanstack/react-router'
import { HelpCenterPage } from '@/features/help/help-center-page'

export const Route = createFileRoute('/_public/help/')({
  head: () => ({
    meta: [
      { title: 'Help center — Specenter' },
      {
        name: 'description',
        content: 'Guides and answers for using Specenter.',
      },
    ],
  }),
  component: HelpCenterPage,
})
