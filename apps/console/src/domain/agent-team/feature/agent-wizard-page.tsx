import { useNavigate } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { InlineAlert } from '#/components/layout/inline-alert'
import { Page } from '#/components/layout/page'
import { uniqueAgentId } from '#/domain/agent-team/agent-identity'
import { wizardFromTemplate } from '#/domain/agent-team/agent-template'
import { hasUsableKey, keySourceOf } from '#/domain/agent-team/harness'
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
	type WizardState,
} from '#/domain/agent-team/wizard'
import { useMcpConnectors } from '#/domain/connectors/hooks/use-mcp-connectors'
import { useGithubRepositoryChoices } from '#/domain/integrations/hooks/use-github'
import {
	useMyProviderKeys,
	useOrgProviders,
} from '#/domain/providers/hooks/use-providers'
import { useSkillCatalog, useSkills } from '#/domain/skills/hooks/use-skills'

interface Props {
	templateSlug?: string
}

export function AgentWizardPage({ templateSlug }: Props) {
	if (!templateSlug) return <WizardFlow initial={initialWizard()} />
	return <TemplateWizard slug={templateSlug} />
}

function TemplateWizard({ slug }: { slug: string }) {
	const templates = useAgentTemplates()
	const harnesses = useHarnesses()
	const skills = useSkills()
	const [start, setStart] = useState<FlowProps | null>(null)
	const settled =
		!templates.isPending && !harnesses.isPending && !skills.isPending

	useEffect(() => {
		if (start || !settled) return
		const template = templates.data?.items.find((t) => t.slug === slug)
		setStart(
			template
				? {
						initial: wizardFromTemplate(
							template,
							harnesses.data?.harnesses ?? [],
							(skills.data?.items ?? []).map((skill) => skill.slug),
						),
						notice: {
							tone: 'info',
							text: `Prérempli depuis le gabarit « ${template.name} ». Tout reste modifiable, et l'agent n'aura accès à aucun dépôt ni connecteur tant que tu ne les ajoutes pas.`,
						},
					}
				: {
						initial: initialWizard(),
						notice: {
							tone: 'danger',
							text: "Ce gabarit est introuvable. Tu peux créer l'agent à la main.",
						},
					},
		)
	}, [start, settled, slug, templates.data, harnesses.data, skills.data])

	if (!start) {
		return (
			<Page>
				<output className="text-muted-foreground">
					Chargement du gabarit…
				</output>
			</Page>
		)
	}
	return <WizardFlow initial={start.initial} notice={start.notice} />
}

interface FlowProps {
	initial: WizardState
	notice?: { tone: 'info' | 'danger'; text: string }
}

function WizardFlow({ initial, notice }: FlowProps) {
	const [state, setState] = useState<WizardState>(initial)
	const team = useTeamAgents(false)
	const create = useCreateTeamAgent()
	const configure = useUpdateTeamAgent()
	const connectorsQuery = useMcpConnectors(false)
	const catalog = useSkillCatalog()
	const repositories = useGithubRepositoryChoices()
	const harnessesQuery = useHarnesses()
	const mine = useMyProviderKeys()
	const org = useOrgProviders()
	const [savingKey, setSavingKey] = useState(false)
	const [saveKeyFailed, setSaveKeyFailed] = useState(false)
	const navigate = useNavigate()
	const harnesses = harnessesQuery.data?.harnesses ?? []
	const harness = harnesses.find((h) => h.id === state.adapter)
	const orgKeys = org.isError
		? 'forbidden'
		: org.isPending
			? undefined
			: org.data.providers
	const keySource = harness
		? keySourceOf(
				harness.provider,
				mine.loading ? undefined : mine.groups,
				orgKeys,
			)
		: ({ kind: 'loading' } as const)
	const keyAvailable = hasUsableKey(keySource)
	const agents = team.data?.items ?? []
	const connectors = (connectorsQuery.data?.items ?? []).map((c) => ({
		slug: c.slug,
		name: c.name,
	}))
	const skillOptions = [
		...catalog,
		...state.skills.filter((s) => !catalog.includes(s)),
	]
	const pending = create.isPending || configure.isPending || savingKey

	const patch = (change: Partial<WizardState>) =>
		setState((current) => ({ ...current, ...change }))

	const createAgent = () => {
		const slug = uniqueAgentId(
			state.name,
			agents.map((a) => a.slug),
		)
		create.mutate(
			{
				body: buildCreateRequest(
					state,
					slug,
					connectors.map((c) => c.slug),
				),
			},
			{
				onSuccess: (agent) => {
					const open = () =>
						void navigate({
							to: '/agents/$agentId/{-$tab}',
							params: { agentId: agent.id },
						})
					configure.mutate(
						{
							path: { agent_id: agent.id },
							body: buildWizardPatch(state, agent, harness?.name),
						},
						{ onSettled: open },
					)
				},
			},
		)
	}

	const submit = () => {
		const typed = state.key.trim()
		if (!harness || !typed) {
			createAgent()
			return
		}
		const firstOfKind = !mine.groups.some((g) => g.kind === harness.provider)
		setSavingKey(true)
		setSaveKeyFailed(false)
		mine
			.addKey(harness.provider, { api_key: typed })
			.then(() =>
				firstOfKind
					? mine.setPreferences?.(harness.provider, {
							default_model: state.model,
							is_default: false,
						})
					: undefined,
			)
			.then(createAgent, () => setSaveKeyFailed(true))
			.finally(() => setSavingKey(false))
	}

	return (
		<Page>
			{notice ? (
				<InlineAlert tone={notice.tone} className="mb-2.5">
					{notice.text}
				</InlineAlert>
			) : null}
			{saveKeyFailed ? (
				<InlineAlert tone="danger" className="mb-2.5">
					Impossible d'enregistrer ta clé API. Vérifie-la puis réessaie.
				</InlineAlert>
			) : null}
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
				harnesses={harnesses}
				harnessesStatus={
					harnessesQuery.isError
						? 'error'
						: harnessesQuery.isPending
							? 'pending'
							: 'success'
				}
				keySource={keySource}
				skillOptions={skillOptions}
				canAdvance={canAdvance(state, keyAvailable) && !pending}
				onChange={patch}
				onBack={() => patch({ step: Math.max(0, state.step - 1) })}
				onNext={() =>
					canAdvance(state, keyAvailable) && patch({ step: state.step + 1 })
				}
				onCreate={() => {
					if (!pending) submit()
				}}
			/>
		</Page>
	)
}
