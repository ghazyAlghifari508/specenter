import { createFileRoute } from '@tanstack/react-router'
import { ChangelogPage } from '@/features/changelog/changelog-page'

export const Route = createFileRoute('/_public/changelog')({
  head: () => ({
    meta: [
      { title: 'Changelog — Specenter' },
      {
        name: 'description',
        content: 'Product updates and improvements for Specenter.',
      },
    ],
  }),
  component: ChangelogRouteComponent,
})

function ChangelogRouteComponent() {
  return <ChangelogPage />
}
