import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderAtPath } from '#/components/layout/test-router'
import { MetricsTabs } from '#/domain/metrics/ui/metrics-tabs'

const TABS = [
	{ label: 'Projets', link: { to: '/tasks' } },
	{ label: 'Agents', link: { to: '/routines' } },
] as const

describe('MetricsTabs', () => {
	it('marks only the tab of the current URL', async () => {
		await renderAtPath(<MetricsTabs label="Vues" tabs={TABS} />, '/routines')
		expect(screen.getByRole('navigation', { name: 'Vues' })).toBeTruthy()
		expect(
			screen.getByRole('link', { name: 'Agents' }).getAttribute('aria-current'),
		).toBe('page')
		expect(
			screen
				.getByRole('link', { name: 'Projets' })
				.getAttribute('aria-current'),
		).toBeNull()
	})

	it('reaches every tab with the keyboard', async () => {
		await renderAtPath(<MetricsTabs label="Vues" tabs={TABS} />, '/tasks')
		await userEvent.tab()
		expect(document.activeElement).toBe(
			screen.getByRole('link', { name: 'Projets' }),
		)
		await userEvent.tab()
		expect(document.activeElement).toBe(
			screen.getByRole('link', { name: 'Agents' }),
		)
	})
})
