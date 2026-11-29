import { useEffect, useRef, useState } from 'react'

interface UseInViewOptions {
  threshold?: number
  rootMargin?: string
  triggerOnce?: boolean
  fallbackInView?: boolean
}

/**
 * Observe whether a DOM section is intersecting the viewport, cleaning up on unmount.
 */
export function useInView<T extends Element>({
  threshold = 0.2,
  rootMargin = '0px',
  triggerOnce = false,
  fallbackInView = true,
}: UseInViewOptions = {}) {
  const ref = useRef<T | null>(null)
  const [inView, setInView] = useState<boolean>(() => {
    if (typeof window === 'undefined') {
      return false
    }
    return typeof window.IntersectionObserver !== 'function' ? fallbackInView : false
  })

  useEffect(() => {
    const node = ref.current
    if (
      !node ||
      typeof window === 'undefined' ||
      typeof window.IntersectionObserver !== 'function'
    ) {
      return
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0]
        if (!entry) {
          return
        }
        if (entry.isIntersecting) {
          setInView(true)
          if (triggerOnce) {
            observer.disconnect()
          }
        } else if (!triggerOnce) {
          setInView(false)
        }
      },
      { threshold, rootMargin },
    )

    observer.observe(node)
    return () => observer.disconnect()
  }, [threshold, rootMargin, triggerOnce, fallbackInView])

  return { ref, inView }
}
