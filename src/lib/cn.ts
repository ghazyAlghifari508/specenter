export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ')
}

export function resolveClassName<TState>(
  base: string,
  className?: string | ((state: TState) => string | undefined),
): string | ((state: TState) => string) {
  if (typeof className === 'function') {
    return (state: TState) => cn(base, className(state))
  }
  return cn(base, className)
}
