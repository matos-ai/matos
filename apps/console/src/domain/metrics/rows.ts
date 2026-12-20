import type { Schemas } from '#/api/api.client'

export interface Figures {
	input_tokens: number
	output_tokens: number
	cost_micros: number
}

export interface CostRow {
	key: string
	label: string
	sub?: string
	runs?: number
	/** Teinte du crabe, pour une ligne d'agent. */
	hue?: number
	figures: Figures
	details: ReadonlyArray<CostRow>
}

const NO_PROJECT = 'Sans projet'
const NO_AGENT = 'Agent retiré'

function agentRow(agent: Schemas.AgentSpendResponse): CostRow {
	return {
		key: agent.agent_id ?? `name:${agent.name}`,
		label: agent.name,
		sub: agent.agent_id ? undefined : NO_AGENT,
		runs: agent.runs,
		figures: agent,
		details: [],
	}
}

export function projectRows(
	rows: ReadonlyArray<Schemas.ProjectSpendResponse>,
): CostRow[] {
	return rows.map((row) => ({
		key: row.project_id ?? 'none',
		label: row.name ?? NO_PROJECT,
		runs: row.agents.reduce((sum, agent) => sum + agent.runs, 0),
		figures: row,
		details: row.agents.map(agentRow),
	}))
}

export function agentRows(
	rows: ReadonlyArray<Schemas.AgentSpendResponse>,
): CostRow[] {
	return rows.map(agentRow)
}

export function userRows(
	rows: ReadonlyArray<Schemas.UserSpendResponse>,
): CostRow[] {
	return rows.map((row) => ({
		key: row.user,
		label: row.user,
		figures: row,
		details: row.models.map((model) => ({
			key: model.model,
			label: model.model,
			figures: model,
			details: [],
		})),
	}))
}

const add = (a: Figures, b: Figures): Figures => ({
	input_tokens: a.input_tokens + b.input_tokens,
	output_tokens: a.output_tokens + b.output_tokens,
	cost_micros: a.cost_micros + b.cost_micros,
})

const byCost = (a: CostRow, b: CostRow) =>
	b.figures.cost_micros - a.figures.cost_micros

/** Dépenses par modèle, regroupées depuis celles des personnes ; le détail liste qui l'a utilisé. */
export function modelRows(
	rows: ReadonlyArray<Schemas.UserSpendResponse>,
): CostRow[] {
	const models = new Map<string, CostRow & { details: CostRow[] }>()
	for (const user of rows) {
		for (const model of user.models) {
			const row = models.get(model.model) ?? {
				key: model.model,
				label: model.model,
				figures: { input_tokens: 0, output_tokens: 0, cost_micros: 0 },
				details: [],
			}
			row.figures = add(row.figures, model)
			row.details.push({
				key: user.user,
				label: user.user,
				figures: model,
				details: [],
			})
			models.set(model.model, row)
		}
	}
	return [...models.values()]
		.map((row) => ({ ...row, details: row.details.sort(byCost) }))
		.sort(byCost)
}

/** Total des exécutions, absent quand les lignes n'en portent pas. */
export function totalRuns(rows: ReadonlyArray<CostRow>): number | undefined {
	if (!rows.some((row) => row.runs !== undefined)) return undefined
	return rows.reduce((sum, row) => sum + (row.runs ?? 0), 0)
}
