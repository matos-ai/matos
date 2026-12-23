import { describe, expect, it } from 'vitest'
import {
	AGENT_TAB_GROUPS,
	AGENT_TABS,
	groupOfTab,
	resolveAgentTab,
} from '#/domain/agent-team/agent-tabs'

describe('agent tabs', () => {
	it('groups the ten sections under four tabs', () => {
		expect(AGENT_TAB_GROUPS.map((group) => group.label)).toEqual([
			"Vue d'ensemble",
			'Comportement',
			'Accès',
			'Réglages',
		])
		expect(AGENT_TABS.map((tab) => tab.id)).toEqual([
			'overview',
			'instructions',
			'memory',
			'skills',
			'connectors',
			'sources',
			'perms',
			'team',
			'runtime',
			'rev',
		])
	})

	it('finds the group of a section', () => {
		expect(groupOfTab('skills').label).toBe('Comportement')
		expect(groupOfTab('rev').label).toBe('Réglages')
	})

	it('keeps the address of every section', () => {
		for (const tab of AGENT_TABS) expect(resolveAgentTab(tab.id)).toBe(tab.id)
	})

	it('falls back to overview', () => {
		expect(resolveAgentTab(undefined)).toBe('overview')
		expect(resolveAgentTab('nope')).toBe('overview')
	})

	it('maps legacy segments to connectors', () => {
		expect(resolveAgentTab('tools')).toBe('connectors')
		expect(resolveAgentTab('channels')).toBe('connectors')
	})
})
