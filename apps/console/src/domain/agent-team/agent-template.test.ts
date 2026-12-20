import { describe, expect, it } from 'vitest'
import {
	hasUsableAgent,
	wizardFromTemplate,
} from '#/domain/agent-team/agent-template'
import { buildCreateRequest } from '#/domain/agent-team/wizard'
import { AUDIT_TESTS, agentTemplate } from '#/test-utils/agent-templates'
import { HARNESS_LIST } from '#/test-utils/harnesses'
import { teamAgent } from '#/test-utils/team-agents'

describe('agent templates', () => {
	it('prefill the wizard with the template and no grant', () => {
		const state = wizardFromTemplate(AUDIT_TESTS, HARNESS_LIST.harnesses, [
			'gherkin',
			'humanizer',
		])
		expect(state).toMatchObject({
			step: 0,
			name: 'Audit des tests',
			role: 'Ingénieur',
			title: 'Repère les tests manquants.',
			adapter: 'claude-code',
			model: 'claude-sonnet-5-5',
			instr: "Tu es l'agent d'audit des tests de l'équipe.",
			skills: ['gherkin'],
			hue: 150,
			connectors: [],
			repositories: [],
		})
		const request = buildCreateRequest(state, 'audit-des-tests', ['github'])
		expect(request.hue).toBe(150)
		expect(request.connector_grants).toEqual([])
		expect(request).not.toHaveProperty('repository_grants')
	})

	it('derive the adapter from the suggested model', () => {
		const codex = agentTemplate('x', 'X', { suggested_model: 'gpt-6-mini' })
		const unknown = agentTemplate('y', 'Y', { suggested_model: 'llama-9' })
		expect(wizardFromTemplate(codex, HARNESS_LIST.harnesses, []).adapter).toBe(
			'codex',
		)
		expect(
			wizardFromTemplate(unknown, HARNESS_LIST.harnesses, []).adapter,
		).toBe('')
	})

	it('count only active specialized agents as usable', () => {
		expect(hasUsableAgent([])).toBe(false)
		expect(
			hasUsableAgent([
				teamAgent('a', 'A', { paused: true }),
				teamAgent('b', 'B', { archived: true }),
			]),
		).toBe(false)
		expect(
			hasUsableAgent([teamAgent('g', 'Généraliste', { generalist: true })]),
		).toBe(false)
		expect(hasUsableAgent([teamAgent('c', 'C')])).toBe(true)
	})
})
