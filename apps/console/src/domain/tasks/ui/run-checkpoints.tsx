import { useState } from 'react'
import { InlineAlert } from '#/components/layout/inline-alert'
import { parsePatch, stepLabel } from '#/domain/tasks/checkpoints'
import {
	useRunCheckpoint,
	useRunCheckpoints,
} from '#/domain/tasks/hooks/use-run-checkpoints'
import { cn } from '#/lib/utils'

const LINE_CLASS = {
	add: 'bg-signal-success-soft text-signal-success',
	remove: 'bg-destructive/10 text-destructive',
	hunk: 'text-muted-foreground',
	meta: 'font-semibold text-muted-foreground',
	context: '',
} as const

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
		<section aria-label="Étapes" className="grid gap-1.5">
			<h4 className="m-0 text-[13px] font-semibold">Étapes</h4>
			<ul className="m-0 grid list-none gap-0.5 p-0">
				{steps.map((step) => (
					<li key={step.seq}>
						<button
							type="button"
							aria-pressed={step.seq === selected}
							onClick={() => setSelected(step.seq)}
							className={cn(
								'w-full rounded-md px-1.5 py-0.5 text-left text-[13px] text-muted-foreground hover:bg-secondary hover:text-foreground',
								step.seq === selected && 'bg-secondary text-foreground',
							)}
						>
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
				<ul className="m-0 list-none p-0 font-mono text-xs">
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
		<pre className="m-0 max-h-96 overflow-auto rounded-md border border-border py-1 font-mono text-xs">
			{lines.map((line, index) => (
				<div
					// biome-ignore lint/suspicious/noArrayIndexKey: diff lines have no identity
					key={index}
					data-kind={line.kind}
					className={cn('whitespace-pre px-2', LINE_CLASS[line.kind])}
				>
					{line.text || ' '}
				</div>
			))}
		</pre>
	)
}
