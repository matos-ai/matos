import { useNavigate } from '@tanstack/react-router'
import { Cpu, Folder, GitBranch } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import type { Schemas } from '#/api/api.client'
import { useDefaultAgent } from '#/domain/agent-team/hooks/use-default-agent'
import { useHarnesses } from '#/domain/agent-team/hooks/use-harnesses'
import { useTeamAgents } from '#/domain/agent-team/hooks/use-team-agents'
import { useProjects } from '#/domain/projects/hooks/use-projects'
import {
	useMyProviders,
	useOrgProviders,
} from '#/domain/providers/hooks/use-providers'
import { rememberHandoff } from '#/domain/tasks/handoff'
import { useAttachmentDrafts } from '#/domain/tasks/hooks/use-attachment-drafts'
import { useCreateCard } from '#/domain/tasks/hooks/use-tasks'
import { AUTO, initialChoice, usableSpecialists } from '#/domain/tasks/routing'
import { MAX_EXTRA_REPOSITORIES } from '#/domain/tasks/run-agent'
import { runModelGroups } from '#/domain/tasks/run-model'
import { taskPathId } from '#/domain/tasks/task-ids'
import { AgentMenu } from '#/domain/tasks/ui/agent-menu'
import { AttachMenu } from '#/domain/tasks/ui/attach-menu'
import { DraftChips } from '#/domain/tasks/ui/attachment-chips'
import {
	Composer,
	ComposerChip,
	ComposerChips,
} from '#/domain/tasks/ui/composer'
import { fileGestures } from '#/domain/tasks/ui/composer-files'
import { RepositoryAvatar } from '#/domain/tasks/ui/repository-label'

const TITLE_WORDS = 6

/** Le titre d'une tâche : les premiers mots de la demande, suivis de « … » si elle est plus longue. */
function titleOf(request: string): string {
	const words = request.trim().split(/\s+/)
	const head = words.slice(0, TITLE_WORDS).join(' ')
	return words.length > TITLE_WORDS ? `${head}…` : head
}

function createError(error: unknown): string {
	const { status, code } =
		(error as { status?: number; code?: string } | null) ?? {}
	if (status === 403) return "Tu n'as pas le droit de créer des tâches."
	if (code === 'model_not_available')
		return "Ce modèle n'est servi par aucun fournisseur connecté."
	if (status === 422) return 'Les informations de la tâche sont invalides.'
	return 'La création a échoué. Réessaie.'
}

type TeamAgent = Schemas.TeamAgentResponse

interface Props {
	/** L'agent à préselectionner, sinon l'agent par défaut de l'organisation. */
	agentId?: string
	autoFocus?: boolean
	/** Ce qui précède la zone de saisie, selon l'agent choisi. */
	heading?: (agent: TeamAgent | undefined) => ReactNode
}

/** Le Composer d'une nouvelle tâche : la demande part vers l'agent choisi, puis on ouvre son fil. */
export function TaskComposer({ agentId, autoFocus = false, heading }: Props) {
	const agents = useTeamAgents().data?.items ?? []
	const projects = useProjects(false).data?.items ?? []
	const defaultAgent = useDefaultAgent().data?.agent_id ?? undefined
	const harnesses = useHarnesses().data?.harnesses ?? []
	const mine = useMyProviders()
	const org = useOrgProviders()
	const create = useCreateCard()
	const files = useAttachmentDrafts()
	const navigate = useNavigate()
	const [text, setText] = useState('')
	const [picked, setPicked] = useState<string | null>(null)
	const [projectId, setProjectId] = useState('')
	const [repos, setRepos] = useState<string[]>([])
	const [runModel, setRunModel] = useState<string | null>(null)

	const generalist = agents.find((a) => a.generalist)
	const routable = usableSpecialists(agents).length >= 2
	const models = runModelGroups(
		harnesses,
		mine.isPending ? undefined : (mine.data?.providers ?? []),
		org.isError ? 'forbidden' : org.data?.providers,
	)
	const chosenId = picked ?? initialChoice(agents, agentId, defaultAgent)
	const automatic = chosenId === AUTO && routable
	const agent = agents.find((a) => a.id === chosenId)
	const grants =
		agent && agent.connector_grants.length === 0 ? agent.repository_grants : []
	const project = projects.find((p) => p.project.id === projectId)?.project
	const ready =
		text.trim() !== '' && (agent !== undefined || automatic) && !files.pending
	const question = agent
		? `Que veux-tu confier à ${agent.name} ?`
		: 'Que veux-tu confier à ton équipe ?'

	const send = () => {
		const request = text.trim()
		if (!ready || create.isPending) return
		const assignee = automatic ? AUTO : agent?.id
		if (!assignee) return
		const [repository, ...extras] = grants.length > 1 ? repos : []
		create.mutate(
			{
				body: {
					title: titleOf(request),
					description: request,
					priority: 'normal',
					assignee_agent_id: assignee,
					...(runModel ? { model: runModel } : {}),
					project_id: projectId || null,
					parent_id: null,
					repository: repository || null,
					...(extras.length > 0 ? { extra_repositories: extras } : {}),
					...(files.ids.length > 0 ? { attachment_ids: files.ids } : {}),
				},
			},
			{
				onSuccess: (card) => {
					files.reset()
					rememberHandoff(card.id, card.agent_run)
					void navigate({
						to: '/tasks/$taskId',
						params: { taskId: taskPathId(card.id) },
					})
				},
			},
		)
	}

	const hasChips =
		files.drafts.length > 0 ||
		Boolean(files.notice) ||
		project !== undefined ||
		repos.length > 0 ||
		runModel !== null

	return (
		<>
			{heading?.(agent)}
			<Composer
				formLabel="Nouvelle tâche"
				label={question}
				placeholder="Décris ce que tu veux : contexte, contraintes, résultat attendu"
				autoFocus={autoFocus}
				value={text}
				onValueChange={setText}
				onSubmit={send}
				submitLabel={agent ? `Envoyer à ${agent.name}` : 'Envoyer'}
				submitDisabled={!ready || create.isPending}
				{...fileGestures(files.add)}
				chips={
					hasChips ? (
						<>
							<DraftChips
								drafts={files.drafts}
								notice={files.notice}
								onRemove={files.remove}
							/>
							{project || repos.length > 0 || runModel ? (
								<ComposerChips>
									{runModel ? (
										<ComposerChip
											icon={<Cpu aria-hidden="true" />}
											label={`Modèle : ${runModel}`}
											onRemove={() => setRunModel(null)}
										/>
									) : null}
									{project ? (
										<ComposerChip
											icon={<Folder aria-hidden="true" />}
											label={`Projet ${project.name}`}
											onRemove={() => setProjectId('')}
										/>
									) : null}
									{repos.map((name) => (
										<ComposerChip
											key={name}
											icon={<GitBranch aria-hidden="true" />}
											label={name}
											mono
											onRemove={() => setRepos(repos.filter((r) => r !== name))}
										/>
									))}
								</ComposerChips>
							) : null}
						</>
					) : null
				}
				attach={
					<AttachMenu
						projects={projects.map((p) => ({
							value: p.project.id,
							label: p.project.name,
						}))}
						project={projectId}
						onProject={setProjectId}
						repositories={
							grants.length > 1
								? grants.map((name) => ({
										value: name,
										label: name,
										icon: <RepositoryAvatar name={name} />,
									}))
								: []
						}
						repos={repos}
						onRepos={(next) =>
							setRepos(next.slice(0, 1 + MAX_EXTRA_REPOSITORIES))
						}
						maxRepos={1 + MAX_EXTRA_REPOSITORIES}
						onFiles={files.add}
					/>
				}
				agent={
					<AgentMenu
						agents={agents}
						value={automatic ? AUTO : chosenId}
						auto={routable}
						onChange={(id) => {
							setPicked(id)
							setRunModel(null)
							setRepos([])
						}}
						models={generalist ? models : undefined}
						runModel={runModel ?? ''}
						onRunModel={(model) => {
							if (!generalist) return
							setPicked(generalist.id)
							setRunModel(model)
							setRepos([])
						}}
					/>
				}
				model={runModel ?? agent?.model}
				footer={
					create.isError ? (
						<p role="alert" className="m-0 mt-2 text-[13px] text-signal-danger">
							{createError(create.error)}
						</p>
					) : null
				}
			/>
		</>
	)
}
