import { NotificationSettingsSection } from '#/domain/identity/feature/notification-settings-section'
import { ProviderKeysManager } from '#/domain/providers/feature/provider-keys-manager'
import { useMyProviderKeys } from '#/domain/providers/hooks/use-providers'

const COPY = {
	title: 'Mes clés LLM',
	description:
		"Tes propres clés : les agents que tu lances s'exécutent avec ton fournisseur.",
	sectionDescription: 'Où tournent les agents que tu lances.',
	loadError: 'Impossible de charger vos fournisseurs.',
	emptyTitle: 'Aucun fournisseur connecté',
	emptyDescription:
		'Les agents que tu lances tournent avec ton propre fournisseur LLM. Ajoute une clé pour pouvoir les exécuter.',
}

export function ProvidersPage() {
	const api = useMyProviderKeys()
	return (
		<ProviderKeysManager
			api={api}
			copy={COPY}
			lead={<NotificationSettingsSection />}
			canManage
			deleteWarning="Votre clé sera effacée. Si c'est la dernière de ce fournisseur, les agents que vous lancez ne pourront plus s'exécuter avec lui."
		/>
	)
}
