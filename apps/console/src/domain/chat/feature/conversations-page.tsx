import { useNavigate } from '@tanstack/react-router'
import { MessageSquare } from 'lucide-react'
import { useState } from 'react'
import { EmptyState } from '#/components/layout/empty-state'
import { InlineAlert } from '#/components/layout/inline-alert'
import { Page } from '#/components/layout/page'
import { PageHeader } from '#/components/layout/page-header'
import { Skeleton } from '#/components/ui/skeleton'
import { chatErrorMessage } from '#/domain/chat/chat-errors'
import {
	useConversations,
	useCreateConversation,
	useUpdateConversation,
} from '#/domain/chat/hooks/use-conversations'
import { ConversationRow } from '#/domain/chat/ui/conversation-row'
import { useGithubRepositoryChoices } from '#/domain/integrations/hooks/use-github'
import { conversationOffer } from '#/domain/tasks/repository-offer'
import { AttachMenu } from '#/domain/tasks/ui/attach-menu'
import { Composer, ComposerChips } from '#/domain/tasks/ui/composer'
import { RepositoryChips } from '#/domain/tasks/ui/repository-chips'

export function ConversationsPage() {
	const navigate = useNavigate()
	const conversations = useConversations()
	const create = useCreateConversation()
	const archive = useUpdateConversation()
	const installation = useGithubRepositoryChoices()
	const [value, setValue] = useState('')
	const [repositories, setRepositories] = useState<string[]>([])
	const items = (conversations.data?.conversations ?? []).filter(
		(conversation) => !conversation.archived,
	)

	function submit() {
		const message = value.trim()
		if (message === '' || create.isPending) return
		create.mutate(
			{
				body: {
					message,
					...(repositories.length > 0 ? { repositories } : {}),
				},
			},
			{
				onSuccess: ({ id }) => {
					setValue('')
					setRepositories([])
					void navigate({
						to: '/chat/$conversationId',
						params: { conversationId: id },
					})
				},
			},
		)
	}

	return (
		<Page className="leading-[1.4]">
			<PageHeader
				title="Conversations"
				description="Parlez au Capitaine : il cherche, propose des cartes et vous laisse décider."
			/>
			<Composer
				className="mb-6"
				label="Message au Capitaine"
				placeholder="Que voulez-vous demander au Capitaine ?"
				value={value}
				onValueChange={setValue}
				onSubmit={submit}
				submitLabel="Nouvelle conversation"
				submitDisabled={value.trim() === '' || create.isPending}
				chips={
					repositories.length > 0 ? (
						<ComposerChips>
							<RepositoryChips
								repositories={repositories}
								onChange={setRepositories}
							/>
						</ComposerChips>
					) : null
				}
				attach={
					<AttachMenu
						repositories={conversationOffer(installation, repositories)}
						repos={repositories}
						onRepos={setRepositories}
					/>
				}
				footer={
					create.isError ? (
						<InlineAlert tone="danger" className="mt-2.5">
							{chatErrorMessage(create.error)}
						</InlineAlert>
					) : null
				}
			/>
			{archive.isError ? (
				<InlineAlert tone="danger" className="mb-2.5">
					{chatErrorMessage(archive.error)}
				</InlineAlert>
			) : null}
			{conversations.isError ? (
				<InlineAlert tone="danger">
					Impossible de charger les conversations.
				</InlineAlert>
			) : conversations.isPending ? (
				<output className="flex flex-col gap-2">
					<span className="sr-only">Chargement…</span>
					{['a', 'b', 'c'].map((key) => (
						<Skeleton key={key} className="h-14 rounded-lg" />
					))}
				</output>
			) : items.length === 0 ? (
				<EmptyState
					icon={MessageSquare}
					title="Aucune conversation"
					description="Posez une première question au Capitaine ci-dessus."
				/>
			) : (
				<ul
					aria-label="Conversations"
					className="m-0 flex list-none flex-col gap-2 p-0"
				>
					{items.map((conversation) => (
						<ConversationRow
							key={conversation.id}
							conversation={conversation}
							busy={archive.isPending}
							onArchive={() =>
								archive.mutate({
									path: { id: conversation.id },
									body: { archived: true },
								})
							}
						/>
					))}
				</ul>
			)}
		</Page>
	)
}
