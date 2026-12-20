import { createFileRoute } from '@tanstack/react-router'
import { AgentWizardPage } from '#/domain/agent-team/feature/agent-wizard-page'

export const Route = createFileRoute('/_app/agents/nouveau')({
	validateSearch: (search: Record<string, unknown>): { gabarit?: string } =>
		typeof search.gabarit === 'string' && search.gabarit
			? { gabarit: search.gabarit }
			: {},
	component: AgentWizardRoute,
})

function AgentWizardRoute() {
	return <AgentWizardPage templateSlug={Route.useSearch().gabarit} />
}
