import { KeyRound } from 'lucide-react'
import { EmptyState } from '#/components/layout/empty-state'
import { InlineAlert } from '#/components/layout/inline-alert'
import { Notice } from '#/components/layout/notice'
import { Page } from '#/components/layout/page'
import { PageHeader } from '#/components/layout/page-header'
import { Button } from '#/components/ui/button'
import {
	PROVIDER_SPECS,
	type ProviderGroup,
	type ProviderKey,
	type ProviderSpec,
	type RoutingStrategy,
} from '#/domain/providers/model'
import type { TestState } from '#/domain/providers/ui/key-row'
import { ProviderCard } from '#/domain/providers/ui/provider-card'

export interface ProvidersCopy {
	title: string
	description: string
	loadError: string
	emptyTitle: string
	emptyDescription: string
}

interface Props {
	copy: ProvidersCopy
	groups: ReadonlyArray<ProviderGroup>
	now: number
	canManage: boolean
	loading: boolean
	error: boolean
	notice: string | null
	busy: boolean
	tests: Readonly<Record<string, TestState>>
	onRetry: () => void
	onAdd: (spec: ProviderSpec) => void
	onToggle: (key: ProviderKey, enabled: boolean) => void
	onEdit: (spec: ProviderSpec, key: ProviderKey) => void
	onTest: (key: ProviderKey) => void
	onDelete: (spec: ProviderSpec, key: ProviderKey) => void
	onStrategy: (spec: ProviderSpec, strategy: RoutingStrategy) => void
	onMakeDefault?:
		| ((spec: ProviderSpec, group: ProviderGroup) => void)
		| undefined
}

export function ProvidersView({
	copy,
	groups,
	now,
	canManage,
	loading,
	error,
	notice,
	busy,
	tests,
	onRetry,
	onAdd,
	onToggle,
	onEdit,
	onTest,
	onDelete,
	onStrategy,
	onMakeDefault,
}: Props) {
	return (
		<Page>
			<PageHeader title={copy.title} description={copy.description} />
			<Notice message={notice} className="mb-3" />
			{error ? (
				<div className="grid gap-2">
					<InlineAlert tone="danger">{copy.loadError}</InlineAlert>
					<div>
						<Button variant="outline" onClick={onRetry}>
							Réessayer
						</Button>
					</div>
				</div>
			) : loading ? (
				<output className="m-0 text-muted-foreground">
					Chargement des fournisseurs…
				</output>
			) : (
				<div className="grid gap-3">
					{groups.length === 0 ? (
						<EmptyState
							icon={KeyRound}
							title={copy.emptyTitle}
							description={copy.emptyDescription}
						/>
					) : null}
					<div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 xl:grid-cols-3">
						{PROVIDER_SPECS.map((spec) => (
							<ProviderCard
								key={spec.kind}
								spec={spec}
								group={groups.find((g) => g.kind === spec.kind)}
								now={now}
								canManage={canManage}
								busy={busy}
								tests={tests}
								onAdd={onAdd}
								onToggle={onToggle}
								onEdit={onEdit}
								onTest={onTest}
								onDelete={onDelete}
								onStrategy={onStrategy}
								onMakeDefault={onMakeDefault}
							/>
						))}
					</div>
				</div>
			)}
		</Page>
	)
}
