import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderAtPath } from '#/components/layout/test-router'
import { AGENT_TABS } from '#/domain/agent-team/agent-tabs'
import { AgentSidebarView } from '#/domain/agent-team/ui/agent-sidebar-view'

const CRUMBS = [{ label: 'Agents', to: '/agents' }, { label: 'Dev' }]

describe('agent sidebar', () => {
	it('lists every section in order with the active one marked', async () => {
		await renderAtPath(
			<AgentSidebarView agentId="a-dev" active="skills" crumbs={CRUMBS} />,
			'/agents/a-dev/skills',
		)
		const nav = screen.getByRole('navigation', { name: "Sections de l'agent" })
		const links = within(nav).getAllByRole('link')
		expect(links.map((link) => link.textContent)).toEqual([
			...AGENT_TABS.map((tab) => tab.label),
			'Audit →',
		])
		expect(
			links
				.filter((link) => link.getAttribute('aria-current') === 'page')
				.map((link) => link.textContent),
		).toEqual(['Compétences'])
		expect(links.at(-1)?.getAttribute('href')).toBe('/audit/runs')
	})

	it('marks the overview when the path names no section', async () => {
		await renderAtPath(
			<AgentSidebarView agentId="a-dev" active="overview" crumbs={CRUMBS} />,
			'/agents/a-dev',
		)
		expect(
			screen
				.getByRole('link', { name: "Vue d'ensemble" })
				.getAttribute('aria-current'),
		).toBe('page')
	})

	it('starts with the breadcrumb back to the team', async () => {
		await renderAtPath(
			<AgentSidebarView agentId="a-dev" active="overview" crumbs={CRUMBS} />,
			'/agents/a-dev',
		)
		const trail = screen.getByRole('navigation', { name: "Fil d'Ariane" })
		expect(
			within(trail).getByRole('link', { name: 'Agents' }).getAttribute('href'),
		).toBe('/agents')
		expect(within(trail).getByText('Dev').getAttribute('aria-current')).toBe(
			'page',
		)
	})

	it('keeps the breadcrumb but no section when the agent cannot be loaded', async () => {
		await renderAtPath(
			<AgentSidebarView
				agentId="a-dev"
				active="overview"
				crumbs={CRUMBS}
				sections={false}
			/>,
			'/agents/a-dev',
		)
		expect(screen.getByRole('link', { name: 'Agents' })).toBeTruthy()
		expect(screen.queryByRole('link', { name: 'Runtime' })).toBeNull()
	})
})
