import { ExternalLink, X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { InlineAlert } from '#/components/layout/inline-alert'
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetTitle,
} from '#/components/ui/sheet'
import {
	type BlobUrl,
	useAttachmentBlobUrl,
} from '#/domain/tasks/hooks/use-attachment-blob'
import type { MessageFile } from '#/domain/tasks/hooks/use-attachment-drafts'
import { cn } from '#/lib/utils'

interface Props {
	file: MessageFile
	onClose: () => void
}

const HEADER = 'flex h-12 shrink-0 items-center gap-1 border-b pl-4'
const ICON_BUTTON =
	'grid size-7 shrink-0 cursor-pointer place-items-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring'

function NewTabLink({ blob }: { blob: BlobUrl }) {
	if (blob.status !== 'ready') return null
	return (
		<a
			href={blob.url}
			target="_blank"
			rel="noreferrer"
			aria-label="Ouvrir dans un nouvel onglet"
			title="Ouvrir dans un nouvel onglet"
			className={ICON_BUTTON}
		>
			<ExternalLink aria-hidden="true" className="size-4" />
		</a>
	)
}

function PdfFrame({ name, blob }: { name: string; blob: BlobUrl }) {
	if (blob.status === 'loading') {
		return (
			<output className="block p-4 text-[13px] text-muted-foreground">
				Chargement du document…
			</output>
		)
	}
	if (blob.status === 'failed') {
		return (
			<InlineAlert tone="danger" className="m-4">
				Impossible de charger ce document.
			</InlineAlert>
		)
	}
	if (navigator.pdfViewerEnabled === false) {
		return (
			<p className="m-0 p-4 text-[13px] text-muted-foreground">
				Ce navigateur n'affiche pas les PDF dans une page. Ouvre le document
				dans un nouvel onglet.
			</p>
		)
	}
	return (
		<iframe
			title={name}
			src={`${blob.url}#navpanes=0&view=FitH`}
			className="min-h-0 w-full flex-1 border-0"
		/>
	)
}

/** Aperçu à côté du contenu, qui reste lisible et utilisable. */
export function PdfPanel({ file, onClose }: Props) {
	const blob = useAttachmentBlobUrl(file.id, true)
	const closeRef = useRef<HTMLButtonElement>(null)
	useEffect(() => {
		const opener = document.activeElement
		closeRef.current?.focus()
		return () => {
			if (opener instanceof HTMLElement) opener.focus()
		}
	}, [])
	return (
		<aside
			aria-label={`Aperçu de ${file.name}`}
			onKeyDown={(event) => {
				if (event.key === 'Escape') onClose()
			}}
			className="sticky top-0 flex h-dvh min-w-0 flex-1 flex-col border-l bg-card"
		>
			<header className={cn(HEADER, 'pr-3')}>
				<h2
					title={file.name}
					className="m-0 min-w-0 flex-1 truncate text-[13px] font-medium"
				>
					{file.name}
				</h2>
				<NewTabLink blob={blob} />
				<button
					ref={closeRef}
					type="button"
					aria-label="Fermer l'aperçu"
					title="Fermer l'aperçu"
					onClick={onClose}
					className={ICON_BUTTON}
				>
					<X aria-hidden="true" className="size-4" />
				</button>
			</header>
			<PdfFrame name={file.name} blob={blob} />
		</aside>
	)
}

function SheetInner({ file }: { file: MessageFile }) {
	const blob = useAttachmentBlobUrl(file.id, true)
	return (
		<>
			<header className={cn(HEADER, 'pr-12')}>
				<SheetTitle className="min-w-0 flex-1 truncate text-[13px] font-medium">
					{file.name}
				</SheetTitle>
				<SheetDescription className="sr-only">
					Aperçu du document
				</SheetDescription>
				<NewTabLink blob={blob} />
			</header>
			<PdfFrame name={file.name} blob={blob} />
		</>
	)
}

/** Aperçu par-dessus la page, quand la place manque à côté. */
export function PdfSheet({
	file,
	onClose,
}: {
	file: MessageFile | null
	onClose: () => void
}) {
	return (
		<Sheet open={file !== null} onOpenChange={(open) => !open && onClose()}>
			<SheetContent className="sm:max-w-[860px] [&>button]:top-2.5">
				{file ? <SheetInner key={file.id} file={file} /> : null}
			</SheetContent>
		</Sheet>
	)
}
