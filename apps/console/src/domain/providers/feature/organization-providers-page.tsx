import { useIsAdmin } from '#/domain/identity/hooks/use-is-admin'
import { ProviderKeysManager } from '#/domain/providers/feature/provider-keys-manager'
import { useOrgProviderKeys } from '#/domain/providers/hooks/use-providers'

const COPY = {
	title: "Fournisseurs de l'organisation",
	description:
		"Clés partagées : les agents de l'organisation les utilisent dans l'ordre de priorité ou à tour de rôle",
	loadError: "Impossible de charger les fournisseurs de l'organisation.",
	emptyTitle: 'Aucune clé pour l’organisation',
	emptyDescription:
		'Ajoutez une clé ci-dessous : les membres sans clé personnelle exécuteront leurs agents avec elle.',
}

export function OrganizationProvidersPage() {
	const api = useOrgProviderKeys()
	const admin = useIsAdmin()
	return (
		<ProviderKeysManager
			api={api}
			copy={COPY}
			canManage={admin}
			deleteWarning="La clé sera effacée pour toute l'organisation. Si c'est la dernière de ce fournisseur, les agents sans clé personnelle ne pourront plus s'exécuter avec lui."
		/>
	)
}
