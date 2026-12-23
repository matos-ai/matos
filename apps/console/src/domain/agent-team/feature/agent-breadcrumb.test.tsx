import { screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderAtPath } from '#/components/layout/test-router'
import { AgentBreadcrumb } from '#/domain/agent-team/feature/agent-breadcrumb'
import { clearAuth } from '#/store/auth.store'
import { mockApi, withQueryClient } from '#/test-utils/api-mock'
import { DEV, teamRoutes } from '#/test-utils/team-agents'

const CRUMBS = [{ label: 'Agents', to: '/agents' }, { label: DEV.id }]

describe('agent breadcrumb', () => {
	afterEach(() => {
		vi.unstubAllGlobals()
		clearAuth()
	})

	it('links back to the team and names the agent once it is loaded', async () => {
		mockApi(teamRoutes(DEV))
		await renderAtPath(
			withQueryClient(<AgentBreadcrumb agentId={DEV.id} crumbs={CRUMBS} />),
			`/agents/${DEV.id}`,
		)
		const trail = await screen.findByRole('navigation', {
			name: "Fil d'Ariane",
		})
		expect(
			within(trail).getByRole('link', { name: 'Agents' }).getAttribute('href'),
		).toBe('/agents')
		expect(
			(await within(trail).findByText(DEV.name)).getAttribute('aria-current'),
		).toBe('page')
	})

	it('assigns a task to the agent from the bar', async () => {
		mockApi(teamRoutes(DEV))
		await renderAtPath(
			withQueryClient(<AgentBreadcrumb agentId={DEV.id} crumbs={CRUMBS} />),
			`/agents/${DEV.id}`,
			['/tasks/nouvelle'],
		)
		expect(
			screen
				.getByRole('link', { name: 'Assigner une tâche' })
				.getAttribute('href'),
		).toBe(`/tasks/nouvelle?agent=${DEV.id}`)
	})
})
