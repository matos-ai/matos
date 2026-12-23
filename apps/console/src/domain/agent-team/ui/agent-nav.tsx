import { Link } from '@tanstack/react-router'
import { AGENT_TABS, type AgentTabId } from '#/domain/agent-team/agent-tabs'
import { cn } from '#/lib/utils'

interface Props {
	agentId: string
	active: AgentTabId
}

const ITEM =
	'inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-[8px] px-3 text-[14px] text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring'

export function AgentNav({ agentId, active }: Props) {
	return (
		<nav
			aria-label="Sections de l'agent"
			className="flex gap-0.5 overflow-x-auto border-b pb-2 [scrollbar-width:none] lg:sticky lg:top-8 lg:-ml-3 lg:flex-col lg:self-start lg:overflow-visible lg:border-b-0 lg:pb-0 [&::-webkit-scrollbar]:hidden"
		>
			{AGENT_TABS.map((tab) => {
				const props = {
					'aria-current': tab.id === active ? ('page' as const) : undefined,
				}
				return (
					<Link
						key={tab.id}
						to="/agents/$agentId/{-$tab}"
						params={{ agentId, tab: tab.id }}
						activeProps={props}
						inactiveProps={props}
						className={cn(
							ITEM,
							tab.id === active && 'bg-secondary font-medium text-foreground',
						)}
					>
						{tab.label}
					</Link>
				)
			})}
			<Link
				to="/audit/{-$tab}"
				params={{ tab: 'runs' }}
				className={cn(
					ITEM,
					'lg:mt-2 lg:rounded-t-none lg:border-t lg:pt-2 lg:h-11',
				)}
			>
				Audit →
			</Link>
		</nav>
	)
}
