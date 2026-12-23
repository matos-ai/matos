import { Link } from '@tanstack/react-router'
import { TabNav } from '#/components/layout/tab-nav'
import {
	AGENT_TAB_GROUPS,
	type AgentTabId,
	groupOfTab,
} from '#/domain/agent-team/agent-tabs'
import { cn } from '#/lib/utils'

interface Props {
	agentId: string
	active: AgentTabId
}

const TAB_CLASS =
	'inline-flex h-11 shrink-0 items-center whitespace-nowrap border-b-2 border-transparent px-2.5 text-[14px] font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring'

export function AgentTabBar({ agentId, active }: Props) {
	const current = groupOfTab(active)
	return (
		<>
			<nav
				aria-label="Sections de l'agent"
				className="mt-8 flex gap-0.5 overflow-x-auto overflow-y-hidden shadow-[inset_0_-1px_0_var(--color-border)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
			>
				{AGENT_TAB_GROUPS.map((group) => {
					const [first] = group.tabs
					const here = group === current
					const mark = here
						? group.tabs.length === 1
							? ('page' as const)
							: ('true' as const)
						: undefined
					return (
						<Link
							key={group.label}
							to="/agents/$agentId/{-$tab}"
							params={{ agentId, tab: first.id }}
							activeProps={{ 'aria-current': mark }}
							inactiveProps={{ 'aria-current': mark }}
							className={cn(
								TAB_CLASS,
								here && 'border-primary text-foreground',
							)}
						>
							{group.label}
						</Link>
					)
				})}
			</nav>
			{current.tabs.length > 1 ? (
				<TabNav
					variant="segmented"
					className="mt-5"
					label={current.label}
					tabs={current.tabs.map((tab) => ({
						label: tab.label,
						current: tab.id === active,
						link: {
							to: '/agents/$agentId/{-$tab}',
							params: { agentId, tab: tab.id },
						},
					}))}
				/>
			) : null}
		</>
	)
}
