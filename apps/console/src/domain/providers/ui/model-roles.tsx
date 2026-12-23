import { InlineAlert } from '#/components/layout/inline-alert'
import { Notice } from '#/components/layout/notice'
import { SectionTitle } from '#/components/layout/section-title'
import { Button } from '#/components/ui/button'
import { Skeleton } from '#/components/ui/skeleton'
import { SettingsGroup } from '#/domain/organization/ui/settings-group'
import {
	type FallbackRole,
	type ModelGroup,
	ROLE_GROUPS,
	type RoleKey,
	type RoleSpec,
} from '#/domain/providers/roles'
import { cn } from '#/lib/utils'

export interface RoleRow {
	spec: RoleSpec
	value: string
	/** Modèle effectivement servi, ou `null` quand l'étape reste sur son repli. */
	model: string | null
	provider: string | null
	where: 'Local' | 'Cloud' | null
	groups: ReadonlyArray<ModelGroup>
	/** Prérempli d'après les prix du catalogue, pas encore enregistré. */
	suggested?: boolean
	unavailable?: boolean
	/** Seul un fournisseur personnel sert ce modèle. */
	personal?: boolean
	/** Premier modèle de repli de l'étape, absent pour une étape sans repli possible. */
	fallback?: {
		value: string
		model: string | null
		groups: ReadonlyArray<ModelGroup>
	}
}

interface Props {
	rows: ReadonlyArray<RoleRow>
	canManage: boolean
	loading: boolean
	error: boolean
	dirty: boolean
	saving: boolean
	missing: ReadonlyArray<string>
	saveError: string | null
	notice: string | null
	onChange: (key: RoleKey, value: string) => void
	onFallback: (role: FallbackRole, value: string) => void
	onSave: () => void
	onReset: () => void
	onRetry: () => void
}

const CONTROL =
	'h-9 min-w-0 flex-1 rounded-[10px] border bg-card px-3 font-mono text-[13px] text-foreground squircle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60'

export function ModelRoles({
	rows,
	canManage,
	loading,
	error,
	dirty,
	saving,
	missing,
	saveError,
	notice,
	onChange,
	onFallback,
	onSave,
	onReset,
	onRetry,
}: Props) {
	return (
		<section aria-labelledby="steps-title" className="max-w-[760px]">
			<SectionTitle
				id="steps-title"
				title="Étapes"
				description="Quel modèle fait quoi."
			/>
			{error ? (
				<div role="alert">
					<p className="m-0 mb-3 text-[13px] text-muted-foreground">
						Impossible de charger les modèles des étapes.
					</p>
					<Button variant="outline" onClick={onRetry}>
						Réessayer
					</Button>
				</div>
			) : loading ? (
				<output className="grid gap-2">
					<span className="sr-only">Chargement des étapes…</span>
					{['a', 'b', 'c'].map((key) => (
						<Skeleton key={key} className="h-14" />
					))}
				</output>
			) : (
				<>
					<div className="flex flex-col gap-9">
						{ROLE_GROUPS.map((group) => (
							<SettingsGroup key={group.id} id={group.id} title={group.title}>
								<ul className="m-0 list-none divide-y divide-hairline p-0">
									{group.roles.flatMap((key) => {
										const row = rows.find((r) => r.spec.key === key)
										return row
											? [
													<StepRow
														key={key}
														row={row}
														canManage={canManage}
														saving={saving}
														onChange={onChange}
														onFallback={onFallback}
													/>,
												]
											: []
									})}
								</ul>
							</SettingsGroup>
						))}
					</div>
					{canManage && dirty ? (
						<div className="mt-4 flex flex-wrap items-center gap-2">
							<Button
								className="h-9 rounded-[10px] px-3.5 text-sm squircle"
								disabled={saving || missing.length > 0}
								onClick={onSave}
							>
								{saving ? 'Enregistrement…' : 'Enregistrer'}
							</Button>
							<Button variant="ghost" disabled={saving} onClick={onReset}>
								Annuler
							</Button>
							{missing.length > 0 ? (
								<span className="text-[13px] text-muted-foreground">
									Choisis un modèle pour : {missing.join(', ')}.
								</span>
							) : null}
						</div>
					) : null}
					{saveError ? (
						<InlineAlert tone="danger" className="mt-3">
							{saveError}
						</InlineAlert>
					) : null}
					<Notice message={notice} className="mt-3" />
					<p className="m-0 mt-3 ml-1 text-[12.5px] text-muted-foreground">
						Le repli sert quand toutes les clés du modèle échouent. Un
						fournisseur personnel ne sert que les tâches lancées par la personne
						qui l'a ajouté. La Recherche demande un fournisseur de
						l'organisation. Seuls les admins (rôle FerrisKey{' '}
						<span className="font-mono text-xs">matos-admin</span>) changent ces
						choix. Les membres les voient en lecture.
					</p>
				</>
			)}
		</section>
	)
}

interface SelectProps {
	label: string
	value: string
	groups: ReadonlyArray<ModelGroup>
	disabled: boolean
	empty: string
	required?: boolean
	onChange: (value: string) => void
}

function ModelSelect({
	label,
	value,
	groups,
	disabled,
	empty,
	required = false,
	onChange,
}: SelectProps) {
	return (
		<select
			aria-label={label}
			value={value}
			disabled={disabled}
			onChange={(event) => onChange(event.target.value)}
			className={CONTROL}
		>
			<option value="" disabled={required}>
				{empty}
			</option>
			{groups.map((group) => (
				<optgroup key={group.label} label={group.label}>
					{group.options.map((option) => (
						<option key={option.value} value={option.value}>
							{option.model}
						</option>
					))}
				</optgroup>
			))}
		</select>
	)
}

interface RowProps {
	row: RoleRow
	canManage: boolean
	saving: boolean
	onChange: (key: RoleKey, value: string) => void
	onFallback: (role: FallbackRole, value: string) => void
}

function StepRow({ row, canManage, saving, onChange, onFallback }: RowProps) {
	const { spec, fallback } = row
	return (
		<li className="flex flex-wrap items-center gap-x-4 gap-y-2.5 px-[18px] py-3">
			<span className="min-w-0 flex-[1_1_240px]">
				<span className="flex items-center gap-2 text-[14.5px]">
					{spec.label}
					{row.suggested ? (
						<span className="rounded-[6px] bg-tile px-1.5 py-px text-[11.5px] font-medium text-foreground/80">
							Suggéré
						</span>
					) : null}
				</span>
				<span className="mt-0.5 block text-[12.5px] text-muted-foreground">
					{spec.description}
				</span>
			</span>
			<span className="grid min-w-0 flex-[0_1_400px] gap-1 max-sm:flex-[1_1_100%]">
				{canManage ? (
					<span className="flex min-w-0 flex-wrap gap-2 sm:flex-nowrap">
						<ModelSelect
							label={`Modèle : ${spec.label}`}
							value={row.value}
							groups={row.groups}
							disabled={saving}
							empty={spec.unset ?? 'Choisir un modèle'}
							required={spec.unset === undefined}
							onChange={(value) => onChange(spec.key, value)}
						/>
						{fallback ? (
							<ModelSelect
								label={`Modèle de repli : ${spec.label}`}
								value={fallback.value}
								groups={fallback.groups}
								disabled={saving}
								empty="Aucun repli"
								onChange={(value) =>
									onFallback(spec.key as FallbackRole, value)
								}
							/>
						) : null}
					</span>
				) : (
					<span className="truncate font-mono text-[13px] text-foreground/80 sm:text-right">
						{row.model ?? spec.unset ?? 'Non choisi'}
					</span>
				)}
				{row.provider || (!canManage && fallback?.model) ? (
					<span
						className={cn(
							'flex flex-wrap gap-x-1.5 text-[12px] text-muted-foreground',
							canManage ? 'px-1' : 'sm:justify-end',
						)}
					>
						{row.provider ? <span>{row.provider}</span> : null}
						{row.where ? (
							<>
								<span aria-hidden="true">·</span>
								<span>{row.where}</span>
							</>
						) : null}
						{row.unavailable ? (
							<span className="text-signal-attention-ink">
								Aucune clé pour ce fournisseur
							</span>
						) : null}
						{row.personal ? (
							<span>· Personnel : sert seulement ce que tu lances</span>
						) : null}
						{!canManage && fallback?.model ? (
							<span>
								· Repli : <span className="font-mono">{fallback.model}</span>
							</span>
						) : null}
					</span>
				) : null}
			</span>
		</li>
	)
}
