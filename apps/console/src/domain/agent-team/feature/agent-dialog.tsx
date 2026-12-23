import { Link, useNavigate } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { BreadcrumbBar } from '#/components/layout/breadcrumb-bar'
import { Button } from '#/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '#/components/ui/dialog'
import type { AgentFilter } from '#/domain/agent-team/agent-filters'
import { resolveAgentTab } from '#/domain/agent-team/agent-tabs'
import { AgentDetailPage } from '#/domain/agent-team/feature/agent-detail-page'
import {
	useTeamAgent,
	useTeamAgents,
} from '#/domain/agent-team/hooks/use-team-agents'
import { AgentSidebarView } from '#/domain/agent-team/ui/agent-sidebar-view'
import type { InstructionsMode } from '#/domain/agent-team/ui/instructions-tab'

interface Props {
	agentId: string
	tab?: string
	mode?: InstructionsMode
	filter?: AgentFilter
}

function focusInPlace(target: EventTarget | null) {
	if (target instanceof HTMLElement) target.focus({ preventScroll: true })
}

export function AgentDialog({ agentId, tab, mode, filter }: Props) {
	const navigate = useNavigate()
	const agent = useTeamAgent(agentId)
	const listed = useTeamAgents().data?.items.find((a) => a.id === agentId)
	const name = agent.data?.name ?? listed?.name ?? 'Agent'
	const active = resolveAgentTab(tab)
	const section = `${agentId}/${active}`
	const body = useRef<HTMLDivElement>(null)
	const opener = useRef<Element | null>(null)

	useEffect(() => {
		if (section && body.current) body.current.scrollTop = 0
	}, [section])

	const close = () =>
		void navigate({
			to: '/agents',
			search: { filtre: filter },
			resetScroll: false,
		})

	return (
		<Dialog open onOpenChange={(open) => (open ? undefined : close())}>
			<DialogContent
				aria-describedby={undefined}
				onOpenAutoFocus={(event) => {
					event.preventDefault()
					opener.current = document.activeElement
					focusInPlace(event.currentTarget)
				}}
				onCloseAutoFocus={(event) => {
					event.preventDefault()
					focusInPlace(opener.current)
				}}
				className="h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-none gap-0 overflow-hidden bg-background p-0 text-foreground outline-none md:h-[90dvh] md:w-[90vw]"
			>
				<DialogTitle className="sr-only">{name}</DialogTitle>
				<div className="flex h-14 shrink-0 items-center gap-4 border-b border-rail-border pr-14 pl-5">
					<BreadcrumbBar
						crumbs={[{ label: 'Agents', to: '/agents' }, { label: name }]}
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
				<div className="flex min-h-0 flex-1">
					{agent.isError ? null : (
						<AgentSidebarView agentId={agentId} active={active} />
					)}
					<div ref={body} className="min-w-0 flex-1 overflow-y-auto">
						<AgentDetailPage agentId={agentId} tab={tab} mode={mode} />
					</div>
				</div>
			</DialogContent>
		</Dialog>
	)
}
