import { PixelCrab } from '#/components/brand/pixel-crab'
import { InlineAlert } from '#/components/layout/inline-alert'
import { Notice } from '#/components/layout/notice'
import { SectionTitle } from '#/components/layout/section-title'
import { Button } from '#/components/ui/button'
import { Skeleton } from '#/components/ui/skeleton'
import { hueOf } from '#/domain/agent-team/agent-identity'
import type {
	FallbackRole,
	ModelGroup,
	RoleKey,
	RoleSpec,
} from '#/domain/providers/roles'

export interface RoleRow {
	spec: RoleSpec
	value: string
	/** Modèle effectivement servi, ou `null` quand le rôle reste sur son repli. */
	model: string | null
	provider: string | null
	where: 'Local' | 'Cloud' | null
	groups: ReadonlyArray<ModelGroup>
	/** Prérempli d'après les prix du catalogue, pas encore enregistré. */
	suggested?: boolean
	/** Premier modèle de repli du rôle, absent pour un rôle sans repli possible. */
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
	'h-9 w-full min-w-0 rounded-[10px] border bg-card px-3 font-mono text-[13px] text-foreground squircle sm:w-[240px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60'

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
		<section aria-labelledby="roles-title">
			<SectionTitle
				id="roles-title"
				title="Rôles"
				description="Qui pense avec quoi."
			/>
			{error ? (
				<div role="alert">
					<p className="m-0 mb-3 text-[13px] text-muted-foreground">
						Impossible de charger les modèles des rôles.
					</p>
					<Button variant="outline" onClick={onRetry}>
						Réessayer
					</Button>
				</div>
			) : loading ? (
				<output className="grid gap-2">
					<span className="sr-only">Chargement des rôles…</span>
					{['a', 'b', 'c'].map((key) => (
						<Skeleton key={key} className="h-14" />
					))}
				</output>
			) : (
				<>
					<ul className="m-0 list-none border-t p-0">
						{rows.map((row) => (
							<RoleItem
								key={row.spec.key}
								row={row}
								canManage={canManage}
								saving={saving}
								onChange={onChange}
								onFallback={onFallback}
							/>
						))}
					</ul>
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
					<p className="m-0 mt-3 text-[13px] text-muted-foreground">
						Seuls les admins (rôle FerrisKey{' '}
						<span className="font-mono text-xs">matos-admin</span>) changent ces
						choix. Les membres les voient en lecture.
					</p>
				</>
			)}
		</section>
	)
}

interface ItemProps {
	row: RoleRow
	canManage: boolean
	saving: boolean
	onChange: (key: RoleKey, value: string) => void
	onFallback: (role: FallbackRole, value: string) => void
}

function RoleItem({ row, canManage, saving, onChange, onFallback }: ItemProps) {
	const { spec } = row
	return (
		<li className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b py-3.5">
			<span
				aria-hidden="true"
				className="flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-tile"
			>
				<PixelCrab hue={hueOf(spec.label)} />
			</span>
			<span className="min-w-0 flex-[1_1_200px]">
				<span className="block text-[15px] font-semibold">{spec.label}</span>
				<span className="mt-0.5 block text-[13px] text-muted-foreground">
					{spec.need}
				</span>
			</span>
			{canManage ? (
				<select
					aria-label={`Changer le modèle du rôle ${spec.label}`}
					value={row.value}
					disabled={saving}
					onChange={(event) => onChange(spec.key, event.target.value)}
					className={CONTROL}
				>
					{spec.unset === undefined ? (
						<option value="" disabled>
							Choisir un modèle
						</option>
					) : (
						<option value="">{spec.unset}</option>
					)}
					{row.groups.map((group) => (
						<optgroup key={group.label} label={group.label}>
							{group.options.map((option) => (
								<option key={option.value} value={option.value}>
									{option.model}
								</option>
							))}
						</optgroup>
					))}
				</select>
			) : (
				<span className="w-full truncate font-mono text-[13px] sm:w-[240px]">
					{row.model ?? spec.unset ?? 'Non choisi'}
				</span>
			)}
			<span className="w-[120px] truncate text-[13px] text-foreground/80">
				{row.provider ?? '—'}
			</span>
			<span className="w-16">
				{row.where ? (
					<span className="rounded-[6px] bg-tile px-2 py-0.5 text-[11.5px] font-semibold text-foreground/80">
						{row.where}
					</span>
				) : null}
			</span>
			{row.suggested ? (
				<span className="rounded-[6px] border px-2 py-0.5 text-[11.5px] font-semibold text-muted-foreground">
					Suggéré
				</span>
			) : null}
			{row.fallback && canManage ? (
				<label className="flex w-full flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
					<span className="w-full sm:w-auto">
						Repli si toutes les clés échouent
					</span>
					<select
						aria-label={`Modèle de repli du rôle ${spec.label}`}
						value={row.fallback.value}
						disabled={saving}
						onChange={(event) =>
							onFallback(spec.key as FallbackRole, event.target.value)
						}
						className={CONTROL}
					>
						<option value="">Aucun repli</option>
						{row.fallback.groups.map((group) => (
							<optgroup key={group.label} label={group.label}>
								{group.options.map((option) => (
									<option key={option.value} value={option.value}>
										{option.model}
									</option>
								))}
							</optgroup>
						))}
					</select>
				</label>
			) : row.fallback?.model ? (
				<span className="w-full text-[13px] text-muted-foreground">
					Repli : <span className="font-mono">{row.fallback.model}</span>
				</span>
			) : null}
		</li>
	)
}
