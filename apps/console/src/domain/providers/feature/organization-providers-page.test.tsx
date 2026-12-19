import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Schemas } from '#/api/api.client'
import { renderAtPath } from '#/components/layout/test-router'
import { OrganizationProvidersPage } from '#/domain/providers/feature/organization-providers-page'
import { clearAuth } from '#/store/auth.store'
import { mockApi, withQueryClient } from '#/test-utils/api-mock'
import { keyResponse } from '#/test-utils/harnesses'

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
			await screen.findByRole('button', { name: 'Ajouter une clé' }),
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
})
