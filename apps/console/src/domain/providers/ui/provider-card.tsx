import { Star } from 'lucide-react'
import { Button } from '#/components/ui/button'
import {
	type ProviderGroup,
	type ProviderKey,
	type ProviderSpec,
	providerKindLabel,
	type RoutingStrategy,
	STRATEGIES,
} from '#/domain/providers/model'
import { KeyRow, type TestState } from '#/domain/providers/ui/key-row'
import { cn } from '#/lib/utils'

interface Props {
	spec: ProviderSpec
	group: ProviderGroup | undefined
	now: number
	canManage: boolean
	busy: boolean
	tests: Readonly<Record<string, TestState>>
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

const SMALL = 'h-[30px] rounded-[8px] px-2.5 text-[12.5px] squircle'

export function ProviderCard({
	spec,
	group,
	now,
	canManage,
	busy,
	tests,
	onAdd,
	onToggle,
	onEdit,
	onTest,
	onDelete,
	onStrategy,
	onMakeDefault,
}: Props) {
	const keys = group?.keys ?? []
	const connected = keys.length > 0
	return (
		<article
			aria-label={spec.name}
			className={cn(
				'flex min-w-0 flex-col gap-2.5 rounded-[16px] border p-[18px] squircle',
				connected ? 'bg-card' : 'bg-rail',
			)}
		>
			<div className="flex items-center gap-2.5">
				<span
					aria-hidden="true"
					className={cn(
						'flex size-9 shrink-0 items-center justify-center rounded-[10px] font-bold squircle',
						connected
							? 'bg-action text-action-foreground'
							: 'bg-tile text-muted-foreground',
					)}
				>
					{spec.name.charAt(0)}
				</span>
				<span className="min-w-0 flex-1">
					<h3 className="m-0 truncate text-[15px] font-semibold">
						{spec.name}
					</h3>
					<span className="block text-xs text-muted-foreground">
						{providerKindLabel(spec.kind)}
					</span>
				</span>
				{group?.is_default ? (
					<span className="shrink-0 rounded-full bg-tile px-2 py-0.5 text-[11.5px] font-medium">
						Par défaut
					</span>
				) : null}
			</div>
			{connected && group?.default_model ? (
				<dl className="m-0 flex flex-wrap gap-x-1.5 text-xs text-muted-foreground">
					<dt>Modèle par défaut</dt>
					<dd className="m-0 font-mono text-foreground/80">
						{group.default_model}
					</dd>
				</dl>
			) : null}
			{connected ? (
				<ul className="m-0 grid list-none gap-2.5 p-0">
					{keys.map((key) => (
						<KeyRow
							key={key.id}
							providerKey={key}
							now={now}
							canManage={canManage}
							busy={busy}
							test={tests[key.id]}
							onToggle={onToggle}
							onEdit={(target) => onEdit(spec, target)}
							onTest={onTest}
							onDelete={(target) => onDelete(spec, target)}
						/>
					))}
				</ul>
			) : (
				<span className="font-mono text-xs text-foreground/80">Aucune clé</span>
			)}
			<div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1 text-[12.5px]">
				<span
					className={cn(
						'inline-flex items-center gap-1.5',
						connected ? 'text-signal-success' : 'text-muted-foreground',
					)}
				>
					<span
						aria-hidden="true"
						className={cn(
							'size-1.5 rounded-full',
							connected ? 'bg-signal-success' : 'bg-faint/50',
						)}
					/>
					{connected ? 'Connecté' : 'Non configuré'}
				</span>
				{canManage ? (
					<Button
						variant="secondary"
						className={SMALL}
						disabled={busy}
						onClick={() => onAdd(spec)}
					>
						Ajouter une clé
					</Button>
				) : null}
			</div>
			{canManage && group && connected ? (
				<div className="flex flex-wrap items-center gap-2 border-t border-hairline pt-2.5">
					<label className="flex items-center gap-1.5 text-xs text-muted-foreground">
						Stratégie
						<select
							aria-label={`Stratégie ${spec.name}`}
							value={group.strategy}
							disabled={busy}
							onChange={(event) =>
								onStrategy(spec, event.target.value as RoutingStrategy)
							}
							className="h-7 rounded-[8px] border bg-card px-1.5 text-xs text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
						>
							{STRATEGIES.map((strategy) => (
								<option key={strategy.value} value={strategy.value}>
									{strategy.label}
								</option>
							))}
						</select>
					</label>
					{onMakeDefault && !group.is_default && group.default_model ? (
						<Button
							variant="ghost"
							size="sm"
							disabled={busy}
							onClick={() => onMakeDefault(spec, group)}
						>
							<Star aria-hidden="true" />
							Définir par défaut
						</Button>
					) : null}
				</div>
			) : null}
		</article>
	)
}
