import { Check, Pencil, Trash2, Wrench } from 'lucide-react'
import { Button } from '#/components/ui/button'
import { Switch } from '#/components/ui/switch'
import { Sev } from '#/domain/audit/ui/sev'
import {
	formatInstant,
	keyTitle,
	maskedPreview,
	type ProviderKey,
	pausedUntil,
} from '#/domain/providers/model'

export type TestState = { ok: true } | { ok: false; message: string }

interface Props {
	providerKey: ProviderKey
	now: number
	canManage: boolean
	busy: boolean
	test: TestState | undefined
	onToggle: (key: ProviderKey, enabled: boolean) => void
	onEdit: (key: ProviderKey) => void
	onTest: (key: ProviderKey) => void
	onDelete: (key: ProviderKey) => void
}

export function KeyRow({
	providerKey: key,
	now,
	canManage,
	busy,
	test,
	onToggle,
	onEdit,
	onTest,
	onDelete,
}: Props) {
	const title = keyTitle(key)
	const paused = pausedUntil(key, now)
	return (
		<li
			aria-label={title}
			className="grid gap-1.5 border-t pt-[7px] first:border-t-0 first:pt-0"
		>
			<div className="flex flex-wrap items-center gap-2">
				<span className="min-w-0 truncate text-[13px] font-medium">
					{title}
				</span>
				<span className="font-mono text-xs text-muted-foreground">
					{maskedPreview(key.preview)}
				</span>
				<Sev tone="info">Priorité {key.priority}</Sev>
				{key.enabled ? null : <Sev tone="info">Désactivée</Sev>}
				{paused ? (
					<Sev tone="warn">
						En pause jusqu'à {formatInstant(paused.toISOString())}
					</Sev>
				) : null}
			</div>
			<div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
				{key.base_url ? (
					<span className="min-w-0 truncate font-mono">{key.base_url}</span>
				) : null}
				<span>
					{key.last_used_at
						? `Utilisée le ${formatInstant(key.last_used_at)}`
						: 'Jamais utilisée'}
				</span>
			</div>
			{canManage ? (
				<div className="flex flex-wrap items-center gap-1.5">
					<Switch
						aria-label={`Activer ${title}`}
						checked={key.enabled}
						disabled={busy}
						onCheckedChange={(value) => onToggle(key, value)}
					/>
					<Button
						variant="outline"
						size="sm"
						disabled={busy}
						aria-label={`Modifier ${title}`}
						onClick={() => onEdit(key)}
					>
						<Pencil aria-hidden="true" />
						Modifier
					</Button>
					<Button
						variant="outline"
						size="sm"
						disabled={busy}
						aria-label={`Tester ${title}`}
						onClick={() => onTest(key)}
					>
						<Wrench aria-hidden="true" />
						Tester
					</Button>
					<Button
						variant="outline"
						size="sm"
						disabled={busy}
						aria-label={`Supprimer ${title}`}
						onClick={() => onDelete(key)}
					>
						<Trash2 aria-hidden="true" />
						Supprimer
					</Button>
				</div>
			) : null}
			{test ? (
				test.ok ? (
					<p className="m-0 flex items-center gap-1.5 text-signal-success">
						<Check className="size-3.5" aria-hidden="true" />
						Connexion réussie : le fournisseur répond.
					</p>
				) : (
					<p role="alert" className="m-0 text-signal-danger">
						{test.message}
					</p>
				)
			) : null}
		</li>
	)
}
