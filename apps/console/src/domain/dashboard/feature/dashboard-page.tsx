import { useState } from 'react'
import { useApprovals } from '#/domain/approvals/hooks/use-approvals'
import type { ActivityMode } from '#/domain/dashboard/activity'
import {
	useActiveRuns,
	useAgentAnalytics,
	useAgentSpend,
	useDailyCosts,
	useDashboardCards,
	useRecentRuns,
} from '#/domain/dashboard/hooks/use-dashboard-data'
import { DashboardView } from '#/domain/dashboard/ui/dashboard-view'
import { TaskComposer } from '#/domain/tasks/feature/task-composer'

export function DashboardPage() {
	const [mode, setMode] = useState<ActivityMode>('runs')
	const active = useActiveRuns()
	const runs = useRecentRuns()
	const { query: costs, days } = useDailyCosts()
	const cards = useDashboardCards()
	const agents = useAgentAnalytics()
	const approvals = useApprovals('pending')
	const spend = useAgentSpend()
	return (
		<DashboardView
			active={active}
			runs={runs}
			costs={costs}
			days={days}
			cards={cards}
			agents={agents}
			approvals={approvals}
			spend={spend}
			composer={<TaskComposer />}
			mode={mode}
			onModeChange={setMode}
		/>
	)
}
