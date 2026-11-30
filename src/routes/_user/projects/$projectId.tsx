import { Outlet, createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/_user/projects/$projectId')({
  head: () => ({
    meta: [{ title: 'Project discovery — Specenter' }],
  }),
  component: ProjectIdLayoutRoute,
})

function ProjectIdLayoutRoute() {
  return <Outlet />
}
