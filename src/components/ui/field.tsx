import { AlertCircle } from 'lucide-react'
import { createContext, useContext, useId, type ReactNode } from 'react'
import { cn } from '@/lib/cn'

interface FieldContextValue {
  controlId: string
  descriptionId: string | undefined
  errorId: string | undefined
  invalid: boolean
}

const FieldContext = createContext<FieldContextValue | null>(null)

export function useFieldControl(): FieldContextValue | null {
  return useContext(FieldContext)
}

export interface FieldProps {
  label: string
  htmlFor?: string
  description?: string
  error?: string
  required?: boolean
  className?: string
  children: ReactNode
}

export function Field({
  label,
  htmlFor,
  description,
  error,
  required = false,
  className,
  children,
}: FieldProps) {
  const generatedId = useId()
  const controlId = htmlFor ?? generatedId
  const descriptionId = description ? `${controlId}-description` : undefined
  const errorId = error ? `${controlId}-error` : undefined
  const invalid = Boolean(error)

  return (
    <FieldContext.Provider value={{ controlId, descriptionId, errorId, invalid }}>
      <div className={cn('flex flex-col gap-[6px]', className)}>
        <label
          htmlFor={controlId}
          className="text-[13px] font-medium leading-[20px] text-foreground"
        >
          {label}
          {required ? (
            <span className="ml-0.5 text-danger-text" aria-hidden="true">
              *
            </span>
          ) : null}
        </label>
        {children}
        {description && !error ? (
          <p id={descriptionId} className="text-[12px] leading-[18px] text-foreground-muted">
            {description}
          </p>
        ) : null}
        {error ? (
          <p
            id={errorId}
            role="alert"
            className="flex items-center gap-1.5 text-[12px] leading-[18px] text-danger-text"
          >
            <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </p>
        ) : null}
      </div>
    </FieldContext.Provider>
  )
}
