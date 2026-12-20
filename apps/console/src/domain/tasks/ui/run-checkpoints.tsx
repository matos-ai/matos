import { Check } from 'lucide-react'
import { useState } from 'react'
import { InlineAlert } from '#/components/layout/inline-alert'
import { parsePatch, stepLabel } from '#/domain/tasks/checkpoints'
import {
	useRunCheckpoint,
	useRunCheckpoints,
} from '#/domain/tasks/hooks/use-run-checkpoints'
import { cn } from '#/lib/utils'

const LINE_CLASS = {
	add: 'text-signal-success',
	remove: 'text-signal-danger',
	hunk: 'text-muted-foreground',
	meta: 'text-muted-foreground',
	context: '',
} as const

const DIFF =
	'squircle m-0 max-h-96 overflow-auto rounded-[12px] bg-tile px-3.5 py-3 font-mono text-xs leading-[1.7]'

export function RunCheckpoints({
	runId,
	enabled,
}: {
	runId: string
	enabled: boolean
}) {
	const list = useRunCheckpoints(runId, enabled)
	const [selected, setSelected] = useState<number | null>(null)
	const steps = list.data?.checkpoints ?? []
	if (steps.length === 0) return null
	const current = steps.find((step) => step.seq === selected)
	return (
		<section aria-label="Étapes" className="grid gap-3">
			<ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
				{steps.map((step) => (
					<li key={step.seq}>
						<button
							type="button"
							aria-pressed={step.seq === selected}
							onClick={() =>
								setSelected(step.seq === selected ? null : step.seq)
							}
							className={cn(
								'inline-flex min-h-7 items-center gap-1.5 rounded-full bg-signal-success-soft px-2.5 text-[12.5px] font-medium text-signal-success outline-none hover:ring-1 hover:ring-signal-success/40 focus-visible:outline-2 focus-visible:outline-ring',
								step.seq === selected && 'ring-1 ring-signal-success',
							)}
						>
							<Check aria-hidden="true" className="size-3.5" />
							{stepLabel(step)}
						</button>
					</li>
				))}
			</ul>
			{current ? <StepDiff runId={runId} step={current} /> : null}
		</section>
	)
}

function StepDiff({
	runId,
	step,
}: {
	runId: string
	step: { seq: number; truncated: boolean; files: ReadonlyArray<string> }
}) {
	const detail = useRunCheckpoint(runId, step.truncated ? null : step.seq)
	if (step.truncated) {
		return (
			<div className="grid gap-1 text-[13px]">
				<p className="m-0 text-muted-foreground">
					Diff trop volumineux, seules les statistiques sont gardées
				</p>
				<ul className={cn(DIFF, 'list-none')}>
					{step.files.map((file) => (
						<li key={file}>{file}</li>
					))}
				</ul>
			</div>
		)
	}
	if (detail.isError) {
		return (
			<InlineAlert tone="danger">Impossible de charger le diff.</InlineAlert>
		)
	}
	if (!detail.data) {
		return <p className="m-0 text-[13px] text-muted-foreground">Chargement…</p>
	}
	const lines = parsePatch(detail.data.patch)
	return (
		<section aria-label="Modification proposée">
			<pre className={DIFF}>
				{lines.map((line, index) => (
					<div
						// biome-ignore lint/suspicious/noArrayIndexKey: diff lines have no identity
						key={index}
						data-kind={line.kind}
						className={cn('whitespace-pre', LINE_CLASS[line.kind])}
					>
						{line.text || ' '}
					</div>
				))}
			</pre>
		</section>
	)
}
