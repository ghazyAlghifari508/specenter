import { createFileRoute, redirect } from '@tanstack/react-router'

export const Route = createFileRoute('/_user/projects/$projectId/implement')({
  head: () => ({
    meta: [{ title: 'Implement with AI — Specenter' }],
  }),
  beforeLoad: ({ params }) => {
    throw redirect({
      to: '/projects/$projectId/tasks',
      params: { projectId: params.projectId },
    })
  },
  component: ProjectImplementRoute,
})

function ProjectImplementRoute() {
  return null
}
