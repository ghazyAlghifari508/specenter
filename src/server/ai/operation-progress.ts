import '@tanstack/react-start/server-only'
import { boundAcProvisional } from '@/features/ac/domain/generation/provisional-criteria'
import {
  boundDesignProvisional,
  settleDesignFrames,
} from '@/features/design/domain/generation/provisional-design'
import { boundProvisionalScope } from '@/features/feature-canvas/domain/generation/provisional-scope'
import {
  boundBuildProvisional,
  settleBuildUnits,
} from '@/features/tasks/domain/generation/provisional-plan'
import { boundProvisionalSpec } from '@/features/prd/domain/generation/provisional-document'
import { OperationProgressSchema, type AiOperationType, type OperationProgress } from '@/schemas/ai'

/**
 * Validated partial draft that stays readable after a failed or cancelled
 * generation, so users can recover it after an interruption or a reload. Only
 * the progress namespace owned by the operation type is returned; every other
 * operation type clears its progress on terminal states.
 *
 * A retained draft is never a result and never becomes a canonical artifact.
 */
export function recoverableOperationProgress(
  operationType: AiOperationType,
  progress: unknown,
): OperationProgress | null {
  if (!progress) return null
  const parsed = OperationProgressSchema.safeParse(progress)
  if (!parsed.success) return null
  switch (operationType) {
    case 'tech-stack.generate-features': {
      const features = parsed.data.features ? boundProvisionalScope(parsed.data.features) : null
      return features ? { features } : null
    }
    case 'spec.generate-document': {
      const prd = parsed.data.prd ? boundProvisionalSpec(parsed.data.prd) : null
      return prd && prd.sections.length > 0 ? { prd } : null
    }
    case 'ac.generate-criteria': {
      const ac = parsed.data.ac ? boundAcProvisional(parsed.data.ac) : null
      return ac ? { ac } : null
    }
    case 'design.generate-screens': {
      const design = parsed.data.design ? boundDesignProvisional(parsed.data.design) : null
      return design ? { design: settleDesignFrames(design) } : null
    }
    case 'build.generate-plan': {
      const build = parsed.data.build ? boundBuildProvisional(parsed.data.build) : null
      return build ? { build: settleBuildUnits(build) } : null
    }
    default:
      return null
  }
}
