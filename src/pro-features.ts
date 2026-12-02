import type { WhatProFeature } from './license/github-obsidian';

export const PRO_FEATURES: WhatProFeature[] = [
	{
		id: 'multi-project-rollup',
		line: 'Group roadmap items into multi-project rollups with per-project date spans, completion percentages, and critical path counts.',
		gate: {
			file: 'src/modal.ts',
			text: 'if (wantsRollup && !isPro()) { proNotice(ROLLUP_PRO_LEAD); }',
		},
	},
	{
		id: 'svg-markdown-vault-export',
		line: 'Write local SVG Gantt charts and Markdown roadmaps with Mermaid blocks directly into your vault export folder.',
		gate: {
			file: 'src/main.ts',
			text: 'if (!isPro()) { proNotice(EXPORT_VAULT_PRO_LEAD); return; }',
		},
	},
	{
		id: 'dependency-shift-cascade',
		line: 'Shift a delayed milestone or task and cascade updated start and end dates across all downstream dependent notes.',
		gate: {
			file: 'src/main.ts',
			text: 'if (plan.lockedCascade) { proNotice(CASCADE_PRO_LEAD); }',
		},
	},
	{
		id: 'large-roadmap-scans',
		line: 'Expand local Gantt roadmap scans from 120 items up to 5,000 frontmatter notes across your vault.',
		gate: {
			file: 'src/modal.ts',
			text: 'if (this.plugin.settings.maxItems > FREE_MAX_ITEMS && !isPro()) { proNotice(LARGE_SCAN_PRO_LEAD); }',
		},
	},
];
