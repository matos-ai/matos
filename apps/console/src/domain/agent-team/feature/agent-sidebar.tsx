import type { AgentTabId } from '#/domain/agent-team/agent-tabs'
import { useTeamAgent } from '#/domain/agent-team/hooks/use-team-agents'
import { AgentSidebarView } from '#/domain/agent-team/ui/agent-sidebar-view'

interface Props {
	agentId: string
	active: AgentTabId
}

export function AgentSidebar({ agentId, active }: Props) {
	const agent = useTeamAgent(agentId)
	if (agent.isError) return null
	return (
		<AgentSidebarView agentId={agentId} active={active} agent={agent.data} />
	)
}
