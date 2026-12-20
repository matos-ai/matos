import { Folder, GitBranch, Paperclip, Plus } from 'lucide-react'
import { type ReactNode, useRef, useState } from 'react'
import { normalize } from '#/components/ui/combobox-model'
import {
	DropdownMenu,
	DropdownMenuCheckboxItem,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuSub,
	DropdownMenuSubContent,
	DropdownMenuSubTrigger,
	DropdownMenuTrigger,
} from '#/components/ui/dropdown-menu'
import { ACCEPT } from '#/domain/tasks/attachments'

export interface Choice {
	value: string
	label: string
	icon?: ReactNode
}

interface Props {
	projects: ReadonlyArray<Choice>
	project: string
	onProject: (project: string) => void
	repositories: ReadonlyArray<Choice>
	repos: ReadonlyArray<string>
	onRepos: (repos: string[]) => void
	maxRepos: number
	onFiles?: (files: File[]) => void
}

export function Search({
	value,
	onChange,
	label,
}: {
	value: string
	onChange: (value: string) => void
	label: string
}) {
	return (
		<div className="border-b border-hairline px-3 py-2.5">
			<input
				// biome-ignore lint/a11y/noAutofocus: la recherche vient d'être ouverte par l'utilisateur
				autoFocus
				type="search"
				aria-label={label}
				placeholder="Rechercher"
				value={value}
				onChange={(event) => onChange(event.target.value)}
				onKeyDown={(event) => {
					if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') {
						event.stopPropagation()
					}
				}}
				className="w-full bg-transparent text-[13px] outline-none placeholder:text-muted-foreground"
			/>
		</div>
	)
}

export function NoResult() {
	return (
		<output className="block px-2 py-3 text-center text-[13px] text-muted-foreground">
			Aucun résultat
		</output>
	)
}

const matches = (choice: Choice, query: string) =>
	normalize(choice.label).includes(normalize(query))

/** Le bouton « + » de la zone de saisie : les fichiers, le projet rattaché et les dépôts accessibles. */
export function AttachMenu({
	projects,
	project,
	onProject,
	repositories,
	repos,
	onRepos,
	maxRepos,
	onFiles,
}: Props) {
	const picker = useRef<HTMLInputElement>(null)
	const [projectQuery, setProjectQuery] = useState('')
	const [repoQuery, setRepoQuery] = useState('')
	const selectedProject = projects.find(
		(choice) => choice.value === project,
	)?.label
	return (
		<>
			{onFiles ? (
				<input
					ref={picker}
					type="file"
					multiple
					hidden
					tabIndex={-1}
					aria-label="Choisir des fichiers"
					accept={ACCEPT}
					onChange={(event) => {
						const files = Array.from(event.target.files ?? [])
						event.target.value = ''
						if (files.length > 0) onFiles(files)
					}}
				/>
			) : null}
			<DropdownMenu>
				<DropdownMenuTrigger
					aria-label="Ajouter un fichier, un projet ou des dépôts"
					className="squircle grid size-[34px] cursor-pointer place-items-center rounded-[10px] text-foreground/80 transition-colors hover:bg-tile hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring data-[state=open]:bg-tile"
				>
					<Plus aria-hidden="true" className="size-[17px]" />
				</DropdownMenuTrigger>
				<DropdownMenuContent
					align="start"
					side="bottom"
					className="squircle w-[220px] rounded-[14px] p-1.5"
				>
					{onFiles ? (
						<DropdownMenuItem onSelect={() => picker.current?.click()}>
							<Paperclip aria-hidden="true" />
							Ajouter des fichiers
						</DropdownMenuItem>
					) : null}
					<DropdownMenuSub onOpenChange={() => setProjectQuery('')}>
						<DropdownMenuSubTrigger disabled={projects.length === 0}>
							<Folder aria-hidden="true" />
							<span className="flex-1">Projet</span>
							{selectedProject ? (
								<span className="max-w-20 truncate text-xs text-muted-foreground">
									{selectedProject}
								</span>
							) : null}
						</DropdownMenuSubTrigger>
						<DropdownMenuSubContent className="squircle w-[280px] rounded-[14px] p-0">
							<Search
								label="Rechercher un projet"
								value={projectQuery}
								onChange={setProjectQuery}
							/>
							<div className="max-h-60 overflow-auto p-1">
								<DropdownMenuRadioGroup
									value={project}
									onValueChange={onProject}
								>
									{projects
										.filter((choice) => matches(choice, projectQuery))
										.map((choice) => (
											<DropdownMenuRadioItem
												key={choice.value}
												value={choice.value}
											>
												{choice.label}
											</DropdownMenuRadioItem>
										))}
								</DropdownMenuRadioGroup>
								{projects.some((choice) =>
									matches(choice, projectQuery),
								) ? null : (
									<NoResult />
								)}
							</div>
						</DropdownMenuSubContent>
					</DropdownMenuSub>
					<DropdownMenuSub onOpenChange={() => setRepoQuery('')}>
						<DropdownMenuSubTrigger disabled={repositories.length === 0}>
							<GitBranch aria-hidden="true" />
							<span className="flex-1">Dépôts</span>
							{repos.length > 0 ? (
								<span className="text-xs text-muted-foreground">
									{repos.length}
								</span>
							) : null}
						</DropdownMenuSubTrigger>
						<DropdownMenuSubContent className="squircle w-[280px] rounded-[14px] p-0">
							<Search
								label="Rechercher un dépôt"
								value={repoQuery}
								onChange={setRepoQuery}
							/>
							<div className="max-h-60 overflow-auto p-1">
								{repositories
									.filter((choice) => matches(choice, repoQuery))
									.map((choice) => {
										const checked = repos.includes(choice.value)
										return (
											<DropdownMenuCheckboxItem
												key={choice.value}
												checked={checked}
												disabled={!checked && repos.length >= maxRepos}
												onSelect={(event) => event.preventDefault()}
												onCheckedChange={(next) =>
													onRepos(
														next
															? [...repos, choice.value]
															: repos.filter((name) => name !== choice.value),
													)
												}
											>
												{choice.icon}
												<span className="truncate font-mono text-[13px]">
													{choice.label}
												</span>
											</DropdownMenuCheckboxItem>
										)
									})}
								{repositories.some((choice) =>
									matches(choice, repoQuery),
								) ? null : (
									<NoResult />
								)}
							</div>
							<p className="m-0 border-t border-hairline px-3.5 py-2 text-xs text-muted-foreground">
								{maxRepos} dépôts maximum
							</p>
						</DropdownMenuSubContent>
					</DropdownMenuSub>
				</DropdownMenuContent>
			</DropdownMenu>
		</>
	)
}
