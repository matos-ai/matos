import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Schemas } from '#/api/api.client'
import { renderAtPath } from '#/components/layout/test-router'
import { OrganizationProvidersPage } from '#/domain/providers/feature/organization-providers-page'
import { clearAuth } from '#/store/auth.store'
import { mockApi, withQueryClient } from '#/test-utils/api-mock'
import { keyResponse } from '#/test-utils/harnesses'

const capabilities = {
	chat: true,
	embeddings: false,
	ocr: false,
	transcription: false,
}

const CATALOG: Schemas.ModelCatalogResponse = {
	errors: [],
	models: [
		{
			id: 'claude-haiku-5-5',
			provider: 'anthropic',
			display_name: 'Haiku',
			capabilities,
			price: {
				custom: false,
				input_per_mtok_micros: 1_000_000,
				output_per_mtok_micros: 5_000_000,
			},
		},
		{
			id: 'claude-sonnet-5-5',
			provider: 'anthropic',
			display_name: 'Sonnet',
			capabilities,
			price: {
				custom: true,
				input_per_mtok_micros: 2_500_000,
				output_per_mtok_micros: 11_000_000,
			},
		},
	],
}

const WITH_EMBEDDINGS: Schemas.ModelCatalogResponse = {
	errors: [],
	models: [
		...CATALOG.models,
		{
			id: 'mistral-embed',
			provider: 'mistral',
			display_name: 'Mistral Embed',
			capabilities: { ...capabilities, chat: false, embeddings: true },
			price: {
				custom: false,
				input_per_mtok_micros: 100_000,
				output_per_mtok_micros: 0,
			},
		},
	],
}

const ORG: Schemas.ProviderListResponse = {
	providers: [
		{
			kind: 'anthropic',
			strategy: 'priority',
			keys: [keyResponse('anthropic', { id: 'o1', label: 'Principale' })],
		},
	],
}

function adminToken() {
	const payload = btoa(
		JSON.stringify({ realm_access: { roles: ['matos-admin'] } }),
	)
	return `h.${payload}.s`
}

async function open(routes: Parameters<typeof mockApi>[0], admin = true) {
	const fetchMock = mockApi(routes)
	if (admin) {
		const { setAuth } = await import('#/store/auth.store')
		setAuth({ accessToken: adminToken(), isAuthenticated: true })
	}
	await renderAtPath(
		withQueryClient(<OrganizationProvidersPage />),
		'/settings/providers',
	)
	return fetchMock
}

const puts = (fetchMock: ReturnType<typeof mockApi>) =>
	fetchMock.mock.calls
		.filter(([, init]) => init?.method === 'PUT')
		.map(([, init]) => JSON.parse(String(init?.body)))

afterEach(() => {
	vi.unstubAllGlobals()
	clearAuth()
})

describe('suggested role models', () => {
	it('prefills the roles of a fresh organization from the catalog prices', async () => {
		const user = userEvent.setup()
		const fetchMock = await open({
			'GET /api/v1/providers': {
				providers: [
					...ORG.providers,
					{
						kind: 'mistral',
						strategy: 'priority',
						keys: [keyResponse('mistral')],
					},
				],
			},
			'GET /api/v1/models': WITH_EMBEDDINGS,
			'GET /api/v1/model-assignments': { assignments: null },
			'PUT /api/v1/model-assignments': { assignments: null },
		})
		const section = await screen.findByRole('region', {
			name: 'Étapes',
		})
		const judge = (await within(section).findByText('Juge')).closest(
			'li',
		) as HTMLElement
		expect(await within(judge).findByText('Suggéré')).toBeTruthy()
		expect(
			(
				within(judge).getByRole('combobox', {
					name: 'Modèle : Juge',
				}) as HTMLSelectElement
			).value,
		).toBe('anthropic|claude-haiku-5-5')

		await user.click(
			within(section).getByRole('button', { name: 'Enregistrer' }),
		)

		await waitFor(() => expect(puts(fetchMock)).toHaveLength(1))
		const [sent] = puts(fetchMock)
		expect(sent.judge).toEqual({
			provider: 'anthropic',
			model: 'claude-haiku-5-5',
		})
		expect(sent.embeddings).toEqual({
			provider: 'mistral',
			model: 'mistral-embed',
		})
		expect(sent.writer).toEqual({
			provider: 'anthropic',
			model: 'claude-haiku-5-5',
		})
	})

	it('keeps a saved choice and marks nothing as suggested', async () => {
		await open({
			'GET /api/v1/providers': ORG,
			'GET /api/v1/models': CATALOG,
			'GET /api/v1/model-assignments': {
				assignments: {
					extractor: { provider: 'anthropic', model: 'claude-sonnet-5-5' },
					judge: { provider: 'anthropic', model: 'claude-sonnet-5-5' },
					writer: { provider: 'anthropic', model: 'claude-sonnet-5-5' },
					embeddings: { provider: 'openai_compatible', model: 'bge-m3' },
					router: { provider: 'anthropic', model: 'claude-sonnet-5-5' },
				},
			},
		})
		const section = await screen.findByRole('region', {
			name: 'Étapes',
		})
		const judge = (await within(section).findByText('Juge')).closest(
			'li',
		) as HTMLElement
		expect(within(judge).queryByText('Suggéré')).toBeNull()
	})
})
