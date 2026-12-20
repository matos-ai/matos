import { Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import type { Schemas } from '#/api/api.client'
import { InlineAlert } from '#/components/layout/inline-alert'
import { Button } from '#/components/ui/button'
import { FormSelect } from '#/components/ui/form-select'
import {
	type BudgetDraft,
	dateOf,
	draftsOf,
	formatCents,
	microsToCents,
	saveRequestOf,
} from '#/domain/audit/model'
import { OverrideDialog } from '#/domain/audit/ui/override-dialog'
import { Panel, PanelEmpty, Row, Rows, RowTitle } from '#/domain/audit/ui/rows'
import { Sev } from '#/domain/audit/ui/sev'
import { useMoney } from '#/domain/organization/hooks/use-money'
import { CTL } from '#/domain/sources/ui/kit'

interface AgentOption {
	id: string
	name: string
}

interface Props {
	budgets: Schemas.BudgetsResponse
	agents: ReadonlyArray<AgentOption>
	saving: boolean
	error: string | null
	onSave: (request: Schemas.SaveBudgetsRequest, done: () => void) => void
	admin: boolean
	granting: boolean
	grantError: string | null
	onGrant: (
		budgetId: string,
		request: Schemas.GrantOverrideRequest,
		done: () => void,
	) => void
}

const scopeLabel = (budget: Schemas.BudgetResponse): string =>
	budget.scope === 'organization'
		? 'Organisation'
		: (budget.agent_name ?? 'Agent')

interface RowsProps {
	budgets: Schemas.BudgetsResponse
	admin: boolean
	onOverride: (budget: Schemas.BudgetResponse) => void
}

function BudgetRows({ budgets, admin, onOverride }: RowsProps) {
	const money = useMoney()
	if (budgets.items.length === 0) {
		return (
			<PanelEmpty title="Aucun budget">
				Aucune limite mensuelle n'est définie.
			</PanelEmpty>
		)
	}
	return (
		<Rows>
			{budgets.items.map((budget) => {
				const label = scopeLabel(budget)
				const overrides = budgets.overrides.filter(
					(override) => override.budget_id === budget.id,
				)
				const width = Math.min(100, Math.max(budget.percent, 1))
				return (
					<Row key={budget.id}>
						<RowTitle
							title={label}
							sub={`${formatCents(microsToCents(budget.spent_micros), money)} sur ${formatCents(budget.monthly_limit_cents, money)} ce mois · alerte à ${budget.alert_threshold_percent} %`}
						>
							{overrides.length > 0 ? (
								<ul className="m-0 mt-1 list-none p-0">
									{overrides.map((override) => (
										<li
											key={override.id}
											className="text-xs leading-[1.4] text-muted-foreground"
										>
											Dérogation de +{formatCents(override.extra_cents, money)}{' '}
											: {override.reason} · par {override.granted_by} · jusqu'au{' '}
											{dateOf(override.expires_at)}
										</li>
									))}
								</ul>
							) : null}
						</RowTitle>
						{budget.exceeded ? (
							<Sev tone="crit">Dépassé</Sev>
						) : budget.alert ? (
							<Sev tone="warn">Seuil atteint</Sev>
						) : null}
						<div
							role="progressbar"
							aria-label={`Budget consommé : ${label}`}
							aria-valuemin={0}
							aria-valuemax={100}
							aria-valuenow={Math.min(100, budget.percent)}
							className="h-1.5 w-[180px] min-w-[60px] overflow-hidden rounded-[3px] bg-secondary"
						>
							<i
								className={
									budget.exceeded
										? 'block h-full rounded-[3px] bg-signal-danger'
										: 'block h-full rounded-[3px] bg-primary'
								}
								style={{ width: `${width}%` }}
							/>
						</div>
						<span className="figures w-10 text-right font-mono text-[11.5px] text-muted-foreground">
							{budget.percent} %
						</span>
						{admin ? (
							<Button
								variant="outline"
								size="sm"
								aria-label={`Accorder une dérogation : ${label}`}
								onClick={() => onOverride(budget)}
							>
								Accorder une dérogation
							</Button>
						) : null}
					</Row>
				)
			})}
		</Rows>
	)
}

interface EditorProps {
	initial: ReadonlyArray<BudgetDraft>
	agents: ReadonlyArray<AgentOption>
	saving: boolean
	onCancel: () => void
	onSubmit: (drafts: ReadonlyArray<BudgetDraft>) => string | null
}

function BudgetEditor({
	initial,
	agents,
	saving,
	onCancel,
	onSubmit,
}: EditorProps) {
	const money = useMoney()
	const [drafts, setDrafts] = useState<BudgetDraft[]>([...initial])
	const [invalid, setInvalid] = useState<string | null>(null)
	const hasOrganization = drafts.some((draft) => draft.agentId === null)
	const available = agents.filter(
		(agent) => !drafts.some((draft) => draft.agentId === agent.id),
	)
	const change = (index: number, patch: Partial<BudgetDraft>) =>
		setDrafts(drafts.map((d, i) => (i === index ? { ...d, ...patch } : d)))
	const add = (value: string) => {
		if (value === '') return
		const agent = agents.find((a) => a.id === value)
		setDrafts([
			...drafts,
			value === 'organization'
				? { agentId: null, label: 'Organisation', limit: '', threshold: '80' }
				: {
						agentId: value,
						label: agent?.name ?? 'Agent',
						limit: '',
						threshold: '80',
					},
		])
	}

	return (
		<form
			aria-label="Modifier les budgets"
			onSubmit={(event) => {
				event.preventDefault()
				setInvalid(onSubmit(drafts))
			}}
		>
			<Rows>
				{drafts.map((draft, index) => (
					<Row key={draft.agentId ?? 'organization'}>
						<span className="min-w-0 flex-1 truncate font-medium">
							{draft.label}
						</span>
						<label className="flex items-center gap-1.5 text-xs text-muted-foreground">
							Limite ({money.currency})
							<input
								inputMode="decimal"
								aria-label={`Limite mensuelle (${money.currency}) : ${draft.label}`}
								value={draft.limit}
								onChange={(e) => change(index, { limit: e.target.value })}
								className={`${CTL} w-24`}
							/>
						</label>
						<label className="flex items-center gap-1.5 text-xs text-muted-foreground">
							Alerte (%)
							<input
								inputMode="numeric"
								aria-label={`Seuil d'alerte en pourcentage : ${draft.label}`}
								value={draft.threshold}
								onChange={(e) => change(index, { threshold: e.target.value })}
								className={`${CTL} w-16`}
							/>
						</label>
						<Button
							type="button"
							variant="ghost"
							size="icon"
							aria-label={`Retirer le budget : ${draft.label}`}
							onClick={() => setDrafts(drafts.filter((_, i) => i !== index))}
						>
							<Trash2 aria-hidden="true" />
						</Button>
					</Row>
				))}
			</Rows>
			<div className="flex flex-wrap items-center gap-2 border-t px-3 py-2">
				<Plus aria-hidden="true" className="size-4 text-muted-foreground" />
				<FormSelect
					aria-label="Ajouter un budget"
					value=""
					onChange={(e) => add(e.target.value)}
					className="w-auto"
				>
					<option value="">Ajouter un budget…</option>
					{hasOrganization ? null : (
						<option value="organization">Organisation</option>
					)}
					{available.map((agent) => (
						<option key={agent.id} value={agent.id}>
							{agent.name}
						</option>
					))}
				</FormSelect>
				<span className="flex-1" />
				<Button type="button" variant="outline" onClick={onCancel}>
					Annuler
				</Button>
				<Button type="submit" disabled={saving}>
					{saving ? 'Enregistrement…' : 'Enregistrer'}
				</Button>
			</div>
			{invalid ? (
				<div className="px-3 pb-3">
					<InlineAlert tone="danger">{invalid}</InlineAlert>
				</div>
			) : null}
		</form>
	)
}

export function BudgetsList({
	budgets,
	agents,
	saving,
	error,
	onSave,
	admin,
	granting,
	grantError,
	onGrant,
}: Props) {
	const money = useMoney()
	const [editing, setEditing] = useState(false)
	const [overriding, setOverriding] = useState<Schemas.BudgetResponse | null>(
		null,
	)
	return (
		<>
			<div className="mb-2 flex items-center justify-end">
				{editing ? null : (
					<Button variant="outline" onClick={() => setEditing(true)}>
						Modifier les budgets
					</Button>
				)}
			</div>
			{error ? (
				<InlineAlert tone="danger" className="mb-2">
					{error}
				</InlineAlert>
			) : null}
			<p className="mb-2 text-xs text-muted-foreground">
				<span>Réservé en cours</span> :{' '}
				<b className="figures font-medium text-foreground">
					{formatCents(microsToCents(budgets.reserved_micros), money)}
				</b>
			</p>
			<Panel>
				{editing ? (
					<BudgetEditor
						initial={draftsOf(budgets.items, money)}
						agents={agents}
						saving={saving}
						onCancel={() => setEditing(false)}
						onSubmit={(drafts) => {
							const result = saveRequestOf(drafts, money)
							if (!result.ok) return result.reason
							onSave(result.request, () => setEditing(false))
							return null
						}}
					/>
				) : (
					<BudgetRows
						budgets={budgets}
						admin={admin}
						onOverride={setOverriding}
					/>
				)}
			</Panel>
			{overriding ? (
				<OverrideDialog
					label={scopeLabel(overriding)}
					pending={granting}
					error={grantError}
					onClose={() => setOverriding(null)}
					onSubmit={(request) =>
						onGrant(overriding.id, request, () => setOverriding(null))
					}
				/>
			) : null}
		</>
	)
}
