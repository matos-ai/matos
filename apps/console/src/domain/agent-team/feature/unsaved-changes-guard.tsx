import { useBlocker } from '@tanstack/react-router'
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from '#/components/ui/alert-dialog'

interface Props {
	active: boolean
	agentId: string
	name: string
}

export function UnsavedChangesGuard({ active, agentId, name }: Props) {
	const blocker = useBlocker({
		shouldBlockFn: ({ next }) =>
			!('agentId' in next.params && next.params.agentId === agentId),
		enableBeforeUnload: active,
		disabled: !active,
		withResolver: true,
	})
	return (
		<AlertDialog
			open={blocker.status === 'blocked'}
			onOpenChange={(open) => (open ? undefined : blocker.reset?.())}
		>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>Abandonner les modifications ?</AlertDialogTitle>
					<AlertDialogDescription>
						Ce que tu as changé sur {name} n'est pas enregistré et sera perdu.
					</AlertDialogDescription>
				</AlertDialogHeader>
				<AlertDialogFooter>
					<AlertDialogCancel>Continuer à modifier</AlertDialogCancel>
					<AlertDialogAction onClick={() => blocker.proceed?.()}>
						Abandonner
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	)
}
