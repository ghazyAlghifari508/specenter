const queues = new Map<string, Promise<void>>()

/**
 * Serializes project-assistant state writes per project. Generation operations
 * persist conversation events outside the React provider, so both writers share
 * this queue to keep the latest persisted state as the merge base.
 */
export function runAssistantPersistence<T>(projectId: string, task: () => Promise<T>): Promise<T> {
  const previous = queues.get(projectId) ?? Promise.resolve()
  const operation = previous.catch(() => undefined).then(task)
  queues.set(
    projectId,
    operation.then(
      () => undefined,
      () => undefined,
    ),
  )
  return operation
}

export function resetAssistantPersistenceQueues(): void {
  queues.clear()
}
