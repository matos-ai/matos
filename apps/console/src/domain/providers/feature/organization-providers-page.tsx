import { useIsAdmin } from '#/domain/identity/hooks/use-is-admin'
import { ModelPricesSection } from '#/domain/providers/feature/model-prices-section'
import { ModelRolesSection } from '#/domain/providers/feature/model-roles-section'
import { ProviderKeysManager } from '#/domain/providers/feature/provider-keys-manager'
import { useOrgProviderKeys } from '#/domain/providers/hooks/use-providers'

const COPY = {
	title: 'Modèles',
	description: "Un modèle par rôle d'agent, chez le fournisseur de ton choix.",
	sectionDescription: 'Où tournent les modèles.',
	loadError: "Impossible de charger les fournisseurs de l'organisation.",
	emptyTitle: 'Aucune clé pour l’organisation',
	emptyDescription:
		'Ajoute une clé : les membres sans clé personnelle exécuteront leurs agents avec elle.',
}

export function OrganizationProvidersPage() {
	const api = useOrgProviderKeys()
	const admin = useIsAdmin()
	return (
		<ProviderKeysManager
			api={api}
			copy={COPY}
			lead={
				<>
					<ModelRolesSection canManage={admin} />
					{admin ? <ModelPricesSection canManage /> : null}
				</>
			}
			canManage={admin}
			deleteWarning="La clé sera effacée pour toute l'organisation. Si c'est la dernière de ce fournisseur, les agents sans clé personnelle ne pourront plus s'exécuter avec lui."
		/>
	)
}
