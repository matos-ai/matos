import type { Schemas } from '#/api/api.client'
import type { ProviderKind } from '#/domain/providers/model'

export type Assignments = Schemas.ModelAssignmentsDto
export type RoleKey = keyof Assignments
type Capability = 'chat' | 'embeddings' | 'transcription' | 'ocr'

export interface RoleSpec {
	key: RoleKey
	label: string
	need: string
	/** `harness` : l'Exécutant tourne dans un harnais de code, pas chez un fournisseur. */
	capability: Capability | 'harness'
	/** Sans choix, le rôle prend ce repli ; `null` : il reste sans modèle. Absent : choix obligatoire. */
	unset?: string
}

export const ROLE_SPECS: ReadonlyArray<RoleSpec> = [
	{
		key: 'captain',
		label: 'Capitaine',
		need: 'Chat avec outils',
		capability: 'chat',
		unset: 'Comme le Rédacteur',
	},
	{
		key: 'extractor',
		label: 'Extracteur',
		need: 'Lecture longue, citations',
		capability: 'chat',
	},
	{
		key: 'writer',
		label: 'Rédacteur',
		need: 'Écriture structurée',
		capability: 'chat',
	},
	{
		key: 'judge',
		label: 'Juge',
		need: 'Doublons et arbitrages',
		capability: 'chat',
	},
	{
		key: 'router',
		label: 'Routeur',
		need: "Choix de l'agent d'une tâche",
		capability: 'chat',
		unset: 'Aucun : le Généraliste reçoit les tâches',
	},
	{
		key: 'integrator',
		label: 'Intégrateur',
		need: 'Actions dans les outils connectés',
		capability: 'chat',
		unset: 'Comme le Rédacteur',
	},
	{
		key: 'executor',
		label: 'Exécutant',
		need: 'Harnais de code',
		capability: 'harness',
		unset: 'Modèle par défaut du harnais',
	},
	{
		key: 'reader',
		label: 'Lecteur',
		need: 'Lecture de documents, Mistral seulement',
		capability: 'ocr',
		unset: 'Aucun',
	},
	{
		key: 'transcriber',
		label: 'Transcripteur',
		need: 'Transcription audio',
		capability: 'transcription',
		unset: 'Aucun',
	},
	{
		key: 'embeddings',
		label: 'Recherche',
		need: 'Embeddings pour retrouver le contexte',
		capability: 'embeddings',
	},
]

export type RoleDraft = Readonly<Record<RoleKey, string>>

const SEPARATOR = '|'

export function encodeRef(ref: Schemas.ModelRefDto): string {
	return `${ref.provider}${SEPARATOR}${ref.model}`
}

export function decodeRef(value: string): Schemas.ModelRefDto | null {
	const at = value.indexOf(SEPARATOR)
	if (at <= 0) return null
	return {
		provider: value.slice(0, at) as ProviderKind,
		model: value.slice(at + 1),
	}
}

export function draftOf(
	assignments: Assignments | null | undefined,
): RoleDraft {
	const draft = {} as Record<RoleKey, string>
	for (const { key } of ROLE_SPECS) {
		const value = assignments?.[key]
		draft[key] =
			value == null ? '' : typeof value === 'string' ? value : encodeRef(value)
	}
	return draft
}

/** Rôles obligatoires encore sans modèle. */
export function missingRoles(draft: RoleDraft): RoleSpec[] {
	return ROLE_SPECS.filter(
		(spec) => spec.unset === undefined && !draft[spec.key],
	)
}

export function assignmentsOf(draft: RoleDraft): Assignments | null {
	const ref = (key: RoleKey) => decodeRef(draft[key])
	const extractor = ref('extractor')
	const judge = ref('judge')
	const writer = ref('writer')
	const embeddings = ref('embeddings')
	if (!extractor || !judge || !writer || !embeddings) return null
	return {
		extractor,
		judge,
		writer,
		embeddings,
		captain: ref('captain'),
		integrator: ref('integrator'),
		router: ref('router'),
		reader: ref('reader'),
		transcriber: ref('transcriber'),
		...(draft.executor ? { executor: draft.executor } : {}),
	}
}

export interface ModelOption {
	value: string
	model: string
}

export interface ModelGroup {
	label: string
	options: ReadonlyArray<ModelOption>
}

/** Modèles du catalogue qui savent tenir le rôle, groupés par fournisseur. */
export function catalogGroups(
	spec: RoleSpec,
	models: ReadonlyArray<Schemas.ModelResponse>,
	providerName: (kind: ProviderKind) => string,
): ModelGroup[] {
	if (spec.capability === 'harness') return []
	const capability = spec.capability
	const groups = new Map<ProviderKind, ModelOption[]>()
	for (const model of models) {
		if (!model.capabilities[capability]) continue
		if (spec.key === 'reader' && model.provider !== 'mistral') continue
		if (spec.key === 'transcriber' && model.provider === 'anthropic') continue
		const options = groups.get(model.provider) ?? []
		options.push({
			value: encodeRef({ provider: model.provider, model: model.id }),
			model: model.id,
		})
		groups.set(model.provider, options)
	}
	return [...groups].map(([kind, options]) => ({
		label: providerName(kind),
		options,
	}))
}

export function harnessGroups(
	harnesses: ReadonlyArray<Schemas.HarnessResponse>,
): ModelGroup[] {
	return harnesses.map((harness) => ({
		label: harness.name,
		options: harness.models.map((model) => ({ value: model, model })),
	}))
}

/** Le modèle choisi s'il manque au catalogue, pour ne jamais l'effacer en silence. */
export function withCurrent(
	groups: ReadonlyArray<ModelGroup>,
	current: string,
): ReadonlyArray<ModelGroup> {
	if (!current) return groups
	if (groups.some((g) => g.options.some((o) => o.value === current)))
		return groups
	const model = decodeRef(current)?.model ?? current
	return [
		{ label: 'Choix actuel', options: [{ value: current, model }] },
		...groups,
	]
}

export function describeAssignmentsError(error: unknown): string {
	const status = (error as { status?: number } | null)?.status
	if (status === 403) return 'Seuls les admins changent ces choix.'
	if (status === 422)
		return "Choix refusé : un fournisseur n'annonce pas ce modèle, ou le modèle ne sait pas tenir ce rôle."
	return "L'enregistrement a échoué. Réessaie."
}
