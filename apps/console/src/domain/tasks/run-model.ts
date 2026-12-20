import {
	type Harness,
	hasUsableKey,
	keySourceOf,
} from '#/domain/agent-team/harness'
import type { ProviderGroup } from '#/domain/providers/model'

export interface ModelGroup {
	harness: string
	models: ReadonlyArray<string>
}

/** Les modèles qu'un run peut prendre : ceux des adaptateurs dont le fournisseur a une clé, la mienne ou celle de l'organisation. */
export function runModelGroups(
	harnesses: ReadonlyArray<Harness>,
	mine: ReadonlyArray<ProviderGroup> | undefined,
	org: ReadonlyArray<ProviderGroup> | 'forbidden' | undefined,
): ReadonlyArray<ModelGroup> {
	return harnesses
		.filter((harness) => hasUsableKey(keySourceOf(harness.provider, mine, org)))
		.map((harness) => ({ harness: harness.name, models: harness.models }))
}
