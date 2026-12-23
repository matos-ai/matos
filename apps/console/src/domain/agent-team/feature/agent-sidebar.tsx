import type { Crumb } from '#/components/layout/breadcrumbs'
import type { AgentTabId } from '#/domain/agent-team/agent-tabs'
import { useTeamAgent } from '#/domain/agent-team/hooks/use-team-agents'
import { AgentSidebarView } from '#/domain/agent-team/ui/agent-sidebar-view'

interface Props {
	agentId: string
	active: AgentTabId
	crumbs: ReadonlyArray<Crumb>
}

export function AgentSidebar({ agentId, active, crumbs }: Props) {
	const agent = useTeamAgent(agentId)
	const name = agent.data?.name
	return (
		<AgentSidebarView
			agentId={agentId}
			active={active}
			crumbs={name ? [...crumbs.slice(0, -1), { label: name }] : crumbs}
			sections={!agent.isError}
		/>
	)
}
