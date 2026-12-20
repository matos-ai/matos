import type { Schemas } from '#/api/api.client'
import { formatInstantShort } from '#/lib/format'

export type ProviderKind = Schemas.ProviderKindDto

export interface ProviderSpec {
	kind: ProviderKind
	name: string
	modelPlaceholder: string
	needsBaseUrl: boolean
	keyRequired: boolean
	baseUrlHelp?: string
}

export const PROVIDER_SPECS: ReadonlyArray<ProviderSpec> = [
	{
		kind: 'anthropic',
		name: 'Anthropic',
		modelPlaceholder: 'claude-sonnet-5-5',
		needsBaseUrl: false,
		keyRequired: true,
	},
	{
		kind: 'mistral',
		name: 'Mistral',
		modelPlaceholder: 'mistral-large-latest',
		needsBaseUrl: false,
		keyRequired: true,
	},
	{
		kind: 'openai',
		name: 'OpenAI',
		modelPlaceholder: 'gpt-5.5',
		needsBaseUrl: false,
		keyRequired: true,
	},
	{
		kind: 'google',
		name: 'Google Gemini',
		modelPlaceholder: 'gemini-3.8-flash',
		needsBaseUrl: false,
		keyRequired: true,
	},
	{
		kind: 'openai_compatible',
		name: 'Compatible OpenAI',
		modelPlaceholder: 'gemini-3-flash-preview',
		needsBaseUrl: true,
		keyRequired: false,
		baseUrlHelp:
			'ex. Gemini : https://generativelanguage.googleapis.com/v1beta/openai',
	},
]

export function specOf(kind: ProviderKind): ProviderSpec {
	return PROVIDER_SPECS.find((spec) => spec.kind === kind) as ProviderSpec
}

export function providerKindLabel(kind: ProviderKind): string {
	return kind === 'openai_compatible' ? 'Auto-hébergé' : 'API'
}

export function maskedPreview(preview: string): string {
	return preview ? `••••${preview}` : 'Aucune clé'
}

export type ProviderKey = Schemas.KeyResponse
export type RoutingStrategy = Schemas.RoutingStrategyDto

export type ProviderGroup = Schemas.ProviderGroupResponse & {
	default_model?: string | null | undefined
	is_default?: boolean | undefined
}

export const STRATEGIES: ReadonlyArray<{
	value: RoutingStrategy
	label: string
}> = [
	{ value: 'priority', label: 'Priorité' },
	{ value: 'round_robin', label: 'Tourniquet' },
	{ value: 'most_remaining', label: 'Moins sollicitée' },
	{ value: 'sticky', label: 'Fidèle' },
]

export const MAX_PRIORITY = 100

export function keyTitle(key: ProviderKey): string {
	return key.label.trim() === '' ? maskedPreview(key.preview) : key.label
}

export function pausedUntil(key: ProviderKey, now: number): Date | null {
	if (!key.cooldown_until) return null
	const until = new Date(key.cooldown_until)
	return until.getTime() > now ? until : null
}

export const formatInstant = (iso: string): string => formatInstantShort(iso)

export interface KeyDraft {
	label: string
	apiKey: string
	baseUrl: string
	priority: string
	model: string
	isDefault: boolean
}

export interface KeyFormOptions {
	askModel: boolean
}

function parsePriority(raw: string): number | null | 'invalid' {
	const text = raw.trim()
	if (text === '') return null
	if (!/^\d+$/.test(text)) return 'invalid'
	const value = Number(text)
	return value > MAX_PRIORITY ? 'invalid' : value
}

const PRIORITY_ERROR = `La priorité doit être un entier entre 0 et ${MAX_PRIORITY}.`
const LABEL_ERROR = 'Le libellé fait 100 caractères au plus.'

export function validateEdit(draft: KeyDraft): string | null {
	if (draft.label.trim().length > 100) return LABEL_ERROR
	if (parsePriority(draft.priority) === 'invalid') return PRIORITY_ERROR
	return null
}

export function validateKeyDraft(
	spec: ProviderSpec,
	draft: KeyDraft,
	options: KeyFormOptions,
): string | null {
	if (spec.keyRequired && draft.apiKey.trim() === '') {
		return 'La clé API est obligatoire.'
	}
	if (spec.needsBaseUrl && !/^https?:\/\/[^\s/]+/i.test(draft.baseUrl.trim())) {
		return "L'URL de base doit commencer par https://"
	}
	if (options.askModel && draft.model.trim() === '') {
		return 'Le modèle par défaut est obligatoire.'
	}
	return validateEdit(draft)
}

export function buildAddBody(
	spec: ProviderSpec,
	draft: KeyDraft,
): Schemas.AddKeyRequest {
	const priority = parsePriority(draft.priority)
	return {
		...(draft.label.trim() ? { label: draft.label.trim() } : {}),
		...(draft.apiKey.trim() ? { api_key: draft.apiKey.trim() } : {}),
		...(spec.needsBaseUrl ? { base_url: draft.baseUrl.trim() } : {}),
		...(typeof priority === 'number' ? { priority } : {}),
	}
}

export function buildEditBody(draft: KeyDraft): Schemas.UpdateKeyRequest {
	const priority = parsePriority(draft.priority)
	return {
		label: draft.label.trim(),
		...(typeof priority === 'number' ? { priority } : {}),
	}
}

export function buildPreferences(draft: KeyDraft): Schemas.PreferencesRequest {
	return { default_model: draft.model.trim(), is_default: draft.isDefault }
}

function statusOf(error: unknown): number | undefined {
	return (error as { status?: number } | null)?.status
}

const FORBIDDEN = "Vous n'avez pas le droit de gérer vos fournisseurs."

export function describeSaveError(error: unknown): string {
	switch (statusOf(error)) {
		case 422:
			return "Paramètres refusés : vérifiez la clé API, l'URL de base (obligatoire pour un fournisseur compatible OpenAI), le libellé, la priorité (0 à 100) et le modèle."
		case 403:
			return FORBIDDEN
		case 404:
			return "Ce fournisseur n'existe plus."
		default:
			return "L'enregistrement a échoué. Réessayez."
	}
}

export function describeDeleteError(error: unknown): string {
	switch (statusOf(error)) {
		case 404:
			return "Cette clé n'existe plus."
		case 403:
			return FORBIDDEN
		default:
			return 'La suppression a échoué. Réessayez.'
	}
}

export function describeTestError(error: unknown): string {
	switch (statusOf(error)) {
		case 404:
			return "Cette clé n'existe plus."
		case 403:
			return FORBIDDEN
		default:
			return 'Le test a échoué. Réessayez.'
	}
}
