import { useInView } from '@/features/landing/lib/use-in-view'
import { PRODUCT_REQUIREMENTS_DOCUMENT } from './document-content'
import { DocumentIllustration } from './document-streaming'
import { useArtifactPlayback } from './sequence'

const LABEL =
  'Illustration: an AI agent streaming the Expense Tracker product requirements document. The contents list fills in as sections such as Expenses, Budgets, and Reports are written.'

export function PrdIllustration() {
  const { paused, reducedMotion, documentVisible } = useArtifactPlayback()
  const { ref, inView } = useInView<HTMLDivElement>({ threshold: 0.1 })
  const active = inView && documentVisible

  return (
    <div ref={ref} data-artifact-paused={!active || paused ? 'true' : undefined}>
      <DocumentIllustration
        document={PRODUCT_REQUIREMENTS_DOCUMENT}
        label={LABEL}
        active={active}
        paused={paused}
        reducedMotion={reducedMotion}
        startDelayMs={700}
      />
    </div>
  )
}
