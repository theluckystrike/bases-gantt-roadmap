import { describe, expect, it } from 'vitest';
import {
	applyFrontmatterDatePatch,
	buildGanttRoadmap,
	dayToIsoDate,
	FREE_MAX_ITEMS,
	parseBaseGanttYaml,
	parseIsoDateToDay,
	planDependencyDateShift,
	type GanttNoteRecord,
} from '../src/engine';

const SAMPLE: GanttNoteRecord[] = [
	{
		path: 'Projects/API-Spec.md',
		basename: 'API-Spec',
		folder: 'Projects',
		tags: ['q4', 'backend'],
		properties: {
			start: '2026-12-01',
			end: '2026-12-05',
			project: 'Core',
			progress: 100,
		},
	},
	{
		path: 'Projects/Sync-Engine.md',
		basename: 'Sync-Engine',
		folder: 'Projects',
		tags: ['q4', 'backend'],
		properties: {
			start: '2026-12-06',
			end: '2026-12-15',
			project: 'Core',
			depends_on: ['[[API-Spec]]'],
			progress: 60,
		},
	},
	{
		path: 'Projects/Marketing-Copy.md',
		basename: 'Marketing-Copy',
		folder: 'Projects',
		tags: ['q4', 'launch'],
		properties: {
			start: '2026-12-06',
			end: '2026-12-08',
			project: 'Launch',
			depends_on: ['[[API-Spec]]'],
			progress: 50,
		},
	},
	{
		path: 'Projects/Release-Gate.md',
		basename: 'Release-Gate',
		folder: 'Projects',
		tags: ['q4', 'launch'],
		properties: {
			start: '2026-12-16',
			end: '2026-12-16',
			project: 'Launch',
			depends_on: ['[[Sync-Engine]]', '[[Marketing-Copy]]'],
			milestone: true,
			progress: 0,
		},
	},
	{
		path: 'Archive/Old-Note.md',
		basename: 'Old-Note',
		folder: 'Archive',
		tags: ['archive'],
		properties: {
			start: '2026-11-01',
			end: '2026-11-03',
			project: 'Legacy',
			progress: 100,
		},
	},
];

describe('Bases Gantt Roadmap engine', () => {
	it('parses ISO dates to UTC day integers and formats back cleanly', () => {
		const day = parseIsoDateToDay('2026-12-01');
		expect(day).not.toBeNull();
		expect(dayToIsoDate(day ?? 0)).toBe('2026-12-01');
		expect(parseIsoDateToDay('2026-02-30')).toBeNull();
		expect(parseIsoDateToDay('not-a-date')).toBeNull();
	});

	it('parses .base YAML filters and custom property names', () => {
		const yaml = `
name: "Q4 Launch Timeline"
filters:
  and:
    - file.inFolder("Projects")
    - file.hasTag("q4")
startProperty: begin
endProperty: target
dependencyProperty: blocked_by
projectProperty: stream
milestoneProperty: is_milestone
progressProperty: pct
`;
		const cfg = parseBaseGanttYaml(yaml);
		expect(cfg.viewName).toBe('Q4 Launch Timeline');
		expect(cfg.scopeFolder).toBe('Projects');
		expect(cfg.scopeTag).toBe('q4');
		expect(cfg.startProperty).toBe('begin');
		expect(cfg.endProperty).toBe('target');
		expect(cfg.dependencyProperty).toBe('blocked_by');
		expect(cfg.projectProperty).toBe('stream');
		expect(cfg.milestoneProperty).toBe('is_milestone');
		expect(cfg.progressProperty).toBe('pct');
	});

	it('filters records by folder and tag scope', () => {
		const report = buildGanttRoadmap({
			records: SAMPLE,
			scopeFolder: 'Projects',
			scopeTag: 'backend',
		});
		expect(report.scannedItems).toBe(2);
		expect(report.items.map((i) => i.id)).toEqual(['API-Spec', 'Sync-Engine']);
	});

	it('computes timeline span, durations, and average progress', () => {
		const report = buildGanttRoadmap({ records: SAMPLE, scopeFolder: 'Projects' });
		expect(report.minDate).toBe('2026-12-01');
		expect(report.maxDate).toBe('2026-12-16');
		expect(report.totalSpanDays).toBe(16);
		expect(report.avgProgress).toBe(53);
	});

	it('identifies milestone diamonds from milestone flag or zero-day dates', () => {
		const report = buildGanttRoadmap({ records: SAMPLE, scopeFolder: 'Projects' });
		expect(report.milestoneCount).toBe(1);
		const gate = report.items.find((i) => i.id === 'Release-Gate');
		expect(gate?.isMilestone).toBe(true);
		expect(gate?.durationDays).toBe(0);
		expect(report.svgContent).toContain('<polygon');
	});

	it('computes critical path and non-zero slack on parallel branches', () => {
		const report = buildGanttRoadmap({ records: SAMPLE, scopeFolder: 'Projects' });
		expect(report.criticalPathIds).toEqual(['API-Spec', 'Sync-Engine', 'Release-Gate']);
		const marketing = report.items.find((i) => i.id === 'Marketing-Copy');
		expect(marketing?.isCritical).toBe(false);
		expect((marketing?.slackDays ?? 0) > 0).toBe(true);
	});

	it('detects dependency date conflicts when successor starts before predecessor ends', () => {
		const conflictRecords: GanttNoteRecord[] = [
			{
				path: 'Projects/A.md',
				basename: 'A',
				folder: 'Projects',
				tags: [],
				properties: { start: '2026-12-01', end: '2026-12-10' },
			},
			{
				path: 'Projects/B.md',
				basename: 'B',
				folder: 'Projects',
				tags: [],
				properties: { start: '2026-12-05', end: '2026-12-12', depends_on: ['A'] },
			},
		];
		const report = buildGanttRoadmap({ records: conflictRecords });
		expect(report.conflictCount).toBe(1);
		expect(report.items.find((i) => i.id === 'B')?.hasConflict).toBe(true);
		expect(report.edges[0]?.isConflict).toBe(true);
	});

	it('detects circular dependencies safely without infinite recursion', () => {
		const cyclic: GanttNoteRecord[] = [
			{
				path: 'Projects/X.md',
				basename: 'X',
				folder: 'Projects',
				tags: [],
				properties: { start: '2026-12-01', end: '2026-12-03', depends_on: ['Y'] },
			},
			{
				path: 'Projects/Y.md',
				basename: 'Y',
				folder: 'Projects',
				tags: [],
				properties: { start: '2026-12-04', end: '2026-12-06', depends_on: ['X'] },
			},
		];
		const report = buildGanttRoadmap({ records: cyclic });
		expect(report.cyclicIds).toEqual(['X', 'Y']);
	});

	it('ignores self-dependencies and unknown dependency targets', () => {
		const recs: GanttNoteRecord[] = [
			{
				path: 'Projects/Solo.md',
				basename: 'Solo',
				folder: 'Projects',
				tags: [],
				properties: {
					start: '2026-12-01',
					end: '2026-12-03',
					depends_on: ['Solo', 'DoesNotExist'],
				},
			},
		];
		const report = buildGanttRoadmap({ records: recs });
		expect(report.edges).toEqual([]);
		expect(report.cyclicIds).toEqual([]);
	});

	it('locks multi-project rollups for Free users', () => {
		const report = buildGanttRoadmap({
			records: SAMPLE,
			scopeFolder: 'Projects',
			groupByProject: true,
			isPro: false,
		});
		expect(report.projectRollups).toEqual([]);
		expect(report.lockedFeatures).toContain('multi-project-rollup');
	});

	it('builds multi-project rollups with date spans and critical counts for Pro users', () => {
		const report = buildGanttRoadmap({
			records: SAMPLE,
			scopeFolder: 'Projects',
			groupByProject: true,
			isPro: true,
		});
		expect(report.lockedFeatures).toEqual([]);
		expect(report.projectRollups.length).toBe(2);
		const core = report.projectRollups.find((r) => r.project === 'Core');
		expect(core?.itemCount).toBe(2);
		expect(core?.criticalCount).toBe(2);
		expect(core?.startDate).toBe('2026-12-01');
		expect(core?.endDate).toBe('2026-12-15');
	});

	it('enforces the Free 120-item cap and reports truncation', () => {
		const many: GanttNoteRecord[] = Array.from({ length: FREE_MAX_ITEMS + 15 }, (_, idx) => ({
			path: `Tasks/Task-${idx}.md`,
			basename: `Task-${idx}`,
			folder: 'Tasks',
			tags: [],
			properties: { start: '2026-12-01', end: '2026-12-02' },
		}));
		const freeReport = buildGanttRoadmap({ records: many, isPro: false });
		expect(freeReport.scannedItems).toBe(FREE_MAX_ITEMS);
		expect(freeReport.totalMatching).toBe(FREE_MAX_ITEMS + 15);
		expect(freeReport.truncatedByFreeLimit).toBe(true);
		expect(freeReport.lockedFeatures).toContain('large-roadmap-scans');

		const proReport = buildGanttRoadmap({ records: many, isPro: true });
		expect(proReport.scannedItems).toBe(FREE_MAX_ITEMS + 15);
		expect(proReport.truncatedByFreeLimit).toBe(false);
	});

	it('generates valid SVG and Markdown with Mermaid gantt block', () => {
		const report = buildGanttRoadmap({ records: SAMPLE, scopeFolder: 'Projects', isPro: true });
		expect(report.svgContent.startsWith('<svg')).toBe(true);
		expect(report.svgContent).toContain('</svg>');
		expect(report.markdownContent).toContain('```mermaid');
		expect(report.markdownContent).toContain('API-Spec -> Sync-Engine -> Release-Gate');
	});

	it('parses decimal progress ratios and percentage strings', () => {
		const recs: GanttNoteRecord[] = [
			{
				path: 'P/A.md',
				basename: 'A',
				folder: 'P',
				tags: [],
				properties: { start: '2026-12-01', end: '2026-12-02', progress: 0.75 },
			},
			{
				path: 'P/B.md',
				basename: 'B',
				folder: 'P',
				tags: [],
				properties: { start: '2026-12-03', end: '2026-12-04', progress: '40%' },
			},
		];
		const report = buildGanttRoadmap({ records: recs });
		expect(report.items[0]?.progress).toBe(75);
		expect(report.items[1]?.progress).toBe(40);
	});

	it('handles notes with only a single start or end date as milestones', () => {
		const recs: GanttNoteRecord[] = [
			{
				path: 'P/DueOnly.md',
				basename: 'DueOnly',
				folder: 'P',
				tags: [],
				properties: { end: '2026-12-10' },
			},
		];
		const report = buildGanttRoadmap({ records: recs });
		expect(report.scannedItems).toBe(1);
		expect(report.items[0]?.startDate).toBe('2026-12-10');
		expect(report.items[0]?.endDate).toBe('2026-12-10');
	});

	it('clamps end date to start date when inverted', () => {
		const recs: GanttNoteRecord[] = [
			{
				path: 'P/Inv.md',
				basename: 'Inv',
				folder: 'P',
				tags: [],
				properties: { start: '2026-12-10', end: '2026-12-05' },
			},
		];
		const report = buildGanttRoadmap({ records: recs });
		expect(report.items[0]?.endDate).toBe('2026-12-10');
	});

	it('plans single-item shift in Free mode and marks downstream cascade locked', () => {
		const report = buildGanttRoadmap({ records: SAMPLE, scopeFolder: 'Projects' });
		const plan = planDependencyDateShift(report, 'API-Spec', 2, false);
		expect(plan.cascaded).toBe(false);
		expect(plan.lockedCascade).toBe(true);
		expect(plan.patches.length).toBe(1);
		expect(plan.patches[0]?.newStart).toBe('2026-12-03');
		expect(plan.patches[0]?.newEnd).toBe('2026-12-07');
	});

	it('plans full downstream cascade shift in Pro mode', () => {
		const report = buildGanttRoadmap({ records: SAMPLE, scopeFolder: 'Projects', isPro: true });
		const plan = planDependencyDateShift(report, 'API-Spec', 3, true);
		expect(plan.cascaded).toBe(true);
		expect(plan.lockedCascade).toBe(false);
		expect(plan.patches.map((p) => p.itemId)).toEqual([
			'API-Spec',
			'Marketing-Copy',
			'Sync-Engine',
			'Release-Gate',
		]);
		expect(plan.patches[3]?.newStart).toBe('2026-12-19');
	});

	it('rewrites frontmatter dates cleanly without touching note body text', () => {
		const raw = '---\ntitle: Spec\nstart: 2026-12-01\nend: 2026-12-05\n---\n\n# Body\nKeep this text.';
		const updated = applyFrontmatterDatePatch(raw, 'start', 'end', '2026-12-04', '2026-12-08');
		expect(updated).toContain('start: 2026-12-04');
		expect(updated).toContain('end: 2026-12-08');
		expect(updated).toContain('# Body\nKeep this text.');
	});

	it('inserts frontmatter when a note has none', () => {
		const updated = applyFrontmatterDatePatch('Plain note', 'start', 'end', '2026-12-01', '2026-12-02');
		expect(updated).toBe('---\nstart: 2026-12-01\nend: 2026-12-02\n---\nPlain note');
	});

	it('normalizes comma-separated dependency strings with folder paths and aliases', () => {
		const recs: GanttNoteRecord[] = [
			{
				path: 'Projects/Step1.md',
				basename: 'Step1',
				folder: 'Projects',
				tags: [],
				properties: { start: '2026-12-01', end: '2026-12-02' },
			},
			{
				path: 'Projects/Step2.md',
				basename: 'Step2',
				folder: 'Projects',
				tags: [],
				properties: {
					start: '2026-12-03',
					end: '2026-12-05',
					depends_on: '[[Projects/Step1.md|First Step]]',
				},
			},
		];
		const report = buildGanttRoadmap({ records: recs });
		expect(report.edges.length).toBe(1);
		expect(report.edges[0]?.fromId).toBe('Step1');
		expect(report.edges[0]?.toId).toBe('Step2');
	});

	it('parses Date objects, section-anchor wikilinks, decimal string progress, and negative day shifts', () => {
		const dateDay = parseIsoDateToDay(new Date('2026-12-01T14:30:00Z'));
		expect(dayToIsoDate(dateDay ?? 0)).toBe('2026-12-01');
		expect(parseIsoDateToDay(new Date('invalid'))).toBeNull();

		const recs: GanttNoteRecord[] = [
			{
				path: 'Projects/PhaseA.md',
				basename: 'PhaseA',
				folder: 'Projects',
				tags: [],
				properties: {
					start: new Date('2026-12-02T00:00:00Z'),
					end: new Date('2026-12-04T00:00:00Z'),
					progress: '0.5',
				},
			},
			{
				path: 'Projects/PhaseB.md',
				basename: 'PhaseB',
				folder: 'Projects',
				tags: [],
				properties: {
					start: '2026-12-05',
					end: '2026-12-07',
					progress: '80 %',
					depends_on: ['[[Projects/PhaseA#Deliverables|Phase A]]'],
				},
			},
		];

		const report = buildGanttRoadmap({ records: recs, isPro: true });
		expect(report.items[0]?.progress).toBe(50);
		expect(report.items[1]?.progress).toBe(80);
		expect(report.edges.length).toBe(1);
		expect(report.edges[0]?.fromId).toBe('PhaseA');
		expect(report.edges[0]?.toId).toBe('PhaseB');

		const backShift = planDependencyDateShift(report, 'PhaseA', -1, true);
		expect(backShift.patches.map((p) => p.newStart)).toEqual(['2026-12-01', '2026-12-04']);
	});
});
