function cx(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(' ');
}
interface MotionAnnotationsProps {
  className?: string;
}
function MotionAnnotations({ className }: MotionAnnotationsProps) {
  return (
    <div className={cx("flex overflow-clip flex-col [row-gap:var(--space-4)] [column-gap:var(--space-4)] [padding-top:var(--space-6)] [padding-right:var(--space-6)] [padding-bottom:var(--space-6)] [padding-left:var(--space-6)] [background-color:var(--color-surface)] [color:var(--color-text)] font-['Geist'] text-base font-normal not-italic leading-normal tracking-[0px]", className ?? "w-[520px] h-fit shrink-0")}>
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center [row-gap:var(--space-2)] [column-gap:var(--space-2)]">
          <div className="size-4 block aspect-[1] [color:var(--color-accent)]" data-wonder-svg-host="true">
            <svg stroke="currentColor" fill="none" strokeWidth="2" viewBox="0 0 24 24" strokeLinecap="round" strokeLinejoin="round" xmlns="http://www.w3.org/2000/svg" width="100%" height="100%"><path d="M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2" fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2px"></path></svg>
          </div>
          <span className="w-fit [color:var(--color-text)] font-['Geist'] text-[15px] font-medium not-italic leading-normal tracking-[0px] text-left [direction:ltr] break-normal [overflow-wrap:normal] block whitespace-normal">Motion annotations</span>
        </div>
        <span className="w-fit [color:var(--color-text-secondary)] font-['Geist'] text-xs font-normal not-italic leading-normal tracking-[0px] text-left [direction:ltr] break-normal [overflow-wrap:normal] block whitespace-normal">Reference for the development stage. Not animated on the canvas.</span>
      </div>
      <div className="flex flex-col">
        <div className="flex items-start gap-3 px-0 py-3 border-t [border-top-color:var(--color-border)] [border-bottom-color:var(--color-border)] [border-left-color:var(--color-border)] [border-right-color:var(--color-border)]">
          <span className="w-[104px] shrink-0 [color:var(--color-text-secondary)] font-['Geist'] text-xs font-normal not-italic leading-normal tracking-[0px] text-left [direction:ltr] break-normal [overflow-wrap:normal] block whitespace-normal">S02 hero</span>
          <div className="flex flex-col gap-1 flex-1">
            <span className="w-fit [color:var(--color-text)] font-['Geist'] text-[13px] font-medium not-italic leading-normal tracking-[0px] text-left [direction:ltr] break-normal [overflow-wrap:normal] block whitespace-normal">Composer focus and submit</span>
            <span className="[color:var(--color-text-secondary)] font-['Geist'] text-xs font-normal not-italic leading-[1.55] tracking-[0px] text-left [direction:ltr] break-normal [overflow-wrap:normal] block whitespace-normal">Border shifts to accent over 150ms. Submit stays grey while empty. Selecting a suggestion types the idea in with no delay. Submit fades the button label to a spinner, 200ms.</span>
          </div>
        </div>
        <div className="flex items-start gap-3 px-0 py-3 border-t [border-top-color:var(--color-border)] [border-bottom-color:var(--color-border)] [border-left-color:var(--color-border)] [border-right-color:var(--color-border)]">
          <span className="w-[104px] shrink-0 [color:var(--color-text-secondary)] font-['Geist'] text-xs font-normal not-italic leading-normal tracking-[0px] text-left [direction:ltr] break-normal [overflow-wrap:normal] block whitespace-normal">S03 video</span>
          <div className="flex flex-col gap-1 flex-1">
            <span className="w-fit [color:var(--color-text)] font-['Geist'] text-[13px] font-medium not-italic leading-normal tracking-[0px] text-left [direction:ltr] break-normal [overflow-wrap:normal] block whitespace-normal">Playhead and node build</span>
            <span className="[color:var(--color-text-secondary)] font-['Geist'] text-xs font-normal not-italic leading-[1.55] tracking-[0px] text-left [direction:ltr] break-normal [overflow-wrap:normal] block whitespace-normal">Playhead advances linearly, timecode counts up. Nodes appear 120ms apart as it passes their chapter marker. Pause holds both.</span>
          </div>
        </div>
        <div className="flex items-start gap-3 px-0 py-3 border-t [border-top-color:var(--color-border)] [border-bottom-color:var(--color-border)] [border-left-color:var(--color-border)] [border-right-color:var(--color-border)]">
          <span className="w-[104px] shrink-0 [color:var(--color-text-secondary)] font-['Geist'] text-xs font-normal not-italic leading-normal tracking-[0px] text-left [direction:ltr] break-normal [overflow-wrap:normal] block whitespace-normal">S04 panels</span>
          <div className="flex flex-col gap-1 flex-1">
            <span className="w-fit [color:var(--color-text)] font-['Geist'] text-[13px] font-medium not-italic leading-normal tracking-[0px] text-left [direction:ltr] break-normal [overflow-wrap:normal] block whitespace-normal">One gesture per panel</span>
            <span className="[color:var(--color-text-secondary)] font-['Geist'] text-xs font-normal not-italic leading-[1.55] tracking-[0px] text-left [direction:ltr] break-normal [overflow-wrap:normal] block whitespace-normal">Feature nodes grow edge first. PRD revision block reveals top to bottom. Criteria fade in Given, When, Then in order. Task edges draw before the prompt fades up. All trigger once on scroll, 400ms stagger.</span>
          </div>
        </div>
        <div className="flex items-start gap-3 px-0 py-3 border-t [border-top-color:var(--color-border)] [border-bottom-color:var(--color-border)] [border-left-color:var(--color-border)] [border-right-color:var(--color-border)]">
          <span className="w-[104px] shrink-0 [color:var(--color-text-secondary)] font-['Geist'] text-xs font-normal not-italic leading-normal tracking-[0px] text-left [direction:ltr] break-normal [overflow-wrap:normal] block whitespace-normal">S05 stages</span>
          <div className="flex flex-col gap-1 flex-1">
            <span className="w-fit [color:var(--color-text)] font-['Geist'] text-[13px] font-medium not-italic leading-normal tracking-[0px] text-left [direction:ltr] break-normal [overflow-wrap:normal] block whitespace-normal">Sequential activation</span>
            <span className="[color:var(--color-text-secondary)] font-['Geist'] text-xs font-normal not-italic leading-[1.55] tracking-[0px] text-left [direction:ltr] break-normal [overflow-wrap:normal] block whitespace-normal">Markers light in order along the connector, 300ms apart. Connector draws left to right. Clicking a stage moves the emphasis and keeps it.</span>
          </div>
        </div>
        <div className="flex items-start gap-3 px-0 py-3 border-t [border-top-color:var(--color-border)] [border-bottom-color:var(--color-border)] [border-left-color:var(--color-border)] [border-right-color:var(--color-border)]">
          <span className="w-[104px] shrink-0 [color:var(--color-text-secondary)] font-['Geist'] text-xs font-normal not-italic leading-normal tracking-[0px] text-left [direction:ltr] break-normal [overflow-wrap:normal] block whitespace-normal">S06 revision</span>
          <div className="flex flex-col gap-1 flex-1">
            <span className="w-fit [color:var(--color-text)] font-['Geist'] text-[13px] font-medium not-italic leading-normal tracking-[0px] text-left [direction:ltr] break-normal [overflow-wrap:normal] block whitespace-normal">Stream, diff, apply</span>
            <span className="[color:var(--color-text-secondary)] font-['Geist'] text-xs font-normal not-italic leading-[1.55] tracking-[0px] text-left [direction:ltr] break-normal [overflow-wrap:normal] block whitespace-normal">Assistant text streams in. Removed line strikes through, added block expands to its height. Apply collapses the diff into plain document text, 250ms. Discard removes both without touching the original.</span>
          </div>
        </div>
        <div className="flex items-start gap-3 px-0 py-3 border-t [border-top-color:var(--color-border)] [border-bottom-color:var(--color-border)] [border-left-color:var(--color-border)] [border-right-color:var(--color-border)]">
          <span className="w-[104px] shrink-0 [color:var(--color-text-secondary)] font-['Geist'] text-xs font-normal not-italic leading-normal tracking-[0px] text-left [direction:ltr] break-normal [overflow-wrap:normal] block whitespace-normal">S07 agents</span>
          <div className="flex flex-col gap-1 flex-1">
            <span className="w-fit [color:var(--color-text)] font-['Geist'] text-[13px] font-medium not-italic leading-normal tracking-[0px] text-left [direction:ltr] break-normal [overflow-wrap:normal] block whitespace-normal">File transfer</span>
            <span className="[color:var(--color-text-secondary)] font-['Geist'] text-xs font-normal not-italic leading-[1.55] tracking-[0px] text-left [direction:ltr] break-normal [overflow-wrap:normal] block whitespace-normal">Each artifact slides along the connector to a slot, then the slot&#39;s border takes the accent for 600ms and releases. Loops only while in view.</span>
          </div>
        </div>
        <div className="flex items-start gap-3 px-0 py-3 border-t [border-top-color:var(--color-border)] [border-bottom-color:var(--color-border)] [border-left-color:var(--color-border)] [border-right-color:var(--color-border)]">
          <span className="w-[104px] shrink-0 [color:var(--color-text-secondary)] font-['Geist'] text-xs font-normal not-italic leading-normal tracking-[0px] text-left [direction:ltr] break-normal [overflow-wrap:normal] block whitespace-normal">S08 tech</span>
          <div className="flex flex-col gap-1 flex-1">
            <span className="w-fit [color:var(--color-text)] font-['Geist'] text-[13px] font-medium not-italic leading-normal tracking-[0px] text-left [direction:ltr] break-normal [overflow-wrap:normal] block whitespace-normal">Category switch</span>
            <span className="[color:var(--color-text-secondary)] font-['Geist'] text-xs font-normal not-italic leading-[1.55] tracking-[0px] text-left [direction:ltr] break-normal [overflow-wrap:normal] block whitespace-normal">Current cards fade out and the new set staggers in at 60ms. The active tab fill slides between segments.</span>
          </div>
        </div>
        <div className="flex items-start gap-3 px-0 py-3 border-t [border-top-color:var(--color-border)] [border-bottom-color:var(--color-border)] [border-left-color:var(--color-border)] [border-right-color:var(--color-border)]">
          <span className="w-[104px] shrink-0 [color:var(--color-text-secondary)] font-['Geist'] text-xs font-normal not-italic leading-normal tracking-[0px] text-left [direction:ltr] break-normal [overflow-wrap:normal] block whitespace-normal">S10 S11</span>
          <div className="flex flex-col gap-1 flex-1">
            <span className="w-fit [color:var(--color-text)] font-['Geist'] text-[13px] font-medium not-italic leading-normal tracking-[0px] text-left [direction:ltr] break-normal [overflow-wrap:normal] block whitespace-normal">Pricing and FAQ</span>
            <span className="[color:var(--color-text-secondary)] font-['Geist'] text-xs font-normal not-italic leading-[1.55] tracking-[0px] text-left [direction:ltr] break-normal [overflow-wrap:normal] block whitespace-normal">Plan selection moves a single accent border, never a scale bounce. Billing toggle crossfades prices. FAQ items open on height, the chevron rotates 90 degrees, only one open at a time on mobile.</span>
          </div>
        </div>
      </div>
      <div className="flex flex-col gap-1 [padding-top:var(--space-3)] pb-0 px-0 border-t [border-top-color:var(--color-border)] [border-bottom-color:var(--color-border)] [border-left-color:var(--color-border)] [border-right-color:var(--color-border)]">
        <div className="flex items-start gap-2">
          <div className="size-[13px] block aspect-[1] shrink-0 mt-0.5 mb-0 mx-0 [color:var(--color-text-muted)]" data-wonder-svg-host="true">
            <svg stroke="currentColor" fill="none" strokeWidth="2" viewBox="0 0 24 24" strokeLinecap="round" strokeLinejoin="round" xmlns="http://www.w3.org/2000/svg" width="100%" height="100%"><path d="M2 6c.6.5 1.2 1 2.5 1C7 7 7 5 9.5 5c2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1" fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2px"></path><path d="M2 12c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1" fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2px"></path><path d="M2 18c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1" fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2px"></path></svg>
          </div>
          <span className="w-fit [color:var(--color-text-secondary)] font-['Geist'] text-xs font-normal not-italic leading-[1.55] tracking-[0px] text-left [direction:ltr] break-normal [overflow-wrap:normal] block whitespace-normal">Every transform and opacity transition only. No layout animation.</span>
        </div>
        <div className="flex items-start gap-2">
          <div className="size-[13px] block aspect-[1] shrink-0 mt-0.5 mb-0 mx-0 [color:var(--color-text-muted)]" data-wonder-svg-host="true">
            <svg stroke="currentColor" fill="none" strokeWidth="2" viewBox="0 0 24 24" strokeLinecap="round" strokeLinejoin="round" xmlns="http://www.w3.org/2000/svg" width="100%" height="100%"><path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2px"></path><circle cx="12" cy="12" r="3" fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2px"></circle></svg>
          </div>
          <span className="w-fit [color:var(--color-text-secondary)] font-['Geist'] text-xs font-normal not-italic leading-[1.55] tracking-[0px] text-left [direction:ltr] break-normal [overflow-wrap:normal] block whitespace-normal">All of it disabled under prefers-reduced-motion. Nothing animates off-screen.</span>
        </div>
      </div>
    </div>
  );
}
/**
 * Made with Wonder
 * https://app.wonder.so/0023-ghazynabilalghifari/files/01a21ea8-93ea-7d6a-b9ce-5f3c269223f5/branches/main/pages/f3645d81-53ba-5005-b7f0-2044628d4292?nodeId=d0a4006e-e987-5e6a-88e6-dfe48c4e201b
 * Nov 28, 2026
 */
export default function () {
  return (
    <>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
      <link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500&display=swap" rel="stylesheet" crossOrigin="anonymous" />
      <style>{"* { box-sizing: border-box; }"}</style>
      <style>{":root { --color-bg: #f1f0ee; --color-surface: #ffffff; --color-surface-canvas: #ecebe9; --color-surface-secondary: #e4e2df; --color-surface-hover: #16161614; --color-surface-inset: #f7f6f5; --color-ink: #101010; --color-text: #161616; --color-text-secondary: #5c5c5c; --color-text-muted: #8a8a8a; --color-text-inverse: #ffffff; --color-text-inverse-secondary: #b9b9b9; --color-border: #1616161a; --color-border-strong: #d8d6d3; --color-border-inverse: #ffffff33; --color-accent: #00b8ed; --color-accent-hover: #00a3d3; --color-accent-subtle: #dff5fd; --color-accent-text: #0a6b88; --color-accent-ink: #062b36; --color-accent-glow: #00b8ed2e; --color-success: #16b364; --color-success-subtle: #d0f0e0; --color-warning: #eaaa08; --color-warning-subtle: #fbeece; --color-danger: #ff4848; --color-danger-subtle: #ffdada; --color-diff-add: #ddf5e7; --color-diff-remove: #fbe3e3; --color-dark-surface: #1d1d1d; --color-dark-surface-2: #292929; --color-dark-surface-3: #343434; --font-sans: \"Geist\"; --font-mono: \"Geist Mono\"; --text-display: 56px; --text-heading-1: 44px; --text-heading-2: 32px; --text-heading-3: 28px; --text-subheading: 20px; --text-body-lg: 18px; --text-body: 16px; --text-ui: 14px; --text-caption: 12px; --radius-xs: 4px; --radius-sm: 6px; --radius-md: 8px; --radius-lg: 12px; --radius-xl: 16px; --space-2: 8px; --space-3: 12px; --space-4: 16px; --space-5: 20px; --space-6: 24px; --space-8: 32px; --space-10: 40px; --space-12: 48px; --space-16: 64px; --space-20: 80px; --space-section: 128px; --container-max: 1280px; --container-narrow: 760px; --container-wide: 1152px; }"}</style>
      <MotionAnnotations className="w-[520px] h-fit" />
    </>
  );
}