import { ProviderKeysManager } from '#/domain/providers/feature/provider-keys-manager'
import { useMyProviderKeys } from '#/domain/providers/hooks/use-providers'

const COPY = {
	title: 'Fournisseurs LLM',
	description:
		"Vos propres clés : les agents que vous lancez s'exécutent avec votre fournisseur",
	loadError: 'Impossible de charger vos fournisseurs.',
	emptyTitle: 'Aucun fournisseur connecté',
	emptyDescription:
		"Les agents que vous lancez s'exécutent avec votre propre fournisseur LLM. Connectez-en un ci-dessous pour pouvoir les exécuter.",
}

export function ProvidersPage() {
	const api = useMyProviderKeys()
	return (
		<ProviderKeysManager
			api={api}
			copy={COPY}
			canManage
			deleteWarning="Votre clé sera effacée. Si c'est la dernière de ce fournisseur, les agents que vous lancez ne pourront plus s'exécuter avec lui."
		/>
	)
}
