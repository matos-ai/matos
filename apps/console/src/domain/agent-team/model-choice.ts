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
	provider: Provider
	models: ReadonlyArray<string>
}

export const NO_PROVIDER_LABEL = 'Aucun fournisseur choisi'

export function choiceValue({ model, providerKey }: ModelChoice): string {
	return providerKey ? `${providerKey}|${model}` : model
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
			provider,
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

export function modelLabel(id: string): string {
	return id
		.replace(/(?<=-\d+)-(?=\d+(-|$))/g, '.')
		.replace(/^gpt-/, 'GPT-')
		.split(/(?<!^GPT)-/)
		.map((word) => word.charAt(0).toUpperCase() + word.slice(1))
		.join(' ')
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

export function initialsOf(name: string): string {
	const words = name.match(/[\p{L}\p{N}]+/gu) ?? []
	const letters =
		words.length > 1
			? words.slice(0, 2).map((word) => word.charAt(0))
			: [(words[0] ?? '').slice(0, 2)]
	return letters.join('').toUpperCase()
}
