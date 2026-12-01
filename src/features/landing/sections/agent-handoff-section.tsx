import { FileText, Folder } from 'lucide-react'
import { PublicContainer } from '@/components/layout/public/public-container'
import { BrandMark } from '@/components/shared/brand-mark'
import { CODING_AGENTS } from '@/features/landing/data/landing-content'

const EXPORTED_FILES = [
  { label: 'prd.md', kind: 'file' as const },
  { label: 'acceptance-criteria.md', kind: 'file' as const },
  { label: 'tasks/', kind: 'folder' as const },
]

/**
 * Coding-agent handoff: the exported planning files flow into the agent a
 * reader already uses. All logos are genuine brand marks stored locally.
 */
export function AgentHandoffSection() {
  return (
    <section
      aria-labelledby="agent-handoff-heading"
      className="border-t border-border-subtle bg-surface-subtle py-16 md:py-20 lg:py-24"
    >
      <PublicContainer>
        <div className="max-w-[680px]">
          <h2
            id="agent-handoff-heading"
            className="text-[28px] font-normal leading-[1.2] tracking-[-0.02em] text-foreground md:text-[34px] lg:text-[38px]"
          >
            Hand the plan to the agent you already use
          </h2>
          <p className="mt-3 text-[16px] leading-[1.6] text-foreground-secondary md:text-[17px]">
            Export plain Markdown files, drop them in your repository, and point your coding agent
            at them. No plugin and no account linking.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 items-center gap-8 lg:mt-12 lg:grid-cols-[minmax(0,340px)_auto_minmax(0,1fr)] lg:gap-10">
          {/* Exported artifacts */}
          <div className="rounded-[12px] border border-border bg-surface p-5">
            <div className="flex items-center gap-2.5">
              <BrandMark size={24} />
              <p className="text-[13px] font-medium text-foreground">Planning files</p>
            </div>

            <ul className="mt-4 space-y-1.5">
              {EXPORTED_FILES.map((file) => (
                <li
                  key={file.label}
                  className="reveal-on-view flex items-center gap-2.5 rounded-[6px] px-2.5 py-2 font-mono text-[12px] text-foreground"
                >
                  {file.kind === 'folder' ? (
                    <Folder className="size-3.5 text-foreground-muted" aria-hidden="true" />
                  ) : (
                    <FileText className="size-3.5 text-foreground-muted" aria-hidden="true" />
                  )}
                  <span>{file.label}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Connector */}
          <div
            aria-hidden="true"
            className="flex items-center justify-center gap-1 text-foreground-muted"
          >
            <span className="h-px w-10 bg-border-strong lg:w-14" />
            <svg viewBox="0 0 16 16" className="size-4 rotate-90 lg:rotate-0" fill="none">
              <path
                d="M2 8h11M9 4l4 4-4 4"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>

          {/* Agents */}
          <div>
            <p className="text-[13px] font-medium text-foreground-secondary">
              Read by the coding agent you already work in
            </p>
            <ul className="mt-4 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
              {CODING_AGENTS.map((agent) => (
                <li key={agent.id} className="reveal-on-view flex items-center gap-2.5">
                  <span className="inline-flex size-6 shrink-0 items-center justify-center text-foreground">
                    <img
                      src={agent.logoSrc}
                      alt=""
                      aria-hidden="true"
                      loading="lazy"
                      decoding="async"
                      className="size-[22px] object-contain"
                    />
                  </span>
                  <span className="text-[13px] leading-[1.35] text-foreground">{agent.name}</span>
                </li>
              ))}
            </ul>
            <p className="mt-5 text-[12px] leading-[1.5] text-foreground-muted">
              Product names and logos belong to their respective owners. Specenter is not affiliated
              with these tools.
            </p>
          </div>
        </div>
      </PublicContainer>
    </section>
  )
}
