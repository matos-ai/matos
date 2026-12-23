import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { InlineAlert } from '#/components/layout/inline-alert'
import { Page } from '#/components/layout/page'
import { uniqueAgentId } from '#/domain/agent-team/agent-identity'
import { wizardFromTemplate } from '#/domain/agent-team/agent-template'
import { harnessOfModel, hasUsableKey } from '#/domain/agent-team/harness'
import { useHarnesses } from '#/domain/agent-team/hooks/use-harnesses'
import {
	useAgentTemplates,
	useCreateTeamAgent,
	useTeamAgents,
	useUpdateTeamAgent,
} from '#/domain/agent-team/hooks/use-team-agents'
import { describeAgentError } from '#/domain/agent-team/team-agent'
import { WizardView } from '#/domain/agent-team/ui/wizard-view'
import {
	buildCreateRequest,
	buildWizardPatch,
	canAdvance,
	initialWizard,
	stepAfterName,
	stepBefore,
	type WizardState,
} from '#/domain/agent-team/wizard'
import { useMcpConnectors } from '#/domain/connectors/hooks/use-mcp-connectors'
import { useGithubRepositoryChoices } from '#/domain/integrations/hooks/use-github'
import { useKeySources } from '#/domain/providers/hooks/use-key-sources'
import { useSkills } from '#/domain/skills/hooks/use-skills'
import { runModelGroups } from '#/domain/tasks/run-model'

interface Props {
	templateSlug?: string
}

export function AgentWizardPage({ templateSlug }: Props) {
	const [draft, setDraft] = useState<WizardState>(() =>
		initialWizard(templateSlug),
	)
	const team = useTeamAgents(false)
	const templates = useAgentTemplates()
	const skills = useSkills()
	const connectorsQuery = useMcpConnectors(false)
	const repositories = useGithubRepositoryChoices()
	const harnessesQuery = useHarnesses()
	const keySource = useKeySources()
	const create = useCreateTeamAgent()
	const configure = useUpdateTeamAgent()
	const navigate = useNavigate()

	const harnesses = harnessesQuery.data?.harnesses ?? []
	const connected = harnesses.filter((h) => hasUsableKey(keySource(h.provider)))
	const state = {
		...draft,
		model: draft.model || (connected[0]?.default_model ?? ''),
	}
	const template = templates.data?.items.find((t) => t.slug === draft.template)
	const agents = team.data?.items ?? []
	const connectors = (connectorsQuery.data?.items ?? []).map((c) => ({
		slug: c.slug,
		name: c.name,
	}))
	const skillItems = skills.data?.items ?? []
	const busy = create.isPending || configure.isPending
	const ready =
		canAdvance(state) && (state.step !== 'template' || template !== undefined)

	const patch = (change: Partial<WizardState>) => {
		create.reset()
		setDraft((current) => ({ ...current, ...change }))
	}

	const submit = () => {
		if (busy || !ready) return
		const chosen =
			state.step === 'template' && template
				? wizardFromTemplate(
						template,
						state.name,
						skillItems.map((skill) => skill.slug),
					)
				: state
		create.mutate(
			{
				body: buildCreateRequest(
					chosen,
					uniqueAgentId(
						chosen.name,
						agents.map((a) => a.slug),
					),
					connectors.map((c) => c.slug),
				),
			},
			{
				onSuccess: (agent) =>
					configure.mutate(
						{
							path: { agent_id: agent.id },
							body: buildWizardPatch(
								chosen,
								agent,
								harnessOfModel(harnesses, chosen.model)?.name,
							),
						},
						{
							onSettled: () =>
								void navigate({
									to: '/agents/$agentId/{-$tab}',
									params: { agentId: agent.id },
								}),
						},
					),
			},
		)
	}

	return (
		<Page>
			{create.isError ? (
				<InlineAlert tone="danger" className="mb-2.5">
					{describeAgentError(create.error)}
				</InlineAlert>
			) : null}
			<WizardView
				state={state}
				reportsOptions={agents.map((a) => ({ value: a.id, label: a.name }))}
				connectors={connectors}
				connectorsLoading={connectorsQuery.isPending}
				repositories={repositories}
				templates={templates.data?.items ?? []}
				templatesStatus={
					templates.isError
						? 'error'
						: templates.isPending || skills.isPending
							? 'pending'
							: 'success'
				}
				models={runModelGroups(harnesses, keySource)}
				modelsLoading={
					harnessesQuery.isPending ||
					harnesses.some((h) => keySource(h.provider).kind === 'loading')
				}
				skills={skillItems.map((s) => ({ slug: s.slug, name: s.name }))}
				skillsLoading={skills.isPending}
				canAdvance={ready}
				busy={busy}
				onChange={patch}
				onBack={() => patch({ step: stepBefore(state.step) })}
				onNext={() => ready && patch({ step: stepAfterName(state) })}
				onCreate={submit}
			/>
		</Page>
	)
}
