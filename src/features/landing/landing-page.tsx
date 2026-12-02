import { AgentHandoffSection } from '@/features/landing/sections/agent-handoff-section'
import { ArtifactsSection } from '@/features/landing/sections/artifacts-section'
import { ClosingSection } from '@/features/landing/sections/closing-section'
import { FaqSection } from '@/features/landing/sections/faq-section'
import { HeroSection } from '@/features/landing/sections/hero-section'
import { PricingPreviewSection } from '@/features/landing/sections/pricing-preview-section'
import { ProductDemoSection } from '@/features/landing/sections/product-demo-section'
import { ProblemSolutionSection } from '@/features/landing/sections/problem-solution-section'
import { RevisionSection } from '@/features/landing/sections/revision-section'
import { TechnologySection } from '@/features/landing/sections/technology-section'
import { WorkspaceSection } from '@/features/landing/sections/workspace-section'

/**
 * Full 11-section Specenter public landing page (`02 · Landing`).
 * Rendered inside `_public.tsx` (`PublicLayout`) so PublicNavbar and PublicFooter mount once.
 */
export function LandingPage() {
  return (
    <div>
      <HeroSection />
      <ProductDemoSection />
      <ArtifactsSection />
      <ProblemSolutionSection />
      <RevisionSection />
      <AgentHandoffSection />
      <TechnologySection />
      <WorkspaceSection />
      <PricingPreviewSection />
      <FaqSection />
      <ClosingSection />
    </div>
  )
}
