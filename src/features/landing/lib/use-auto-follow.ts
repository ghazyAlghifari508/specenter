import { useEffect, useRef, type UIEventHandler } from 'react'

/**
 * Keeps a scroll container pinned to its newest content while the reader has not
 * scrolled away. Used by the comparison illustrations, which stream simulated
 * activity into a fixed-height viewport.
 *
 * `restartToken` marks a new loop cycle: the container re-arms following and
 * returns to its start, so the restarted story is read from the top instead of
 * keeping the previous cycle's scroll offset.
 */
export function useAutoFollow<T extends HTMLElement>(dependency: unknown, restartToken?: unknown) {
  const ref = useRef<T | null>(null)
  const following = useRef(true)

  useEffect(() => {
    const node = ref.current
    if (node && following.current) {
      node.scrollTop = node.scrollHeight
    }
  }, [dependency])

  useEffect(() => {
    following.current = true
    const node = ref.current
    if (node) {
      node.scrollTop = 0
    }
  }, [restartToken])

  const onScroll: UIEventHandler<T> = (event) => {
    const node = event.currentTarget
    following.current = node.scrollHeight - node.scrollTop - node.clientHeight < 24
  }

  return { ref, onScroll }
}
