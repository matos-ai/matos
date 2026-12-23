import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { FormSelect } from '#/components/ui/form-select'
import type { AgentForm } from '#/domain/agent-team/agent-config'
import { DIRECTION, ROLES } from '#/domain/agent-team/constants'
import { type Harness, harnessOfAgent } from '#/domain/agent-team/harness'
import {
	currentProviderLabel,
	modelChoiceGroups,
} from '#/domain/agent-team/model-choice'
import { CTL, FieldRow } from '#/domain/agent-team/ui/field-row'
import { ModelPicker } from '#/domain/agent-team/ui/model-picker'
import { type OptionItem, Options } from '#/domain/agent-team/ui/options'
import { DetailSection } from '#/domain/agent-team/ui/panel'
import { Toggle } from '#/domain/agent-team/ui/toggle'
import type { ProviderList } from '#/domain/providers/hooks/use-provider-list'

interface Props {
	form: AgentForm
	harnesses: ReadonlyArray<Harness>
	providers: ProviderList
	missingProvider?: boolean
	reportsOptions: ReadonlyArray<OptionItem>
	onChange: (patch: Partial<AgentForm>) => void
}

function Select({
	label,
	hint,
	value,
	values,
	onChange,
}: {
	label: string
	hint?: string
	value: string
	values: ReadonlyArray<string | OptionItem>
	onChange: (value: string) => void
}) {
	return (
		<FieldRow label={label} hint={hint}>
			<FormSelect
				aria-label={label}
				className={CTL}
				value={value}
				onChange={(event) => onChange(event.target.value)}
			>
				<Options values={values} />
			</FormSelect>
		</FieldRow>
	)
}

function Text({
	label,
	value,
	placeholder,
	type,
	onChange,
}: {
	label: string
	value: string
	placeholder?: string
	type?: string
	onChange: (value: string) => void
}) {
	return (
		<FieldRow label={label}>
			<input
				aria-label={label}
				className={CTL}
				type={type}
				min={type === 'number' ? 1 : undefined}
				placeholder={placeholder}
				value={value}
				onChange={(event) => onChange(event.target.value)}
			/>
		</FieldRow>
	)
}

function Switched({
	label,
	hint,
	checked,
	onChange,
}: {
	label: string
	hint: string
	checked: boolean
	onChange: (checked: boolean) => void
}) {
	return (
		<FieldRow label={label} hint={hint}>
			<Toggle label={label} checked={checked} onChange={onChange} />
		</FieldRow>
	)
}

export function RuntimeTab({
	form,
	harnesses,
	providers,
	missingProvider = false,
	reportsOptions,
	onChange,
}: Props): ReactNode {
	const current = harnessOfAgent(harnesses, form.model, form.adapter)
	const models = modelChoiceGroups(harnesses, providers.providers)
	const fallback = {
		model: form.fallbackModel,
		providerKey: form.fallbackProviderKey,
	}
	const fallbackModels = models
		.map((group) =>
			group.providerKey === form.providerKey
				? {
						...group,
						models: group.models.filter((model) => model !== form.model),
					}
				: group,
		)
		.filter((group) => group.models.length > 0)
	const sameProvider =
		fallback.model !== '' && fallback.providerKey === form.providerKey
	const choose = (change: Partial<AgentForm>) =>
		onChange(
			change.providerKey &&
				change.providerKey === fallback.providerKey &&
				change.model === fallback.model
				? { ...change, fallbackProviderKey: '', fallbackModel: '' }
				: change,
		)
	return (
		<>
			<DetailSection title="Identité de l'agent" flush>
				<Text
					label="Nom"
					value={form.name}
					onChange={(name) => onChange({ name })}
				/>
				<Text
					label="Description"
					value={form.description}
					onChange={(description) => onChange({ description })}
				/>
				<Text
					label="Titre"
					value={form.title}
					onChange={(title) => onChange({ title })}
				/>
				<Select
					label="Rôle"
					value={form.role}
					values={ROLES.includes(form.role) ? ROLES : [form.role, ...ROLES]}
					onChange={(role) => onChange({ role })}
				/>
				<Select
					label="Rapporte à"
					value={form.reports}
					values={[{ value: DIRECTION, label: DIRECTION }, ...reportsOptions]}
					onChange={(reports) => onChange({ reports })}
				/>
			</DetailSection>
			<DetailSection title="Adaptateur" flush>
				<Select
					label="Adaptateur"
					value={current?.name ?? form.adapter}
					values={harnesses.map((h) => h.name)}
					onChange={(adapter) => {
						const next = harnesses.find((h) => h.name === adapter)
						const provider = providers.providers.find(
							({ enabled, kind }) => enabled && kind === next?.provider,
						)
						choose(
							next
								? {
										adapter,
										model: next.default_model,
										providerKey: provider?.id ?? '',
									}
								: { adapter },
						)
					}}
				/>
			</DetailSection>
			<DetailSection title="Modèle" flush>
				{missingProvider && !providers.loading ? (
					<p className="m-0 border-b bg-signal-attention-soft px-6 py-3.5 font-medium text-signal-attention-ink">
						{models.length > 0 ? (
							"Fournisseur à choisir : sélectionne un modèle chez l'un de tes fournisseurs."
						) : (
							<>
								Aucun fournisseur disponible.{' '}
								<Link to="/settings/providers" className="underline">
									Ajouter un fournisseur
								</Link>
							</>
						)}
					</p>
				) : null}
				<FieldRow
					label="Modèle"
					hint={currentProviderLabel(form.providerKey, providers)}
				>
					<ModelPicker
						label="Modèle"
						groups={models}
						value={form}
						placeholder="Choisir un modèle"
						effort={{
							value: form.effort,
							onChange: (effort) => onChange({ effort }),
						}}
						onChange={choose}
					/>
				</FieldRow>
				<FieldRow
					label="Modèle de repli"
					hint={
						sameProvider
							? "Même fournisseur : ne sert à rien s'il est en panne ou si sa clé est refusée"
							: fallback.model
								? currentProviderLabel(fallback.providerKey, providers)
								: 'Sans repli, la tâche échoue si le fournisseur ne répond pas'
					}
				>
					<ModelPicker
						label="Modèle de repli"
						groups={fallbackModels}
						value={fallback}
						placeholder="Aucun"
						disabled={!form.providerKey}
						onChange={(choice) =>
							onChange({
								fallbackModel: choice.model,
								fallbackProviderKey: choice.providerKey,
							})
						}
						onClear={() =>
							onChange({ fallbackModel: '', fallbackProviderKey: '' })
						}
					/>
				</FieldRow>
				<p className="m-0 border-t px-6 py-4 text-muted-foreground">
					Avec un fournisseur personnel, seule la personne qui l'a ajouté peut
					lancer l'agent.{' '}
					<Link to="/settings/providers" className="text-primary-ink underline">
						Gérer les fournisseurs
					</Link>
				</p>
			</DetailSection>
			<DetailSection title="Configuration" flush>
				<Select
					label="Moteur d'exécution"
					hint="ACP par défaut"
					value={form.engine}
					values={['ACP', 'Claude CLI']}
					onChange={(engine) => onChange({ engine })}
				/>
				<Switched
					label="Activer Chrome"
					hint="Navigation web pendant les runs"
					checked={form.chrome}
					onChange={(chrome) => onChange({ chrome })}
				/>
				<Switched
					label="Ignorer les permissions"
					hint="À réserver aux environnements isolés"
					checked={form.skip}
					onChange={(skip) => onChange({ skip })}
				/>
				<Text
					label="Tours max par run"
					type="number"
					placeholder="Illimité"
					value={form.turns}
					onChange={(turns) => onChange({ turns })}
				/>
			</DetailSection>
			<DetailSection title="Politique d'exécution" flush>
				<Switched
					label="Réveil sur intervalle"
					hint="Heartbeat planifié"
					checked={form.hb}
					onChange={(hb) => onChange({ hb })}
				/>
				<Select
					label="Intervalle"
					value={form.interval}
					values={['15 min', '1 h', '6 h', '24 h']}
					onChange={(interval) => onChange({ interval })}
				/>
			</DetailSection>
		</>
	)
}
