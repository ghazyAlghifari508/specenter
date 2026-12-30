import { useNavigate } from '@tanstack/react-router'
import { useCallback, useEffect, useRef } from 'react'
import { useToast } from '@/components/ui/toast'
import { useProjectAssistant } from '@/features/project-assistant/project-assistant-provider'
import { GENERATION_ARTIFACTS, GENERATION_TARGETS } from '../domain/generation-failure'
import type { GenerationTarget } from '../generation-manager'
import { useGenerationWorkflow } from '../generation-workflow'

const START_NOTICE_ID = 'generation-not-started'

/**
 * Reports a generation that could not start. It never became an operation, so
 * no assistant response exists that could explain it.
 */
export function useGenerationStartNotice(retry?: (target: GenerationTarget) => void) {
  const { add, close } = useToast()
  // The notice outlives the render that reported it; its action must not.
  const retryRef = useRef(retry)
  useEffect(() => {
    retryRef.current = retry
  })
  useEffect(() => () => close(START_NOTICE_ID), [close])

  const report = useCallback(
    (target: GenerationTarget, message: string) => {
      add({
        id: START_NOTICE_ID,
        type: 'error',
        priority: 'high',
        timeout: 0,
        title: `Couldn't start generating the ${GENERATION_ARTIFACTS[target].name}`,
        description: message,
        ...(retryRef.current
          ? {
              actionProps: {
                children: 'Retry',
                onClick: () => {
                  close(START_NOTICE_ID)
                  retryRef.current?.(target)
                },
              },
            }
          : {}),
      })
    },
    [add, close],
  )
  const clear = useCallback(() => close(START_NOTICE_ID), [close])
  return { report, clear }
}

const failureNoticeId = (target: GenerationTarget) => `generation-failed-${target}`

/**
 * The assistant response explains a failed generation and recovers it. Only a
 * failure that happens while no assistant is on screen is announced here, and
 * the notice leads to that response instead of repeating its controls.
 */
export function GenerationFailureNotices({ projectId }: { projectId: string }) {
  const { add, close } = useToast()
  const navigate = useNavigate()
  const { assistantVisible, setAssistantOpen, setTarget } = useProjectAssistant()
  const { operations } = useGenerationWorkflow(projectId)
  // Targets that ran in this session and whose outcome nobody has seen yet.
  const unseenRef = useRef(new Set<GenerationTarget>())

  useEffect(() => {
    for (const target of GENERATION_TARGETS) {
      const status = operations[target]?.status
      const failed = status === 'failed'
      if (status === 'preparing' || status === 'generating' || status === 'saving') {
        unseenRef.current.add(target)
      }
      if (!failed || assistantVisible) close(failureNoticeId(target))
      if (!failed) continue
      const unseen = unseenRef.current.delete(target)
      if (!unseen || assistantVisible) continue
      const { name, route } = GENERATION_ARTIFACTS[target]
      add({
        id: failureNoticeId(target),
        type: 'error',
        priority: 'high',
        timeout: 0,
        title: `Couldn't finish the ${name}`,
        actionProps: {
          children: 'View details',
          onClick: () => {
            close(failureNoticeId(target))
            setTarget(target)
            setAssistantOpen(true)
            void navigate({ to: route, params: { projectId } })
          },
        },
      })
    }
  }, [add, assistantVisible, close, navigate, operations, projectId, setAssistantOpen, setTarget])

  useEffect(
    () => () => {
      for (const target of GENERATION_TARGETS) close(failureNoticeId(target))
    },
    [close],
  )

  return null
}
