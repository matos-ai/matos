import { useState } from 'react'
import { useNotice } from '#/components/layout/notice'
import { harnessOfModel } from '#/domain/agent-team/harness'
import { useHarnesses } from '#/domain/agent-team/hooks/use-harnesses'
import {
	useModelAssignments,
	useModelCatalog,
	usePutModelAssignments,
} from '#/domain/providers/hooks/use-model-assignments'
import { specOf } from '#/domain/providers/model'
import {
	assignmentsOf,
	catalogGroups,
	decodeRef,
	describeAssignmentsError,
	draftOf,
	harnessGroups,
	missingRoles,
	ROLE_SPECS,
	type RoleDraft,
	type RoleKey,
	withCurrent,
} from '#/domain/providers/roles'
import { ModelRoles, type RoleRow } from '#/domain/providers/ui/model-roles'

interface Props {
	canManage: boolean
}

export function ModelRolesSection({ canManage }: Props) {
	const query = useModelAssignments()
	const catalog = useModelCatalog(canManage)
	const harnesses = useHarnesses().data?.harnesses ?? []
	const put = usePutModelAssignments()
	const [edits, setEdits] = useState<Partial<RoleDraft>>({})
	const [saveError, setSaveError] = useState<string | null>(null)
	const [notice, setNotice] = useNotice()

	const saved = draftOf(query.data?.assignments)
	const draft: RoleDraft = { ...saved, ...edits }
	const dirty = ROLE_SPECS.some(({ key }) => draft[key] !== saved[key])
	const models = catalog.data?.models ?? []
	const providerName = (kind: Parameters<typeof specOf>[0]) => specOf(kind).name

	const rows: RoleRow[] = ROLE_SPECS.map((spec) => {
		const value = draft[spec.key]
		const groups = withCurrent(
			spec.capability === 'harness'
				? harnessGroups(harnesses)
				: catalogGroups(spec, models, providerName),
			value,
		)
		if (!value)
			return { spec, value, model: null, provider: null, where: null, groups }
		if (spec.capability === 'harness') {
			return {
				spec,
				value,
				model: value,
				provider: harnessOfModel(harnesses, value)?.name ?? null,
				where: 'Cloud',
				groups,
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
		}
	})

	const save = () => {
		const body = assignmentsOf(draft)
		if (!body) return
		setSaveError(null)
		put.mutate(
			{ body },
			{
				onSuccess: () => {
					setEdits({})
					setNotice('Modèles des rôles enregistrés')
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
			onSave={save}
			onReset={() => {
				setEdits({})
				setSaveError(null)
			}}
			onRetry={() => void query.refetch()}
		/>
	)
}
