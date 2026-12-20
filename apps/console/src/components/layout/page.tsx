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
				'mx-auto flex w-full max-w-[1120px] min-w-0 flex-col px-4 pt-6 pb-10 sm:px-5 sm:pt-8 sm:pb-14 md:px-10 md:pt-11',
				className,
			)}
		>
			{children}
		</div>
	)
}
