import { AudioLines, FileText } from 'lucide-react'
import { isAudio } from '#/domain/tasks/attachments'

export function FileIcon({
	mediaType,
	className,
}: {
	mediaType: string
	className?: string
}) {
	const Icon = isAudio(mediaType) ? AudioLines : FileText
	return <Icon aria-hidden="true" className={className} />
}
