import { ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { InlineAlert } from '#/components/layout/inline-alert'
import { Button } from '#/components/ui/button'
import { useTeamAgents } from '#/domain/agent-team/hooks/use-team-agents'
import {
	useEnvelopes,
	useRevokeEnvelope,
} from '#/domain/approvals/hooks/use-approvals'
import {
	describeRevokeError,
	ENVELOPE_STATUS_LABEL,
	ENVELOPE_STATUS_TONE,
	type Envelope,
	formatWhen,
} from '#/domain/approvals/model'
import { Panel, PanelEmpty, Row, Rows, RowTitle } from '#/domain/audit/ui/rows'
import { Sev } from '#/domain/audit/ui/sev'
import { ConfirmDialog } from '#/domain/routines/ui/confirm-dialog'
import { shortName } from '#/lib/agent-name'

interface Props {
	notice: string | null
}

export function EnvelopesSection({ notice }: Props) {
	const [inactive, setInactive] = useState(false)
	const [target, setTarget] = useState<Envelope | null>(null)
	const [error, setError] = useState<string | null>(null)
	const query = useEnvelopes(inactive)
	const agents = useTeamAgents(false).data?.items
	const revoke = useRevokeEnvelope()
	const items = query.data?.items ?? []

	const agentName = (id: string) => {
		const agent = agents?.find((a) => a.id === id)
		return agent ? shortName(agent.name) : 'Agent inconnu'
	}

	return (
		<section aria-labelledby="envelopes-title" className="mt-8">
			<div className="mb-2 flex flex-wrap items-center gap-2">
				<div className="min-w-0 flex-1">
					<h2 id="envelopes-title" className="m-0 text-[14px] font-semibold">
						Pré-approbations
					</h2>
					<p className="m-0 text-xs text-muted-foreground">
						Appels d'outils autorisés d'avance, dans la limite d'un nombre
						d'appels et d'une durée
					</p>
				</div>
				<label className="flex items-center gap-1.5 text-xs text-muted-foreground">
					<input
						type="checkbox"
						checked={inactive}
						onChange={(event) => setInactive(event.target.checked)}
					/>
					Afficher les inactives
				</label>
			</div>
			{notice ? (
				<InlineAlert tone="info" className="mb-2">
					{notice}
				</InlineAlert>
			) : null}
			{error ? (
				<InlineAlert tone="danger" className="mb-2">
					{error}
				</InlineAlert>
			) : null}
			{query.isError ? (
				<div className="grid gap-2">
					<InlineAlert tone="danger">
						Impossible de charger les pré-approbations.
					</InlineAlert>
					<div>
						<Button variant="outline" onClick={() => void query.refetch()}>
							Réessayer
						</Button>
					</div>
				</div>
			) : query.isPending ? (
				<output className="m-0 text-muted-foreground">
					Chargement des pré-approbations…
				</output>
			) : items.length === 0 ? (
				<Panel>
					<PanelEmpty
						icon={ShieldCheck}
						title={
							inactive
								? 'Aucune pré-approbation'
								: 'Aucune pré-approbation active'
						}
					>
						Depuis une demande d'appel d'outil, « Approuver et autoriser les
						prochains appels » en crée une.
					</PanelEmpty>
				</Panel>
			) : (
				<Panel>
					<Rows>
						{items.map((envelope) => (
							<Row
								key={envelope.id}
								aria-label={`Pré-approbation ${envelope.id}`}
							>
								<RowTitle
									title={`${agentName(envelope.agent_id)} · ${envelope.tools.join(', ')}`}
									sub={`${envelope.used_calls}/${envelope.max_calls} appels · expire le ${formatWhen(envelope.expires_at)}`}
								/>
								<Sev tone={ENVELOPE_STATUS_TONE[envelope.status]}>
									{ENVELOPE_STATUS_LABEL[envelope.status]}
								</Sev>
								{envelope.status === 'active' ? (
									<Button
										type="button"
										size="sm"
										variant="outline"
										disabled={revoke.isPending}
										aria-label={`Révoquer la pré-approbation de ${agentName(envelope.agent_id)} : ${envelope.tools.join(', ')}`}
										onClick={() => setTarget(envelope)}
									>
										Révoquer
									</Button>
								) : null}
							</Row>
						))}
					</Rows>
				</Panel>
			)}
			<ConfirmDialog
				open={target !== null}
				title="Révoquer cette pré-approbation ?"
				description={
					target
						? `${agentName(target.agent_id)} devra de nouveau demander une validation pour ${target.tools.join(', ')}.`
						: ''
				}
				confirmLabel="Révoquer"
				onOpenChange={(open) => {
					if (!open) setTarget(null)
				}}
				onConfirm={() => {
					if (!target) return
					setError(null)
					revoke.mutate(
						{ path: { envelope_id: target.id } },
						{ onError: (e) => setError(describeRevokeError(e)) },
					)
					setTarget(null)
				}}
			/>
		</section>
	)
}
