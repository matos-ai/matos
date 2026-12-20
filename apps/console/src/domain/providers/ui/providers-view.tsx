import { ChevronDown } from 'lucide-react'
import type { ReactNode } from 'react'
import { Notice } from '#/components/layout/notice'
import { Page } from '#/components/layout/page'
import { PageHeader } from '#/components/layout/page-header'
import { SectionTitle } from '#/components/layout/section-title'
import { Button } from '#/components/ui/button'
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from '#/components/ui/dropdown-menu'
import { Skeleton } from '#/components/ui/skeleton'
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
	sectionDescription: string
	loadError: string
	emptyTitle: string
	emptyDescription: string
}

interface Props {
	copy: ProvidersCopy
	/** Section affichée avant les fournisseurs (les rôles, sur la page de l'organisation). */
	lead?: ReactNode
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

const GRID =
	'grid grid-cols-[repeat(auto-fill,minmax(min(240px,100%),1fr))] gap-3.5'

export function ProvidersView({
	copy,
	lead,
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
	const groupOf = (spec: ProviderSpec) =>
		groups.find((g) => g.kind === spec.kind)
	const ordered = [
		...PROVIDER_SPECS.filter((spec) => groupOf(spec)),
		...PROVIDER_SPECS.filter((spec) => !groupOf(spec)),
	]
	return (
		<Page className="gap-12">
			<div>
				<PageHeader title={copy.title} description={copy.description} />
				<Notice message={notice} />
			</div>
			{lead}
			<section aria-labelledby="providers-title">
				<SectionTitle
					id="providers-title"
					title="Fournisseurs"
					description={copy.sectionDescription}
					actions={
						canManage && !loading && !error ? (
							<AddProviderMenu busy={busy} onAdd={onAdd} />
						) : null
					}
				/>
				{error ? (
					<div role="alert">
						<p className="m-0 mb-3 text-[13px] text-muted-foreground">
							{copy.loadError}
						</p>
						<Button variant="outline" onClick={onRetry}>
							Réessayer
						</Button>
					</div>
				) : loading ? (
					<output className={GRID}>
						<span className="sr-only">Chargement des fournisseurs…</span>
						{['a', 'b', 'c'].map((key) => (
							<Skeleton key={key} className="h-40 rounded-[16px] squircle" />
						))}
					</output>
				) : (
					<>
						{groups.length === 0 ? (
							<p className="m-0 mb-4 text-[13px] text-muted-foreground">
								<strong className="font-semibold text-foreground">
									{copy.emptyTitle}
								</strong>{' '}
								· {copy.emptyDescription}
							</p>
						) : null}
						<div className={GRID}>
							{ordered.map((spec) => (
								<ProviderCard
									key={spec.kind}
									spec={spec}
									group={groupOf(spec)}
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
					</>
				)}
			</section>
		</Page>
	)
}

interface MenuProps {
	busy: boolean
	onAdd: (spec: ProviderSpec) => void
}

function AddProviderMenu({ busy, onAdd }: MenuProps) {
	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button
					variant="secondary"
					disabled={busy}
					className="h-[34px] rounded-[9px] px-3.5 squircle"
				>
					Ajouter un fournisseur
					<ChevronDown aria-hidden="true" />
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end">
				{PROVIDER_SPECS.map((spec) => (
					<DropdownMenuItem key={spec.kind} onSelect={() => onAdd(spec)}>
						{spec.name}
					</DropdownMenuItem>
				))}
			</DropdownMenuContent>
		</DropdownMenu>
	)
}
