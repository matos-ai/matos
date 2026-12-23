import { Link } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { BreadcrumbBar } from '#/components/layout/breadcrumb-bar'
import type { Crumb } from '#/components/layout/breadcrumbs'
import { Button } from '#/components/ui/button'
import { useTeamAgent } from '#/domain/agent-team/hooks/use-team-agents'

interface Props {
	agentId: string
	crumbs: ReadonlyArray<Crumb>
}

export function AgentBreadcrumb({ agentId, crumbs }: Props) {
	const agent = useTeamAgent(agentId)
	const name = agent.data?.name
	return (
		<div className="flex h-11 shrink-0 items-center gap-4 border-b border-rail-border bg-background px-5 md:px-10 lg:sticky lg:top-0 lg:z-20 lg:px-5">
			<BreadcrumbBar
				crumbs={name ? [...crumbs.slice(0, -1), { label: name }] : crumbs}
				className="mx-0 w-auto min-w-0 max-w-none flex-1 px-0 pt-0 md:px-0 md:pt-0 [&>ol]:flex-nowrap [&>ol]:overflow-hidden"
			/>
			{agent.isError ? null : (
				<Button
					asChild
					variant="outline"
					className="h-8 shrink-0 gap-1.5 px-3 text-[13px]"
				>
					<Link to="/tasks/nouvelle" search={{ agent: agentId }}>
						<Plus aria-hidden="true" />
						Assigner une tâche
					</Link>
				</Button>
			)}
		</div>
	)
}
