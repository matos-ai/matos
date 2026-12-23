import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Schemas } from '#/api/api.client'
import { renderAtPath } from '#/components/layout/test-router'
import { OrganizationProvidersPage } from '#/domain/providers/feature/organization-providers-page'
import { clearAuth } from '#/store/auth.store'
import { mockApi, withQueryClient } from '#/test-utils/api-mock'
import { HARNESS_LIST, keyResponse } from '#/test-utils/harnesses'

const ASSIGNMENTS: Schemas.ModelAssignmentsResponse = {
	assignments: {
		extractor: { provider: 'anthropic', model: 'claude-haiku-5-5' },
		judge: { provider: 'anthropic', model: 'claude-haiku-5-5' },
		writer: { provider: 'anthropic', model: 'claude-sonnet-5-5' },
		embeddings: { provider: 'openai_compatible', model: 'bge-m3' },
		executor: 'claude-sonnet-5-5',
	},
}

const CATALOG: Schemas.ModelCatalogResponse = {
	errors: [],
	models: ['claude-haiku-5-5', 'claude-sonnet-5-5', 'claude-opus-5-5'].map(
		(id) => ({
			id,
			provider: 'anthropic' as const,
			display_name: id,
			capabilities: {
				chat: true,
				embeddings: false,
				ocr: false,
				transcription: false,
			},
		}),
	),
}

const ORG: Schemas.ProviderListResponse = {
	providers: [
		{
			kind: 'anthropic',
			strategy: 'priority',
			keys: [
				keyResponse('anthropic', { id: 'o1', label: 'Principale' }),
				keyResponse('anthropic', {
					id: 'o2',
					label: 'Secours',
					priority: 10,
					last_used_at: '2026-12-01T10:00:00Z',
				}),
			],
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

function calls(fetchMock: ReturnType<typeof mockApi>, method: string) {
	return fetchMock.mock.calls
		.filter(([, init]) => init?.method === method)
		.map(([url, init]) => ({
			path: new URL(String(url)).pathname,
			body: init?.body ? JSON.parse(String(init.body)) : undefined,
		}))
}

afterEach(() => {
	vi.unstubAllGlobals()
	clearAuth()
})

describe('OrganizationProvidersPage', () => {
	it('lists two keys of the organization for an admin', async () => {
		await open({ 'GET /api/v1/providers': ORG })
		const anthropic = await screen.findByRole('article', { name: 'Anthropic' })
		expect(within(anthropic).getAllByRole('listitem')).toHaveLength(2)
		expect(
			within(anthropic).getByRole('listitem', { name: 'Secours' }),
		).toBeTruthy()
		expect(within(anthropic).getByText('Priorité 10')).toBeTruthy()
		expect(within(anthropic).getByText(/Utilisée le/)).toBeTruthy()
		expect(
			within(anthropic).getByRole('button', { name: 'Ajouter une clé' }),
		).toBeTruthy()
	})

	it('adds a key to the organization without asking for a model', async () => {
		const user = userEvent.setup()
		const fetchMock = await open({
			'GET /api/v1/providers': ORG,
			'POST /api/v1/providers/anthropic/keys': {
				status: 201,
				body: keyResponse('anthropic', { id: 'o3' }),
			},
		})
		await user.click(
			within(
				await screen.findByRole('article', { name: 'Anthropic' }),
			).getByRole('button', { name: 'Ajouter une clé' }),
		)
		expect(screen.queryByLabelText('Modèle par défaut')).toBeNull()
		await user.type(screen.getByLabelText('Clé API'), 'sk-org')
		await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
		expect(await screen.findByText('Anthropic : clé ajoutée')).toBeTruthy()
		expect(calls(fetchMock, 'POST')).toEqual([
			{
				path: '/api/v1/providers/anthropic/keys',
				body: { api_key: 'sk-org' },
			},
		])
	})

	it('toggles, changes strategy and deletes through the organization routes', async () => {
		const user = userEvent.setup()
		const fetchMock = await open({
			'GET /api/v1/providers': ORG,
			'PATCH /api/v1/providers/keys/o2': keyResponse('anthropic', {
				id: 'o2',
			}),
			'PUT /api/v1/providers/anthropic/routing': {
				status: 204,
				body: undefined,
			},
			'DELETE /api/v1/providers/keys/o1': { status: 204, body: undefined },
		})
		await user.click(
			await screen.findByRole('switch', { name: 'Activer Secours' }),
		)
		await user.selectOptions(
			await screen.findByLabelText('Stratégie Anthropic'),
			'round_robin',
		)
		await user.click(
			screen.getByRole('button', { name: 'Supprimer Principale' }),
		)
		await user.click(
			within(screen.getByRole('alertdialog')).getByRole('button', {
				name: 'Supprimer',
			}),
		)
		expect(await screen.findByText('Clé supprimée')).toBeTruthy()
		expect(calls(fetchMock, 'PATCH')[0]).toEqual({
			path: '/api/v1/providers/keys/o2',
			body: { enabled: false },
		})
		expect(calls(fetchMock, 'PUT')[0]?.body).toEqual({
			strategy: 'round_robin',
		})
		expect(calls(fetchMock, 'DELETE')).toHaveLength(1)
	})

	it('hides every admin action for a member', async () => {
		await open({ 'GET /api/v1/providers': ORG }, false)
		await screen.findByRole('article', { name: 'Anthropic' })
		expect(screen.queryByRole('button', { name: 'Ajouter une clé' })).toBeNull()
		expect(screen.queryByRole('switch')).toBeNull()
		expect(screen.queryByLabelText('Stratégie Anthropic')).toBeNull()
	})

	it('shows the roles read-only for a member', async () => {
		await open(
			{
				'GET /api/v1/providers': ORG,
				'GET /api/v1/model-assignments': ASSIGNMENTS,
			},
			false,
		)
		expect(await screen.findByRole('heading', { name: 'Modèles' })).toBeTruthy()
		const roles = screen.getByRole('region', { name: 'Étapes' })
		expect(await within(roles).findAllByText('claude-sonnet-5-5')).toHaveLength(
			2,
		)
		expect(within(roles).getByText('bge-m3')).toBeTruthy()
		expect(within(roles).getByText('Local')).toBeTruthy()
		expect(within(roles).getAllByText('Comme le Rédacteur')).toHaveLength(2)
		expect(within(roles).queryByRole('combobox')).toBeNull()
		expect(within(roles).getByText(/Seuls les admins/)).toBeTruthy()
	})

	it('presents the steps as settings, not as agents', async () => {
		await open({
			'GET /api/v1/providers': ORG,
			'GET /api/v1/model-assignments': ASSIGNMENTS,
			'GET /api/v1/models': CATALOG,
		})
		const steps = await screen.findByRole('region', { name: 'Étapes' })
		const meeting = await within(steps).findByRole('region', {
			name: 'De la réunion à la tâche',
		})
		expect(within(meeting).getAllByRole('listitem')).toHaveLength(5)
		expect(within(meeting).getByText(/Extrait le texte d'un PDF/)).toBeTruthy()
		const writer = within(meeting)
			.getByText('Rédacteur')
			.closest('li') as HTMLElement
		expect(
			within(writer).getByRole('combobox', { name: 'Modèle : Rédacteur' }),
		).toBeTruthy()
		expect(
			within(writer).getByRole('combobox', {
				name: 'Modèle de repli : Rédacteur',
			}),
		).toBeTruthy()
		expect(steps.querySelector('svg')).toBeNull()
		expect(steps.textContent).not.toMatch(/agent/i)
	})

	it('lets an admin change the model of a role and saves every role', async () => {
		const user = userEvent.setup()
		const fetchMock = await open({
			'GET /api/v1/providers': ORG,
			'GET /api/v1/model-assignments': ASSIGNMENTS,
			'GET /api/v1/models': CATALOG,
			'PUT /api/v1/model-assignments': ASSIGNMENTS,
		})
		const writer = await screen.findByRole('combobox', {
			name: 'Modèle : Rédacteur',
		})
		await within(writer).findByRole('option', { name: 'claude-opus-5-5' })
		await user.selectOptions(writer, 'anthropic|claude-opus-5-5')
		await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
		expect(await screen.findByText('Modèles enregistrés')).toBeTruthy()
		expect(calls(fetchMock, 'PUT')).toEqual([
			{
				path: '/api/v1/model-assignments',
				body: {
					extractor: { provider: 'anthropic', model: 'claude-haiku-5-5' },
					judge: { provider: 'anthropic', model: 'claude-haiku-5-5' },
					writer: { provider: 'anthropic', model: 'claude-opus-5-5' },
					embeddings: { provider: 'openai_compatible', model: 'bge-m3' },
					captain: null,
					integrator: null,
					reader: null,
					router: null,
					transcriber: null,
					executor: 'claude-sonnet-5-5',
				},
			},
		])
	})

	it('offers the sticky and most-remaining strategies', async () => {
		const user = userEvent.setup()
		const fetchMock = await open({
			'GET /api/v1/providers': ORG,
			'PUT /api/v1/providers/anthropic/routing': {
				status: 204,
				body: undefined,
			},
		})
		const select = await screen.findByLabelText('Stratégie Anthropic')
		await user.selectOptions(select, 'sticky')
		await user.selectOptions(select, 'most_remaining')
		await vi.waitFor(() => expect(calls(fetchMock, 'PUT')).toHaveLength(2))
		expect(calls(fetchMock, 'PUT').map((call) => call.body)).toEqual([
			{ strategy: 'sticky' },
			{ strategy: 'most_remaining' },
		])
	})

	it('lets an admin pick a fallback model per chat role and saves the chain', async () => {
		const user = userEvent.setup()
		const fetchMock = await open({
			'GET /api/v1/providers': ORG,
			'GET /api/v1/model-assignments': ASSIGNMENTS,
			'GET /api/v1/models': CATALOG,
			'PUT /api/v1/model-assignments': ASSIGNMENTS,
		})
		const fallback = await screen.findByRole('combobox', {
			name: 'Modèle de repli : Rédacteur',
		})
		await within(fallback).findByRole('option', { name: 'claude-opus-5-5' })
		expect(
			screen.queryByRole('combobox', {
				name: 'Modèle de repli : Recherche',
			}),
		).toBeNull()
		await user.selectOptions(fallback, 'anthropic|claude-opus-5-5')
		await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
		expect(await screen.findByText('Modèles enregistrés')).toBeTruthy()
		expect(calls(fetchMock, 'PUT')[0]?.body.fallbacks).toEqual({
			writer: [{ provider: 'anthropic', model: 'claude-opus-5-5' }],
		})
	})

	it('hides the models of providers without a key, except the saved choice', async () => {
		const openai = CATALOG.models.slice(0, 1).map((model) => ({
			...model,
			id: 'gpt-6-mini',
			provider: 'openai' as const,
		}))
		await open({
			'GET /api/v1/providers': ORG,
			'GET /api/v1/me/providers': { providers: [] },
			'GET /api/v1/harnesses': HARNESS_LIST,
			'GET /api/v1/model-assignments': {
				assignments: {
					...ASSIGNMENTS.assignments,
					writer: { provider: 'openai', model: 'gpt-6-sol' },
					executor: 'devstral-2',
				},
			},
			'GET /api/v1/models': {
				...CATALOG,
				models: [...CATALOG.models, ...openai],
			},
		})
		const writer = (await screen.findByRole('combobox', {
			name: 'Modèle : Rédacteur',
		})) as HTMLSelectElement
		await within(writer).findByRole('option', { name: 'claude-opus-5-5' })
		expect(writer.value).toBe('openai|gpt-6-sol')
		expect(
			within(writer).getByRole('option', { name: 'gpt-6-sol (indisponible)' }),
		).toBeTruthy()
		expect(
			within(writer).queryByRole('option', { name: 'gpt-6-mini' }),
		).toBeNull()
		expect(
			within(
				screen.getByRole('combobox', { name: 'Modèle de repli : Rédacteur' }),
			).queryByRole('option', { name: 'gpt-6-mini' }),
		).toBeNull()
		const executor = screen.getByRole('combobox', {
			name: 'Modèle : Exécutant',
		})
		expect(
			within(executor)
				.getAllByRole('option')
				.map((option) => option.textContent),
		).toEqual([
			'Modèle par défaut du harnais',
			'devstral-2 (indisponible)',
			'claude-opus-5',
			'claude-sonnet-5-5',
			'claude-haiku-5-5',
		])
		const embeddings = screen.getByRole('combobox', {
			name: 'Modèle : Recherche',
		})
		expect(
			within(embeddings).getByRole('option', { name: 'bge-m3' }),
		).toBeTruthy()
		expect(screen.getAllByText('Aucune clé pour ce fournisseur')).toHaveLength(
			2,
		)
	})

	it('shows a refused save and lets the admin cancel', async () => {
		const user = userEvent.setup()
		await open({
			'GET /api/v1/providers': ORG,
			'GET /api/v1/model-assignments': ASSIGNMENTS,
			'GET /api/v1/models': CATALOG,
			'PUT /api/v1/model-assignments': {
				status: 422,
				body: { code: 'invalid', message: 'bad', status: 422 },
			},
		})
		const writer = (await screen.findByRole('combobox', {
			name: 'Modèle : Rédacteur',
		})) as HTMLSelectElement
		await within(writer).findByRole('option', { name: 'claude-opus-5-5' })
		await user.selectOptions(writer, 'anthropic|claude-opus-5-5')
		await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
		expect(await screen.findByText(/Choix refusé/)).toBeTruthy()
		await user.click(screen.getByRole('button', { name: 'Annuler' }))
		expect(writer.value).toBe('anthropic|claude-sonnet-5-5')
		expect(screen.queryByRole('button', { name: 'Enregistrer' })).toBeNull()
	})

	it('says when the roles cannot be loaded', async () => {
		await open({
			'GET /api/v1/providers': ORG,
			'GET /api/v1/model-assignments': {
				status: 500,
				body: { code: 'boom', message: 'boom', status: 500 },
			},
		})
		expect(
			await screen.findByText('Impossible de charger les modèles des étapes.'),
		).toBeTruthy()
	})

	it('opens the key dialog of a provider from the add menu', async () => {
		const user = userEvent.setup()
		await open({ 'GET /api/v1/providers': ORG })
		await user.click(
			await screen.findByRole('button', { name: /Ajouter un fournisseur/ }),
		)
		await user.click(await screen.findByRole('menuitem', { name: 'Mistral' }))
		expect(
			await screen.findByRole('heading', { name: 'Ajouter une clé Mistral' }),
		).toBeTruthy()
	})
})
