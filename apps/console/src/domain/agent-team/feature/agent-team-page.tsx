import { useState } from 'react'
import { Page } from '#/components/layout/page'
import { SectionTitle } from '#/components/layout/section-title'
import { Button } from '#/components/ui/button'
import { Skeleton } from '#/components/ui/skeleton'
import {
	AGENT_FILTERS,
	type AgentFilter,
} from '#/domain/agent-team/agent-filters'
import { hasUsableAgent } from '#/domain/agent-team/agent-template'
import { useAgentActivity } from '#/domain/agent-team/hooks/use-agent-activity'
import {
	useAgentTemplates,
	useTeamAgents,
} from '#/domain/agent-team/hooks/use-team-agents'
import type { TeamAgent } from '#/domain/agent-team/team-agent'
import { AgentGrid } from '#/domain/agent-team/ui/agent-grid'
import { AgentsHeader } from '#/domain/agent-team/ui/agents-header'
import { AgentsTabs } from '#/domain/agent-team/ui/agents-tabs'
import { ListState } from '#/domain/agent-team/ui/list-state'
import { TemplateCatalog } from '#/domain/agent-team/ui/template-catalog'
import { TemplateDialog } from '#/domain/agent-team/ui/template-dialog'

interface Props {
	filter?: AgentFilter
}

function visible(agents: ReadonlyArray<TeamAgent>, filter: AgentFilter) {
	if (filter === 'tous' || filter === 'archives') return agents
	if (filter === 'actifs') return agents.filter((a) => a.status === 'running')
	if (filter === 'pause') return agents.filter((a) => a.paused)
	return []
}

export function AgentTeamPage({ filter = 'tous' }: Props) {
	const query = useTeamAgents(filter === 'archives')
	const activity = useAgentActivity()
	const list = visible(query.data?.items ?? [], filter)
	const label = AGENT_FILTERS.find((f) => f.id === filter)?.label ?? ''
	const [picking, setPicking] = useState(false)
	const proposeCatalog =
		filter === 'tous' && query.isSuccess && !hasUsableAgent(query.data.items)
	const templates = useAgentTemplates(picking || proposeCatalog)
	const templatesStatus = templates.isError
		? 'error'
		: templates.isPending
			? 'pending'
			: 'success'
	const templateItems = templates.data?.items ?? []
	return (
		<Page>
			<AgentsHeader onTemplates={() => setPicking(true)} />
			<TemplateDialog
				open={picking}
				status={templatesStatus}
				templates={templateItems}
				onClose={() => setPicking(false)}
			/>
			<AgentsTabs active={filter} />
			<div className="mt-5">
				{query.isError ? (
					<ListState
						tone="error"
						title="Agents indisponibles"
						description="Impossible de charger les agents."
						action={
							<Button variant="outline" onClick={() => void query.refetch()}>
								Réessayer
							</Button>
						}
					/>
				) : query.isPending ? (
					<output className="grid grid-cols-[repeat(auto-fill,minmax(min(300px,100%),1fr))] gap-4">
						<span className="sr-only">Chargement…</span>
						{['a', 'b', 'c'].map((key) => (
							<Skeleton
								key={key}
								className="h-[380px] rounded-[16px] squircle"
							/>
						))}
					</output>
				) : list.length > 0 ? (
					<AgentGrid agents={list} activity={activity} />
				) : (
					<ListState
						title="Aucun agent"
						description={
							filter === 'tous'
								? 'Recrute ton premier agent : rôle, modèle, dépôts, permissions.'
								: `Aucun agent ${label.toLowerCase()} pour l'instant.`
						}
					/>
				)}
			</div>
			{proposeCatalog ? (
				<section aria-labelledby="agent-templates" className="mt-8">
					<SectionTitle
						id="agent-templates"
						title="Partir d'un gabarit"
						description="Un agent spécialisé prêt à l'emploi, que tu ajustes avant de l'enregistrer."
					/>
					<TemplateCatalog status={templatesStatus} templates={templateItems} />
				</section>
			) : null}
		</Page>
	)
}
