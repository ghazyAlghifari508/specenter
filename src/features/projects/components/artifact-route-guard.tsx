import { Navigate } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { useProjectQuery } from '@/features/projects/hooks/use-projects'
import { useMockSessionStore } from '@/stores/mock-session'
import {
  artifactDestinationRoute,
  resolveArtifactDestination,
  type ProjectArtifactId,
} from '../domain/artifact-availability'

export interface ArtifactRouteGuardProps {
  projectId: string
  artifact: ProjectArtifactId
  children: ReactNode
}

/**
 * Enforces the committed-artifact rules for a workspace route.
 *
 * A workspace is rendered only when its artifact is committed; otherwise the user
 * is replaced onto the closest available predecessor (or the initial planning
 * destination), so an unavailable workspace never mounts and never explains
 * itself with a warning. The project-loading state is not an availability signal:
 * the workspace shell owns that presentation, and genuine not-found or
 * initialization errors keep their existing page states.
 */
export function ArtifactRouteGuard({ projectId, artifact, children }: ArtifactRouteGuardProps) {
  const user = useMockSessionStore((state) => state.user)
  const ownerId = user?.id ?? 'user_demo'
  const projectQuery = useProjectQuery(ownerId, projectId)
  const project = projectQuery.data ?? null

  if (!project) {
    if (projectQuery.isLoading) {
      return null
    }
    return <>{children}</>
  }

  const destination = resolveArtifactDestination(project, artifact)
  if (destination !== artifact) {
    return <Navigate to={artifactDestinationRoute(destination)} params={{ projectId }} replace />
  }

  return <>{children}</>
}
