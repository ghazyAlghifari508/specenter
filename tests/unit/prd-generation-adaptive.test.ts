import { describe, expect, it } from 'vitest'
import { unwrapPrdResult } from './workspace-generation-test-helpers'
import { buildAdaptivePrd } from '@/features/prd/domain/generation/build-prd'
import { projectLegacySpecContent } from '@/features/prd/domain/legacy-projection'
import type { PrdJsonNode } from '@/schemas/prd'
import { createMockPrdGenerationService } from '@/services/mock/prd-generation'
import {
  discoveryItem,
  externalApiFixture,
  fintrackFixture,
  padelBookingFixture,
  spaceGameFixture,
  staticPortfolioFixture,
  type PrdFixture,
} from './prd-generation.fixtures'

function generate(fixture: PrdFixture) {
  const built = buildAdaptivePrd({
    project: fixture.project,
    canvasState: fixture.canvas,
    operationId: 'prd_op_fixture',
    generatedAt: '2026-12-07T00:00:00.000Z',
  })
  const sectionsById = new Map(built.handoff.sections.map((section) => [section.id, section]))
  return {
    built,
    handoff: built.handoff,
    headings: built.handoff.sections.map((section) => section.heading),
    fullText: built.handoff.sections
      .map((section) => `## ${section.heading}\n\n${section.content}`)
      .join('\n\n'),
    section: (id: string) => sectionsById.get(id)?.content ?? '',
  }
}

describe('adaptive PRD document structure', () => {
  it('selects sections from the confirmed capabilities', () => {
    const padel = generate(padelBookingFixture())
    expect(padel.headings).toEqual([
      '1. Overview',
      '2. Requirements',
      '3. Core Features',
      '4. User Flow',
      '5. Architecture',
      '6. Database Schema',
      '7. Tech Stack',
    ])

    const game = generate(spaceGameFixture())
    expect(game.headings).toEqual([
      '1. Overview',
      '2. Requirements',
      '3. Core Features',
      '4. User Flow',
      '5. Architecture',
      '6. Local Storage Schema',
      '7. Tech Stack',
    ])

    const portfolio = generate(staticPortfolioFixture())
    expect(portfolio.headings).toEqual([
      '1. Overview',
      '2. Requirements',
      '3. Core Features',
      '4. User Flow',
      '5. Architecture',
      '6. Tech Stack',
    ])
    expect(
      portfolio.headings.some((heading) => /Database|Storage|Data Model|API/.test(heading)),
    ).toBe(false)

    const weather = generate(externalApiFixture())
    expect(weather.headings).toEqual([
      '1. Overview',
      '2. Requirements',
      '3. Core Features',
      '4. User Flow',
      '5. Architecture',
      '6. API & Data Contracts',
      '7. Tech Stack',
    ])

    const fintrack = generate(fintrackFixture())
    expect(fintrack.headings).toContain('6. Database Schema')
  })

  it('keeps numbering sequential, ids unique and every feature reference valid', () => {
    for (const fixture of [
      padelBookingFixture(),
      spaceGameFixture(),
      staticPortfolioFixture(),
      externalApiFixture(),
      fintrackFixture(),
    ]) {
      const generated = generate(fixture)
      const { handoff } = generated
      expect(generated.built.validation.blockingIssues).toEqual([])
      expect(generated.built.validation.issues).toEqual([])
      expect(new Set(handoff.sections.map((section) => section.id)).size).toBe(
        handoff.sections.length,
      )
      handoff.sections.forEach((section, index) => {
        expect(section.heading.startsWith(`${index + 1}. `)).toBe(true)
      })
      const featureIds = new Set(
        fixture.canvas.nodes.filter((node) => node.kind === 'feature').map((node) => node.id),
      )
      for (const section of handoff.sections) {
        for (const featureId of section.featureIds) {
          expect(featureIds.has(featureId)).toBe(true)
        }
      }
    }
  })

  it('describes the confirmed padel platform contextually', () => {
    const generated = generate(padelBookingFixture())
    const requirements = generated.section('sec_requirements')
    const database = generated.section('sec_database')
    const architecture = generated.section('sec_architecture')
    const flow = generated.section('sec_user_flow')

    expect(requirements).toContain('without creating an account')
    expect(requirements).toContain('prevent overlapping active bookings')
    expect(requirements).toContain('authorized business')
    expect(requirements).toContain('Automated payment gateway settlement')

    expect(database).toContain('erDiagram')
    expect(database).toContain('VENUES')
    expect(database).toContain('COURTS')
    expect(database).toContain('BOOKINGS')
    expect(database).toContain('operator_id')
    expect(database).not.toContain('transactions')
    expect(database).not.toContain('budgets')

    expect(architecture).toContain('Server application')
    expect(architecture).toContain('PostgreSQL')
    expect(architecture).not.toContain('MongoDB')

    expect(flow).toContain('without an account for the confirmed guest path')
    expect(flow).toContain('Confirmed rules satisfied?')
    expect(flow).toContain('Venue owners')
    expect(generated.fullText).not.toMatch(/MongoDB|MySQL|SQLite|Drizzle|Prisma|Firebase/)
  })

  it('keeps the browser game frontend-only with a local storage schema', () => {
    const generated = generate(spaceGameFixture())
    const localStorageSection = generated.section('sec_local_storage')
    const architecture = generated.section('sec_architecture')

    expect(localStorageSection).toContain('```json')
    expect(localStorageSection).toContain('lastSaved')
    expect(localStorageSection).toContain('serialized strings')
    expect(localStorageSection).toContain('Save and restore behaviour')
    expect(localStorageSection).toContain('Persistence limitations')
    expect(generated.section('sec_requirements')).toContain('after refreshing the browser')

    expect(generated.fullText).not.toContain('erDiagram')
    expect(generated.fullText).not.toContain('CREATE TABLE')
    expect(architecture).not.toContain('Server application')
    expect(architecture).not.toContain('Database')
    expect(architecture).toContain('TanStack Start')
    expect(generated.fullText).not.toMatch(/PostgreSQL|MySQL|MongoDB|Drizzle|Prisma|Firebase/)
  })

  it('keeps the static portfolio free of invented storage, API and auth content', () => {
    const generated = generate(staticPortfolioFixture())
    const architecture = generated.section('sec_architecture')
    const techStack = generated.section('sec_tech_stack')

    expect(generated.fullText).not.toContain('erDiagram')
    expect(generated.fullText).not.toContain('Database Schema')
    expect(generated.fullText).not.toContain('```sql')
    expect(architecture).not.toContain('Server application')
    expect(architecture).not.toContain('Device persistence')
    expect(architecture).not.toContain('Account boundary')
    expect(techStack).toContain('No server-side responsibility is confirmed for it')
    expect(generated.section('sec_requirements')).toContain('mailto link')
    expect(generated.fullText).not.toMatch(/PostgreSQL|MySQL|MongoDB|Drizzle|Prisma|Firebase|Auth0/)
    expect(generated.fullText).not.toMatch(/\/api\/|endpoint/i)
  })

  it('describes an external API client without inventing a backend or database', () => {
    const generated = generate(externalApiFixture())
    const apiContracts = generated.section('sec_api_contracts')
    const architecture = generated.section('sec_architecture')

    expect(apiContracts).toContain('Weather API')
    expect(apiContracts).not.toContain('unresolved')
    expect(apiContracts).toContain('Failure behaviour')
    expect(architecture).not.toContain('Server application')
    expect(architecture).not.toContain('Persistence:')
    expect(generated.fullText).not.toContain('erDiagram')
    expect(generated.fullText).not.toContain('Database Schema')
  })

  it('gives every reported Fintrack feature its own contextual description', () => {
    const generated = generate(fintrackFixture())
    const coreFeatures = generated.section('sec_core_features')
    const report = [
      'Record transactions',
      'Review transaction history',
      'Set spending limits',
      'Review spending summaries',
      'View financial overview',
      'Review expense reports',
    ]

    const blocks = new Map<string, string>()
    const headingPattern = /^#{4}\s+\d+(?:\.\d+)+\s+(.+)$/gm
    const matches = [...coreFeatures.matchAll(headingPattern)]
    matches.forEach((match, index) => {
      const title = match[1]?.trim() ?? ''
      const start = (match.index ?? 0) + match[0].length
      const end =
        index + 1 < matches.length
          ? (matches[index + 1]?.index ?? coreFeatures.length)
          : coreFeatures.length
      blocks.set(title, coreFeatures.slice(start, end).trim())
    })

    const descriptions = report.map((title) => blocks.get(title) ?? '')
    for (const [index, description] of descriptions.entries()) {
      expect(description.length).toBeGreaterThan(0)
      expect(description).not.toContain(
        'Users record income and expense transactions for review in their transaction history.',
      )
      expect(description).not.toContain('The feature is in scope, but its user actions')
      expect(description).not.toContain('The confirmed actions include')
      for (let other = index + 1; other < descriptions.length; other += 1) {
        expect(description).not.toBe(descriptions[other])
      }
    }
    expect(generated.fullText).not.toContain(
      'Users record income and expense transactions for review in their transaction history.',
    )

    const traceability = generated.handoff.featureTraceability
    expect(traceability).toContainEqual(
      expect.objectContaining({ featureId: 'feat_recurring_transactions', priority: 'optional' }),
    )
    expect(coreFeatures).not.toContain('Recurring transactions')
    expect(generated.section('sec_requirements')).toContain('No recurring transactions')
    expect(generated.section('sec_database')).toContain('TRANSACTIONS')
    expect(generated.section('sec_tech_stack')).toContain('Drizzle')
  })

  it('serves the same adaptive document through the generation service', async () => {
    const fixture = padelBookingFixture()
    const handoff = unwrapPrdResult(
      await createMockPrdGenerationService().generateInitialPrd({
        project: fixture.project,
        canvasState: fixture.canvas,
        delayMs: 0,
      }),
    )
    expect(handoff.sections.map((section) => section.heading)).toEqual(generate(fixture).headings)
    expect(handoff.status).toBe('ready')
  })

  describe('Spec content quality (R38.30)', () => {
    const fillerSentences = [
      'are not described in the confirmed feature canvas',
      'does not describe its behaviour yet',
      'are not itemised in the confirmed feature canvas',
      'No confirmed Discovery decision describes',
      'does not name a specific audience yet',
      'The intended users are not described in the confirmed Discovery answers',
      'No measurable objective was confirmed in Discovery',
      'No explicit objective was confirmed in Discovery',
      'No measurable success criterion was confirmed',
      'No explicit business rule or validation requirement is confirmed',
      'No measurable non-functional target is confirmed',
      'No external integration is included in the confirmed first-release scope',
      'No capability was explicitly excluded from the confirmed first-release scope',
      'Every confirmed requirement is resolved against the selected planning artifacts',
      'No additional discovery framing is recorded',
      'not part of the confirmed scope.',
      '**Priority:**',
      '**Group:**',
      '**Pending detail**',
      'are carried from the Feature Canvas; they describe importance',
    ]

    it('emits no known filler across generation fixtures', () => {
      for (const fixture of [
        fintrackFixture(),
        padelBookingFixture(),
        spaceGameFixture(),
        staticPortfolioFixture(),
        externalApiFixture(),
      ]) {
        const text = generate(fixture).fullText
        for (const filler of fillerSentences) {
          expect(text, filler).not.toContain(filler)
        }
      }
    })

    it('respects explicit exclusions over a conflicting audience answer', () => {
      const base = fintrackFixture()
      const project = {
        ...base.project,
        confirmedDiscovery: {
          ...base.project.confirmedDiscovery!,
          items: [
            discoveryItem(
              'BL01',
              'Project basics',
              'Who are you building this for, and what problem do they face?',
              'People in a shared household workspace managing shared finance.',
            ),
            discoveryItem(
              'BL02',
              'Project basics',
              'What personal finance scope is excluded from the first release?',
              'Exclude shared household accounts and shared household records from the first release.',
            ),
          ],
        },
      }
      const generated = generate({ ...base, project })
      const overview = generated.section('sec_overview')
      const requirements = generated.section('sec_requirements')
      expect(overview).not.toContain('is intended for People in a shared household workspace')
      expect(requirements).toContain('Audience conflict')
      expect(requirements).toContain('Open questions')
      expect(requirements).not.toContain('Unresolved decisions')
      expect(requirements).toContain('Exclude shared household accounts')
    })

    it('keeps a frontend-only game free of invented server logic', () => {
      const text = generate(spaceGameFixture()).fullText
      expect(text).not.toContain('Server-side application logic is confirmed')
      expect(text).not.toMatch(/PostgreSQL|MySQL|MongoDB/)
    })

    it('projects legacy filler out of display without mutating stored content', () => {
      const paragraph = (text: string): PrdJsonNode => ({
        type: 'paragraph',
        content: [{ type: 'text', text }],
      })
      const doc: PrdJsonNode = {
        type: 'doc',
        content: [
          {
            type: 'heading',
            attrs: { level: 2 },
            content: [{ type: 'text', text: '1. Overview' }],
          },
          paragraph(
            'No measurable objective was confirmed in Discovery, so no success target is assumed.',
          ),
          paragraph('**Priority:** High\n**Group:** Accounts'),
          paragraph('Proposed behaviour (pending confirmation)'),
          {
            type: 'bulletList',
            content: [
              {
                type: 'listItem',
                content: [
                  paragraph(
                    'The interaction outcome and state transitions for Record transactions are not described in the confirmed feature canvas.',
                  ),
                ],
              },
            ],
          },
          paragraph('Users record income and expense transactions.'),
        ],
      }
      const projected = projectLegacySpecContent(doc)
      const texts = (projected.content ?? []).map((node) =>
        node.type === 'text'
          ? node.text
          : (node.content ?? []).map((child) => child.text ?? '').join(''),
      )
      expect(texts.join('\n')).not.toContain('No measurable objective was confirmed')
      expect(texts.join('\n')).not.toContain('Priority:')
      expect(texts.join('\n')).not.toContain('Proposed behaviour (pending confirmation)')
      expect(texts.join('\n')).toContain('Users record income and expense transactions.')
      expect(doc.content).toHaveLength(6)
    })
  })
})
