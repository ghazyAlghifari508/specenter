import { useState } from 'react'
import { PublicContainer } from '@/components/layout/public/public-container'
import { ContactSupportBand } from '@/features/help/components/contact-support-band'
import { FeaturedGuides } from '@/features/help/components/featured-guides'
import { HelpSearch } from '@/features/help/components/help-search'
import { TopicGrid } from '@/features/help/components/topic-grid'
import type { HelpTopicId } from '@/features/help/content/article-catalog'

/**
 * Full public Help Center homepage (`04 · Help Center`).
 * Preserves search text and selected topic filter across theme toggles.
 */
export function HelpCenterPage() {
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedTopicId, setSelectedTopicId] = useState<HelpTopicId | null>(null)

  const handleToggleTopic = (topicId: HelpTopicId) => {
    setSelectedTopicId((prev) => (prev === topicId ? null : topicId))
  }

  return (
    <div>
      {/* HC02 — Help Hero & Search */}
      <section
        aria-labelledby="help-center-heading"
        className="bg-background py-12 md:py-14 lg:py-16"
      >
        <PublicContainer>
          <div className="text-center">
            <h1
              id="help-center-heading"
              className="text-[32px] font-normal leading-[1.15] tracking-[-0.03em] text-foreground md:text-[42px] lg:text-[48px]"
            >
              Help center
            </h1>
            <p className="mt-3 text-[16px] leading-[1.55] text-foreground-secondary md:text-[18px]">
              Guides and answers for using Specenter.
            </p>

            <div className="mt-7">
              <HelpSearch query={searchQuery} onQueryChange={setSearchQuery} />
            </div>
          </div>
        </PublicContainer>
      </section>

      {/* HC03 — Browse by Topic */}
      <section
        aria-labelledby="browse-topics-heading"
        className="border-t border-border-subtle bg-surface-subtle py-12 md:py-16"
      >
        <PublicContainer>
          <h2
            id="browse-topics-heading"
            className="text-[24px] font-normal leading-[1.25] tracking-[-0.02em] text-foreground md:text-[28px]"
          >
            Browse by topic
          </h2>
          <TopicGrid selectedTopicId={selectedTopicId} onSelectTopic={handleToggleTopic} />
        </PublicContainer>
      </section>

      {/* HC04 — Featured Guides / Category-Filtered Articles */}
      <section
        aria-labelledby="help-guides-heading"
        className="border-t border-border-subtle bg-background py-12 md:py-16"
      >
        <PublicContainer>
          <FeaturedGuides
            selectedTopicId={selectedTopicId}
            onClearTopic={() => setSelectedTopicId(null)}
          />
        </PublicContainer>
      </section>

      {/* HC05 — Contact Support */}
      <ContactSupportBand />
    </div>
  )
}
