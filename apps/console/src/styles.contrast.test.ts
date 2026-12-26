import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const css = readFileSync(resolve(process.cwd(), 'src/styles.css'), 'utf8')

function block(selector: string): Record<string, string> {
	const start = css.indexOf(`\n${selector} {`)
	const end = css.indexOf('\n}', start)
	const tokens: Record<string, string> = {}
	for (const match of css
		.slice(start, end)
		.matchAll(/^\s*--([\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/gm)) {
		const [, name, value] = match
		if (name && value) tokens[name] = value
	}
	return tokens
}

function luminance(hex: string): number {
	const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
		const channel = Number.parseInt(hex.slice(i, i + 2), 16) / 255
		return channel <= 0.03928
			? channel / 12.92
			: ((channel + 0.055) / 1.055) ** 2.4
	})
	return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function ratio(a: string, b: string): number {
	const x = luminance(a)
	const y = luminance(b)
	return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

function mixed(over: string, under: string, share: number): string {
	const channels = [1, 3, 5].map((i) => {
		const [a, b] = [over, under].map((hex) =>
			Number.parseInt(hex.slice(i, i + 2), 16),
		)
		return Math.round((a ?? 0) * share + (b ?? 0) * (1 - share))
			.toString(16)
			.padStart(2, '0')
	})
	return `#${channels.join('')}`
}

const THEMES = {
	light: { ...block(':root') },
	dark: { ...block(':root'), ...block('.dark') },
} as const

function token(theme: keyof typeof THEMES, name: string): string {
	const value = THEMES[theme][name]
	if (!value) throw new Error(`missing token --${name} in ${theme}`)
	return value
}

describe.each(['light', 'dark'] as const)('contrast, %s theme', (theme) => {
	it.each([
		['faint', 4.5, ['background', 'card', 'tile']],
		['primary-ink', 4.5, ['background', 'card', 'tile']],
		['input', 3, ['background', 'card', 'tile', 'secondary', 'popover']],
	] as const)('%s reaches %s:1 on every surface', (name, min, surfaces) => {
		for (const surface of surfaces)
			expect(
				ratio(token(theme, name), token(theme, surface)),
				`${name} on ${surface}`,
			).toBeGreaterThanOrEqual(min)
	})

	it('keeps every code token readable on every code block', () => {
		const tokens = Object.keys(THEMES[theme]).filter((name) =>
			name.startsWith('code-token-'),
		)
		expect(tokens).toHaveLength(12)
		for (const surface of ['background', 'card', 'secondary']) {
			const block = mixed(
				token(theme, 'foreground'),
				token(theme, surface),
				0.08,
			)
			for (const name of tokens)
				expect(
					ratio(token(theme, name), block),
					`${name} on ${surface}`,
				).toBeGreaterThanOrEqual(4.5)
		}
	})

	it('keeps destructive button text at 4.5:1', () => {
		const text = theme === 'dark' ? 'action-foreground' : 'primary-foreground'
		expect(
			ratio(token(theme, text), token(theme, 'destructive')),
		).toBeGreaterThanOrEqual(4.5)
	})
})
