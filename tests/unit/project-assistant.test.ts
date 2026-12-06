import { describe, expect, it } from 'vitest'
import {
  consumeArtifactCommand,
  createLockedAssistantRequest,
  findArtifactCommand,
  findProjectAssistantProposal,
  migrateProjectAssistantConversations,
} from '@/features/project-assistant/domain/project-assistant'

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
        tasks: [],
      }),
    ).toEqual({ target: 'ac', proposal })
    expect(findProjectAssistantProposal('missing', { prd: [], ac: [], tasks: [] })).toBeNull()
  })
})
