import { Check, ChevronDown, Search } from 'lucide-react'
import {
	Popover as PopoverPrimitive,
	RadioGroup as RadioGroupPrimitive,
} from 'radix-ui'
import {
	type KeyboardEvent,
	type RefObject,
	useId,
	useRef,
	useState,
} from 'react'
import { matchesQuery } from '#/components/ui/combobox-model'
import { EFFORT_AUTO, EFFORTS } from '#/domain/agent-team/constants'
import {
	choiceValue,
	initialsOf,
	type ModelChoice,
	type ModelChoiceGroup,
	modelLabel,
} from '#/domain/agent-team/model-choice'
import { providerType, SCOPE_NAMES } from '#/domain/providers/model'
import { ProviderLogo } from '#/domain/providers/ui/provider-logo'
import { cn } from '#/lib/utils'

interface Effort {
	value: string
	disabled?: boolean
	onChange: (effort: string) => void
}

interface Props {
	label: string
	id?: string
	groups: ReadonlyArray<ModelChoiceGroup>
	value: ModelChoice
	placeholder: string
	disabled?: boolean
	effort?: Effort
	onChange: (choice: ModelChoice) => void
	onClear?: () => void
}

const FOCUS =
	'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring'

export function ModelPicker({
	label,
	id,
	groups,
	value,
	placeholder,
	disabled = false,
	effort,
	onChange,
	onClear,
}: Props) {
	const [open, setOpen] = useState(false)
	const searchRef = useRef<HTMLInputElement>(null)
	const current = groups.find(
		(group) => group.providerKey === value.providerKey,
	)
	const summary = [
		value.model ? modelLabel(value.model) : placeholder,
		current?.provider.name,
		effort && effort.value !== EFFORT_AUTO ? effort.value : undefined,
	].filter((part) => part !== undefined)

	return (
		<PopoverPrimitive.Root open={open} onOpenChange={setOpen}>
			<PopoverPrimitive.Trigger asChild>
				<button
					type="button"
					id={id}
					disabled={disabled}
					aria-label={`${label} : ${summary.join(', ')}`}
					className="flex min-h-[30px] w-full max-w-[460px] min-w-0 items-center gap-2 rounded-md border border-border bg-card px-2.5 text-left text-[13px] text-foreground hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50"
				>
					{current ? <ProviderLogo type={current.provider.type} /> : null}
					<span
						className={cn('truncate', !value.model && 'text-muted-foreground')}
					>
						{summary[0]}
					</span>
					<span className="min-w-0 flex-1 truncate text-muted-foreground">
						{summary.slice(1).join(' · ')}
					</span>
					<ChevronDown
						aria-hidden="true"
						className="size-4 shrink-0 text-muted-foreground"
					/>
				</button>
			</PopoverPrimitive.Trigger>
			<PopoverPrimitive.Portal>
				<PopoverPrimitive.Content
					align="start"
					sideOffset={6}
					collisionPadding={8}
					aria-label={label}
					onOpenAutoFocus={(event) => {
						event.preventDefault()
						searchRef.current?.focus()
					}}
					className={cn(
						'z-50 flex max-w-[calc(100vw-16px)] flex-col overflow-hidden rounded-lg border bg-popover text-[13px] text-popover-foreground shadow-float outline-none sm:flex-row',
						effort ? 'w-[400px]' : 'w-[300px]',
					)}
				>
					<ModelColumns
						searchRef={searchRef}
						label={label}
						groups={groups}
						value={value}
						onChange={(choice) => {
							onChange(choice)
							if (!effort) setOpen(false)
						}}
						onClear={
							onClear && value.model
								? () => {
										onClear()
										setOpen(false)
									}
								: undefined
						}
					/>
					{effort ? <EffortColumn {...effort} /> : null}
				</PopoverPrimitive.Content>
			</PopoverPrimitive.Portal>
		</PopoverPrimitive.Root>
	)
}

interface ModelColumnsProps {
	searchRef: RefObject<HTMLInputElement | null>
	label: string
	groups: ReadonlyArray<ModelChoiceGroup>
	value: ModelChoice
	onChange: (choice: ModelChoice) => void
	onClear: (() => void) | undefined
}

function matchingSections(
	groups: ReadonlyArray<ModelChoiceGroup>,
	query: string,
	byProvider: boolean,
) {
	return groups
		.map((group) => ({
			group,
			models: group.models.filter((model) =>
				matchesQuery(
					{
						value: model,
						label: modelLabel(model),
						keywords: byProvider ? `${model} ${group.label}` : model,
					},
					query,
				),
			),
		}))
		.filter(({ models }) => models.length > 0)
}

function ModelColumns({
	searchRef,
	label,
	groups,
	value,
	onChange,
	onClear,
}: ModelColumnsProps) {
	const uid = useId()
	const [shown, setShown] = useState(
		() =>
			(
				groups.find((group) => group.providerKey === value.providerKey) ??
				groups.find((group) => group.models.includes(value.model)) ??
				groups[0]
			)?.providerKey,
	)
	const [query, setQuery] = useState('')
	const [active, setActive] = useState(0)

	const searching = query.trim() !== ''
	const modelMatches = matchingSections(groups, query, false)
	const sections = searching
		? modelMatches.length > 0
			? modelMatches
			: matchingSections(groups, query, true)
		: modelMatches.filter(({ group }) => group.providerKey === shown)
	const flat = sections.flatMap(({ group, models }) =>
		models.map((model) => ({ model, providerKey: group.providerKey })),
	)
	const selected = choiceValue(value)

	const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
		if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
			event.preventDefault()
			if (flat.length === 0) return
			const step = event.key === 'ArrowDown' ? 1 : -1
			const next = (active + step + flat.length) % flat.length
			setActive(next)
			document
				.getElementById(`${uid}-${next}`)
				?.scrollIntoView?.({ block: 'nearest' })
		}
		if (event.key === 'Enter') {
			event.preventDefault()
			const choice = flat[active]
			if (choice) onChange(choice)
		}
	}

	return (
		<>
			<fieldset
				aria-label="Fournisseurs"
				className="m-0 flex min-w-0 shrink-0 gap-1 overflow-auto border-0 border-b bg-rail p-1 sm:max-h-[272px] sm:flex-col sm:border-r sm:border-b-0"
			>
				{groups.map(({ providerKey, label: name, provider }) => {
					const pressed = !searching && providerKey === shown
					return (
						<button
							key={providerKey}
							type="button"
							aria-pressed={pressed}
							aria-label={name}
							title={name}
							onClick={() => {
								setShown(providerKey)
								setQuery('')
								setActive(0)
							}}
							className={cn(
								'relative grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-secondary',
								FOCUS,
								pressed &&
									'bg-secondary text-foreground after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:rounded-full after:bg-primary sm:after:inset-x-auto sm:after:inset-y-2 sm:after:right-0 sm:after:h-auto sm:after:w-0.5',
							)}
						>
							<ProviderLogo type={provider.type} className="size-3.5" />
							<span
								aria-hidden="true"
								className="absolute right-0 bottom-0 rounded-[4px] bg-popover px-0.5 text-[9px] leading-[11px] font-semibold text-foreground"
							>
								{initialsOf(provider.name)}
							</span>
						</button>
					)
				})}
			</fieldset>
			<div className="flex min-w-0 flex-1 flex-col">
				<div className="flex items-center gap-2 border-b px-2.5">
					<Search
						aria-hidden="true"
						className="size-3.5 shrink-0 text-muted-foreground"
					/>
					<input
						ref={searchRef}
						role="combobox"
						aria-label="Rechercher un modèle"
						aria-expanded="true"
						aria-autocomplete="list"
						aria-controls={`${uid}-list`}
						aria-activedescendant={
							flat[active] ? `${uid}-${active}` : undefined
						}
						autoComplete="off"
						spellCheck={false}
						value={query}
						placeholder="Rechercher un modèle…"
						onChange={(event) => {
							setQuery(event.target.value)
							setActive(0)
						}}
						onKeyDown={onKeyDown}
						className="h-8 min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted-foreground"
					/>
				</div>
				<div
					id={`${uid}-list`}
					role="listbox"
					aria-label={`${label} : options`}
					className="max-h-[240px] flex-1 overflow-y-auto overscroll-contain p-1"
				>
					{sections.map(({ group, models }) => (
						<fieldset
							key={group.providerKey}
							aria-label={group.label}
							className="m-0 min-w-0 border-0 p-0"
						>
							<p
								aria-hidden="true"
								className="m-0 truncate px-2 py-1 text-[11.5px] text-muted-foreground"
							>
								<span className="font-medium text-foreground">
									{group.provider.name}
								</span>{' '}
								· {providerType(group.provider.type).name} ·{' '}
								{SCOPE_NAMES[group.provider.scope]}
							</p>
							{models.map((model) => {
								const choice = { model, providerKey: group.providerKey }
								const key = choiceValue(choice)
								const index = flat.findIndex(
									(candidate) => choiceValue(candidate) === key,
								)
								return (
									<button
										type="button"
										key={key}
										id={`${uid}-${index}`}
										role="option"
										tabIndex={-1}
										aria-selected={key === selected}
										data-value={key}
										title={model}
										onMouseMove={() => setActive(index)}
										onMouseDown={(event) => event.preventDefault()}
										onClick={() => onChange(choice)}
										className={cn(
											'flex h-7 w-full items-center gap-2 rounded-md px-2 text-left',
											index === active && 'bg-foreground/10',
										)}
									>
										<ProviderLogo
											type={group.provider.type}
											className="size-3.5"
										/>
										<span className="min-w-0 flex-1 truncate">
											{modelLabel(model)}
										</span>
										{key === selected ? (
											<Check aria-hidden="true" className="size-3.5 shrink-0" />
										) : null}
									</button>
								)
							})}
						</fieldset>
					))}
					{flat.length === 0 ? (
						<p className="m-0 px-2 py-3 text-muted-foreground">
							Aucun modèle ne correspond
						</p>
					) : null}
				</div>
				{onClear ? (
					<button
						type="button"
						onClick={onClear}
						className={cn(
							'border-t px-3 py-1.5 text-left text-muted-foreground hover:bg-secondary hover:text-foreground',
							FOCUS,
						)}
					>
						Retirer le modèle de repli
					</button>
				) : null}
			</div>
		</>
	)
}

function EffortColumn({ value, disabled = false, onChange }: Effort) {
	const id = useId()
	const efforts = EFFORTS.includes(value) ? EFFORTS : [...EFFORTS, value]
	return (
		<div className="shrink-0 border-t sm:w-[108px] sm:border-t-0 sm:border-l">
			<p
				id={id}
				className="m-0 flex h-[33px] items-center border-b px-3 text-muted-foreground"
			>
				Réflexion
			</p>
			<RadioGroupPrimitive.Root
				aria-labelledby={id}
				value={value}
				onValueChange={onChange}
				disabled={disabled}
				className="grid p-1"
			>
				{efforts.map((effort) => (
					<RadioGroupPrimitive.Item
						key={effort}
						value={effort}
						className={cn(
							'flex h-7 items-center justify-between rounded-md px-2 text-left hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent',
							FOCUS,
						)}
					>
						{effort}
						<RadioGroupPrimitive.Indicator>
							<Check aria-hidden="true" className="size-3.5" />
						</RadioGroupPrimitive.Indicator>
					</RadioGroupPrimitive.Item>
				))}
			</RadioGroupPrimitive.Root>
		</div>
	)
}
