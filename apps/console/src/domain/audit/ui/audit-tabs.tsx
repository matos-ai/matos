import { Link } from '@tanstack/react-router'
import { AUDIT_TABS } from '#/domain/audit/tabs'

/** Onglets de l'audit en contrôle segmenté ; l'actif porte `aria-current="page"`. */
export function AuditTabs() {
	return (
		<nav
			aria-label="Sections de l'audit"
			className="squircle inline-flex max-w-full overflow-x-auto rounded-[9px] bg-secondary p-0.5"
		>
			{AUDIT_TABS.map((tab) => (
				<Link
					key={tab.slug}
					to="/audit/{-$tab}"
					params={{ tab: tab.slug }}
					className="squircle inline-flex min-h-[30px] items-center rounded-[7px] px-3 text-[13px] font-medium whitespace-nowrap text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring aria-[current=page]:bg-card aria-[current=page]:font-semibold aria-[current=page]:text-foreground aria-[current=page]:shadow-xs"
				>
					{tab.label}
				</Link>
			))}
		</nav>
	)
}
