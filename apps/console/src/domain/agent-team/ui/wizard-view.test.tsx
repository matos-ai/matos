import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { renderAtPath } from '#/components/layout/test-router'
import type { KeySource } from '#/domain/agent-team/harness'
import { WizardView } from '#/domain/agent-team/ui/wizard-view'
import { initialWizard, type WizardState } from '#/domain/agent-team/wizard'
import type { RepositoriesState } from '#/domain/integrations/hooks/use-github'
import { expectNoAxeViolations } from '#/test-utils/axe'
import { HARNESS_LIST } from '#/test-utils/harnesses'
import { fieldValue } from '#/test-utils/select'

type Props = Parameters<typeof WizardView>[0]

const EXTRA = ['/agents', '/providers', '/settings/integrations/github']

const state = (patch: Partial<WizardState> = {}): WizardState => ({
	...initialWizard(),
	name: 'Darnold',
	adapter: 'claude-code',
	model: 'claude-sonnet-5-5',
	...patch,
})

const mount = async (
	patch: Partial<WizardState>,
	extra: Partial<Props> = {},
) => {
	const handlers = {
		onChange: vi.fn(),
		onBack: vi.fn(),
		onNext: vi.fn(),
		onCreate: vi.fn(),
	}
	const props: Props = {
		state: state(patch),
		reportsOptions: [{ value: 'iris', label: 'Iris' }],
		connectors: [{ slug: 'notion', name: 'Notion' }],
		connectorsLoading: false,
		repositories: { kind: 'not_connected' } as RepositoriesState,
		harnesses: HARNESS_LIST.harnesses,
		harnessesStatus: 'success',
		keySource: { kind: 'none' } as KeySource,
		skillOptions: ['revue-de-code', 'redaction'],
		canAdvance: true,
		...handlers,
		...extra,
	}
	const view = await renderAtPath(<WizardView {...props} />, '/', EXTRA)
	return { ...handlers, ...view }
}

describe('WizardView', () => {
	it('step 0 asks for a name and patches it', async () => {
		const user = userEvent.setup()
		const { onChange } = await mount({ step: 0, name: '' })
		expect(
			await screen.findByRole('heading', {
				name: 'Rencontre ton prochain agent',
			}),
		).toBeTruthy()
		await user.type(screen.getByLabelText("Nom de l'agent"), 'D')
		expect(onChange).toHaveBeenCalledWith({ name: 'D' })
		expect(screen.getByRole('link', { name: 'Annuler' })).toBeTruthy()
	})

	it('step 1 lists the harnesses and patches the choice with its default model', async () => {
		const user = userEvent.setup()
		const { onChange } = await mount({ step: 1, adapter: '' })
		expect(
			await screen.findAllByRole('button', { pressed: false }),
		).toHaveLength(4)
		await user.click(screen.getByRole('button', { name: 'Codex' }))
		expect(onChange).toHaveBeenCalledWith({
			adapter: 'codex',
			model: 'gpt-6-sol',
			key: '',
		})
	})

	it('step 1 says when the harnesses are loading or failed', async () => {
		const loading = await mount({ step: 1 }, { harnessesStatus: 'pending' })
		expect(await screen.findByText('Chargement des adaptateurs…')).toBeTruthy()
		loading.unmount()
		await mount({ step: 1 }, { harnessesStatus: 'error' })
		expect((await screen.findByRole('alert')).textContent).toBe(
			'Impossible de charger les adaptateurs.',
		)
	})

	it('step 2 asks for a key when none exists and patches it', async () => {
		const user = userEvent.setup()
		const { onChange } = await mount({ step: 2 })
		expect(
			await screen.findByRole('heading', { name: 'Clé Anthropic' }),
		).toBeTruthy()
		await user.type(screen.getByLabelText('Clé API Anthropic'), 'k')
		expect(onChange).toHaveBeenCalledWith({ key: 'k' })
		expect(
			screen.getByRole('link', { name: 'Gérer mes fournisseurs' }),
		).toBeTruthy()
	})

	it('step 2 asks for nothing when a key is already available', async () => {
		await mount(
			{ step: 2 },
			{ keySource: { kind: 'personal', preview: 'sk-…ab' } },
		)
		expect(
			await screen.findByText(/Ta clé personnelle \(sk-…ab\)/),
		).toBeTruthy()
		expect(screen.queryByLabelText('Clé API Anthropic')).toBeNull()
	})

	it('step 3 renders the configuration fields and patches them', async () => {
		const user = userEvent.setup()
		const { onChange } = await mount({ step: 3 })
		expect(
			await screen.findByRole('heading', { name: 'Configurer Darnold' }),
		).toBeTruthy()
		for (const label of [
			'Rôle',
			'Titre',
			'Rapporte à',
			'Modèle',
			'Effort de réflexion',
			'Cadence des réveils',
			/Instructions de départ/,
		]) {
			expect(screen.getByLabelText(label)).toBeTruthy()
		}
		expect(fieldValue(screen.getByLabelText('Modèle'))).toBe(
			'claude-sonnet-5-5',
		)
		await user.type(screen.getByLabelText('Titre'), 'R')
		expect(onChange).toHaveBeenCalledWith({ title: 'R' })
		await user.click(screen.getByRole('checkbox', { name: 'redaction' }))
		expect(onChange).toHaveBeenCalledWith({ skills: ['redaction'] })
		await user.click(screen.getByRole('checkbox', { name: 'Notion' }))
		expect(onChange).toHaveBeenCalledWith({ connectors: ['notion'] })
	})

	it('step 3 offers to connect GitHub when it is not connected', async () => {
		await mount({ step: 3 })
		expect(
			await screen.findByRole('link', { name: 'Connecter GitHub' }),
		).toBeTruthy()
	})

	it('step 4 recaps the choices', async () => {
		const { onCreate } = await mount({
			step: 4,
			skills: ['redaction'],
			connectors: ['notion'],
			repositories: ['acme/site'],
		})
		const user = userEvent.setup()
		expect(
			await screen.findByRole('heading', { name: 'Tout est prêt' }),
		).toBeTruthy()
		expect(screen.getByText('Notion')).toBeTruthy()
		expect(screen.getByText('acme/site')).toBeTruthy()
		expect(screen.getByText('1 activées')).toBeTruthy()
		await user.click(screen.getByRole('button', { name: "Créer l'agent" }))
		expect(onCreate).toHaveBeenCalledTimes(1)
	})

	it('disables Next when the step cannot advance, and calls Next otherwise', async () => {
		const user = userEvent.setup()
		const blocked = await mount({ step: 0, name: '' }, { canAdvance: false })
		const next = await screen.findByRole('button', {
			name: "Choisir l'adaptateur →",
		})
		expect((next as HTMLButtonElement).disabled).toBe(true)
		await user.click(next)
		expect(blocked.onNext).not.toHaveBeenCalled()
		blocked.unmount()
		const open = await mount({ step: 0 })
		await user.click(
			await screen.findByRole('button', { name: "Choisir l'adaptateur →" }),
		)
		expect(open.onNext).toHaveBeenCalledTimes(1)
	})

	it('calls Back from the later steps only', async () => {
		const user = userEvent.setup()
		const view = await mount({ step: 3 })
		await user.click(await screen.findByRole('button', { name: '← Retour' }))
		expect(view.onBack).toHaveBeenCalledTimes(1)
		view.unmount()
		await mount({ step: 0 })
		await screen.findByRole('link', { name: 'Annuler' })
		expect(screen.queryByRole('button', { name: '← Retour' })).toBeNull()
	})

	it('marks the current step in the progress list', async () => {
		await mount({ step: 3 })
		const list = await screen.findByRole('list', { name: 'Étapes de création' })
		const current = within(list)
			.getAllByRole('listitem')
			.filter((item) => item.getAttribute('aria-current') === 'step')
		expect(current.map((item) => item.textContent)).toEqual(['2Configuration'])
	})

	it('has no accessibility violation on any step', async () => {
		for (const step of [0, 1, 2, 3, 4]) {
			const view = await mount({ step, skills: ['redaction'] })
			await screen.findByRole('heading', { level: 1 })
			await expectNoAxeViolations(view.container)
			view.unmount()
		}
	})
})
