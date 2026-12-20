import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { PixelCrab } from '#/components/brand/pixel-crab'
import {
	formatCost,
	formatTokens,
	relativeAge,
} from '#/domain/dashboard/format'
import { PRIORITY_LABEL, type Task } from '#/domain/tasks/model'
import { taskPathId } from '#/domain/tasks/task-ids'
import { cn } from '#/lib/utils'

export interface TaskDetailsProps {
	task: Task
	agent: { name: string; hue: number; model: string } | null
	/** Qui a créé la tâche, en toutes lettres. */
	author: string
	parentShortId: string | null
	subtasks: ReadonlyArray<Task>
	/** Le début du dernier run. */
	startedAt: string | null
	/** Les compteurs du run en cours. */
	usage: { tokens: number; costMicros: number } | null
	/** Les accès de l'agent assigné. */
	grants: { repositories: number; connectors: number } | null
	pendingDecisions: number
}

const LINK = 'text-link hover:text-foreground'
const MONO = 'font-mono text-xs'

const fullFormat = new Intl.DateTimeFormat('fr-FR', {
	dateStyle: 'full',
	timeStyle: 'medium',
})
const dayFormat = new Intl.DateTimeFormat('fr-FR', {
	day: 'numeric',
	month: 'short',
	year: 'numeric',
	hour: '2-digit',
	minute: '2-digit',
})

function When({ iso, relative = false }: { iso: string; relative?: boolean }) {
	const time = Date.parse(iso)
	return (
		<time dateTime={iso} title={fullFormat.format(time)}>
			{relative ? relativeAge(iso) : dayFormat.format(time)}
		</time>
	)
}

function Row({
	label,
	mono = false,
	children,
}: {
	label: string
	mono?: boolean
	children: ReactNode
}) {
	return (
		<div className="flex justify-between gap-3 border-b border-hairline py-2.5">
			<dt className="shrink-0 text-muted-foreground">{label}</dt>
			<dd
				className={cn(
					'm-0 min-w-0 text-right [overflow-wrap:anywhere]',
					mono && MONO,
				)}
			>
				{children}
			</dd>
		</div>
	)
}

function Guard({
	attention = false,
	children,
}: {
	attention?: boolean
	children: ReactNode
}) {
	return (
		<li className="flex gap-2">
			<span
				aria-hidden="true"
				className={cn(
					'w-2.5 shrink-0 font-bold',
					attention ? 'text-signal-attention-ink' : 'text-signal-success',
				)}
			>
				{attention ? '!' : '✓'}
			</span>
			{children}
		</li>
	)
}

const plural = (n: number, one: string, many: string) =>
	`${n} ${n === 1 ? one : many}`

/** Le panneau de droite du fil : les propriétés de la tâche, puis ses garde-fous. */
export function TaskDetails({
	task,
	agent,
	author,
	parentShortId,
	subtasks,
	startedAt,
	usage,
	grants,
	pendingDecisions,
}: TaskDetailsProps) {
	const card = task.card
	return (
		<aside
			aria-label="Détails de la tâche"
			className="min-w-0 text-[13.5px] leading-[1.4]"
		>
			<h2 className="m-0 text-[13px] font-semibold text-muted-foreground">
				Détails
			</h2>
			<dl className="m-0 mt-3.5 flex flex-col">
				<Row label="Agent">
					{agent ? (
						<span className="inline-flex items-center gap-1.5">
							<PixelCrab hue={agent.hue} />
							{agent.name}
						</span>
					) : (
						<span className="text-muted-foreground">Non assignée</span>
					)}
				</Row>
				{agent?.model ? (
					<Row label="Modèle" mono>
						{agent.model}
					</Row>
				) : null}
				{task.project ? <Row label="Projet">{task.project}</Row> : null}
				{card.client ? <Row label="Client">{card.client.name}</Row> : null}
				{card.repositories.length > 0 ? (
					<Row label={card.repositories.length > 1 ? 'Dépôts' : 'Dépôt'} mono>
						{card.repositories.map((name) => (
							<span key={name} className="block">
								{name}
							</span>
						))}
					</Row>
				) : null}
				<Row label="Priorité">{PRIORITY_LABEL[card.priority]}</Row>
				{card.labels.length > 0 ? (
					<Row label="Étiquettes">{card.labels.join(', ')}</Row>
				) : null}
				<Row label="Origine">{author}</Row>
				{task.parentId ? (
					<Row label="Parent">
						<Link
							to="/tasks/$taskId"
							params={{ taskId: taskPathId(task.parentId) }}
							className={cn(LINK, MONO)}
						>
							{parentShortId ?? task.parentId.slice(0, 8)}
						</Link>
					</Row>
				) : null}
				{subtasks.length > 0 ? (
					<Row label="Sous-tâches">
						<span className="flex flex-wrap justify-end gap-x-2">
							{subtasks.map((c) => (
								<Link
									key={c.id}
									to="/tasks/$taskId"
									params={{ taskId: taskPathId(c.id) }}
									className={cn(LINK, MONO)}
								>
									{c.shortId}
								</Link>
							))}
						</span>
					</Row>
				) : null}
				{startedAt ? (
					<Row label="Démarrée">
						<When iso={startedAt} relative />
					</Row>
				) : null}
				<Row label="Créée">
					<When iso={card.created_at} />
				</Row>
				<Row label="Mise à jour">
					<When iso={card.updated_at} relative />
				</Row>
				{usage ? (
					<>
						<Row label="Jetons">{formatTokens(usage.tokens)}</Row>
						<Row label="Coût">{formatCost(usage.costMicros)}</Row>
					</>
				) : null}
			</dl>
			<h2 className="m-0 mt-7 text-[13px] font-semibold text-muted-foreground">
				Garde-fous
			</h2>
			<ul className="m-0 mt-3 flex list-none flex-col gap-2.5 p-0 text-[13px]">
				{grants ? (
					<>
						<Guard>
							{grants.repositories > 0
								? `Accès limité à ${plural(grants.repositories, 'dépôt autorisé', 'dépôts autorisés')}`
								: 'Aucun dépôt accessible'}
						</Guard>
						<Guard>
							{grants.connectors > 0
								? `Accès limité à ${plural(grants.connectors, 'connecteur autorisé', 'connecteurs autorisés')}`
								: 'Aucun connecteur autorisé'}
						</Guard>
					</>
				) : (
					<Guard>Aucun agent assigné : rien ne s'exécute</Guard>
				)}
				{pendingDecisions > 0 ? (
					<Guard attention>
						{pendingDecisions === 1
							? 'Une décision attend ton accord'
							: `${pendingDecisions} décisions attendent ton accord`}
					</Guard>
				) : null}
			</ul>
			<Link
				to="/audit/{-$tab}"
				params={{ tab: 'activite' }}
				className={cn('mt-[18px] inline-block text-[13px]', LINK)}
			>
				Voir dans le journal d'audit
			</Link>
		</aside>
	)
}
