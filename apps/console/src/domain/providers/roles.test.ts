import { describe, expect, it } from 'vitest'
import type { Schemas } from '#/api/api.client'
import { kindSource } from '#/domain/agent-team/model-choice'
import type { ProviderKind } from '#/domain/providers/model'
import {
	assignmentsOf,
	catalogGroups,
	choiceOf,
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
	prefillOf,
	ROLE_GROUPS,
	ROLE_SPECS,
	type RoleSpec,
	refValue,
	sameFallbacks,
	suggestedDraft,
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
			image_input: false,
			pdf_input: false,
			...capabilities,
		},
	}
}

const spec = (key: RoleSpec['key']) =>
	ROLE_SPECS.find((s) => s.key === key) as RoleSpec
const source = (kind: ProviderKind, name?: string) => kindSource(kind, [], name)
const all = () => true

describe('model roles', () => {
	it('places every step in exactly one group', () => {
		const grouped = ROLE_GROUPS.flatMap((group) => group.roles)
		expect([...grouped].sort()).toEqual(ROLE_SPECS.map((s) => s.key).sort())
	})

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
		expect(catalogGroups(spec('writer'), models, source, all)).toEqual([
			{
				...source('mistral'),
				providerKey: 'mistral',
				models: ['mistral-small-latest'],
			},
			{
				...source('anthropic'),
				providerKey: 'anthropic',
				models: ['claude-sonnet-5-5'],
			},
		])
		expect(
			catalogGroups(spec('reader'), models, source, all).flatMap(
				(group) => group.models,
			),
		).toEqual(['mistral-ocr-latest'])
		expect(catalogGroups(spec('executor'), models, source, all)).toEqual([])
		expect(
			catalogGroups(
				spec('writer'),
				models,
				source,
				(kind) => kind === 'anthropic',
			).map((group) => group.providerKey),
		).toEqual(['anthropic'])
	})

	it('offers the models of each harness with a key to the executor', () => {
		const codex = {
			id: 'codex' as const,
			name: 'Codex',
			provider: 'openai' as const,
			default_model: 'gpt-5.5',
			models: ['gpt-5.5'],
		}
		expect(harnessGroups([codex], source, all)).toEqual([
			{
				...source('openai', 'Codex'),
				providerKey: 'codex',
				models: ['gpt-5.5'],
			},
		])
		expect(harnessGroups([codex], source, () => false)).toEqual([])
	})

	it('keeps the current choice when the catalog does not list it', () => {
		const mistral = { ...source('mistral'), providerKey: 'mistral' }
		const groups = [{ ...mistral, models: ['a'] }]
		const old = choiceOf('mistral|old')
		expect(withCurrent([], old, source('mistral'))).toEqual([
			{ ...mistral, models: ['old'] },
		])
		expect(withCurrent(groups, old, source('mistral'))).toEqual([
			{ ...mistral, models: ['old', 'a'] },
		])
		expect(withCurrent(groups, choiceOf('mistral|a'), undefined)).toBe(groups)
		expect(withCurrent(groups, choiceOf(''), undefined)).toBe(groups)
		expect(withCurrent(groups, choiceOf('openai|gpt'), undefined)).toBe(groups)
	})

	it('turns a choice into the value it came from', () => {
		expect(refValue(choiceOf('mistral|a|b'))).toBe('mistral|a|b')
		expect(refValue(choiceOf(''))).toBe('')
	})

	it('explains a refused save', () => {
		expect(describeAssignmentsError({ status: 422 })).toMatch(/Choix refusé/)
		expect(describeAssignmentsError({ status: 403 })).toMatch(/admins/)
		expect(
			describeAssignmentsError({
				status: 422,
				message: 'anthropic is only connected with a Claude Code token, which…',
			}),
		).toMatch(/clé API Anthropic/)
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

	describe('suggested models', () => {
		const priced = (
			provider: Schemas.ProviderKindDto,
			id: string,
			input: number | null,
			capabilities: Partial<Schemas.CapabilitiesResponse> = { chat: true },
		): Schemas.ModelResponse => ({
			provider,
			id,
			display_name: id,
			capabilities: {
				chat: false,
				embeddings: false,
				transcription: false,
				image_input: false,
				pdf_input: false,
				ocr: false,
				...capabilities,
			},
			price:
				input === null
					? null
					: {
							custom: false,
							input_per_mtok_micros: input,
							output_per_mtok_micros: input * 5,
						},
		})
		const CLAUDE = [
			priced('anthropic', 'claude-opus-5-5', 4_000_000),
			priced('anthropic', 'claude-haiku-5-5', 100_000),
			priced('anthropic', 'claude-fable-5-1', 10_000_000),
			priced('anthropic', 'claude-sonnet-5-5', 2_000_000),
		]

		it('gives short checks the cheapest model and reading and writing the median one', () => {
			const draft = suggestedDraft(CLAUDE)
			expect(draft.judge).toBe('anthropic|claude-haiku-5-5')
			expect(draft.router).toBe('anthropic|claude-haiku-5-5')
			expect(draft.extractor).toBe('anthropic|claude-sonnet-5-5')
			expect(draft.writer).toBe('anthropic|claude-sonnet-5-5')
			expect(Object.values(draft)).not.toContain('anthropic|claude-fable-5-1')
		})

		it('leaves the Capitaine and the Intégrateur on the Rédacteur', () => {
			const draft = suggestedDraft(CLAUDE)
			expect(draft.captain).toBeUndefined()
			expect(draft.integrator).toBeUndefined()
		})

		it('ignores unpriced and local models', () => {
			const draft = suggestedDraft([
				priced('openai_compatible', 'qwen3:32b', 0),
				priced('mistral', 'mistral-unknown', null),
				priced('mistral', 'mistral-medium-3.5', 400_000),
			])
			expect(draft.judge).toBe('mistral|mistral-medium-3.5')
			expect(draft.writer).toBe('mistral|mistral-medium-3.5')
		})

		it('takes embeddings, transcription and reading from another provider when needed', () => {
			const draft = suggestedDraft([
				...CLAUDE,
				priced('mistral', 'mistral-embed', 10_000, { embeddings: true }),
				priced('mistral', 'voxtral-mini', null, { transcription: true }),
				priced('mistral', 'mistral-ocr-latest', null, { ocr: true }),
			])
			expect(draft.judge).toBe('anthropic|claude-haiku-5-5')
			expect(draft.embeddings).toBe('mistral|mistral-embed')
			expect(draft.transcriber).toBe('mistral|voxtral-mini')
			expect(draft.reader).toBe('mistral|mistral-ocr-latest')
		})

		it('suggests nothing without a cloud catalog', () => {
			expect(suggestedDraft([])).toEqual({})
		})

		it('prefills only the roles still without a model', () => {
			const saved = draftOf(ASSIGNMENTS)
			const prefill = prefillOf(saved, suggestedDraft(CLAUDE))
			expect(prefill.extractor).toBeUndefined()
			expect(prefill.router).toBe('anthropic|claude-haiku-5-5')
		})
	})
})
