import type { Schemas } from '#/api/api.client'
import {
	addParticipants,
	validateBody,
	validateParticipants,
	validateTitle,
} from '#/domain/transcripts/transcript-rules'

export interface TranscriptDraft {
	title: string
	body: string
	meetingDate: string
	participants: string
	projectId: string
}

export const EMPTY_DRAFT: TranscriptDraft = {
	title: '',
	body: '',
	meetingDate: '',
	participants: '',
	projectId: '',
}

export function participantsOf(raw: string): string[] {
	return addParticipants([], raw)
}

export function joinParticipants(names: readonly string[]): string {
	return names.join(', ')
}

export function validateDraft(draft: TranscriptDraft): string | undefined {
	return (
		validateTitle(draft.title) ??
		validateBody(draft.body) ??
		validateParticipants(participantsOf(draft.participants))
	)
}

export function submitBody(
	draft: TranscriptDraft,
	projects: ReadonlyArray<Schemas.ProjectResponse>,
): Schemas.SubmitTranscriptRequest {
	const project = projects.find((entry) => entry.id === draft.projectId)
	const participants = participantsOf(draft.participants)
	return {
		title: draft.title.trim(),
		body: draft.body,
		...(draft.meetingDate ? { meeting_date: draft.meetingDate } : {}),
		...(participants.length > 0 ? { participants } : {}),
		...(project
			? {
					project_id: project.id,
					...(project.client ? { client_id: project.client.id } : {}),
				}
			: {}),
	}
}

export function isRunActive(status: Schemas.RunStatusResponse): boolean {
	return status === 'queued' || status === 'running' || status === 'paused'
}

export function proposedOf(
	cards: ReadonlyArray<Schemas.CardResponse>,
	transcriptId: string,
): Schemas.CardResponse[] {
	return cards.filter(
		(card) =>
			card.column === 'proposed' &&
			card.provenance?.transcript_id === transcriptId,
	)
}

export function runStatusLabel(status: Schemas.RunStatusResponse): string {
	switch (status) {
		case 'queued':
			return 'En attente'
		case 'running':
			return 'Analyse en cours'
		case 'paused':
			return 'En pause'
		case 'succeeded':
			return 'Analyse terminée'
		case 'failed':
			return 'Analyse échouée'
		case 'cancelled':
			return 'Analyse annulée'
	}
}
