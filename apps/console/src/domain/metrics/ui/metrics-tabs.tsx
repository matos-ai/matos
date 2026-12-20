import { Link, type LinkProps } from '@tanstack/react-router'

export interface MetricsTabLink {
	label: string
	link: LinkProps
}

interface Props {
	label: string
	tabs: ReadonlyArray<MetricsTabLink>
}

/** Onglets segmentés de la maquette, portés par l'URL : l'actif porte `aria-current="page"`. */
export function MetricsTabs({ label, tabs }: Props) {
	return (
		<nav
			aria-label={label}
			className="squircle inline-flex max-w-full overflow-x-auto rounded-[9px] bg-secondary p-0.5"
		>
			{tabs.map((tab) => (
				<Link
					key={tab.label}
					{...tab.link}
					className="squircle inline-flex min-h-[30px] items-center whitespace-nowrap rounded-[7px] px-3 text-[13px] font-medium text-foreground hover:bg-card/60 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring aria-[current=page]:bg-card aria-[current=page]:font-semibold aria-[current=page]:shadow-xs"
				>
					{tab.label}
				</Link>
			))}
		</nav>
	)
}
