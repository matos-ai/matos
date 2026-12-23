import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '#/lib/utils'

interface Props {
	icon: LucideIcon
	title: string
	description: string
	action?: ReactNode
	className?: string
}

export function EmptyState({
	icon: Icon,
	title,
	description,
	action,
	className,
}: Props) {
	return (
		<div
			className={cn(
				'squircle flex flex-col items-center justify-center gap-4 rounded-[16px] border-[1.5px] border-border border-dashed px-6 py-16 text-center',
				className,
			)}
		>
			<span className="squircle flex size-11 items-center justify-center rounded-[12px] bg-tile text-foreground">
				<Icon className="size-5" aria-hidden="true" />
			</span>
			<div className="flex max-w-sm flex-col gap-1">
				<p className="m-0 text-[15px] font-semibold">{title}</p>
				<p className="m-0 text-[13px] text-muted-foreground">{description}</p>
			</div>
			{action}
		</div>
	)
}
