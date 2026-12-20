import type { ReactNode } from 'react'
import { SectionTitle } from '#/components/layout/section-title'

interface Props {
	title: string
	description: string
	tone?: 'neutral' | 'error'
	action?: ReactNode
}

/** État d'une liste vide ou en échec, au format « Titre · phrase grise ». */
export function ListState({
	title,
	description,
	tone = 'neutral',
	action,
}: Props) {
	return (
		<div role={tone === 'error' ? 'alert' : undefined} className="py-6">
			<SectionTitle title={title} description={description} />
			{action}
		</div>
	)
}
