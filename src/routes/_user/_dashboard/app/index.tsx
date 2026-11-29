import { createFileRoute } from '@tanstack/react-router'
import { ProjectLibraryPage } from '@/features/projects/project-library-page'

export const Route = createFileRoute('/_user/_dashboard/app/')({
  head: () => ({
    meta: [
      { title: 'All projects — Specenter' },
      {
        name: 'description',
        content: 'Manage your Specenter projects, planning previews, and drafts.',
      },
    ],
  }),
  component: AllProjectsRoute,
})

function AllProjectsRoute() {
  return <ProjectLibraryPage mode="all" />
}
