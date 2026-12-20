import { type ReactNode, useState } from 'react'
import { useNotice } from '#/components/layout/notice'
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from '#/components/ui/alert-dialog'
import type { ProviderKeysApi } from '#/domain/providers/hooks/use-providers'
import {
	buildAddBody,
	buildEditBody,
	buildPreferences,
	describeDeleteError,
	describeSaveError,
	describeTestError,
	type KeyDraft,
	keyTitle,
	type ProviderGroup,
	type ProviderKey,
	type ProviderSpec,
	type RoutingStrategy,
} from '#/domain/providers/model'
import {
	KeyDialog,
	type KeyDialogTarget,
} from '#/domain/providers/ui/key-dialog'
import type { TestState } from '#/domain/providers/ui/key-row'
import {
	type ProvidersCopy,
	ProvidersView,
} from '#/domain/providers/ui/providers-view'

interface Props {
	api: ProviderKeysApi
	copy: ProvidersCopy
	lead?: ReactNode
	canManage: boolean
	deleteWarning: string
}

interface Deletion {
	spec: ProviderSpec
	providerKey: ProviderKey
}

export function ProviderKeysManager({
	api,
	copy,
	lead,
	canManage,
	deleteWarning,
}: Props) {
	const [notice, setNotice] = useNotice()
	const [dialog, setDialog] = useState<KeyDialogTarget | null>(null)
	const [deleting, setDeleting] = useState<Deletion | null>(null)
	const [saveError, setSaveError] = useState<string | null>(null)
	const [tests, setTests] = useState<Record<string, TestState>>({})
	const [saving, setSaving] = useState(false)

	const closeDialog = () => {
		setDialog(null)
		setSaveError(null)
	}

	const failure = (error: unknown) => setNotice(describeSaveError(error))

	const openAdd = (spec: ProviderSpec) => {
		const group = api.groups.find((g) => g.kind === spec.kind)
		setSaveError(null)
		setDialog({
			mode: 'add',
			spec,
			askModel: api.setPreferences !== undefined && !group,
			firstProvider: api.groups.length === 0,
		})
	}

	const submit = async (target: KeyDialogTarget, draft: KeyDraft) => {
		setSaveError(null)
		setSaving(true)
		try {
			if (target.mode === 'edit') {
				await api.updateKey(target.providerKey.id, buildEditBody(draft))
				setNotice('Clé modifiée')
			} else {
				await api.addKey(target.spec.kind, buildAddBody(target.spec, draft))
				if (target.askModel && api.setPreferences) {
					await api.setPreferences(target.spec.kind, buildPreferences(draft))
				}
				setNotice(`${target.spec.name} : clé ajoutée`)
			}
			closeDialog()
		} catch (error) {
			setSaveError(describeSaveError(error))
		} finally {
			setSaving(false)
		}
	}

	const toggle = (key: ProviderKey, enabled: boolean) =>
		api
			.updateKey(key.id, { enabled })
			.then(
				() => setNotice(enabled ? 'Clé activée' : 'Clé désactivée'),
				failure,
			)

	const strategy = (spec: ProviderSpec, next: RoutingStrategy) =>
		api
			.setRouting(spec.kind, next)
			.then(() => setNotice(`${spec.name} : stratégie enregistrée`), failure)

	const makeDefault = (spec: ProviderSpec, group: ProviderGroup) =>
		api
			.setPreferences?.(spec.kind, {
				default_model: group.default_model ?? '',
				is_default: true,
			})
			.then(() => setNotice('Fournisseur défini par défaut'), failure)

	const runTest = (key: ProviderKey) =>
		api.testKey(key.id).then(
			(result) =>
				setTests((prev) => ({
					...prev,
					[key.id]: result.ok
						? { ok: true }
						: {
								ok: false,
								message:
									result.error ?? 'Le fournisseur a refusé la connexion.',
							},
				})),
			(error) =>
				setTests((prev) => ({
					...prev,
					[key.id]: { ok: false, message: describeTestError(error) },
				})),
		)

	const confirmDelete = () => {
		if (!deleting) return
		const { providerKey } = deleting
		setDeleting(null)
		api.removeKey(providerKey.id).then(
			() => {
				setTests(({ [providerKey.id]: _removed, ...rest }) => rest)
				setNotice('Clé supprimée')
			},
			(error) => setNotice(describeDeleteError(error)),
		)
	}

	return (
		<>
			<ProvidersView
				copy={copy}
				lead={lead}
				groups={api.groups}
				now={Date.now()}
				canManage={canManage}
				loading={api.loading}
				error={api.error}
				notice={notice}
				busy={api.pending || saving}
				tests={tests}
				onRetry={api.refetch}
				onAdd={openAdd}
				onToggle={(key, enabled) => void toggle(key, enabled)}
				onEdit={(spec, providerKey) => {
					setSaveError(null)
					setDialog({ mode: 'edit', spec, providerKey })
				}}
				onTest={(key) => void runTest(key)}
				onDelete={(spec, providerKey) => setDeleting({ spec, providerKey })}
				onStrategy={(spec, next) => void strategy(spec, next)}
				onMakeDefault={
					api.setPreferences
						? (spec, group) => void makeDefault(spec, group)
						: undefined
				}
			/>
			<KeyDialog
				target={dialog}
				pending={saving}
				error={saveError}
				onSubmit={(target, draft) => void submit(target, draft)}
				onClose={closeDialog}
			/>
			<AlertDialog
				open={deleting !== null}
				onOpenChange={(next) => (next ? null : setDeleting(null))}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>
							Supprimer {deleting ? keyTitle(deleting.providerKey) : ''} ?
						</AlertDialogTitle>
						<AlertDialogDescription>{deleteWarning}</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Annuler</AlertDialogCancel>
						<AlertDialogAction onClick={confirmDelete}>
							Supprimer
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</>
	)
}
