import { PluginSettingTab, type App, type Setting, type SettingDefinitionItem } from 'obsidian';
import { helloSettingItems } from './hello/settings';
import {
	proNoticeKind,
	renderProValueCard,
	sponsorsSettingItemsWithWhatPro,
} from './license/github-obsidian';
import { FREE_MAX_ITEMS, PRO_MAX_ITEMS } from './engine';
import type BasesGanttRoadmapPlugin from './main';
import {
	PLUGIN_ID,
	PRO_UI,
	SPONSOR_MONTHLY_URL,
	SPONSOR_ONE_TIME_URL,
} from './pro';

export interface BasesGanttRoadmapSettings {
	startProperty: string;
	endProperty: string;
	dependencyProperty: string;
	projectProperty: string;
	milestoneProperty: string;
	progressProperty: string;
	scopeFolder: string;
	scopeTag: string;
	groupByProject: boolean;
	highlightCriticalPath: boolean;
	maxItems: number;
	exportFolder: string;
}

export const DEFAULT_SETTINGS: BasesGanttRoadmapSettings = {
	startProperty: 'start',
	endProperty: 'end',
	dependencyProperty: 'depends_on',
	projectProperty: 'project',
	milestoneProperty: 'milestone',
	progressProperty: 'progress',
	scopeFolder: '',
	scopeTag: '',
	groupByProject: false,
	highlightCriticalPath: true,
	maxItems: FREE_MAX_ITEMS,
	exportFolder: 'Roadmaps',
};

export function normalizeSettings(
	raw: Partial<BasesGanttRoadmapSettings> | null | undefined,
): BasesGanttRoadmapSettings {
	const rawMax = Number(raw?.maxItems);
	const maxItems = Number.isFinite(rawMax)
		? Math.max(10, Math.min(PRO_MAX_ITEMS, Math.round(rawMax)))
		: DEFAULT_SETTINGS.maxItems;

	const clean = (val: unknown, fallback: string): string =>
		typeof val === 'string' && val.trim() ? val.trim() : fallback;

	return {
		startProperty: clean(raw?.startProperty, DEFAULT_SETTINGS.startProperty),
		endProperty: clean(raw?.endProperty, DEFAULT_SETTINGS.endProperty),
		dependencyProperty: clean(raw?.dependencyProperty, DEFAULT_SETTINGS.dependencyProperty),
		projectProperty: clean(raw?.projectProperty, DEFAULT_SETTINGS.projectProperty),
		milestoneProperty: clean(raw?.milestoneProperty, DEFAULT_SETTINGS.milestoneProperty),
		progressProperty: clean(raw?.progressProperty, DEFAULT_SETTINGS.progressProperty),
		scopeFolder: typeof raw?.scopeFolder === 'string' ? raw.scopeFolder.trim() : '',
		scopeTag: typeof raw?.scopeTag === 'string' ? raw.scopeTag.trim() : '',
		groupByProject: Boolean(raw?.groupByProject),
		highlightCriticalPath: raw?.highlightCriticalPath !== false,
		maxItems,
		exportFolder: clean(raw?.exportFolder, DEFAULT_SETTINGS.exportFolder),
	};
}

export class BasesGanttRoadmapSettingTab extends PluginSettingTab {
	private plugin: BasesGanttRoadmapPlugin;

	constructor(app: App, plugin: BasesGanttRoadmapPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		return [
			...(this.plugin.hello ? helloSettingItems(this.plugin.hello) : []),
			{
				name: 'Roadmap defaults',
				items: [
					{
						name: 'Start date property',
						desc: 'Frontmatter property storing task start dates in YYYY-MM-DD format.',
						control: { type: 'text', key: 'startProperty', placeholder: 'start' },
					},
					{
						name: 'End date property',
						desc: 'Frontmatter property storing task end or due dates in YYYY-MM-DD format.',
						control: { type: 'text', key: 'endProperty', placeholder: 'end' },
					},
					{
						name: 'Dependency property',
						desc: 'Frontmatter list or comma-separated links to predecessor notes.',
						control: { type: 'text', key: 'dependencyProperty', placeholder: 'depends_on' },
					},
					{
						name: 'Project property',
						desc: 'Frontmatter field used to group Pro multi-project rollups.',
						control: { type: 'text', key: 'projectProperty', placeholder: 'project' },
					},
					{
						name: 'Scope folder',
						desc: 'Optional folder prefix to limit notes shown on the timeline.',
						control: { type: 'text', key: 'scopeFolder', placeholder: 'Projects' },
					},
					{
						name: 'Scope tag',
						desc: 'Optional tag filter without the leading hash.',
						control: { type: 'text', key: 'scopeTag', placeholder: 'roadmap' },
					},
					{
						name: 'Highlight critical path',
						desc: 'Emphasize zero-slack critical path bars and dependency links.',
						control: { type: 'toggle', key: 'highlightCriticalPath' },
					},
					{
						name: 'Multi-project rollup',
						desc: 'Group rows by project with per-project date spans and completion in Pro.',
						control: { type: 'toggle', key: 'groupByProject' },
					},
					{
						name: 'Export folder',
						desc: 'Vault folder where Pro writes SVG charts and Markdown roadmaps.',
						control: { type: 'text', key: 'exportFolder', placeholder: 'Roadmaps' },
					},
				],
			},
			{
				name: 'Pro catalog value',
				visible: () => !this.plugin.pro || proNoticeKind(this.plugin.pro) === 'pitch',
				render: (setting: Setting) => {
					setting.settingEl.empty();
					const card = renderProValueCard(setting.settingEl, {
						pluginId: PLUGIN_ID,
						surface: 'settings',
						detail: PRO_UI.priceText,
					});
					const tierRow = card.createDiv({ cls: 'bgr-tier-links' });
					tierRow.createEl('a', {
						text: 'Sponsor $29 once',
						href: SPONSOR_ONE_TIME_URL,
						cls: 'bgr-tier-link',
						attr: { target: '_blank', rel: 'noopener noreferrer' },
					});
					tierRow.createEl('a', {
						text: 'Sponsor $9 a month',
						href: SPONSOR_MONTHLY_URL,
						cls: 'bgr-tier-link',
						attr: { target: '_blank', rel: 'noopener noreferrer' },
					});
				},
			},
			...(this.plugin.pro
				? sponsorsSettingItemsWithWhatPro(this.plugin.pro, PRO_UI, () => this.plugin.openWhatPro())
				: []),
		];
	}

	getControlValue(key: string): unknown {
		return (this.plugin.settings as unknown as Record<string, unknown>)[key];
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		this.plugin.settings = normalizeSettings({
			...this.plugin.settings,
			[key]: value,
		});
		await this.plugin.saveSettings();
	}
}
