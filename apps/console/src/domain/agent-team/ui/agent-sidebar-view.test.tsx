import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderAtPath } from '#/components/layout/test-router'
import { AGENT_TABS } from '#/domain/agent-team/agent-tabs'
import { AgentSidebarView } from '#/domain/agent-team/ui/agent-sidebar-view'

const AGENT = { name: 'Dev (cycle autonome)', hue: 120 }

describe('agent sidebar', () => {
	it('lists every section in order with the active one marked', async () => {
		await renderAtPath(
			<AgentSidebarView agentId="a-dev" active="skills" agent={AGENT} />,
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
			<AgentSidebarView agentId="a-dev" active="overview" agent={AGENT} />,
			'/agents/a-dev',
		)
		expect(
			screen
				.getByRole('link', { name: "Vue d'ensemble" })
				.getAttribute('aria-current'),
		).toBe('page')
	})

	it('names the agent, and still lists the sections while it loads', async () => {
		const { unmount } = await renderAtPath(
			<AgentSidebarView agentId="a-dev" active="overview" agent={AGENT} />,
			'/agents/a-dev',
		)
		expect(screen.getByTitle('Dev (cycle autonome)')).toBeTruthy()
		unmount()
		await renderAtPath(
			<AgentSidebarView agentId="a-dev" active="overview" />,
			'/agents/a-dev',
		)
		expect(screen.getByRole('link', { name: 'Runtime' })).toBeTruthy()
	})
})
