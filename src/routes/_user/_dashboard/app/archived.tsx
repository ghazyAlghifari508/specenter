import { createFileRoute } from '@tanstack/react-router'
import { ProjectLibraryPage } from '@/features/projects/project-library-page'

export const Route = createFileRoute('/_user/_dashboard/app/archived')({
  head: () => ({
    meta: [
      { title: 'Archived projects — Specenter' },
      {
        name: 'description',
        content: 'View, restore, or permanently delete archived Specenter projects.',
      },
    ],
  }),
  component: ArchivedProjectsRoute,
})

function ArchivedProjectsRoute() {
  return <ProjectLibraryPage mode="archived" />
}
