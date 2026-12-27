// @vitest-environment jsdom
/**
 * S05 — Implement with AI handoff contract and Kanban synchronization.
 *
 * The handoff prompt and dialog must reflect the shipped CLI and Agent API —
 * real commands, real project identity, real endpoint, verified distribution
 * state — and must never embed credentials. External CLI progress reaches the
 * Build workspace through a bounded project poll that never overwrites unsaved
 * local Build edits.
 */
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { act, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/toast'
import { ImplementationPromptDialog } from '@/features/project-handoff/components/implementation-prompt-dialog'
import {
  CLI_AGENT_API_VERSION,
  CLI_COMMANDS,
  CLI_DISTRIBUTION,
  CLI_PACKAGE_NAME,
  CLI_SETUP_COMMAND,
  CLI_VERSION,
  getCliSetupView,
  CLI_DOCUMENTATION_PATH,
} from '@/features/project-handoff/domain/cli-capabilities'
import { buildImplementationPrompt } from '@/features/project-handoff/domain/implementation-prompt'
import { findHelpArticleBySlug } from '@/features/help/content/article-catalog'
import {
  BUILD_PROGRESS_SYNC_INTERVAL_MS,
  projectQueryRefetchOptions,
} from '@/features/projects/hooks/use-projects'
import { shouldDeferExternalWorkspaceSync } from '@/features/tasks/domain/workspace-sync'
import { HELP_TEXT } from '../../packages/cli/src/commands'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const PROJECT_ID = 'proj_studentpocket'
const API_URL = 'https://app.specenter.test'

function handoffPrompt(): string {
  return buildImplementationPrompt({
    projectName: 'StudentPocket',
    projectId: PROJECT_ID,
    apiUrl: API_URL,
    artifacts: {
      specRevision: 'prdrev_abc',
      acRevision: 'ac_123',
      designRevision: 'designver_1',
      planRevision: 'plan-1',
      progressRevision: 'progress-1',
    },
  })
}

describe('agent handoff prompt', () => {
  it('contains the mandatory preflight with real CLI commands and project identity', () => {
    const prompt = handoffPrompt()

    // Project identity and actual endpoint.
    expect(prompt).toContain('StudentPocket')
    expect(prompt).toContain(PROJECT_ID)
    expect(prompt).toContain(API_URL)

    // Preflight sequence: runtime, package manager, CLI check, install, doctor,
    // identity, authentication wait, binding, project verification.
    const orderedSteps = [
      'Inspect the local repository',
      '`node --version`',
      'package manager',
      '`specenter --version`',
      'install the verified @specenter/cli package',
      '`specenter doctor --json`',
      '`specenter whoami --json`',
      '`specenter login`',
      `specenter init --project ${PROJECT_ID} --api ${API_URL}`,
      '`specenter project info --json`',
      'Begin dependency-aware implementation',
    ]
    let previousIndex = -1
    for (const step of orderedSteps) {
      const index = prompt.indexOf(step)
      expect(index, step).toBeGreaterThan(previousIndex)
      previousIndex = index
    }
    // Requires waiting for authorization instead of assuming success.
    expect(prompt).toMatch(/wait for successful authorization/i)
    expect(prompt).toMatch(/report the exact blocker/i)
  })

  it('documents artifact retrieval, dependency-aware workflow and recovery from the CLI contract', () => {
    const prompt = handoffPrompt()

    for (const command of CLI_COMMANDS) {
      const coreTokens = command.usage
        .split(' ')
        .filter((token) => !token.startsWith('--') && !token.startsWith('<'))
        .slice(0, 3)
        .join(' ')
      if (
        command.group === 'artifact' ||
        coreTokens === 'specenter tasks list' ||
        coreTokens === 'specenter tasks get' ||
        coreTokens === 'specenter tasks next'
      ) {
        expect(prompt, command.usage).toContain(command.usage)
      }
    }
    expect(prompt).toContain('`specenter tasks start <task-id> --expected-plan-revision')
    expect(prompt).toContain('`specenter tasks review <task-id> --evidence')
    expect(prompt).toContain('`specenter tasks complete <task-id> --evidence')
    expect(prompt).toContain('`specenter tasks block <task-id> --reason')

    // Review policy and evidence distinction.
    expect(prompt).toMatch(/leave the task In review and wait for approval/i)
    expect(prompt).toMatch(/self-review is permitted/i)
    expect(prompt).toContain('agent-reported')

    // Accepted revision snapshot.
    expect(prompt).toContain('Spec: prdrev_abc')
    expect(prompt).toContain('Build plan: plan-1')
    expect(prompt).toContain('Build progress: progress-1')

    // Recovery guidance for stale state, replaced plans and exit codes.
    expect(prompt).toContain('stale_artifact_revision')
    expect(prompt).toContain('concurrent_update_conflict')
    expect(prompt).toContain('If the task plan was replaced')
    expect(prompt).toContain('2: Authentication required')
    expect(prompt).toContain('3: Conflict, stale revision, invalid transition, or unmet dependency')
  })

  it('never embeds credentials and reflects the unpublished distribution state', () => {
    const prompt = handoffPrompt()
    expect(prompt).not.toMatch(/access_token|Bearer\s+[A-Za-z0-9]|credentials\.json|secret/i)
    // Registry install is not advertised while the package is unpublished.
    expect(CLI_DISTRIBUTION.published).toBe(false)
    expect(prompt).not.toContain('npm install -g @specenter/cli')
    expect(prompt).toContain(CLI_SETUP_COMMAND)
    expect(prompt).toContain('not published on npm yet')
    expect(prompt).toContain('`cd packages/cli`')
    expect(prompt).toContain('`npm pack`')
  })
})

describe('CLI capability contract', () => {
  it('matches the shipped CLI package identity and documented command surface', async () => {
    const packageJson = JSON.parse(
      await readFile(resolve(import.meta.dirname, '../../packages/cli/package.json'), 'utf8'),
    ) as { name: string; version: string; bin: Record<string, string> }
    expect(CLI_PACKAGE_NAME).toBe(packageJson.name)
    expect(CLI_VERSION).toBe(packageJson.version)
    expect(packageJson.bin.specenter).toBe('./dist/cli.js')
    expect(CLI_AGENT_API_VERSION).toBe('v1')

    // Every command advertised in the handoff exists in the CLI's own help.
    for (const command of CLI_COMMANDS) {
      const coreTokens = command.usage
        .split(' ')
        .filter((token) => !token.startsWith('--') && !token.startsWith('<'))
        .slice(0, 3)
        .join(' ')
      expect(HELP_TEXT, command.usage).toContain(coreTokens)
    }

    // The documentation link resolves to a real help article.
    expect(findHelpArticleBySlug(CLI_DOCUMENTATION_PATH.replace('/help/', ''))).not.toBeNull()
  })

  it('describes the verified local install without claiming a published package', () => {
    const view = getCliSetupView()
    expect(view.published).toBe(false)
    expect(view.command).toBe('npm install -g ./specenter-cli-0.1.0.tgz')
    expect(view.note).toMatch(/not published on npm/i)
    expect(view.buildSteps).toContain('node scripts/build.mjs')
    expect(view.documentationPath).toBe(CLI_DOCUMENTATION_PATH)
  })
})

describe('Implement with AI dialog', () => {
  let container: HTMLDivElement

  beforeEach(() => {
    container = document.createElement('div')
    document.body.appendChild(container)
  })

  afterEach(() => {
    container.remove()
    document.body.innerHTML = ''
  })

  function Harness({ prompt = handoffPrompt() }: { prompt?: string }) {
    const [open, setOpen] = useState(true)
    const triggerRef = useRef<HTMLButtonElement>(null)
    return (
      <>
        <button ref={triggerRef} type="button">
          Implementation
        </button>
        <ToastProvider>
          <ImplementationPromptDialog
            open={open}
            projectName="StudentPocket"
            prompt={prompt}
            preparationError={null}
            finalFocus={triggerRef}
            onOpenChange={setOpen}
            onRetry={() => {}}
          />
        </ToastProvider>
      </>
    )
  }

  it('shows project identity, CLI setup, instructions, docs link and copies both commands', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })
    const root = createRoot(container)
    act(() => root.render(<Harness />))

    const bodyText = document.body.textContent ?? ''
    expect(bodyText).toContain('Connect your coding agent to this project.')
    expect(bodyText).toContain('StudentPocket')
    expect(bodyText).toContain('CLI setup')
    expect(bodyText).toContain(CLI_SETUP_COMMAND)
    expect(bodyText).toContain('not published on npm')
    expect(bodyText).toContain('Agent instructions')
    expect(
      document.body.querySelector('[aria-label="Implementation prompt"]')?.textContent,
    ).toContain(`Project ID: ${PROJECT_ID}`)

    const docsLink = Array.from(document.body.querySelectorAll('a')).find(
      (link) => link.textContent?.trim() === 'CLI documentation',
    )
    expect(docsLink?.getAttribute('href')).toBe(CLI_DOCUMENTATION_PATH)

    // Copy the CLI setup command without closing the handoff dialog.
    const setupCopy = document.body.querySelector<HTMLButtonElement>(
      'button[aria-label="Copy CLI setup command"]',
    )!
    await act(async () => {
      setupCopy.click()
      await new Promise((resolveWait) => setTimeout(resolveWait, 10))
    })
    expect(writeText).toHaveBeenCalledWith(CLI_SETUP_COMMAND)
    expect(document.body.textContent).toContain('Install command copied.')
    expect(document.body.querySelector('[aria-label="Implementation prompt"]')).not.toBeNull()

    // Copy the complete prompt and close.
    const promptCopy = Array.from(document.body.querySelectorAll('button')).find(
      (button) => button.textContent?.trim() === 'Copy prompt',
    )!
    await act(async () => {
      promptCopy.click()
      await new Promise((resolveWait) => setTimeout(resolveWait, 150))
    })
    expect(writeText).toHaveBeenCalledWith(handoffPrompt())
    expect(document.body.textContent).toContain('Prompt copied.')

    act(() => root.unmount())
  })
})

describe('Build Kanban synchronization', () => {
  it('polls the canonical project within a bounded interval while active and never in background', () => {
    expect(BUILD_PROGRESS_SYNC_INTERVAL_MS).toBeGreaterThan(0)
    expect(BUILD_PROGRESS_SYNC_INTERVAL_MS).toBeLessThanOrEqual(2000)
    expect(projectQueryRefetchOptions({ liveProgress: true })).toEqual({
      refetchInterval: BUILD_PROGRESS_SYNC_INTERVAL_MS,
      refetchIntervalInBackground: false,
    })
    // Workspaces that do not show Build progress do not poll.
    expect(projectQueryRefetchOptions({})).toEqual({})
  })

  it('defers applying a polled server snapshot while local Build edits are unsaved', () => {
    // Unsaved local edits must never be overwritten by an external CLI update.
    expect(
      shouldDeferExternalWorkspaceSync({
        sameProject: true,
        hasLocalWorkspace: true,
        saveStatus: 'dirty',
      }),
    ).toBe(true)
    expect(
      shouldDeferExternalWorkspaceSync({
        sameProject: true,
        hasLocalWorkspace: true,
        saveStatus: 'saving',
      }),
    ).toBe(true)
    // Once saved, the next refresh applies the canonical state.
    expect(
      shouldDeferExternalWorkspaceSync({
        sameProject: true,
        hasLocalWorkspace: true,
        saveStatus: 'saved',
      }),
    ).toBe(false)
    // A different project always re-initializes the store.
    expect(
      shouldDeferExternalWorkspaceSync({
        sameProject: false,
        hasLocalWorkspace: true,
        saveStatus: 'dirty',
      }),
    ).toBe(false)
  })
})
