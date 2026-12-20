import { describe, expect, it } from 'vitest'
import {
	modelRows,
	projectRows,
	totalRuns,
	userRows,
} from '#/domain/metrics/rows'

const figures = { input_tokens: 2, output_tokens: 1, cost_micros: 3 }

describe('projectRows', () => {
	it('names the row without a project and keeps its agents', () => {
		const [row] = projectRows([
			{
				project_id: null,
				name: null,
				...figures,
				agents: [{ agent_id: null, name: 'extractor', runs: 2, ...figures }],
			},
		])
		expect(row?.label).toBe('Sans projet')
		expect(row?.runs).toBe(2)
		expect(row?.details[0]).toMatchObject({
			label: 'extractor',
			sub: 'Agent retiré',
			runs: 2,
		})
	})
})

describe('userRows', () => {
	it('lists the models of a user', () => {
		const [row] = userRows([
			{
				user: 'ann',
				...figures,
				models: [{ model: 'claude', ...figures }],
			},
		])
		expect(row?.details.map((d) => d.label)).toEqual(['claude'])
	})
})

describe('modelRows', () => {
	it('sums each model across people, the costliest first', () => {
		const rows = modelRows([
			{
				user: 'ann',
				...figures,
				models: [
					{ model: 'qwen', input_tokens: 1, output_tokens: 1, cost_micros: 1 },
					{
						model: 'claude',
						input_tokens: 5,
						output_tokens: 2,
						cost_micros: 9,
					},
				],
			},
			{
				user: 'bob',
				...figures,
				models: [
					{
						model: 'claude',
						input_tokens: 3,
						output_tokens: 1,
						cost_micros: 4,
					},
				],
			},
		])
		expect(rows.map((row) => row.label)).toEqual(['claude', 'qwen'])
		expect(rows[0]?.figures).toEqual({
			input_tokens: 8,
			output_tokens: 3,
			cost_micros: 13,
		})
		expect(rows[0]?.details.map((detail) => detail.label)).toEqual([
			'ann',
			'bob',
		])
	})
})

describe('totalRuns', () => {
	it('adds the runs, or stays absent when no row has any', () => {
		const row = { key: 'a', label: 'a', figures, details: [] }
		expect(
			totalRuns([
				{ ...row, runs: 2 },
				{ ...row, runs: 3 },
			]),
		).toBe(5)
		expect(totalRuns([row])).toBeUndefined()
	})
})
