import { type FormEvent, type ReactNode, useEffect, useState } from 'react'
import { InlineAlert } from '#/components/layout/inline-alert'
import { Notice, useNotice } from '#/components/layout/notice'
import { Page } from '#/components/layout/page'
import { PageHeader } from '#/components/layout/page-header'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { Skeleton } from '#/components/ui/skeleton'
import { useBudgets } from '#/domain/audit/hooks/use-audit'
import { formatCents } from '#/domain/audit/model'
import { useIsAdmin } from '#/domain/identity/hooks/use-is-admin'
import { useMe } from '#/domain/identity/hooks/use-me'
import {
	useAttachmentLimit,
	useSetAttachmentLimit,
} from '#/domain/organization/hooks/use-attachment-limit'
import { useMembers } from '#/domain/organization/hooks/use-members'
import {
	SettingsGroup,
	SettingsRow,
} from '#/domain/organization/ui/settings-group'
import { formatSize } from '#/domain/tasks/attachments'
import { getRuntimeConfig, isSignInDisabled } from '#/lib/runtime-config'

const MIB = 1024 * 1024

function saveError(error: unknown): string {
	const status = (error as { status?: number } | null)?.status
	if (status === 422) {
		return 'Valeur refusée : elle doit rester au-dessus de 0 et sous le plafond du déploiement.'
	}
	return "L'enregistrement a échoué. Réessaie."
}

function isForbidden(error: unknown): boolean {
	return (error as { status?: number } | null)?.status === 403
}

interface Loadable<T> {
	isPending: boolean
	isError: boolean
	error: unknown
	data: T | undefined
}

/** La valeur d'une ligne, avec ses états de chargement et d'erreur. */
function rowValue<T>(
	query: Loadable<T>,
	render: (data: T) => ReactNode,
): ReactNode {
	if (query.isPending) return <Skeleton className="h-4 w-20 rounded-md" />
	if (query.isError || query.data === undefined)
		return (
			<span className="text-muted-foreground">
				{isForbidden(query.error) ? 'Réservé aux admins' : 'Indisponible'}
			</span>
		)
	return render(query.data)
}

function identityProvider(): string {
	if (isSignInDisabled()) return 'Aucun : connexion désactivée'
	return getRuntimeConfig().issuerUrl ?? 'Non configuré'
}

function AttachmentRow() {
	const limit = useAttachmentLimit()
	const save = useSetAttachmentLimit()
	const admin = useIsAdmin()
	const [message, notify] = useNotice()
	const [value, setValue] = useState('')
	const current = limit.data?.max_bytes
	const forbidden = save.isError && isForbidden(save.error)
	const editable = admin && !forbidden && current !== undefined

	useEffect(() => {
		if (current !== undefined) setValue(String(Math.round(current / MIB)))
	}, [current])

	const mib = Number(value)
	const valid = Number.isFinite(mib) && mib >= 1

	const submit = (event: FormEvent) => {
		event.preventDefault()
		if (!valid) return
		save.mutate(
			{ body: { max_bytes: Math.round(mib * MIB) } },
			{ onSuccess: () => notify('Limite enregistrée') },
		)
	}

	return (
		<SettingsRow
			label="Pièces jointes"
			help="Taille maximale par fichier"
			value={
				editable
					? undefined
					: rowValue({ ...limit, data: current }, (bytes) => formatSize(bytes))
			}
			control={
				editable ? (
					<form
						onSubmit={submit}
						noValidate
						className="flex items-center gap-2"
					>
						<Input
							type="number"
							min={1}
							step={1}
							inputMode="numeric"
							aria-label="Taille maximale par fichier (Mio)"
							value={value}
							onChange={(event) => setValue(event.target.value)}
							className="w-20 text-right"
						/>
						<span className="text-[14px] text-muted-foreground">Mio</span>
						<Button type="submit" size="sm" disabled={save.isPending || !valid}>
							Enregistrer
						</Button>
					</form>
				) : null
			}
			footer={
				save.isError ? (
					<InlineAlert tone="danger">
						{forbidden
							? 'Seuls les administrateurs peuvent changer cette limite.'
							: saveError(save.error)}
					</InlineAlert>
				) : message ? (
					<Notice message={message} className="w-fit" />
				) : !admin && current !== undefined ? (
					<p className="m-0 text-[12.5px] text-muted-foreground">
						Seuls les administrateurs peuvent changer cette limite.
					</p>
				) : null
			}
		/>
	)
}

export function OrganizationPage() {
	const me = useMe()
	const members = useMembers()
	const budgets = useBudgets()
	const organization = me.data?.organization
	const count = members.data?.items.length

	return (
		<Page>
			<PageHeader
				title="Réglages"
				description={
					organization
						? `L'organisation ${organization.name}. Réservé aux admins.`
						: 'Réservé aux admins.'
				}
			/>
			<div className="flex max-w-[760px] flex-col gap-9">
				<SettingsGroup id="settings-organization" title="Organisation">
					<SettingsRow
						label="Nom"
						value={rowValue(me, (data) => data.organization.name)}
					/>
					<SettingsRow
						label="Identifiant"
						help="Utilisé dans les URL et les jetons"
						mono
						value={rowValue(me, (data) => data.organization.slug)}
					/>
					<SettingsRow
						label="Fournisseur d'identité"
						help="Connexion OIDC des membres"
						mono
						value={identityProvider()}
					/>
				</SettingsGroup>
				<SettingsGroup id="settings-members" title="Membres">
					<SettingsRow
						label="Membres"
						help={
							count === undefined
								? undefined
								: `${count} ${count > 1 ? 'personnes' : 'personne'}`
						}
						value={rowValue(members, (data) => data.items.length)}
					/>
				</SettingsGroup>
				<SettingsGroup id="settings-guardrails" title="Garde-fous">
					<SettingsRow
						label="Budget mensuel"
						help="Les exécutions s'arrêtent au-delà, sauf approbation"
						link={{ to: '/audit/{-$tab}', params: { tab: 'budgets' } }}
						value={rowValue(budgets, (data) => {
							const limit = data.items.find(
								(budget) => budget.scope === 'organization',
							)
							return limit ? formatCents(limit.monthly_limit_cents) : 'Aucun'
						})}
					/>
					<AttachmentRow />
				</SettingsGroup>
			</div>
		</Page>
	)
}
