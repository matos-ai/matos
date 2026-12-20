import type { ReactNode } from 'react'
import { cn } from '#/lib/utils'

interface Props {
	children: ReactNode
	className?: string
}

/** Contenu d'une page : colonne centrée de 1120 px, marges aérées (maquette Studio). */
export function Page({ children, className }: Props) {
	return (
		<div
			className={cn(
				'mx-auto flex w-full max-w-[1120px] min-w-0 flex-col px-5 pt-8 pb-14 md:px-10 md:pt-11',
				className,
			)}
		>
			{children}
		</div>
	)
}
