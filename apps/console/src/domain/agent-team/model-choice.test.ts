import { describe, expect, it } from 'vitest'
import {
	choiceValue,
	currentProviderLabel,
	firstChoice,
	lacksProvider,
	modelChoiceGroups,
	NO_PROVIDER_LABEL,
	parseChoice,
	withCurrentChoice,
} from '#/domain/agent-team/model-choice'
import type { Provider } from '#/domain/providers/model'
import { HARNESS_LIST, keyResponse } from '#/test-utils/harnesses'

const PERSO: Provider = {
	id: 'p1',
	name: 'Perso',
	type: 'claude_code',
	kind: 'anthropic',
	scope: 'personal',
	enabled: true,
	key: keyResponse('anthropic', { id: 'p1' }),
}
const TEAM: Provider = {
	...PERSO,
	id: 'o1',
	name: 'Équipe',
	type: 'anthropic',
	scope: 'organization',
}
const OFF: Provider = { ...TEAM, id: 'off', enabled: false }
const LOCAL: Provider = {
	...TEAM,
	id: 'local',
	type: 'openai_compatible',
	kind: 'openai_compatible',
}
const { harnesses } = HARNESS_LIST

describe('model choice', () => {
	it('lists the models of each provider an agent can use', () => {
		const groups = modelChoiceGroups(harnesses, [TEAM, PERSO, OFF, LOCAL])
		expect(groups.map((group) => [group.providerKey, group.label])).toEqual([
			['o1', 'Équipe · Anthropic API (organisation)'],
			['p1', 'Perso · Claude Code (personnel)'],
		])
		expect(groups[0]?.models).toEqual(harnesses[0]?.models)
		expect(modelChoiceGroups(harnesses, [])).toEqual([])
	})

	it('starts on the default model of the first usable provider', () => {
		expect(firstChoice(harnesses, [LOCAL, OFF, PERSO])).toEqual({
			model: 'claude-sonnet-5-5',
			providerKey: 'p1',
		})
		expect(firstChoice(harnesses, [OFF])).toEqual({
			model: '',
			providerKey: '',
		})
	})

	it('reads back the choice it wrote', () => {
		for (const choice of [
			{ model: 'claude-sonnet-5-5', providerKey: 'p1' },
			{ model: 'claude-sonnet-5-5', providerKey: '' },
			{ model: '', providerKey: '' },
		]) {
			expect(parseChoice(choiceValue(choice))).toEqual(choice)
		}
	})

	it('keeps the current choice visible when no provider offers it', () => {
		const current = { model: 'claude-sonnet-5-5', providerKey: '' }
		const list = { providers: [TEAM], loading: false }
		const groups = modelChoiceGroups(harnesses, list.providers)
		expect(withCurrentChoice(groups, current, list)[0]).toEqual({
			providerKey: '',
			label: `Choix actuel · ${NO_PROVIDER_LABEL}`,
			models: ['claude-sonnet-5-5'],
		})
		expect(
			withCurrentChoice(groups, { ...current, providerKey: 'o1' }, list),
		).toBe(groups)
	})

	it('says which provider serves the agent', () => {
		const label = (providerKey: string, loading = false) =>
			currentProviderLabel(providerKey, { providers: [PERSO, OFF], loading })
		expect(label('')).toBe(NO_PROVIDER_LABEL)
		expect(label('p1')).toBe('Perso · Claude Code (personnel)')
		expect(label('off')).toBe(
			'Équipe · Anthropic API (organisation) · désactivé',
		)
		expect(label('gone')).toBe("Fournisseur d'une autre personne, ou supprimé")
		expect(label('gone', true)).toBe('Chargement du fournisseur…')
	})

	it('flags an agent that no provider can serve', () => {
		const lacks = (config: Record<string, unknown>, archived = false) =>
			lacksProvider({ archived, config }, [TEAM, OFF])
		expect(lacks({})).toBe(true)
		expect(lacks({ providerKey: '', fallbackProviderKey: 'o1' })).toBe(true)
		expect(lacks({}, true)).toBe(false)
		expect(lacks({ providerKey: 'o1' })).toBe(false)
		expect(lacks({ providerKey: 'off' })).toBe(true)
		expect(lacks({ providerKey: 'off', fallbackProviderKey: 'o1' })).toBe(false)
		expect(lacks({ providerKey: 'someone-else' })).toBe(false)
	})
})
