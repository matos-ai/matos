import { Link } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { PageHeader } from '#/components/layout/page-header'
import { Button } from '#/components/ui/button'

interface Props {
	orgChart?: boolean
	onTemplates?: () => void
}

const ACTION = 'h-9 rounded-[10px] px-3.5 text-sm squircle'

export function AgentsHeader({ orgChart = false, onTemplates }: Props) {
	return (
		<PageHeader
			title="Agents"
			description="Ton équipe : qui fait quoi, avec quel modèle, et jusqu'où elle peut aller."
			actions={
				<>
					<Button asChild variant="secondary" className={ACTION}>
						<Link
							to="/agents/organigramme"
							aria-current={orgChart ? 'page' : undefined}
						>
							Organigramme
						</Link>
					</Button>
					{onTemplates ? (
						<Button
							type="button"
							variant="secondary"
							className={ACTION}
							onClick={onTemplates}
						>
							Créer depuis un gabarit
						</Button>
					) : null}
					<Button asChild className={ACTION}>
						<Link to="/agents/nouveau">
							<Plus aria-hidden="true" />
							Recruter un agent
						</Link>
					</Button>
				</>
			}
		/>
	)
}
