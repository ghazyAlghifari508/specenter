import { DocumentHeaderBanner } from './document-header-banner'
import { PrdPlanningIllustration } from './prd-planning-illustration'

export interface PrdHeaderBannerProps {
  projectName: string
  className?: string
}

/**
 * PRD banner: the shared document banner with the PRD subtitle and the approved
 * planning artwork.
 */
export function PrdHeaderBanner({ projectName, className }: PrdHeaderBannerProps) {
  return (
    <DocumentHeaderBanner
      testId="prd-header-banner"
      projectName={projectName}
      subtitle="Product Requirements Document"
      artwork={<PrdPlanningIllustration className="h-full w-full" />}
      className={className}
    />
  )
}
