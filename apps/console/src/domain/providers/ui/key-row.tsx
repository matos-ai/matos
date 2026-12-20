import { Check } from 'lucide-react'
import { Button } from '#/components/ui/button'
import { Switch } from '#/components/ui/switch'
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

const TAG =
	'rounded-[6px] bg-tile px-1.5 py-px text-[11.5px] text-foreground/80'
const SMALL = 'h-[30px] rounded-[8px] px-2.5 text-[12.5px] squircle'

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
			className="grid gap-1.5 border-t border-hairline pt-2.5 first:border-t-0 first:pt-0"
		>
			<div className="flex flex-wrap items-center gap-1.5">
				<span className="min-w-0 truncate text-[13px] font-medium">
					{title}
				</span>
				<span className={TAG}>Priorité {key.priority}</span>
				{key.enabled ? null : <span className={TAG}>Désactivée</span>}
				{paused ? (
					<span className={TAG}>
						En pause jusqu'à {formatInstant(paused.toISOString())}
					</span>
				) : null}
			</div>
			<span className="min-w-0 truncate font-mono text-xs text-foreground/80">
				{key.base_url ? (
					key.base_url
				) : key.preview ? (
					<>
						clé <span>{maskedPreview(key.preview)}</span>
					</>
				) : (
					'Aucune clé'
				)}
			</span>
			<span className="text-xs text-muted-foreground">
				{key.last_used_at
					? `Utilisée le ${formatInstant(key.last_used_at)}`
					: 'Jamais utilisée'}
			</span>
			{test ? (
				test.ok ? (
					<p className="m-0 flex items-center gap-1.5 text-xs text-signal-success">
						<Check className="size-3.5" aria-hidden="true" />
						Connexion réussie : le fournisseur répond.
					</p>
				) : (
					<p role="alert" className="m-0 text-xs text-signal-danger">
						{test.message}
					</p>
				)
			) : null}
			{canManage ? (
				<div className="flex flex-wrap items-center gap-1.5">
					<Switch
						aria-label={`Activer ${title}`}
						checked={key.enabled}
						disabled={busy}
						onCheckedChange={(value) => onToggle(key, value)}
					/>
					<Button
						variant="secondary"
						className={SMALL}
						disabled={busy}
						aria-label={`Tester ${title}`}
						onClick={() => onTest(key)}
					>
						Tester
					</Button>
					<Button
						variant="ghost"
						className={SMALL}
						disabled={busy}
						aria-label={`Modifier ${title}`}
						onClick={() => onEdit(key)}
					>
						Modifier
					</Button>
					<Button
						variant="ghost"
						className={SMALL}
						disabled={busy}
						aria-label={`Supprimer ${title}`}
						onClick={() => onDelete(key)}
					>
						Supprimer
					</Button>
				</div>
			) : null}
		</li>
	)
}
