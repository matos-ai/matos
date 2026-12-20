import { Link } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import type { Schemas } from '#/api/api.client'
import { InlineAlert } from '#/components/layout/inline-alert'
import { Notice } from '#/components/layout/notice'
import { Page } from '#/components/layout/page'
import { PageHeader } from '#/components/layout/page-header'
import { SectionTitle } from '#/components/layout/section-title'
import { Button } from '#/components/ui/button'
import { CONNECTOR_TABS, type ConnectorTab } from '#/domain/connectors/tabs'
import {
	ConnectorCard,
	type ToolsState,
} from '#/domain/connectors/ui/connector-card'

interface Props {
	connectors: ReadonlyArray<Schemas.McpConnectorResponse>
	tab: ConnectorTab
	counts: Readonly<Record<ConnectorTab, number | undefined>>
	loading: boolean
	error: boolean
	notice: string | null
	banner: string | null
	busyIds: ReadonlyArray<string>
	tools: Readonly<Record<string, ToolsState>>
	onAdd: () => void
	onRetry: () => void
	onConnect: (id: string) => void
	onDisconnect: (id: string) => void
	onTest: (id: string) => void
	onArchive: (id: string, archived: boolean) => void
}

export function ConnectorsView({
	connectors,
	tab,
	counts,
	loading,
	error,
	notice,
	banner,
	busyIds,
	tools,
	onAdd,
	onRetry,
	onConnect,
	onDisconnect,
	onTest,
	onArchive,
}: Props) {
	return (
		<Page>
			<PageHeader
				title="Connecteurs"
				description="Des serveurs MCP qui donnent des outils à tes agents. Chaque appel passe par la politique d'accès."
				actions={
					<Button size="lg" onClick={onAdd}>
						<Plus aria-hidden="true" />
						Ajouter un connecteur
					</Button>
				}
			/>
			{banner ? (
				<InlineAlert tone="success" className="mb-3">
					{banner}
				</InlineAlert>
			) : null}
			<Notice message={notice} className="mb-3" />
			<nav
				aria-label="Connecteurs"
				className="mb-6 flex w-fit gap-0.5 rounded-[9px] bg-secondary p-0.5"
			>
				{CONNECTOR_TABS.map((t) => (
					<Link
						key={t.slug}
						to="/connectors/{-$tab}"
						params={{ tab: t.slug }}
						aria-current={t.slug === tab ? 'page' : undefined}
						className="squircle inline-flex min-h-[30px] items-center rounded-[7px] px-3 text-[13px] font-medium text-muted-foreground transition-colors duration-150 hover:text-foreground aria-[current=page]:bg-card aria-[current=page]:font-semibold aria-[current=page]:text-foreground aria-[current=page]:shadow-raised"
					>
						{counts[t.slug] === undefined
							? t.label
							: `${t.label} · ${counts[t.slug]}`}
					</Link>
				))}
			</nav>
			{error ? (
				<div className="grid gap-2">
					<InlineAlert tone="danger">
						Impossible de charger les connecteurs.
					</InlineAlert>
					<div>
						<Button variant="outline" onClick={onRetry}>
							Réessayer
						</Button>
					</div>
				</div>
			) : loading ? (
				<output className="m-0 text-[14px] text-muted-foreground">
					Chargement des connecteurs…
				</output>
			) : connectors.length === 0 ? (
				<SectionTitle
					headingLevel="h2"
					title="Aucun connecteur"
					description={
						tab === 'archives'
							? 'Les connecteurs archivés apparaîtront ici.'
							: 'Ajoute un serveur MCP pour donner des outils à tes agents.'
					}
				/>
			) : (
				<div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,300px),1fr))] gap-3.5">
					{connectors.map((c) => (
						<ConnectorCard
							key={c.id}
							connector={c}
							busy={busyIds.includes(c.id)}
							tools={tools[c.id]}
							onConnect={onConnect}
							onDisconnect={onDisconnect}
							onTest={onTest}
							onArchive={onArchive}
						/>
					))}
				</div>
			)}
		</Page>
	)
}
