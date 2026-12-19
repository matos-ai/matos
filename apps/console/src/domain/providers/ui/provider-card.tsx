import { KeyRound, Plus, Star } from 'lucide-react'
import { Button } from '#/components/ui/button'
import { Sev } from '#/domain/audit/ui/sev'
import {
	type ProviderGroup,
	type ProviderKey,
	type ProviderSpec,
	type RoutingStrategy,
	STRATEGIES,
} from '#/domain/providers/model'
import { KeyRow, type TestState } from '#/domain/providers/ui/key-row'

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
			className="flex min-w-0 flex-col gap-2 overflow-hidden rounded-lg border bg-card px-3 py-[11px]"
		>
			<div className="flex flex-wrap items-center gap-2">
				<h3 className="m-0 text-[13px] font-semibold">{spec.name}</h3>
				<Sev tone={connected ? 'ok' : 'info'}>
					{connected ? 'Connecté' : 'Non connecté'}
				</Sev>
				{group?.is_default ? <Sev tone="vio">Par défaut</Sev> : null}
			</div>
			{connected && group?.default_model ? (
				<dl className="m-0 flex gap-1.5 text-xs text-muted-foreground">
					<dt>Modèle par défaut</dt>
					<dd className="m-0 font-mono">{group.default_model}</dd>
				</dl>
			) : null}
			{connected ? (
				<ul className="m-0 grid list-none gap-[7px] p-0">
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
			) : null}
			{canManage ? (
				<div className="flex flex-wrap items-center gap-2 border-t pt-[7px]">
					<Button size="sm" disabled={busy} onClick={() => onAdd(spec)}>
						{connected ? (
							<Plus aria-hidden="true" />
						) : (
							<KeyRound aria-hidden="true" />
						)}
						{connected ? 'Ajouter une clé' : 'Connecter'}
					</Button>
					{onMakeDefault &&
					group &&
					!group.is_default &&
					group.default_model ? (
						<Button
							variant="outline"
							size="sm"
							disabled={busy}
							onClick={() => onMakeDefault(spec, group)}
						>
							<Star aria-hidden="true" />
							Définir par défaut
						</Button>
					) : null}
					{connected && group ? (
						<label className="flex items-center gap-1.5 text-xs text-muted-foreground">
							Stratégie
							<select
								aria-label={`Stratégie ${spec.name}`}
								value={group.strategy}
								disabled={busy}
								onChange={(event) =>
									onStrategy(spec, event.target.value as RoutingStrategy)
								}
								className="h-6 rounded-[6px] border bg-background px-1.5 text-xs text-foreground"
							>
								{STRATEGIES.map((strategy) => (
									<option key={strategy.value} value={strategy.value}>
										{strategy.label}
									</option>
								))}
							</select>
						</label>
					) : null}
				</div>
			) : null}
		</article>
	)
}
