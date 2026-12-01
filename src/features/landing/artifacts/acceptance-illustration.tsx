import { useInView } from '@/features/landing/lib/use-in-view'
import { ACCEPTANCE_CRITERIA_DOCUMENT } from './document-content'
import { DocumentIllustration } from './document-streaming'
import { useArtifactPlayback } from './sequence'

const LABEL =
  'Illustration: an AI agent streaming the Expense Tracker acceptance criteria document. Criteria AC-1.1 through AC-3.3 and the definition of done are written progressively.'

export function AcceptanceIllustration() {
  const { paused, reducedMotion, documentVisible } = useArtifactPlayback()
  const { ref, inView } = useInView<HTMLDivElement>({ threshold: 0.1 })
  const active = inView && documentVisible

  return (
    <div ref={ref} data-artifact-paused={!active || paused ? 'true' : undefined}>
      <DocumentIllustration
        document={ACCEPTANCE_CRITERIA_DOCUMENT}
        label={LABEL}
        active={active}
        paused={paused}
        reducedMotion={reducedMotion}
        startDelayMs={1500}
      />
    </div>
  )
}
