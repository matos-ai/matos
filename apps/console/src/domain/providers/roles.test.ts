import { describe, expect, it } from 'vitest'
import type { Schemas } from '#/api/api.client'
import {
	assignmentsOf,
	catalogGroups,
	decodeRef,
	describeAssignmentsError,
	draftOf,
	encodeRef,
	fallbackDraftOf,
	fallbacksOf,
	firstFallback,
	harnessGroups,
	isFallbackRole,
	missingRoles,
	ROLE_SPECS,
	type RoleSpec,
	sameFallbacks,
	withCurrent,
	withFirstFallback,
} from '#/domain/providers/roles'

const ASSIGNMENTS: Schemas.ModelAssignmentsDto = {
	extractor: { provider: 'mistral', model: 'mistral-small-latest' },
	judge: { provider: 'mistral', model: 'mistral-small-latest' },
	writer: { provider: 'openai_compatible', model: 'qwen3:32b' },
	embeddings: { provider: 'mistral', model: 'mistral-embed' },
	captain: null,
	executor: 'claude-sonnet-5-5',
}

function model(
	id: string,
	provider: Schemas.ProviderKindDto,
	capabilities: Partial<Schemas.CapabilitiesResponse> = {},
): Schemas.ModelResponse {
	return {
		id,
		provider,
		display_name: id,
		capabilities: {
			chat: false,
			embeddings: false,
			ocr: false,
			transcription: false,
			...capabilities,
		},
	}
}

const spec = (key: RoleSpec['key']) =>
	ROLE_SPECS.find((s) => s.key === key) as RoleSpec
const name = (kind: string) => kind.toUpperCase()

describe('model roles', () => {
	it('round-trips a model reference, even with a slash or a colon in the id', () => {
		const ref = {
			provider: 'openai_compatible' as const,
			model: 'org/qwen3:32b',
		}
		expect(decodeRef(encodeRef(ref))).toEqual(ref)
		expect(decodeRef('')).toBeNull()
	})

	it('builds a draft from the assignments and back', () => {
		const draft = draftOf(ASSIGNMENTS)
		expect(draft.writer).toBe('openai_compatible|qwen3:32b')
		expect(draft.captain).toBe('')
		expect(draft.executor).toBe('claude-sonnet-5-5')
		expect(assignmentsOf(draft)).toEqual({
			...ASSIGNMENTS,
			integrator: null,
			reader: null,
			router: null,
			transcriber: null,
		})
	})

	it('assigns the Routeur, a chat role that may stay without a model', () => {
		const router = spec('router')
		expect(router.label).toBe('Routeur')
		expect(router.capability).toBe('chat')
		expect(router.unset).toBeDefined()
		const draft = {
			...draftOf(ASSIGNMENTS),
			router: 'anthropic|claude-haiku-5-5',
		}
		expect(assignmentsOf(draft)?.router).toEqual({
			provider: 'anthropic',
			model: 'claude-haiku-5-5',
		})
		expect(missingRoles(draftOf(ASSIGNMENTS))).toEqual([])
	})

	it('omits the executor when none is chosen', () => {
		const body = assignmentsOf({ ...draftOf(ASSIGNMENTS), executor: '' })
		expect(body && 'executor' in body).toBe(false)
	})

	it('lists the required roles still without a model', () => {
		const empty = draftOf(null)
		expect(missingRoles(empty).map((s) => s.key)).toEqual([
			'extractor',
			'writer',
			'judge',
			'embeddings',
		])
		expect(assignmentsOf(empty)).toBeNull()
		expect(missingRoles(draftOf(ASSIGNMENTS))).toEqual([])
	})

	it('offers only the models able to serve a role', () => {
		const models = [
			model('mistral-small-latest', 'mistral', { chat: true }),
			model('mistral-embed', 'mistral', { embeddings: true }),
			model('mistral-ocr-latest', 'mistral', { ocr: true }),
			model('gpt-ocr', 'openai', { ocr: true }),
			model('claude-sonnet-5-5', 'anthropic', { chat: true }),
		]
		expect(catalogGroups(spec('writer'), models, name)).toEqual([
			{
				label: 'MISTRAL',
				options: [
					{
						value: 'mistral|mistral-small-latest',
						model: 'mistral-small-latest',
					},
				],
			},
			{
				label: 'ANTHROPIC',
				options: [
					{ value: 'anthropic|claude-sonnet-5-5', model: 'claude-sonnet-5-5' },
				],
			},
		])
		expect(
			catalogGroups(spec('reader'), models, name).flatMap((g) =>
				g.options.map((o) => o.model),
			),
		).toEqual(['mistral-ocr-latest'])
		expect(catalogGroups(spec('executor'), models, name)).toEqual([])
	})

	it('offers the models of each harness to the executor', () => {
		expect(
			harnessGroups([
				{
					id: 'codex',
					name: 'Codex',
					provider: 'openai',
					default_model: 'gpt-5.5',
					models: ['gpt-5.5'],
				},
			]),
		).toEqual([
			{ label: 'Codex', options: [{ value: 'gpt-5.5', model: 'gpt-5.5' }] },
		])
	})

	it('keeps the current choice when the catalog does not list it', () => {
		expect(withCurrent([], 'mistral|old')).toEqual([
			{
				label: 'Choix actuel',
				options: [{ value: 'mistral|old', model: 'old' }],
			},
		])
		const groups = [
			{ label: 'M', options: [{ value: 'mistral|a', model: 'a' }] },
		]
		expect(withCurrent(groups, 'mistral|a')).toBe(groups)
		expect(withCurrent(groups, '')).toBe(groups)
	})

	it('explains a refused save', () => {
		expect(describeAssignmentsError({ status: 422 })).toMatch(/Choix refusé/)
		expect(describeAssignmentsError({ status: 403 })).toMatch(/admins/)
	})

	it('reads, edits and sends the fallback chain of a role', () => {
		const chained: Schemas.ModelAssignmentsDto = {
			...ASSIGNMENTS,
			fallbacks: {
				writer: [
					{ provider: 'anthropic', model: 'claude-haiku-5-5' },
					{ provider: 'openai', model: 'gpt-5-mini' },
				],
			},
		}
		const saved = fallbackDraftOf(chained)
		expect(firstFallback(saved, 'writer')).toBe('anthropic|claude-haiku-5-5')
		expect(firstFallback(saved, 'judge')).toBe('')

		const changed = withFirstFallback(saved, 'writer', 'mistral|small')
		expect(changed.writer).toEqual(['mistral|small', 'openai|gpt-5-mini'])
		expect(sameFallbacks(saved, changed)).toBe(false)
		expect(sameFallbacks(saved, fallbackDraftOf(chained))).toBe(true)

		const removed = withFirstFallback(saved, 'writer', '')
		expect(removed.writer).toEqual(['openai|gpt-5-mini'])
		const added = withFirstFallback({}, 'judge', 'mistral|small')
		expect(fallbacksOf(added)).toEqual({
			judge: [{ provider: 'mistral', model: 'small' }],
		})
		expect(fallbacksOf(withFirstFallback({}, 'judge', ''))).toEqual({})

		const draft = draftOf(ASSIGNMENTS)
		expect(assignmentsOf(draft)).not.toHaveProperty('fallbacks')
		expect(assignmentsOf(draft, {})).toHaveProperty('fallbacks', {})
		expect(assignmentsOf(draft, saved)?.fallbacks?.writer).toHaveLength(2)
	})

	it('allows a fallback on chat roles only', () => {
		expect(isFallbackRole('writer')).toBe(true)
		expect(isFallbackRole('captain')).toBe(true)
		expect(isFallbackRole('embeddings')).toBe(false)
		expect(isFallbackRole('executor')).toBe(false)
	})
})
