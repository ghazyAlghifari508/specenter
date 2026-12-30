import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { E2E_PROVIDERS_URL } from './environment'

async function control(path: string, method: string, body?: unknown): Promise<unknown> {
  const response = await fetch(`${E2E_PROVIDERS_URL}/control/ai/${path}`, {
    method,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
  if (!response.ok) throw new Error(`The stand-in provider answered ${response.status}`)
  return response.json()
}

/** Makes the AI provider reject every request that contains all of these texts. */
export async function failAiRequests(...needles: string[]): Promise<{ stop(): Promise<void> }> {
  const id = randomUUID()
  await control(`failures/${id}`, 'PUT', needles)
  return {
    stop: async () => {
      await control(`failures/${id}`, 'DELETE')
    },
  }
}

/** How many AI requests with all of these texts the provider has received. */
export async function countAiRequests(...needles: string[]): Promise<number> {
  return z.object({ count: z.number() }).parse(await control('count', 'POST', needles)).count
}
