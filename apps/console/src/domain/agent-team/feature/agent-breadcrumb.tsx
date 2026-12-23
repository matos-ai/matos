import { BreadcrumbBar } from '#/components/layout/breadcrumb-bar'
import type { Crumb } from '#/components/layout/breadcrumbs'
import { useTeamAgent } from '#/domain/agent-team/hooks/use-team-agents'

interface Props {
	agentId: string
	crumbs: ReadonlyArray<Crumb>
}

export function AgentBreadcrumb({ agentId, crumbs }: Props) {
	const name = useTeamAgent(agentId).data?.name
	return (
		<BreadcrumbBar
			crumbs={name ? [...crumbs.slice(0, -1), { label: name }] : crumbs}
			className="flex h-11 max-w-none shrink-0 items-center border-b border-rail-border bg-background pt-0 md:pt-0 lg:sticky lg:top-0 lg:z-20 lg:px-5"
		/>
	)
}
