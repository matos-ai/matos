import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Schemas } from '#/api/api.client'
import { renderAtPath } from '#/components/layout/test-router'
import { ProvidersPage } from '#/domain/providers/feature/providers-page'
import { clearAuth } from '#/store/auth.store'
import { mockApi, withQueryClient } from '#/test-utils/api-mock'
import { keyResponse } from '#/test-utils/harnesses'

const SECRET = 'sk-ant-super-secret-1234'

function group(
	kind: Schemas.ProviderKindDto,
	keys: Schemas.KeyResponse[],
	extra: Partial<Schemas.UserProviderGroupResponse> = {},
): Schemas.UserProviderGroupResponse {
	return {
		kind,
		strategy: 'priority',
		keys,
		default_model: 'claude-sonnet-5-5',
		is_default: false,
		...extra,
	}
}

const ANTHROPIC = group(
	'anthropic',
	[
		keyResponse('anthropic', { id: 'k1', label: 'Perso', priority: 0 }),
		keyResponse('anthropic', {
			id: 'k2',
			label: 'Secours',
			preview: 'wxyz',
			priority: 5,
			cooldown_until: '2999-01-01T00:00:00Z',
		}),
	],
	{ is_default: true },
)
const MISTRAL = group(
	'mistral',
	[keyResponse('mistral', { id: 'k3', preview: 'mmmm' })],
	{ default_model: 'mistral-large-latest' },
)

const NO_CONTENT = { status: 204, body: undefined }

async function open(routes: Parameters<typeof mockApi>[0]) {
	const fetchMock = mockApi(routes)
	await renderAtPath(withQueryClient(<ProvidersPage />), '/providers')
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

const card = (name: string) => screen.findByRole('article', { name })

afterEach(() => {
	vi.unstubAllGlobals()
	clearAuth()
})

describe('ProvidersPage', () => {
	it('lists the keys of a provider with priority, preview and pause', async () => {
		await open({
			'GET /api/v1/me/providers': { providers: [ANTHROPIC, MISTRAL] },
		})
		const anthropic = await card('Anthropic')
		expect(within(anthropic).getByText('Connecté')).toBeTruthy()
		expect(within(anthropic).getByText('Par défaut')).toBeTruthy()
		expect(within(anthropic).getByText('claude-sonnet-5-5')).toBeTruthy()
		const first = within(anthropic).getByRole('listitem', { name: 'Perso' })
		expect(within(first).getByText('••••abcd')).toBeTruthy()
		expect(within(first).getByText('Priorité 0')).toBeTruthy()
		expect(within(first).getByText('Jamais utilisée')).toBeTruthy()
		expect(within(first).queryByText(/En pause/)).toBeNull()
		const second = within(anthropic).getByRole('listitem', { name: 'Secours' })
		expect(within(second).getByText('Priorité 5')).toBeTruthy()
		expect(within(second).getByText(/En pause jusqu'à/)).toBeTruthy()
		const openai = await card('Compatible OpenAI')
		expect(within(openai).getByText('Non configuré')).toBeTruthy()
		expect(within(openai).getByText('Auto-hébergé')).toBeTruthy()
	})

	it('explains the empty state', async () => {
		await open({ 'GET /api/v1/me/providers': { providers: [] } })
		expect(await screen.findByText('Aucun fournisseur connecté')).toBeTruthy()
		expect(
			screen.getAllByRole('button', { name: 'Ajouter une clé' }),
		).toHaveLength(5)
	})

	it('shows a load error', async () => {
		await open({
			'GET /api/v1/me/providers': {
				status: 500,
				body: { code: 'boom', message: 'boom', status: 500 },
			},
		})
		expect(
			await screen.findByText('Impossible de charger vos fournisseurs.'),
		).toBeTruthy()
	})

	it('adds the first key and sets the preference with the chosen model', async () => {
		const user = userEvent.setup()
		const fetchMock = await open({
			'GET /api/v1/me/providers': { providers: [] },
			'POST /api/v1/me/providers/anthropic/keys': {
				status: 201,
				body: keyResponse('anthropic'),
			},
			'PUT /api/v1/me/providers/anthropic/preferences': {
				default_model: 'claude-sonnet-5-5',
				is_default: true,
				kind: 'anthropic',
			},
		})
		await user.click(
			within(await card('Anthropic')).getByRole('button', {
				name: 'Ajouter une clé',
			}),
		)
		const key = screen.getByLabelText('Clé API') as HTMLInputElement
		expect(key.type).toBe('password')
		await user.type(key, SECRET)
		await user.type(screen.getByLabelText('Libellé'), 'Perso')
		await user.type(screen.getByLabelText(/Priorité/), '3')
		await user.type(
			screen.getByLabelText('Modèle par défaut'),
			'claude-sonnet-5-5',
		)
		await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
		expect(await screen.findByText('Anthropic : clé ajoutée')).toBeTruthy()
		expect(calls(fetchMock, 'POST')[0]).toEqual({
			path: '/api/v1/me/providers/anthropic/keys',
			body: { label: 'Perso', api_key: SECRET, priority: 3 },
		})
		expect(calls(fetchMock, 'PUT')).toEqual([
			{
				path: '/api/v1/me/providers/anthropic/preferences',
				body: { default_model: 'claude-sonnet-5-5', is_default: true },
			},
		])
		expect(document.body.innerHTML).not.toContain(SECRET)
	})

	it('adds a second key without asking for a model nor touching preferences', async () => {
		const user = userEvent.setup()
		const fetchMock = await open({
			'GET /api/v1/me/providers': { providers: [ANTHROPIC] },
			'POST /api/v1/me/providers/anthropic/keys': {
				status: 201,
				body: keyResponse('anthropic', { id: 'k9' }),
			},
		})
		await user.click(
			within(await card('Anthropic')).getByRole('button', {
				name: 'Ajouter une clé',
			}),
		)
		expect(screen.queryByLabelText('Modèle par défaut')).toBeNull()
		await user.type(screen.getByLabelText('Clé API'), SECRET)
		await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
		expect(await screen.findByText('Anthropic : clé ajoutée')).toBeTruthy()
		expect(calls(fetchMock, 'PUT')).toEqual([])
	})

	it('requires a base url for the OpenAI-compatible kind', async () => {
		const user = userEvent.setup()
		const fetchMock = await open({
			'GET /api/v1/me/providers': { providers: [] },
		})
		await user.click(
			within(await card('Compatible OpenAI')).getByRole('button', {
				name: 'Ajouter une clé',
			}),
		)
		await user.type(screen.getByLabelText('Modèle par défaut'), 'm')
		await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
		expect(await screen.findByText(/URL de base doit commencer/)).toBeTruthy()
		expect(calls(fetchMock, 'POST')).toHaveLength(0)
	})

	it('rejects a priority above 100 before calling the API', async () => {
		const user = userEvent.setup()
		const fetchMock = await open({
			'GET /api/v1/me/providers': { providers: [ANTHROPIC] },
		})
		await user.click(
			within(await card('Anthropic')).getByRole('button', {
				name: 'Ajouter une clé',
			}),
		)
		await user.type(screen.getByLabelText('Clé API'), SECRET)
		await user.type(screen.getByLabelText(/Priorité/), '101')
		await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
		expect(await screen.findByText(/entre 0 et 100/)).toBeTruthy()
		expect(calls(fetchMock, 'POST')).toHaveLength(0)
	})

	it('shows the API error when the save is refused', async () => {
		const user = userEvent.setup()
		await open({
			'GET /api/v1/me/providers': { providers: [ANTHROPIC] },
			'POST /api/v1/me/providers/anthropic/keys': {
				status: 422,
				body: { code: 'invalid', message: 'bad', status: 422 },
			},
		})
		await user.click(
			within(await card('Anthropic')).getByRole('button', {
				name: 'Ajouter une clé',
			}),
		)
		await user.type(screen.getByLabelText('Clé API'), SECRET)
		await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
		expect(await screen.findByText(/Paramètres refusés/)).toBeTruthy()
	})

	it('toggles a key enabled state', async () => {
		const user = userEvent.setup()
		const fetchMock = await open({
			'GET /api/v1/me/providers': { providers: [ANTHROPIC] },
			'PATCH /api/v1/me/providers/keys/k1': keyResponse('anthropic', {
				id: 'k1',
				enabled: false,
			}),
		})
		await user.click(
			await screen.findByRole('switch', { name: 'Activer Perso' }),
		)
		expect(await screen.findByText('Clé désactivée')).toBeTruthy()
		expect(calls(fetchMock, 'PATCH')).toEqual([
			{ path: '/api/v1/me/providers/keys/k1', body: { enabled: false } },
		])
	})

	it('changes the priority and label of a key', async () => {
		const user = userEvent.setup()
		const fetchMock = await open({
			'GET /api/v1/me/providers': { providers: [ANTHROPIC] },
			'PATCH /api/v1/me/providers/keys/k2': keyResponse('anthropic', {
				id: 'k2',
			}),
		})
		await user.click(
			await screen.findByRole('button', { name: 'Modifier Secours' }),
		)
		expect(screen.queryByLabelText('Clé API')).toBeNull()
		const priority = screen.getByLabelText(/Priorité/) as HTMLInputElement
		expect(priority.value).toBe('5')
		await user.clear(priority)
		await user.type(priority, '9')
		await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
		expect(await screen.findByText('Clé modifiée')).toBeTruthy()
		expect(calls(fetchMock, 'PATCH')).toEqual([
			{
				path: '/api/v1/me/providers/keys/k2',
				body: { label: 'Secours', priority: 9 },
			},
		])
	})

	it('changes the routing strategy', async () => {
		const user = userEvent.setup()
		const fetchMock = await open({
			'GET /api/v1/me/providers': { providers: [ANTHROPIC] },
			'PUT /api/v1/me/providers/anthropic/routing': NO_CONTENT,
		})
		await user.selectOptions(
			await screen.findByLabelText('Stratégie Anthropic'),
			'round_robin',
		)
		expect(await screen.findByText(/stratégie enregistrée/)).toBeTruthy()
		expect(calls(fetchMock, 'PUT')).toEqual([
			{
				path: '/api/v1/me/providers/anthropic/routing',
				body: { strategy: 'round_robin' },
			},
		])
	})

	it('tests a key and shows the verdict', async () => {
		const user = userEvent.setup()
		await open({
			'GET /api/v1/me/providers': { providers: [ANTHROPIC] },
			'POST /api/v1/me/providers/keys/k1/test': {
				ok: false,
				error: 'clé rejetée',
				models: [],
			},
		})
		await user.click(
			await screen.findByRole('button', { name: 'Tester Perso' }),
		)
		expect(await screen.findByText('clé rejetée')).toBeTruthy()
	})

	it('deletes one key after confirmation', async () => {
		const user = userEvent.setup()
		const fetchMock = await open({
			'GET /api/v1/me/providers': { providers: [ANTHROPIC] },
			'DELETE /api/v1/me/providers/keys/k2': NO_CONTENT,
		})
		await user.click(
			await screen.findByRole('button', { name: 'Supprimer Secours' }),
		)
		expect(calls(fetchMock, 'DELETE')).toHaveLength(0)
		await user.click(
			within(screen.getByRole('alertdialog')).getByRole('button', {
				name: 'Supprimer',
			}),
		)
		expect(await screen.findByText('Clé supprimée')).toBeTruthy()
		expect(calls(fetchMock, 'DELETE')).toEqual([
			{ path: '/api/v1/me/providers/keys/k2', body: undefined },
		])
	})

	it('sets another provider as default without resending a key', async () => {
		const user = userEvent.setup()
		const fetchMock = await open({
			'GET /api/v1/me/providers': { providers: [ANTHROPIC, MISTRAL] },
			'PUT /api/v1/me/providers/mistral/preferences': {
				default_model: 'mistral-large-latest',
				is_default: true,
				kind: 'mistral',
			},
		})
		await user.click(
			within(await card('Mistral')).getByRole('button', {
				name: 'Définir par défaut',
			}),
		)
		await waitFor(() => expect(calls(fetchMock, 'PUT')).toHaveLength(1))
		expect(calls(fetchMock, 'PUT')[0]?.body).toEqual({
			default_model: 'mistral-large-latest',
			is_default: true,
		})
	})
})
