export function ReviewRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
      <dt className="text-[13px] leading-[19px] text-foreground-secondary">{label}</dt>
      <dd className="text-right text-[13px] leading-[19px] text-foreground">{value}</dd>
    </div>
  )
}
