import { type FormEvent, useState } from 'react'
import { InlineAlert } from '#/components/layout/inline-alert'
import { Button } from '#/components/ui/button'
import { Checkbox } from '#/components/ui/checkbox'
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '#/components/ui/dialog'
import {
	type KeyDraft,
	type ProviderKey,
	type ProviderSpec,
	validateEdit,
	validateKeyDraft,
} from '#/domain/providers/model'

export type KeyDialogTarget =
	| {
			mode: 'add'
			spec: ProviderSpec
			askModel: boolean
			firstProvider: boolean
	  }
	| { mode: 'edit'; spec: ProviderSpec; providerKey: ProviderKey }

interface Props {
	target: KeyDialogTarget | null
	pending: boolean
	error: string | null
	onSubmit: (target: KeyDialogTarget, draft: KeyDraft) => void
	onClose: () => void
}

const CONTROL =
	'rounded-[6px] border bg-background px-[9px] py-1.5 text-[13px] text-foreground outline-none focus-visible:border-primary'
const LABEL = 'grid gap-1 text-xs text-muted-foreground'

export function KeyDialog({ target, onClose, ...rest }: Props) {
	return (
		<Dialog
			open={target !== null}
			onOpenChange={(next) => (next ? null : onClose())}
		>
			<DialogContent aria-describedby={undefined}>
				{target ? (
					<KeyForm target={target} onClose={onClose} {...rest} />
				) : null}
			</DialogContent>
		</Dialog>
	)
}

function KeyForm({
	target,
	pending,
	error,
	onSubmit,
	onClose,
}: Omit<Props, 'target'> & { target: KeyDialogTarget }) {
	const { spec } = target
	const editing = target.mode === 'edit'
	const [label, setLabel] = useState(
		target.mode === 'edit' ? target.providerKey.label : '',
	)
	const [priority, setPriority] = useState(
		target.mode === 'edit' ? String(target.providerKey.priority) : '',
	)
	const [apiKey, setApiKey] = useState('')
	const [baseUrl, setBaseUrl] = useState('')
	const [model, setModel] = useState('')
	const [isDefault, setIsDefault] = useState(
		target.mode === 'add' ? target.firstProvider : false,
	)
	const [invalid, setInvalid] = useState<string | null>(null)
	const askModel = target.mode === 'add' && target.askModel

	const submit = (event: FormEvent) => {
		event.preventDefault()
		const draft = { label, apiKey, baseUrl, priority, model, isDefault }
		const problem = editing
			? validateEdit(draft)
			: validateKeyDraft(spec, draft, { askModel })
		setInvalid(problem)
		if (problem) return
		onSubmit(target, draft)
		setApiKey('')
	}

	const title = `${editing ? 'Modifier une clé' : 'Ajouter une clé'} ${spec.name}`
	return (
		<form onSubmit={submit} aria-label={title} className="grid gap-3">
			<DialogHeader>
				<DialogTitle>{title}</DialogTitle>
				<DialogDescription>
					{editing
						? 'Le secret ne peut pas être modifié : supprimez la clé et ajoutez-en une autre.'
						: 'Votre clé est chiffrée côté serveur et ne sera plus jamais affichée.'}
				</DialogDescription>
			</DialogHeader>
			{invalid || error ? (
				<InlineAlert tone="danger">{invalid ?? error}</InlineAlert>
			) : null}
			<label htmlFor="key-label" className={LABEL}>
				Libellé
				<input
					id="key-label"
					value={label}
					maxLength={100}
					onChange={(event) => setLabel(event.target.value)}
					className={CONTROL}
				/>
			</label>
			{editing ? null : (
				<label htmlFor="provider-key" className={LABEL}>
					Clé API
					<input
						id="provider-key"
						type="password"
						autoComplete="off"
						spellCheck={false}
						value={apiKey}
						onChange={(event) => setApiKey(event.target.value)}
						className={CONTROL}
					/>
				</label>
			)}
			{!editing && spec.needsBaseUrl ? (
				<label htmlFor="provider-base-url" className={LABEL}>
					URL de base
					<input
						id="provider-base-url"
						value={baseUrl}
						placeholder="https://…/v1"
						onChange={(event) => setBaseUrl(event.target.value)}
						className={CONTROL}
					/>
					{spec.baseUrlHelp ? <span>{spec.baseUrlHelp}</span> : null}
				</label>
			) : null}
			<label htmlFor="key-priority" className={LABEL}>
				Priorité (0 à 100, la plus basse d'abord)
				<input
					id="key-priority"
					inputMode="numeric"
					value={priority}
					placeholder="0"
					onChange={(event) => setPriority(event.target.value)}
					className={CONTROL}
				/>
			</label>
			{askModel ? (
				<>
					<label htmlFor="provider-model" className={LABEL}>
						Modèle par défaut
						<input
							id="provider-model"
							value={model}
							placeholder={spec.modelPlaceholder}
							onChange={(event) => setModel(event.target.value)}
							className={CONTROL}
						/>
					</label>
					<Checkbox
						label="Utiliser par défaut"
						checked={isDefault}
						onCheckedChange={(value) => setIsDefault(value === true)}
					/>
				</>
			) : null}
			<DialogFooter>
				<Button type="button" variant="outline" onClick={onClose}>
					Annuler
				</Button>
				<Button type="submit" disabled={pending}>
					{pending ? 'Enregistrement…' : 'Enregistrer'}
				</Button>
			</DialogFooter>
		</form>
	)
}
