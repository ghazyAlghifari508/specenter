export function AuthGridArtwork() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 hidden items-center justify-center md:flex"
    >
      <div className="relative md:h-[544px] md:w-[500px] lg:h-[480px] lg:w-[560px]">
        <div className="h-full w-full border border-border-subtle bg-surface/75 dark:bg-surface/40" />

        {/* Vertical extending hairlines aligned to left & right frame boundaries */}
        <span className="absolute -top-30 bottom-[-120px] left-0 w-px bg-[#CDD1D6] dark:bg-border-subtle" />
        <span className="absolute -top-30 right-0 bottom-[-120px] w-px bg-[#CDD1D6] dark:bg-border-subtle" />

        {/* Horizontal extending hairlines aligned to top & bottom frame boundaries */}
        <span className="absolute top-0 right-[-180px] left-[-180px] h-px bg-[#CDD1D6] dark:bg-border-subtle" />
        <span className="absolute right-[-180px] bottom-0 left-[-180px] h-px bg-[#CDD1D6] dark:bg-border-subtle" />

        {/* Subtle 7x7 intersection markers at each corner */}
        <span className="absolute -top-[3px] -left-[3px] h-[7px] w-[7px] border border-[#B5BAC1] bg-white dark:border-border dark:bg-background" />
        <span className="absolute -top-[3px] -right-[3px] h-[7px] w-[7px] border border-[#B5BAC1] bg-white dark:border-border dark:bg-background" />
        <span className="absolute -bottom-[3px] -left-[3px] h-[7px] w-[7px] border border-[#B5BAC1] bg-white dark:border-border dark:bg-background" />
        <span className="absolute -right-[3px] -bottom-[3px] h-[7px] w-[7px] border border-[#B5BAC1] bg-white dark:border-border dark:bg-background" />
      </div>
    </div>
  )
}
