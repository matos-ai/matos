import { type FormEvent, useState } from 'react'
import { InlineAlert } from '#/components/layout/inline-alert'
import { Page } from '#/components/layout/page'
import { PageHeader } from '#/components/layout/page-header'
import { SectionCard } from '#/components/layout/section-card'
import { Button } from '#/components/ui/button'
import { FormSelect } from '#/components/ui/form-select'
import { useProjects } from '#/domain/projects/hooks/use-projects'
import { useFileDrop } from '#/domain/transcripts/hooks/use-file-drop'
import { useReadDocument } from '#/domain/transcripts/hooks/use-read-document'
import { useTranscribe } from '#/domain/transcripts/hooks/use-transcribe'
import {
	useMoveCard,
	useProposedCards,
	useSubmitTranscript,
	useTranscriptRun,
} from '#/domain/transcripts/hooks/use-transcript-submission'
import {
	EMPTY_DRAFT,
	joinParticipants,
	participantsOf,
	proposedOf,
	submitBody,
	type TranscriptDraft,
	validateDraft,
} from '#/domain/transcripts/model'
import {
	importTranscript,
	isAudioFile,
	isPdfFile,
	titleFromFileName,
	validateTranscriptFile,
} from '#/domain/transcripts/transcript-import'
import { mergeParticipants } from '#/domain/transcripts/transcript-rules'
import { ProposedCards } from '#/domain/transcripts/ui/proposed-cards'
import { RunStatus } from '#/domain/transcripts/ui/run-status'
import {
	type ImportedFile,
	type Pending,
	TranscriptDropzone,
} from '#/domain/transcripts/ui/transcript-dropzone'
import { isApiRequestError } from '#/lib/api-error'

const CONTROL =
	'rounded-[6px] border bg-background px-[9px] py-1.5 text-[13px] text-foreground outline-none focus-visible:border-primary'
const LABEL = 'grid gap-1 text-xs text-muted-foreground'

interface Submitted {
	runId: string
	transcriptId: string
}

function submitErrorMessage(error: unknown): string {
	const status = isApiRequestError(error) ? error.status : undefined
	if (status === 403) return "Tu n'as pas le droit de déposer un transcript."
	if (status === 422) return 'Le transcript est invalide.'
	return "L'envoi a échoué. Réessaie."
}

function moveErrorMessage(error: unknown): string {
	if (isApiRequestError(error) && error.status === 409) {
		return 'Cette tâche a changé entre-temps : la liste vient d’être mise à jour.'
	}
	return 'Le déplacement a échoué. Réessaie.'
}

export function TranscriptPage() {
	const [draft, setDraft] = useState<TranscriptDraft>(EMPTY_DRAFT)
	const [imported, setImported] = useState<ImportedFile | null>(null)
	const [fileError, setFileError] = useState<string | null>(null)
	const [invalid, setInvalid] = useState<string | null>(null)
	const [submitted, setSubmitted] = useState<Submitted | null>(null)
	const projects = useProjects(false)
	const transcribe = useTranscribe()
	const readDocument = useReadDocument()
	const submit = useSubmitTranscript()
	const run = useTranscriptRun(submitted?.runId ?? null)
	const succeeded = run.data?.status === 'succeeded'
	const cards = useProposedCards(succeeded)
	const move = useMoveCard()
	const set = (patch: Partial<TranscriptDraft>) =>
		setDraft((current) => ({ ...current, ...patch }))

	const pending: Pending | null = transcribe.fileName
		? { label: 'Transcription en cours…', fileName: transcribe.fileName }
		: readDocument.fileName
			? { label: 'Lecture du PDF en cours…', fileName: readDocument.fileName }
			: null

	const fill = (file: File, patch: Partial<TranscriptDraft>, note: string) => {
		setDraft((current) => ({
			...current,
			...patch,
			title:
				current.title.trim() === ''
					? titleFromFileName(file.name)
					: current.title,
		}))
		setImported({ name: file.name, note })
	}

	const handleFile = async (file: File) => {
		setFileError(null)
		const problem = validateTranscriptFile(file)
		if (problem) {
			setFileError(problem)
			return
		}
		if (isAudioFile(file.name)) {
			const outcome = await transcribe.run(file)
			if (outcome.kind === 'failed') setFileError(outcome.message)
			if (outcome.kind === 'done') {
				fill(file, { body: outcome.text }, `transcrit par ${outcome.model}`)
			}
			return
		}
		if (isPdfFile(file.name)) {
			const outcome = await readDocument.run(file)
			if (outcome.kind === 'failed') setFileError(outcome.message)
			if (outcome.kind === 'done') {
				fill(file, { body: outcome.text }, `lu par ${outcome.model}`)
			}
			return
		}
		const result = importTranscript(file.name, await file.text())
		const names = mergeParticipants(
			participantsOf(draft.participants),
			result.participants,
		)
		fill(
			file,
			{ body: result.text, participants: joinParticipants(names) },
			`${result.participants.length} participant(s) détecté(s)`,
		)
	}

	const drop = useFileDrop(
		(file) => void handleFile(file),
		setFileError,
		pending !== null,
	)

	const cancel = () => {
		transcribe.cancel()
		readDocument.cancel()
	}

	const onSubmit = (event: FormEvent) => {
		event.preventDefault()
		const problem = validateDraft(draft)
		setInvalid(problem ?? null)
		if (problem) return
		submit.mutate(
			{
				body: submitBody(
					draft,
					projects.data?.items.map((item) => item.project) ?? [],
				),
			},
			{
				onSuccess: (response) =>
					setSubmitted({
						runId: response.run_id,
						transcriptId: response.transcript_id,
					}),
			},
		)
	}

	const reset = () => {
		setSubmitted(null)
		setDraft(EMPTY_DRAFT)
		setImported(null)
		setFileError(null)
		submit.reset()
		move.reset()
	}

	if (submitted) {
		const proposed = proposedOf(cards.data?.items ?? [], submitted.transcriptId)
		return (
			<Page className="leading-[1.4]">
				<PageHeader
					title="Transcript déposé"
					description="Les agents analysent le transcript et proposent des tâches à valider."
					actions={
						<Button variant="outline" onClick={reset}>
							Déposer un autre transcript
						</Button>
					}
				/>
				<SectionCard title="Analyse">
					<RunStatus run={run.data} error={run.isError} />
				</SectionCard>
				{succeeded ? (
					<SectionCard title="Tâches proposées" flush={false}>
						{move.isError ? (
							<InlineAlert tone="danger" className="mb-2.5">
								{moveErrorMessage(move.error)}
							</InlineAlert>
						) : null}
						{cards.isError ? (
							<InlineAlert tone="danger">
								Impossible de charger les tâches proposées.
							</InlineAlert>
						) : cards.isPending ? (
							<output className="text-[13px] text-muted-foreground">
								Chargement…
							</output>
						) : proposed.length === 0 ? (
							<p className="m-0 text-[13px] text-muted-foreground">
								Aucune tâche proposée pour ce transcript.
							</p>
						) : (
							<ProposedCards
								cards={proposed}
								busy={move.isPending}
								onMove={(card, to) =>
									move.mutate({
										path: { card_id: card.id },
										body: { to, expected_version: card.version },
									})
								}
							/>
						)}
					</SectionCard>
				) : null}
			</Page>
		)
	}

	return (
		<Page className="leading-[1.4]">
			<PageHeader
				title="Déposer un transcript"
				description="Dépose un fichier ou colle le texte : les agents en tirent des tâches à valider."
			/>
			<form
				onSubmit={onSubmit}
				aria-label="Nouveau transcript"
				className="grid gap-3"
			>
				{invalid || submit.isError ? (
					<InlineAlert tone="danger">
						{invalid ?? submitErrorMessage(submit.error)}
					</InlineAlert>
				) : null}
				<TranscriptDropzone
					imported={imported}
					error={fileError}
					isDragging={drop.isDragging}
					disabled={submit.isPending}
					pending={pending}
					dropHandlers={drop.handlers}
					onFileSelected={(file) => void handleFile(file)}
					onRemove={() => {
						setImported(null)
						set({ body: '' })
					}}
					onCancel={cancel}
				/>
				<label htmlFor="transcript-body" className={LABEL}>
					Transcript
					<textarea
						id="transcript-body"
						rows={12}
						value={draft.body}
						onChange={(event) => set({ body: event.target.value })}
						className={CONTROL}
					/>
				</label>
				<label htmlFor="transcript-title" className={LABEL}>
					Titre
					<input
						id="transcript-title"
						value={draft.title}
						onChange={(event) => set({ title: event.target.value })}
						className={CONTROL}
					/>
				</label>
				<div className="grid gap-2.5 sm:grid-cols-2">
					<label htmlFor="transcript-date" className={LABEL}>
						Date de la réunion (facultatif)
						<input
							id="transcript-date"
							type="date"
							value={draft.meetingDate}
							onChange={(event) => set({ meetingDate: event.target.value })}
							className={CONTROL}
						/>
					</label>
					<label htmlFor="transcript-project" className={LABEL}>
						Projet (facultatif)
						<FormSelect
							id="transcript-project"
							value={draft.projectId}
							onChange={(event) => set({ projectId: event.target.value })}
							className={CONTROL}
						>
							<option value="">Aucun</option>
							{(projects.data?.items ?? []).map(({ project }) => (
								<option key={project.id} value={project.id}>
									{project.client
										? `${project.name} · ${project.client.name}`
										: project.name}
								</option>
							))}
						</FormSelect>
					</label>
				</div>
				<label htmlFor="transcript-participants" className={LABEL}>
					Participants (facultatif, séparés par des virgules)
					<input
						id="transcript-participants"
						value={draft.participants}
						onChange={(event) => set({ participants: event.target.value })}
						className={CONTROL}
					/>
				</label>
				<div>
					<Button type="submit" disabled={submit.isPending || pending !== null}>
						Déposer le transcript
					</Button>
				</div>
			</form>
		</Page>
	)
}
