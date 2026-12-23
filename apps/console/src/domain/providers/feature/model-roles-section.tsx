import { useState } from 'react'
import { useNotice } from '#/components/layout/notice'
import { harnessOfModel, hasUsableKey } from '#/domain/agent-team/harness'
import { useHarnesses } from '#/domain/agent-team/hooks/use-harnesses'
import { useKeySources } from '#/domain/providers/hooks/use-key-sources'
import {
	useModelAssignments,
	useModelCatalog,
	usePutModelAssignments,
} from '#/domain/providers/hooks/use-model-assignments'
import { useOrgProviders } from '#/domain/providers/hooks/use-providers'
import { kindName, type ProviderKind } from '#/domain/providers/model'
import {
	assignmentsOf,
	catalogGroups,
	decodeRef,
	describeAssignmentsError,
	draftOf,
	type FallbackDraft,
	type FallbackRole,
	fallbackDraftOf,
	firstFallback,
	harnessGroups,
	isFallbackRole,
	missingRoles,
	prefillOf,
	ROLE_SPECS,
	type RoleDraft,
	type RoleKey,
	sameFallbacks,
	suggestedDraft,
	withCurrent,
	withFirstFallback,
} from '#/domain/providers/roles'
import { ModelRoles, type RoleRow } from '#/domain/providers/ui/model-roles'

interface Props {
	canManage: boolean
}

export function ModelRolesSection({ canManage }: Props) {
	const query = useModelAssignments()
	const catalog = useModelCatalog(canManage)
	const harnesses = useHarnesses().data?.harnesses ?? []
	const keySource = useKeySources()
	const organization = useOrgProviders().data?.providers
	const put = usePutModelAssignments()
	const [edits, setEdits] = useState<Partial<RoleDraft>>({})
	const [fallbackEdits, setFallbackEdits] = useState<FallbackDraft | null>(null)
	const [saveError, setSaveError] = useState<string | null>(null)
	const [notice, setNotice] = useNotice()

	const usable = (kind: ProviderKind) => hasUsableKey(keySource(kind))
	const shared = (kind: ProviderKind) =>
		organization?.some(
			(group) => group.kind === kind && group.keys.some((key) => key.enabled),
		) ?? false
	const personalOnly = (kind: ProviderKind | undefined) =>
		kind !== undefined &&
		organization !== undefined &&
		keySource(kind).kind === 'personal' &&
		!shared(kind)
	const withoutKey = (kind: ProviderKind | undefined) =>
		kind !== undefined &&
		kind !== 'openai_compatible' &&
		keySource(kind).kind === 'none'
	const models = (catalog.data?.models ?? []).filter((model) =>
		usable(model.provider),
	)
	const saved = draftOf(query.data?.assignments)
	const suggestions = {
		...suggestedDraft(models),
		embeddings: suggestedDraft(models.filter((model) => shared(model.provider)))
			.embeddings,
	}
	const prefill =
		canManage && query.isSuccess ? prefillOf(saved, suggestions) : {}
	const draft: RoleDraft = { ...saved, ...prefill, ...edits }
	const savedFallbacks = fallbackDraftOf(query.data?.assignments)
	const fallbacks = fallbackEdits ?? savedFallbacks
	const dirty =
		ROLE_SPECS.some(({ key }) => draft[key] !== saved[key]) ||
		!sameFallbacks(fallbacks, savedFallbacks)
	const providerName = kindName

	const rows: RoleRow[] = ROLE_SPECS.map((spec) => {
		const value = draft[spec.key]
		const suggested =
			edits[spec.key] === undefined && prefill[spec.key] !== undefined
		const offered =
			spec.capability === 'harness'
				? harnessGroups(harnesses, usable)
				: catalogGroups(
						spec,
						models,
						providerName,
						spec.key === 'embeddings' ? shared : usable,
					)
		const unavailable = withoutKey(
			spec.capability === 'harness'
				? harnessOfModel(harnesses, value)?.provider
				: decodeRef(value)?.provider,
		)
		const personal = personalOnly(
			spec.capability === 'harness'
				? harnessOfModel(harnesses, value)?.provider
				: decodeRef(value)?.provider,
		)
		const groups = withCurrent(offered, value, unavailable)
		const chosen = isFallbackRole(spec.key)
			? firstFallback(fallbacks, spec.key)
			: null
		const fallback =
			chosen === null
				? undefined
				: {
						value: chosen,
						model: decodeRef(chosen)?.model ?? null,
						groups: withCurrent(
							offered,
							chosen,
							withoutKey(decodeRef(chosen)?.provider),
						),
					}
		if (!value)
			return {
				spec,
				value,
				model: null,
				provider: null,
				where: null,
				groups,
				fallback,
				suggested,
			}
		if (spec.capability === 'harness') {
			return {
				spec,
				value,
				model: value,
				provider: harnessOfModel(harnesses, value)?.name ?? null,
				where: 'Cloud',
				groups,
				suggested,
				unavailable,
				personal,
			}
		}
		const ref = decodeRef(value)
		return {
			spec,
			value,
			model: ref?.model ?? value,
			provider: ref ? providerName(ref.provider) : null,
			where: ref?.provider === 'openai_compatible' ? 'Local' : 'Cloud',
			groups,
			fallback,
			suggested,
			unavailable,
			personal,
		}
	})

	const save = () => {
		const body = assignmentsOf(draft, fallbackEdits ?? undefined)
		if (!body) return
		setSaveError(null)
		put.mutate(
			{ body },
			{
				onSuccess: () => {
					setEdits({})
					setFallbackEdits(null)
					setNotice('Modèles enregistrés')
				},
				onError: (error) => setSaveError(describeAssignmentsError(error)),
			},
		)
	}

	return (
		<ModelRoles
			rows={rows}
			canManage={canManage}
			loading={query.isPending}
			error={query.isError}
			dirty={dirty}
			saving={put.isPending}
			missing={missingRoles(draft).map((spec) => spec.label)}
			saveError={saveError}
			notice={notice}
			onChange={(key: RoleKey, value: string) =>
				setEdits((prev) => ({ ...prev, [key]: value }))
			}
			onFallback={(role: FallbackRole, value: string) =>
				setFallbackEdits(withFirstFallback(fallbacks, role, value))
			}
			onSave={save}
			onReset={() => {
				setEdits({})
				setFallbackEdits(null)
				setSaveError(null)
			}}
			onRetry={() => void query.refetch()}
		/>
	)
}
