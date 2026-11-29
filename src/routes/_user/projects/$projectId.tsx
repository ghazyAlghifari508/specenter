import { Outlet, createFileRoute } from '@tanstack/react-router'

export { ProjectWorkspaceHandoffPage } from '@/features/discovery/project-resume-router'

export const Route = createFileRoute('/_user/projects/$projectId')({
  head: () => ({
    meta: [{ title: 'Project discovery — Specenter' }],
  }),
  component: ProjectIdLayoutRoute,
})

function ProjectIdLayoutRoute() {
  return <Outlet />
}
