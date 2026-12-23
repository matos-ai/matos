import type { ReactNode } from 'react'
import { SectionTitle } from '#/components/layout/section-title'

interface Props {
	title: string
	description: string
	action?: ReactNode
}

export function ListState({ title, description, action }: Props) {
	return (
		<div role="alert" className="py-6">
			<SectionTitle title={title} description={description} />
			{action}
		</div>
	)
}
