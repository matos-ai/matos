import type { Schemas } from '#/api/api.client'
import { type Harness, harnessOfModel } from '#/domain/agent-team/harness'
import type { TeamAgent } from '#/domain/agent-team/team-agent'
import { initialWizard, type WizardState } from '#/domain/agent-team/wizard'

export type AgentTemplate = Schemas.TeamAgentTemplateResponse

export function wizardFromTemplate(
	template: AgentTemplate,
	harnesses: ReadonlyArray<Harness>,
	skillCatalog: ReadonlyArray<string>,
): WizardState {
	return {
		...initialWizard(),
		name: template.name,
		role: template.role,
		title: template.description,
		adapter: harnessOfModel(harnesses, template.suggested_model)?.id ?? '',
		model: template.suggested_model,
		instr: template.instructions,
		skills: template.skills.filter((skill) => skillCatalog.includes(skill)),
		hue: template.hue,
		connectors: [],
		repositories: [],
	}
}

export function hasUsableAgent(agents: ReadonlyArray<TeamAgent>): boolean {
	return agents.some(
		(agent) => !agent.generalist && !agent.archived && !agent.paused,
	)
}
