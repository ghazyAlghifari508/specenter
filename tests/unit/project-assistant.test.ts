import { describe, expect, it } from 'vitest'
import {
  appendProjectAssistantMessage,
  consumeArtifactCommand,
  createLockedAssistantRequest,
  createProjectAssistantConversation,
  findArtifactCommand,
  findProjectAssistantProposal,
  migrateProjectAssistantConversations,
} from '@/features/project-assistant/domain/project-assistant'
import {
  deriveConversationTitle,
  formatConversationLastActivity,
  isGenericConversationTitle,
  normalizeLegacyConversationTitles,
  sortConversationsByActivity,
} from '@/features/project-assistant/domain/conversation-title'
import type { ProjectAssistantMessage, ProjectAssistantState } from '@/schemas/project-assistant'

describe('migrateProjectAssistantConversations', () => {
  it('keeps historical artifact conversations separate and records each message target', () => {
    const state = migrateProjectAssistantConversations(
      'project-1',
      {
        prd: [
          {
            id: 'prd-session-1',
            title: 'PRD discussion',
            createdAt: '2026-12-01T00:00:00.000Z',
            updatedAt: '2026-12-01T00:01:00.000Z',
            messages: [
              {
                id: 'prd-user-1',
                role: 'user',
                content: 'Clarify the account requirements.',
                createdAt: '2026-12-01T00:00:00.000Z',
              },
            ],
          },
        ],
        ac: [
          {
            id: 'ac-session-1',
            title: 'Criteria discussion',
            createdAt: '2026-12-02T00:00:00.000Z',
            updatedAt: '2026-12-02T00:01:00.000Z',
            messages: [
              {
                id: 'ac-user-1',
                role: 'user',
                content: 'Add a failure scenario.',
                createdAt: '2026-12-02T00:00:00.000Z',
                proposalId: 'ac-proposal-1',
              },
            ],
          },
        ],
        tasks: [],
      },
      'ac',
    )

    expect(state.activeConversationId).toBe('ac-session-1')
    expect(state.conversations.map((conversation) => conversation.id)).toEqual([
      'prd-session-1',
      'ac-session-1',
    ])
    expect(state.conversations[0]?.messages[0]).toMatchObject({
      content: 'Clarify the account requirements.',
      target: 'prd',
    })
    expect(state.conversations[1]?.messages[0]).toMatchObject({
      content: 'Add a failure scenario.',
      target: 'ac',
      proposalId: 'ac-proposal-1',
    })
  })

  it('creates one project conversation when no artifact history exists', () => {
    const state = migrateProjectAssistantConversations(
      'project-2',
      { prd: [], ac: [], tasks: [] },
      'tasks',
    )

    expect(state.conversations).toHaveLength(1)
    expect(state.conversations[0]).toMatchObject({
      id: state.activeConversationId,
      projectId: 'project-2',
      originTarget: 'tasks',
      messages: [],
    })
  })
})

describe('artifact commands', () => {
  it('opens a filtered command for a valid @ position and ignores an email address', () => {
    expect(findArtifactCommand('@a', 2)).toEqual({ start: 0, end: 2, query: 'a' })
    expect(findArtifactCommand('team@acme.test', 8)).toBeNull()
    expect(findArtifactCommand('Note @', 6)).toEqual({ start: 5, end: 6, query: '' })
  })

  it('removes the consumed target query while keeping the surrounding message text', () => {
    expect(
      consumeArtifactCommand('Add @ac validation rules', {
        start: 4,
        end: 7,
        query: 'ac',
      }),
    ).toBe('Add validation rules')
    expect(
      consumeArtifactCommand('@PRD\nClarify requirements', {
        start: 0,
        end: 4,
        query: 'PRD',
      }),
    ).toBe('Clarify requirements')
  })
})

describe('project assistant request routing', () => {
  it('captures the selected target in an immutable request snapshot', () => {
    const request = createLockedAssistantRequest({
      requestId: 'request-1',
      projectId: 'project-1',
      conversationId: 'conversation-1',
      target: 'prd',
      message: 'Update account requirements.',
      baseRevision: 'revision-1',
    })

    expect(Object.isFrozen(request)).toBe(true)
    expect(request.target).toBe('prd')
  })

  it('routes a proposal from its stored artifact collection', () => {
    const proposal = { id: 'ac-proposal-1', target: 'ac' as const }
    expect(
      findProjectAssistantProposal('ac-proposal-1', {
        prd: [{ id: 'prd-proposal-1', target: 'prd' as const }],
        ac: [proposal],
        design: [],
        tasks: [],
      }),
    ).toEqual({ target: 'ac', proposal })
    expect(
      findProjectAssistantProposal('missing', { prd: [], ac: [], design: [], tasks: [] }),
    ).toBeNull()
  })
})

describe('contextual conversation titles', () => {
  const createdAt = '2026-12-01T00:00:00.000Z'

  function conversation(
    overrides: Partial<ProjectAssistantState['conversations'][number]> = {},
  ): ProjectAssistantState['conversations'][number] {
    return {
      id: 'conversation-1',
      projectId: 'project-1',
      title: 'New chat',
      messages: [],
      createdAt,
      updatedAt: createdAt,
      ...overrides,
    }
  }

  function stateWith(conversations: ProjectAssistantState['conversations']): ProjectAssistantState {
    return {
      projectId: 'project-1',
      conversations,
      activeConversationId: conversations[0]!.id,
    }
  }

  function userMessage(content: string, id = 'message-1'): ProjectAssistantMessage {
    return { id, role: 'user', content, createdAt: '2026-12-01T00:01:00.000Z' }
  }

  it('starts new conversations as New chat without numbered titles', () => {
    const first = createProjectAssistantConversation(
      stateWith([conversation()]),
      'prd',
      '2026-12-02T00:00:00.000Z',
    )
    const created = first.conversations[1]!
    expect(created.title).toBe('New chat')
    expect(created.messages).toEqual([])
    expect(created.id).toContain('projectconv_project-1')

    const second = createProjectAssistantConversation(first, 'ac', '2026-12-03T00:00:00.000Z')
    expect(second.conversations[2]?.title).toBe('New chat')
    expect(second.conversations[2]?.id).not.toBe(created.id)
  })

  it('derives a concise English title from the first meaningful message', () => {
    expect(
      deriveConversationTitle('@AC Can you please refine the transaction validation rules?'),
    ).toBe('Refine transaction validation rules')
    expect(deriveConversationTitle('Add validation rules for transactions')).toBe(
      'Add validation rules for transactions',
    )
    expect(deriveConversationTitle('Explain the current database architecture')).toBe(
      'Explain current database architecture',
    )
    expect(
      deriveConversationTitle(
        'Check whether the PRD is consistent with the confirmed requirements',
      ),
    ).toBe('Review PRD is consistent with confirmed requirements')
  })

  it('keeps Indonesian titles in Indonesian', () => {
    expect(deriveConversationTitle('Tolong perbaiki validasi transaksi')).toBe(
      'Perbaikan validasi transaksi',
    )
    expect(deriveConversationTitle('Tambahkan skenario gagal pada pembayaran')).toBe(
      'Penambahan skenario gagal pembayaran',
    )
    expect(deriveConversationTitle('Cek apakah requirement PRD sudah lengkap')).toBe(
      'Pemeriksaan requirement PRD sudah lengkap',
    )
  })

  it('returns no title for greetings and standalone artifact commands', () => {
    expect(deriveConversationTitle('Hi')).toBeNull()
    expect(deriveConversationTitle('Hello')).toBeNull()
    expect(deriveConversationTitle('Halo')).toBeNull()
    expect(deriveConversationTitle('@AC')).toBeNull()
    expect(deriveConversationTitle('@PRD')).toBeNull()
    expect(deriveConversationTitle('   ')).toBeNull()
    expect(deriveConversationTitle('Halo, tolong cek apakah requirement PRD sudah lengkap')).toBe(
      'Pemeriksaan requirement PRD sudah lengkap',
    )
  })

  it('shortens long messages to a concise excerpt instead of the full prompt', () => {
    const title = deriveConversationTitle(
      'I want to refine the Acceptance Criteria for the transaction management module, especially the validation behavior and the handling of invalid amount values when a user submits a payment.',
    )
    expect(title).not.toBeNull()
    expect(title!.length).toBeLessThanOrEqual(60)
    expect(title!.split(' ').length).toBeLessThanOrEqual(7)
    expect(title).toContain('Acceptance Criteria')
    expect(title).not.toContain('especially')
  })

  it('generates the title once on the locked conversation and keeps it stable', () => {
    const other = conversation({ id: 'conversation-2', title: 'New chat' })
    const state = stateWith([conversation(), other])

    const withFirst = appendProjectAssistantMessage(
      state,
      'conversation-1',
      userMessage('Refine the monthly budget acceptance criteria'),
    )
    const first = withFirst.conversations[0]!
    expect(first.title).toBe('Refine monthly budget acceptance criteria')
    expect(first.messages[0]?.content).toBe('Refine the monthly budget acceptance criteria')
    expect(first.updatedAt).toBe('2026-12-01T00:01:00.000Z')
    expect(withFirst.conversations[1]).toMatchObject({ id: 'conversation-2', title: 'New chat' })

    const withSecond = appendProjectAssistantMessage(
      withFirst,
      'conversation-1',
      userMessage('Add payment edge cases', 'message-2'),
    )
    expect(withSecond.conversations[0]?.title).toBe('Refine monthly budget acceptance criteria')
  })

  it('keeps New chat after greetings until a meaningful message arrives', () => {
    const greeted = appendProjectAssistantMessage(
      stateWith([conversation()]),
      'conversation-1',
      userMessage('Hi'),
    )
    expect(greeted.conversations[0]?.title).toBe('New chat')

    const withContext = appendProjectAssistantMessage(
      greeted,
      'conversation-1',
      userMessage('Improve task dependency ordering', 'message-2'),
    )
    expect(withContext.conversations[0]?.title).toBe('Improve task dependency ordering')
    expect(withContext.conversations[0]?.messages).toHaveLength(2)
  })

  it('recognizes only generic titles as placeholders', () => {
    for (const title of [
      'Conversation 2',
      'Conversation',
      'New conversation',
      'Session 5',
      'New chat',
    ]) {
      expect(isGenericConversationTitle(title)).toBe(true)
    }
    for (const title of [
      'PRD discussion',
      'Review PRD consistency',
      'Transaction validation rules',
    ]) {
      expect(isGenericConversationTitle(title)).toBe(false)
    }
  })

  it('normalizes legacy generic titles from their own messages without touching activity', () => {
    const legacy = conversation({
      title: 'Conversation 2',
      updatedAt: '2026-12-05T00:00:00.000Z',
      messages: [userMessage('Improve task dependency ordering')],
    })
    const meaningful = conversation({
      id: 'conversation-2',
      title: 'PRD discussion',
      messages: [userMessage('Explain the current database architecture', 'message-2')],
    })
    const empty = conversation({ id: 'conversation-3', title: 'Conversation 3' })
    const state = stateWith([legacy, meaningful, empty])

    const normalized = normalizeLegacyConversationTitles(state)
    expect(normalized.conversations[0]?.title).toBe('Improve task dependency ordering')
    expect(normalized.conversations[0]?.id).toBe('conversation-1')
    expect(normalized.conversations[0]?.updatedAt).toBe('2026-12-05T00:00:00.000Z')
    expect(normalized.conversations[0]?.messages).toBe(legacy.messages)
    expect(normalized.conversations[1]?.title).toBe('PRD discussion')
    expect(normalized.conversations[2]?.title).toBe('New chat')
    expect(normalizeLegacyConversationTitles(normalized)).toBe(normalized)
    const meaningfulOnly = stateWith([meaningful])
    expect(normalizeLegacyConversationTitles(meaningfulOnly)).toBe(meaningfulOnly)
  })

  it('derives contextual titles during legacy migration and preserves meaningful ones', () => {
    const state = migrateProjectAssistantConversations(
      'project-1',
      {
        prd: [
          {
            id: 'prd-session-1',
            title: 'Conversation 2',
            createdAt,
            updatedAt: '2026-12-01T00:01:00.000Z',
            messages: [
              {
                id: 'prd-user-1',
                role: 'user',
                content: 'Review missing payment requirements.',
                createdAt,
              },
            ],
          },
        ],
        ac: [],
        tasks: [],
      },
      'prd',
    )
    expect(state.conversations[0]?.title).toBe('Review missing payment requirements')
    expect(state.conversations[0]?.updatedAt).toBe('2026-12-01T00:01:00.000Z')

    const emptyMigration = migrateProjectAssistantConversations(
      'project-2',
      { prd: [], ac: [], tasks: [] },
      'tasks',
    )
    expect(emptyMigration.conversations[0]?.title).toBe('New chat')
  })

  it('sorts by most recent activity with deterministic tie-breaks', () => {
    const older = conversation({ id: 'older', updatedAt: '2026-12-01T00:00:00.000Z' })
    const newer = conversation({
      id: 'newer',
      createdAt: '2026-11-01T00:00:00.000Z',
      updatedAt: '2026-12-05T00:00:00.000Z',
    })
    const tiedLaterCreated = conversation({
      id: 'tied-b',
      createdAt: '2026-12-03T00:00:00.000Z',
      updatedAt: '2026-12-05T00:00:00.000Z',
    })
    const tiedSameCreated = conversation({
      id: 'tied-a',
      createdAt: '2026-12-03T00:00:00.000Z',
      updatedAt: '2026-12-05T00:00:00.000Z',
    })
    const input = [older, tiedLaterCreated, newer, tiedSameCreated]
    const sorted = sortConversationsByActivity(input)
    expect(sorted.map((item) => item.id)).toEqual(['tied-a', 'tied-b', 'newer', 'older'])
    expect(input.map((item) => item.id)).toEqual(['older', 'tied-b', 'newer', 'tied-a'])
  })

  it('formats last activity from the persisted timestamp', () => {
    const now = new Date(2026, 11, 10, 12, 0, 0)
    const at = (date: Date) => date.toISOString()
    expect(formatConversationLastActivity(at(new Date(now.getTime() - 30_000)), now)).toBe(
      'Just now',
    )
    expect(formatConversationLastActivity(at(new Date(now.getTime() - 60_000)), now)).toBe(
      '1 min ago',
    )
    expect(formatConversationLastActivity(at(new Date(now.getTime() - 12 * 60_000)), now)).toBe(
      '12 min ago',
    )
    expect(formatConversationLastActivity(at(new Date(now.getTime() - 60 * 60_000)), now)).toBe(
      '1 hour ago',
    )
    expect(formatConversationLastActivity(at(new Date(now.getTime() - 2 * 60 * 60_000)), now)).toBe(
      '2 hours ago',
    )
    expect(formatConversationLastActivity(at(new Date(2026, 11, 9, 10, 0, 0)), now)).toBe(
      'Yesterday',
    )
    expect(formatConversationLastActivity(at(new Date(2026, 11, 7, 10, 0, 0)), now)).toBe('Dec 7')
    expect(formatConversationLastActivity(at(new Date(2025, 11, 7, 10, 0, 0)), now)).toBe(
      'Dec 7, 2025',
    )
    expect(formatConversationLastActivity('not-a-date', now)).toBe('')
  })
})
