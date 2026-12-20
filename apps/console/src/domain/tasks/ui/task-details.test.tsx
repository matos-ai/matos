import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderAtPath } from '#/components/layout/test-router'
import { toTask } from '#/domain/tasks/model'
import { card } from '#/domain/tasks/test-fixtures'
import {
	TaskDetails,
	type TaskDetailsProps,
} from '#/domain/tasks/ui/task-details'

const ID = '11111111-aaaa-4000-8000-000000000001'

const props = (extra: Partial<TaskDetailsProps> = {}): TaskDetailsProps => ({
	task: toTask(card(ID, { repositories: ['acme/site'], priority: 'urgent' })),
	agent: { name: 'Exécutant', hue: 124, model: 'claude-test' },
	author: 'Nathaël',
	parentShortId: null,
	subtasks: [],
	startedAt: null,
	usage: null,
	grants: { repositories: 2, connectors: 0 },
	pendingDecisions: 0,
	...extra,
})

const show = (extra: Partial<TaskDetailsProps> = {}) =>
	renderAtPath(<TaskDetails {...props(extra)} />, '/', ['/audit/{-$tab}'])

describe('TaskDetails', () => {
	it('lists the properties of the task', async () => {
		await show()
		const panel = screen.getByRole('complementary', {
			name: 'Détails de la tâche',
		})
		const value = (label: string) =>
			within(panel).getByText(label).nextElementSibling?.textContent
		expect(value('Agent')).toBe('Exécutant')
		expect(value('Modèle')).toBe('claude-test')
		expect(value('Dépôt')).toBe('acme/site')
		expect(value('Priorité')).toBe('Urgente')
		expect(value('Origine')).toBe('Nathaël')
		expect(within(panel).queryByText('Jetons')).toBeNull()
	})

	it('shows the usage of the running run', async () => {
		await show({ usage: { tokens: 41_200, costMicros: 420_000 } })
		expect(screen.getByText('41,2 k')).toBeTruthy()
		expect(screen.getByText('Coût')).toBeTruthy()
	})

	it('derives the guardrails from the grants and the pending decisions', async () => {
		await show({ pendingDecisions: 2 })
		expect(screen.getByText('Accès limité à 2 dépôts autorisés')).toBeTruthy()
		expect(screen.getByText('Aucun connecteur autorisé')).toBeTruthy()
		expect(screen.getByText('2 décisions attendent ton accord')).toBeTruthy()
	})

	it('says nothing runs without an agent', async () => {
		await show({ agent: null, grants: null })
		expect(screen.getByText('Non assignée')).toBeTruthy()
		expect(
			screen.getByText("Aucun agent assigné : rien ne s'exécute"),
		).toBeTruthy()
	})
})
