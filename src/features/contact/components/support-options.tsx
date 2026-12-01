import { Link } from '@tanstack/react-router'
import { ArrowUpRight, BookOpen, CreditCard, MessageSquare } from 'lucide-react'

export interface SupportOptionsProps {
  onSelectBilling: () => void
  onSelectFeedback: () => void
}

/**
 * Left support paths column (`CT03 — Support Options`, `18384`).
 * Routes either to F06 Help Center or selects the corresponding Contact form topic.
 */
export function SupportOptions({ onSelectBilling, onSelectFeedback }: SupportOptionsProps) {
  return (
    <aside aria-labelledby="support-options-heading">
      <div className="border-b border-border pb-4">
        <h2 id="support-options-heading" className="text-[16px] font-medium text-foreground">
          Support options
        </h2>
        <p className="mt-1 text-[14px] text-foreground-secondary">
          Choose a direct path or send us a message.
        </p>
      </div>

      <ul className="divide-y divide-border">
        {/* Option 1: Help center */}
        <li className="py-5">
          <div className="flex items-center gap-2 text-[15px] font-medium text-foreground">
            <BookOpen className="size-4 text-foreground-secondary" aria-hidden="true" />
            <h3>Help center</h3>
          </div>
          <p className="mt-1.5 text-[14px] text-foreground-secondary">
            Find guides on workspaces, plans, and workflows.
          </p>
          <div className="mt-2.5">
            <Link
              to="/help"
              className="inline-flex items-center gap-1.5 text-[14px] font-medium text-accent-text transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] dark:text-accent-text"
            >
              <span>Browse articles</span>
              <ArrowUpRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        </li>

        {/* Option 2: Billing questions */}
        <li className="py-5">
          <div className="flex items-center gap-2 text-[15px] font-medium text-foreground">
            <CreditCard className="size-4 text-foreground-secondary" aria-hidden="true" />
            <h3>Billing questions</h3>
          </div>
          <p className="mt-1.5 text-[14px] text-foreground-secondary">
            Questions about AI usage, plans, or invoices.
          </p>
          <div className="mt-2.5">
            <button
              type="button"
              onClick={onSelectBilling}
              className="inline-flex cursor-pointer items-center gap-1.5 text-[14px] font-medium text-accent-text transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] dark:text-accent-text"
            >
              <span>Select billing support</span>
              <ArrowUpRight className="size-4" aria-hidden="true" />
            </button>
          </div>
        </li>

        {/* Option 3: Product feedback */}
        <li className="py-5">
          <div className="flex items-center gap-2 text-[15px] font-medium text-foreground">
            <MessageSquare className="size-4 text-foreground-secondary" aria-hidden="true" />
            <h3>Product feedback</h3>
          </div>
          <p className="mt-1.5 text-[14px] text-foreground-secondary">
            Share suggestions or report friction in the editor.
          </p>
          <div className="mt-2.5">
            <button
              type="button"
              onClick={onSelectFeedback}
              className="inline-flex cursor-pointer items-center gap-1.5 text-[14px] font-medium text-accent-text transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] dark:text-accent-text"
            >
              <span>Share feedback</span>
              <ArrowUpRight className="size-4" aria-hidden="true" />
            </button>
          </div>
        </li>
      </ul>
    </aside>
  )
}
