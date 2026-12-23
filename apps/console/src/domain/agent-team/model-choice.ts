import type { Harness } from '#/domain/agent-team/harness'
import type { ProviderList } from '#/domain/providers/hooks/use-provider-list'
import { type Provider, providerLabel } from '#/domain/providers/model'

export interface ModelChoice {
	model: string
	providerKey: string
}

export interface ModelChoiceGroup {
	providerKey: string
	label: string
	models: ReadonlyArray<string>
}

export const NO_PROVIDER_LABEL = 'Aucun fournisseur choisi'

export function choiceValue({ model, providerKey }: ModelChoice): string {
	return providerKey ? `${providerKey}|${model}` : model
}

export function parseChoice(value: string): ModelChoice {
	const cut = value.indexOf('|')
	return cut < 0
		? { model: value, providerKey: '' }
		: { model: value.slice(cut + 1), providerKey: value.slice(0, cut) }
}

export function modelChoiceGroups(
	harnesses: ReadonlyArray<Harness>,
	providers: ReadonlyArray<Provider>,
): ReadonlyArray<ModelChoiceGroup> {
	return providers
		.filter((provider) => provider.enabled)
		.map((provider) => ({
			providerKey: provider.id,
			label: providerLabel(provider),
			models: harnesses
				.filter((harness) => harness.provider === provider.kind)
				.flatMap((harness) => harness.models),
		}))
		.filter((group) => group.models.length > 0)
}

export function firstChoice(
	harnesses: ReadonlyArray<Harness>,
	providers: ReadonlyArray<Provider>,
): ModelChoice {
	for (const provider of providers) {
		const harness = harnesses.find((h) => h.provider === provider.kind)
		if (provider.enabled && harness) {
			return { model: harness.default_model, providerKey: provider.id }
		}
	}
	return { model: '', providerKey: '' }
}

export function currentProviderLabel(
	providerKey: string,
	{ providers, loading }: ProviderList,
): string {
	if (!providerKey) return NO_PROVIDER_LABEL
	const provider = providers.find((candidate) => candidate.id === providerKey)
	if (provider) {
		return provider.enabled
			? providerLabel(provider)
			: `${providerLabel(provider)} · désactivé`
	}
	return loading
		? 'Chargement du fournisseur…'
		: "Fournisseur d'une autre personne, ou supprimé"
}

export function withCurrentChoice(
	groups: ReadonlyArray<ModelChoiceGroup>,
	current: ModelChoice,
	list: ProviderList,
): ReadonlyArray<ModelChoiceGroup> {
	const listed = groups.some(
		(group) =>
			group.providerKey === current.providerKey &&
			group.models.includes(current.model),
	)
	if (listed || !current.model) return groups
	return [
		{
			providerKey: current.providerKey,
			label: `Choix actuel · ${currentProviderLabel(current.providerKey, list)}`,
			models: [current.model],
		},
		...groups,
	]
}

export function choiceItems(groups: ReadonlyArray<ModelChoiceGroup>) {
	return groups.map((group) => ({
		label: group.label,
		options: group.models.map((model) => ({
			value: choiceValue({ model, providerKey: group.providerKey }),
			label: model,
			keywords: group.label,
		})),
	}))
}

export function lacksProvider(
	agent: {
		archived: boolean
		config?: Readonly<Record<string, unknown>> | null | undefined
	},
	providers: ReadonlyArray<Provider>,
): boolean {
	if (agent.archived) return false
	const { providerKey, fallbackProviderKey } = agent.config ?? {}
	if (!providerKey) return true
	return [providerKey, fallbackProviderKey]
		.filter(Boolean)
		.every(
			(key) =>
				providers.find((provider) => provider.id === key)?.enabled === false,
		)
}
