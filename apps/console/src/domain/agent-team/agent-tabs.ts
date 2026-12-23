export const AGENT_TAB_GROUPS = [
	{
		label: "Vue d'ensemble",
		tabs: [{ id: 'overview', label: "Vue d'ensemble" }],
	},
	{
		label: 'Comportement',
		tabs: [
			{ id: 'instructions', label: 'Instructions' },
			{ id: 'memory', label: 'Mémoire' },
			{ id: 'skills', label: 'Compétences' },
		],
	},
	{
		label: 'Accès',
		tabs: [
			{ id: 'connectors', label: 'Connecteurs et dépôts' },
			{ id: 'sources', label: 'Sources' },
			{ id: 'perms', label: 'Permissions' },
			{ id: 'team', label: 'Délégation' },
		],
	},
	{
		label: 'Réglages',
		tabs: [
			{ id: 'runtime', label: 'Runtime' },
			{ id: 'rev', label: 'Révisions' },
		],
	},
] as const

export type AgentTabGroup = (typeof AGENT_TAB_GROUPS)[number]
export type AgentTab = AgentTabGroup['tabs'][number]
export type AgentTabId = AgentTab['id']

export const AGENT_TABS: ReadonlyArray<AgentTab> = AGENT_TAB_GROUPS.flatMap(
	(group): ReadonlyArray<AgentTab> => group.tabs,
)

const LEGACY: Readonly<Record<string, AgentTabId>> = {
	tools: 'connectors',
	channels: 'connectors',
}

export function resolveAgentTab(segment: string | undefined): AgentTabId {
	const known = AGENT_TABS.find((tab) => tab.id === segment)
	if (known) return known.id
	return (segment ? LEGACY[segment] : undefined) ?? 'overview'
}

export function groupOfTab(id: AgentTabId): AgentTabGroup {
	return (
		AGENT_TAB_GROUPS.find((group) => group.tabs.some((tab) => tab.id === id)) ??
		AGENT_TAB_GROUPS[0]
	)
}
