import type { ProjectRecord, ProjectTaskGraphPreview } from '@/schemas/project'
import { ARTIFACT_DISPLAY_LABELS } from '@/lib/artifact-display'

function MiniatureTaskGraph({ graph }: { graph: ProjectTaskGraphPreview }) {
  return (
    <div
      aria-hidden="true"
      className="relative flex h-[76px] flex-col items-center justify-between overflow-hidden rounded-[6px] border border-border-subtle bg-surface px-1.5 py-1.5 select-none dark:bg-[#1C1C1C]"
    >
      <svg
        viewBox="0 0 116 64"
        fill="none"
        className="pointer-events-none absolute inset-0 h-full w-full text-foreground-muted/35"
      >
        <path
          d="M58 18 V24 M58 24 H30 V29 M58 24 H86 V29 M30 41 V45 H58 V49 M86 41 V45 H58"
          stroke="currentColor"
          strokeWidth="1.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      <div className="relative z-10 flex h-[15px] min-w-[56px] items-center justify-center rounded-[3px] border border-accent bg-[#E2F3F8] px-1.5 text-[8.5px] font-medium leading-none text-foreground dark:bg-[#0D2C36] dark:text-[#67D8F7]">
        <span className="truncate">{graph.rootLabel}</span>
      </div>

      <div className="relative z-10 flex w-full items-center justify-center gap-2.5">
        <div className="flex h-[14px] w-[48px] items-center justify-center rounded-[3px] border border-border bg-[#FAF9F7] px-1 text-[8px] leading-none text-foreground-secondary dark:bg-[#242424]">
          <span className="truncate">{graph.leftLabel}</span>
        </div>
        <div className="flex h-[14px] w-[48px] items-center justify-center rounded-[3px] border border-border bg-[#FAF9F7] px-1 text-[8px] leading-none text-foreground-secondary dark:bg-[#242424]">
          <span className="truncate">{graph.rightLabel}</span>
        </div>
      </div>

      <div className="relative z-10 flex h-[15px] min-w-[56px] items-center justify-center rounded-[3px] border border-border-input bg-surface px-1.5 text-[8.5px] font-medium leading-none text-foreground dark:bg-[#1C1C1C]">
        <span className="truncate">{graph.outcomeLabel}</span>
      </div>
    </div>
  )
}

export function ProjectCardPreview({ project }: { project: ProjectRecord }) {
  const { mainPreview, acceptancePreview, taskGraphPreview } = project
  const featureItems = mainPreview.featureItems ?? []
  const documentLabel =
    mainPreview.kind === 'prd' ? ARTIFACT_DISPLAY_LABELS.prd.label : mainPreview.documentLabel

  return (
    <div
      aria-hidden="true"
      className="flex flex-col gap-2 rounded-[8px] bg-[#FAF9F7] p-2.5 select-none dark:bg-[#181818]"
    >
      <div className="flex h-[156px] flex-col overflow-hidden rounded-[8px] border border-border-subtle bg-surface px-3.5 py-2.5 dark:bg-[#1C1C1C]">
        {mainPreview.kind === 'brief' ? (
          <>
            <p className="truncate text-[13px] font-medium leading-[17px] text-foreground">
              {project.name}
            </p>
            <p className="mt-0.5 text-[11px] leading-[14px] text-foreground-muted">
              {documentLabel}
            </p>
            <div className="my-2 h-px bg-border-subtle" />
            <p className="line-clamp-2 text-[11px] leading-[15px] text-foreground-secondary">
              {project.description}
            </p>
            {mainPreview.guidanceText ? (
              <div className="mt-auto rounded-[5px] bg-surface-subtle px-2 py-1.5 text-[10.5px] leading-[13.5px] text-foreground-muted dark:bg-[#242424]">
                {mainPreview.guidanceText}
              </div>
            ) : null}
          </>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-[13px] font-medium leading-[17px] text-foreground">
                {project.name}
              </p>
              <span className="shrink-0 font-mono text-[10px] font-medium tracking-[0.04em] text-accent">
                {documentLabel}
              </span>
            </div>
            <div className="my-1.5 h-px bg-border-subtle" />
            {mainPreview.overviewHeading ? (
              <p className="text-[10.5px] font-medium leading-[14px] text-foreground">
                {mainPreview.overviewHeading}
              </p>
            ) : null}
            <p className="mt-0.5 line-clamp-2 text-[10.5px] leading-[14px] text-foreground-secondary">
              {project.description}
            </p>
            {mainPreview.secondaryHeading ? (
              <p className="mt-1.5 text-[10.5px] font-medium leading-[14px] text-foreground">
                {mainPreview.secondaryHeading}
              </p>
            ) : null}
            {featureItems.length > 0 ? (
              <div className="mt-0.5 grid grid-cols-2 gap-x-2 gap-y-0.5 text-[10px] leading-[13.5px] text-foreground-secondary">
                {featureItems.slice(0, 4).map((item) => (
                  <span key={item} className="truncate">
                    {item}
                  </span>
                ))}
              </div>
            ) : null}
          </>
        )}
      </div>

      <div className="grid grid-cols-[1.13fr_1fr] gap-2">
        {acceptancePreview ? (
          <div className="flex h-[76px] flex-col justify-between overflow-hidden rounded-[6px] border border-border-subtle bg-surface px-2.5 py-2 dark:bg-[#1C1C1C]">
            <div>
              <p className="font-mono text-[10px] font-medium leading-[12px] text-accent">
                {acceptancePreview.code}
              </p>
              <p className="mt-0.5 truncate text-[10.5px] font-medium leading-[13px] text-foreground">
                {acceptancePreview.title}
              </p>
            </div>
            <div className="space-y-0.5 font-mono text-[9px] leading-[11px] text-foreground-secondary">
              <p className="truncate">GIVEN {acceptancePreview.givenText}</p>
              <p className="truncate">WHEN {acceptancePreview.whenText}</p>
              <p className="truncate">THEN {acceptancePreview.thenText}</p>
            </div>
          </div>
        ) : (
          <div className="flex h-[76px] items-center justify-center rounded-[6px] border border-border-subtle bg-[#F3F2F0] px-2 text-center text-[10.5px] leading-[13.5px] text-foreground-muted dark:bg-[#202020]">
            Acceptance criteria not generated
          </div>
        )}

        {taskGraphPreview ? (
          <MiniatureTaskGraph graph={taskGraphPreview} />
        ) : (
          <div className="flex h-[76px] items-center justify-center rounded-[6px] border border-border-subtle bg-[#F3F2F0] px-2 text-center text-[10.5px] leading-[13.5px] text-foreground-muted dark:bg-[#202020]">
            Tasks not generated
          </div>
        )}
      </div>
    </div>
  )
}
