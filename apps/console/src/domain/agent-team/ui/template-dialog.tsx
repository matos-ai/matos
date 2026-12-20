import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from '#/components/ui/dialog'
import type { AgentTemplate } from '#/domain/agent-team/agent-template'
import { TemplateCatalog } from '#/domain/agent-team/ui/template-catalog'

interface Props {
	open: boolean
	status: 'pending' | 'error' | 'success'
	templates: ReadonlyArray<AgentTemplate>
	onClose: () => void
}

export function TemplateDialog({ open, status, templates, onClose }: Props) {
	return (
		<Dialog open={open} onOpenChange={(next) => (next ? null : onClose())}>
			<DialogContent className="max-h-[calc(100vh-4rem)] max-w-[760px] overflow-y-auto">
				<DialogHeader>
					<DialogTitle>Créer depuis un gabarit</DialogTitle>
					<DialogDescription>
						Le gabarit préremplit l'assistant : tout reste modifiable avant
						d'enregistrer. L'agent ne reçoit aucun accès aux dépôts ni aux
						connecteurs.
					</DialogDescription>
				</DialogHeader>
				<TemplateCatalog status={status} templates={templates} />
			</DialogContent>
		</Dialog>
	)
}
