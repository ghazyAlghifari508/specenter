import { describe, expect, it } from 'vitest'
import {
  boundProvisionalScope,
  buildScopeNodeId,
  buildScopeRootId,
  getScopeProvisionalSignature,
  provisionalScopeFromPartial,
} from '@/features/feature-canvas/domain/generation/provisional-scope'
import type { FeatureHierarchyNode } from '@/features/feature-canvas/domain/hierarchy-schema'
import {
  VALID_PARENT_KIND,
  validateHierarchy,
} from '@/features/feature-canvas/domain/hierarchy-validation'
import {
  createOperationEventGuard,
  reconcileProgressiveEntities,
} from '@/features/feature-canvas/domain/progressive-graph'

const OP_ID = '11111111-1111-4111-8111-111111111111'
const OTHER_OP_ID = '22222222-2222-4222-8222-222222222222'

function rootNode(id = 'root_proj'): FeatureHierarchyNode {
  return {
    id,
    kind: 'project',
    parentId: null,
    title: 'LedgerApp',
    description: 'Track expenses cleanly.',
    priority: null,
    order: 0,
  }
}

function isValidScopeParent(child: FeatureHierarchyNode, parent: FeatureHierarchyNode | null) {
  const expected = VALID_PARENT_KIND[child.kind]
  return expected === null ? parent === null : parent !== null && parent.kind === expected
}

describe('reconcileProgressiveEntities', () => {
  it('reconciles multi-level out-of-order entities once ancestors arrive and never attaches orphans to root', () => {
    const root = rootNode()
    const sub: FeatureHierarchyNode = {
      id: 'sub_amount',
      kind: 'subfeature',
      parentId: 'feat_record',
      title: 'Validate amount',
      description: 'Require a positive number.',
      priority: 'must-have',
      order: 0,
    }
    const feat: FeatureHierarchyNode = {
      id: 'feat_record',
      kind: 'feature',
      parentId: 'mod_expenses',
      title: 'Record expense',
      description: 'Save a new expense entry.',
      priority: 'must-have',
      order: 0,
    }
    const orphan: FeatureHierarchyNode = {
      id: 'feat_orphan',
      kind: 'feature',
      parentId: 'mod_missing',
      title: 'Orphan capability',
      description: 'Should never attach to root.',
      priority: 'must-have',
      order: 1,
    }
    const mod: FeatureHierarchyNode = {
      id: 'mod_expenses',
      kind: 'module',
      parentId: root.id,
      title: 'Expenses',
      description: 'Daily expense tracking.',
      priority: null,
      order: 0,
    }

    // Step 1: subfeature, feature, and orphan arrive before module.
    const step1 = reconcileProgressiveEntities({
      existing: [root],
      incoming: [sub, feat, orphan],
      isValidParent: isValidScopeParent,
    })
    expect(step1.accepted.map((node) => node.id)).toEqual([root.id])
    expect(step1.unresolved.map((node) => node.id)).toEqual([
      'sub_amount',
      'feat_record',
      'feat_orphan',
    ])
    expect(step1.pendingByParent.get('mod_expenses')?.map((node) => node.id)).toEqual([
      'feat_record',
    ])
    expect(step1.pendingByParent.get('feat_record')?.map((node) => node.id)).toEqual(['sub_amount'])

    // Step 2: module arrives; buffered feature and subfeature attach cleanly while orphan stays unresolved.
    const step2 = reconcileProgressiveEntities({
      existing: step1.accepted,
      pending: step1.unresolved,
      incoming: [mod],
      isValidParent: isValidScopeParent,
    })
    expect(step2.accepted.map((node) => node.id)).toEqual([
      root.id,
      'mod_expenses',
      'feat_record',
      'sub_amount',
    ])
    expect(step2.unresolved.map((node) => node.id)).toEqual(['feat_orphan'])
    expect(validateHierarchy(step2.accepted).valid).toBe(true)
  })

  it('is idempotent and preserves object references for unchanged entities', () => {
    const root = rootNode()
    const mod: FeatureHierarchyNode = {
      id: 'mod_auth',
      kind: 'module',
      parentId: root.id,
      title: 'Auth',
      description: 'Sign in and session handling.',
      priority: null,
      order: 0,
    }

    const first = reconcileProgressiveEntities({
      existing: [root],
      incoming: [mod],
      isValidParent: isValidScopeParent,
    })
    const second = reconcileProgressiveEntities({
      existing: first.accepted,
      incoming: [{ ...mod }, { ...mod }],
      isValidParent: isValidScopeParent,
    })

    expect(second.changed).toBe(false)
    expect(second.accepted).toHaveLength(2)
    expect(second.accepted[1]).toBe(first.accepted[1])
  })

  it('rejects self-parenting, invalid parent kinds, and cycles', () => {
    const root = rootNode()
    const badSubUnderRoot: FeatureHierarchyNode = {
      id: 'sub_bad',
      kind: 'subfeature',
      parentId: root.id,
      title: 'Invalid placement',
      description: 'Cannot sit under project root.',
      priority: 'must-have',
      order: 0,
    }
    const selfParent: FeatureHierarchyNode = {
      id: 'mod_self',
      kind: 'module',
      parentId: 'mod_self',
      title: 'Self loop',
      description: 'Cannot parent itself.',
      priority: null,
      order: 0,
    }

    const result = reconcileProgressiveEntities({
      existing: [root],
      incoming: [badSubUnderRoot, selfParent],
      isValidParent: isValidScopeParent,
    })
    expect(result.accepted.map((node) => node.id)).toEqual([root.id])
    expect(result.unresolved).toEqual([])
    expect(result.rejectedCount).toBe(2)
  })
})

describe('createOperationEventGuard', () => {
  it('ignores events from previous operations and stale sequence numbers', () => {
    const guard = createOperationEventGuard()
    guard.activate(OP_ID)

    expect(guard.accept(OP_ID, 1)).toBe(true)
    expect(guard.accept(OP_ID, 1)).toBe(false)
    expect(guard.accept(OP_ID, 0)).toBe(false)
    expect(guard.accept(OTHER_OP_ID, 99)).toBe(false)
    expect(guard.accept(OP_ID, 2)).toBe(true)

    guard.activate(OTHER_OP_ID)
    expect(guard.accept(OP_ID, 10)).toBe(false)
    expect(guard.accept(OTHER_OP_ID, 1)).toBe(true)
  })
})

describe('provisionalScopeFromPartial', () => {
  it('withholds the trailing in-progress element while streaming and includes it on completion', () => {
    const partial = {
      nodes: [
        {
          ref: 'expenses',
          parentRef: null,
          kind: 'module',
          title: 'Expenses',
          description: 'Track daily expenses.',
        },
        {
          ref: 'record',
          parentRef: 'expenses',
          kind: 'feature',
          title: 'Record exp', // simulated partial token still streaming
          description: 'Sav',
        },
      ],
    }

    const streaming = provisionalScopeFromPartial({
      partial,
      operationId: OP_ID,
      projectId: 'proj_1',
      projectName: 'LedgerApp',
      rootId: buildScopeRootId(OP_ID),
      sequence: 1,
      isCompleteArray: false,
    })
    expect(streaming).not.toBeNull()
    expect(streaming?.nodes.map((node) => node.id)).toEqual([
      `${OP_ID}:root`,
      buildScopeNodeId(OP_ID, 'expenses'),
    ])

    const completed = provisionalScopeFromPartial({
      partial,
      operationId: OP_ID,
      projectId: 'proj_1',
      projectName: 'LedgerApp',
      rootId: buildScopeRootId(OP_ID),
      sequence: 2,
      isCompleteArray: true,
    })
    expect(completed?.nodes.map((node) => node.id)).toEqual([
      `${OP_ID}:root`,
      buildScopeNodeId(OP_ID, 'expenses'),
      buildScopeNodeId(OP_ID, 'record'),
    ])
    expect(getScopeProvisionalSignature(streaming)).not.toBe(
      getScopeProvisionalSignature(completed),
    )
  })

  it('rejects duplicate refs, malformed entries, and sibling title collisions while buffering out-of-order children', () => {
    const partial = {
      nodes: [
        {
          ref: 'feat_first',
          parentRef: 'mod_main',
          kind: 'feature',
          title: 'Add item',
          description: 'Create an item.',
        },
        { ref: 'broken', kind: 'feature' }, // missing required fields
        {
          ref: 'mod_main',
          parentRef: null,
          kind: 'module',
          title: 'Main',
          description: 'Main product area.',
        },
        {
          ref: 'mod_main', // duplicate ref
          parentRef: null,
          kind: 'module',
          title: 'Main duplicate',
          description: 'Must be rejected.',
        },
        {
          ref: 'feat_dup_title',
          parentRef: 'mod_main',
          kind: 'feature',
          title: 'add item', // duplicate sibling title
          description: 'Must be rejected.',
        },
        {
          ref: 'feat_orphan',
          parentRef: 'mod_missing',
          kind: 'feature',
          title: 'Unresolved branch',
          description: 'Awaits missing parent.',
        },
      ],
    }

    const result = provisionalScopeFromPartial({
      partial,
      operationId: OP_ID,
      projectId: 'proj_1',
      projectName: 'LedgerApp',
      rootId: buildScopeRootId(OP_ID, 'root_existing'),
      sequence: 3,
      isCompleteArray: true,
    })

    expect(result).not.toBeNull()
    expect(result?.rootId).toBe('root_existing')
    expect(result?.nodes.map((node) => node.title)).toEqual(['LedgerApp', 'Main', 'Add item'])
    expect(result?.unresolvedRefCount).toBe(1)
    expect(validateHierarchy(result!.nodes).valid).toBe(true)
  })

  it('keeps bounded provisional snapshots parent-closed with no orphans', () => {
    const root = rootNode('root_1')
    const nodes: FeatureHierarchyNode[] = [root]
    for (let i = 0; i < 60; i += 1) {
      const modId = `mod_${i}`
      nodes.push({
        id: modId,
        kind: 'module',
        parentId: root.id,
        title: `Area ${i}`,
        description: 'A'.repeat(380),
        priority: null,
        order: i,
      })
      const featId = `feat_${i}`
      nodes.push({
        id: featId,
        kind: 'feature',
        parentId: modId,
        title: `Capability ${i}`,
        description: 'B'.repeat(380),
        priority: 'must-have',
        order: 0,
      })
    }

    const bounded = boundProvisionalScope({
      operationId: OP_ID,
      projectId: 'proj_1',
      rootId: root.id,
      sequence: 1,
      stage: 'generating',
      nodes,
      unresolvedRefCount: 0,
      updatedAt: '2026-12-29T00:00:00.000Z',
    })

    expect(bounded).not.toBeNull()
    expect(new TextEncoder().encode(JSON.stringify(bounded)).byteLength).toBeLessThanOrEqual(
      64 * 1024,
    )
    expect(validateHierarchy(bounded!.nodes).valid).toBe(true)
  })

  it('produces collision-safe deterministic ids for logical refs with punctuation', () => {
    const idA = buildScopeNodeId(OP_ID, 'area.alpha')
    const idB = buildScopeNodeId(OP_ID, 'area alpha')
    expect(idA).not.toBe(idB)
    expect(idA).toBe(buildScopeNodeId(OP_ID, 'area.alpha'))
    expect(buildScopeNodeId(OP_ID, 'expenses')).toBe(`${OP_ID}:expenses`)
  })
})
