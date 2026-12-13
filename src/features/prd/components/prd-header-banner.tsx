import { DocumentBannerArtwork } from '@/components/ui/document-banner-artwork'
import { DocumentHeaderBanner } from './document-header-banner'

export interface PrdHeaderBannerProps {
  projectName: string
  className?: string
}

/**
 * PRD banner: the shared document banner with the PRD subtitle and the same
 * canonical document artwork used by Acceptance Criteria.
 */
export function PrdHeaderBanner({ projectName, className }: PrdHeaderBannerProps) {
  return (
    <DocumentHeaderBanner
      testId="prd-header-banner"
      projectName={projectName}
      subtitle="Product Specification"
      artwork={<DocumentBannerArtwork className="h-full w-full" />}
      className={className}
    />
  )
}
