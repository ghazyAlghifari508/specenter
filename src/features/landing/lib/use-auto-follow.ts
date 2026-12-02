import { useEffect, useRef, type UIEventHandler } from 'react'

/**
 * Keeps a scroll container pinned to its newest content while the reader has not
 * scrolled away. Used by the comparison illustrations, which stream simulated
 * activity into a fixed-height viewport.
 */
export function useAutoFollow<T extends HTMLElement>(dependency: unknown) {
  const ref = useRef<T | null>(null)
  const following = useRef(true)

  useEffect(() => {
    const node = ref.current
    if (node && following.current) {
      node.scrollTop = node.scrollHeight
    }
  }, [dependency])

  const onScroll: UIEventHandler<T> = (event) => {
    const node = event.currentTarget
    following.current = node.scrollHeight - node.scrollTop - node.clientHeight < 24
  }

  return { ref, onScroll }
}
