import { Link } from '@tanstack/react-router'
import type { Crumb } from '#/components/layout/breadcrumbs'
import { cn } from '#/lib/utils'

interface Props {
	crumbs: ReadonlyArray<Crumb>
}

const FOCUS =
	'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'

/** Fil d'Ariane discret des pages imbriquées ; absent sur une page de premier niveau. */
export function BreadcrumbBar({ crumbs }: Props) {
	if (crumbs.length < 2) return null
	return (
		<nav
			aria-label="Fil d'Ariane"
			className="mx-auto w-full max-w-[1120px] px-5 pt-5 md:px-10"
		>
			<ol className="m-0 flex min-w-0 list-none items-center gap-1.5 overflow-hidden p-0 text-[13px] whitespace-nowrap text-muted-foreground">
				{crumbs.map((crumb, index) => {
					const last = index === crumbs.length - 1
					return (
						<li
							key={crumb.to ?? crumb.label}
							className="flex min-w-0 items-center gap-1.5"
						>
							{index > 0 ? (
								<span aria-hidden="true" className="text-faint">
									/
								</span>
							) : null}
							{crumb.to && !last ? (
								<Link
									to={crumb.to}
									className={cn(
										'truncate rounded-sm hover:text-foreground',
										FOCUS,
									)}
								>
									{crumb.label}
								</Link>
							) : (
								<span
									aria-current={last ? 'page' : undefined}
									className="truncate text-foreground"
								>
									{crumb.label}
								</span>
							)}
							{crumb.tag ? (
								<span className="font-mono text-[11px] font-medium text-faint">
									{crumb.tag}
								</span>
							) : null}
						</li>
					)
				})}
			</ol>
		</nav>
	)
}
