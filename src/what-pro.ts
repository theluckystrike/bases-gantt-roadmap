import type { App } from 'obsidian';
import type { SponsorsManager } from './license/index';
import {
	showWhatProAdds,
	type WhatProDemoFeature,
	type WhatProModal,
} from './license/github-obsidian';
import {
	buildGanttRoadmap,
	planDependencyDateShift,
	type GanttNoteRecord,
} from './engine';
import { PRO_FEATURES } from './pro-features';
import { PRO_UI, SPONSORS } from './pro';

const SAMPLE_RECORDS: GanttNoteRecord[] = [
	{
		path: 'Roadmap/API-Spec.md',
		basename: 'API-Spec',
		folder: 'Roadmap',
		tags: ['q4'],
		properties: {
			start: '2026-12-01',
			end: '2026-12-05',
			project: 'Platform',
			progress: 100,
		},
	},
	{
		path: 'Roadmap/Sync-Engine.md',
		basename: 'Sync-Engine',
		folder: 'Roadmap',
		tags: ['q4'],
		properties: {
			start: '2026-12-06',
			end: '2026-12-14',
			project: 'Platform',
			depends_on: ['[[API-Spec]]'],
			progress: 60,
		},
	},
	{
		path: 'Roadmap/Release-Freeze.md',
		basename: 'Release-Freeze',
		folder: 'Roadmap',
		tags: ['q4'],
		properties: {
			start: '2026-12-15',
			end: '2026-12-15',
			project: 'Launch',
			depends_on: ['[[Sync-Engine]]'],
			milestone: true,
			progress: 0,
		},
	},
];

function demoText(el: HTMLElement, label: string, body: string): void {
	el.createEl('p', { text: label, cls: 'setting-item-description' });
	el.createEl('pre', { text: body });
}

const DEMOS: Record<string, WhatProDemoFeature['demo']> = {
	'multi-project-rollup': (el) => {
		const report = buildGanttRoadmap({
			records: SAMPLE_RECORDS,
			groupByProject: true,
			isPro: true,
		});
		const summary = report.projectRollups
			.map((r) => `${r.project}: ${r.itemCount} items (${r.startDate} to ${r.endDate}, ${r.avgProgress}%)`)
			.join('\n');
		demoText(el, 'Roll up dates and completion across multiple projects.', summary);
	},
	'svg-markdown-vault-export': (el) => {
		const report = buildGanttRoadmap({
			records: SAMPLE_RECORDS,
			groupByProject: true,
			isPro: true,
		});
		demoText(el, 'Markdown roadmap and SVG file ready for vault export.', report.markdownContent);
	},
	'dependency-shift-cascade': (el) => {
		const report = buildGanttRoadmap({ records: SAMPLE_RECORDS, isPro: true });
		const plan = planDependencyDateShift(report, 'API-Spec', 3, true);
		demoText(
			el,
			'Shift API-Spec by +3 days and cascade to every dependent note.',
			plan.patches.map((p) => `${p.itemId}: ${p.oldStart}..${p.oldEnd} -> ${p.newStart}..${p.newEnd}`).join('\n'),
		);
	},
	'large-roadmap-scans': (el) => {
		demoText(
			el,
			'Scan up to 5,000 frontmatter items across your vault.',
			'Free limit: 120 items | Pro limit: 5,000 items',
		);
	},
};

export function whatProFeatures(): WhatProDemoFeature[] {
	return PRO_FEATURES.map((f) => ({
		...f,
		demo: DEMOS[f.id] ?? ((el: HTMLElement) => void el.createEl('p', { text: f.line })),
	}));
}

export function openWhatPro(
	app: App,
	pro: SponsorsManager | null,
	pluginId: string,
	pluginName: string,
): WhatProModal {
	return showWhatProAdds(
		app,
		pro,
		{
			pluginId,
			pluginName,
			features: whatProFeatures(),
			priceText: PRO_UI.priceText,
		},
		SPONSORS,
	);
}
