import type { ProjectWireframeState } from '@/features/wireframe/domain/wireframe-schema'
import { generateWireframeStructureFn } from '@/services/ai-functions'

export class WireframeGenerationError extends Error {
  readonly code: 'failed' | 'offline' | 'stale' | 'cancelled'

  constructor(code: WireframeGenerationError['code'], message: string) {
    super(message)
    this.name = 'WireframeGenerationError'
    this.code = code
  }
}

export interface GenerateWireframeStructureRequest {
  projectId: string
  signal?: AbortSignal
}

export interface WireframeGenerationService {
  generateWireframe: (request: GenerateWireframeStructureRequest) => Promise<ProjectWireframeState>
}

function mapFailure(reason: string): WireframeGenerationError {
  if (reason === 'cancelled') {
    return new WireframeGenerationError('cancelled', 'Wireframe generation was cancelled.')
  }
  if (reason === 'stale' || reason === 'conflict' || reason === 'invalid') {
    return new WireframeGenerationError(
      'stale',
      'The project scope changed before wireframes could be generated.',
    )
  }
  if (reason === 'network' || reason === 'unavailable' || reason === 'timeout') {
    return new WireframeGenerationError('offline', 'The wireframe generator is unavailable.')
  }
  return new WireframeGenerationError('failed', 'Wireframes could not be generated.')
}

export const serverWireframeGenerationService: WireframeGenerationService = {
  async generateWireframe(request) {
    request.signal?.throwIfAborted()
    const response = await generateWireframeStructureFn({
      data: { projectId: request.projectId },
      signal: request.signal,
    })
    if (!response.ok) throw mapFailure(response.reason)
    return response.result
  },
}
