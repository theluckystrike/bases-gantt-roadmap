import { describe, expect, it, vi } from 'vitest';
import { App } from 'obsidian';
import BasesGanttRoadmapPlugin, { NOTEMODS_TIER2_META } from '../src/main';
import { buildGanttRoadmap } from '../src/engine';
import { renderGanttRoadmapElement } from '../src/modal';
import { DEFAULT_SETTINGS, normalizeSettings } from '../src/settings';
import { isPro, SPONSOR_MONTHLY_URL, SPONSOR_ONE_TIME_URL } from '../src/pro';
import { PRO_VALUE_HEADLINE } from '../src/license/pro-value-card';
import { TIER2_CUTOFF_MS } from '../src/license/github';
import manifest from '../manifest.json';

describe('BasesGanttRoadmapPlugin lifecycle', () => {
	it('normalizes settings safely within bounds', () => {
		expect(normalizeSettings(null)).toEqual(DEFAULT_SETTINGS);
		const normalized = normalizeSettings({
			startProperty: '  begin  ',
			endProperty: '  due  ',
			dependencyProperty: '  blocked_by  ',
			projectProperty: '  stream  ',
			maxItems: 99999,
			exportFolder: '  Exports/Gantt  ',
		});
		expect(normalized.startProperty).toBe('begin');
		expect(normalized.endProperty).toBe('due');
		expect(normalized.dependencyProperty).toBe('blocked_by');
		expect(normalized.projectProperty).toBe('stream');
		expect(normalized.maxItems).toBe(5000);
		expect(normalized.exportFolder).toBe('Exports/Gantt');
	});

	it('exposes the live GitHub Sponsors tier URLs and 278+ Pro catalog copy', () => {
		expect(SPONSOR_ONE_TIME_URL).toBe(
			'https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690565',
		);
		expect(SPONSOR_MONTHLY_URL).toBe(
			'https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690564',
		);
		expect(NOTEMODS_TIER2_META.oneTimeTier).toBe(690565);
		expect(NOTEMODS_TIER2_META.monthlyTier).toBe(690564);
		expect(TIER2_CUTOFF_MS).toBeGreaterThan(0);
		expect(PRO_VALUE_HEADLINE).toContain('278+');
	});

	it('loads and unloads cleanly with Free Pro state', async () => {
		const app = new App();
		const plugin = new BasesGanttRoadmapPlugin(app, manifest);
		await plugin.onload();
		expect(plugin.pro).not.toBeNull();
		expect(isPro()).toBe(false);
		expect(plugin.settings.startProperty).toBe('start');
		plugin.onunload();
		expect(plugin.pro).toBeNull();
		expect(plugin.openModals.size).toBe(0);
	});

	it('evaluates current vault without throwing on empty vault', async () => {
		const app = new App();
		const plugin = new BasesGanttRoadmapPlugin(app, manifest);
		await plugin.onload();
		const report = plugin.evaluateCurrentVault();
		expect(report.scannedItems).toBe(0);
		expect(report.items).toEqual([]);
		plugin.onunload();
	});

	it('renders ARIA landmarks, progressbar roles, live filter, and keyboard date shifting', () => {
		const report = buildGanttRoadmap({
			records: [
				{
					path: 'Roadmap/Design.md',
					basename: 'Design',
					folder: 'Roadmap',
					tags: [],
					properties: { start: '2026-05-01', end: '2026-05-05', progress: 60 },
				},
				{
					path: 'Roadmap/Launch.md',
					basename: 'Launch',
					folder: 'Roadmap',
					tags: [],
					properties: { start: '2026-05-10', end: '2026-05-10', milestone: true },
				},
			],
		});

		const host = document.createElement('div');
		const shifted: Array<[string, number]> = [];
		renderGanttRoadmapElement(host, report, undefined, (id, delta) => shifted.push([id, delta]));

		expect(host.getAttribute('role')).toBe('region');
		const summary = host.querySelector('.bgr-summary');
		expect(summary?.getAttribute('role')).toBe('status');
		expect(summary?.getAttribute('aria-live')).toBe('polite');

		const progressBar = host.querySelector<HTMLElement>('.bgr-bar');
		expect(progressBar?.getAttribute('role')).toBe('progressbar');
		expect(progressBar?.getAttribute('aria-valuenow')).toBe('60');

		const firstRow = host.querySelector<HTMLElement>('.bgr-row');
		expect(firstRow?.getAttribute('role')).toBe('listitem');
		firstRow?.dispatchEvent(
			new KeyboardEvent('keydown', { key: 'ArrowRight', altKey: true, bubbles: true }),
		);
		expect(shifted).toEqual([[report.items[0]?.id, 1]]);

		renderGanttRoadmapElement(host, report, undefined, undefined, 'Launch');
		expect(host.querySelectorAll('.bgr-row').length).toBe(1);
		expect(host.querySelector('.bgr-summary')?.textContent).toContain(
			'1 of 2 items matching "Launch"',
		);
	});

	it('handles missing note safely during shiftRoadmapItem', async () => {
		const app = new App();
		const plugin = new BasesGanttRoadmapPlugin(app, manifest);
		await plugin.onload();
		const report = buildGanttRoadmap({
			records: [
				{
					path: 'Roadmap/Missing.md',
					basename: 'Missing',
					folder: 'Roadmap',
					tags: [],
					properties: { start: '2026-05-01', end: '2026-05-03' },
				},
			],
		});
		const spy = vi.spyOn(app.vault, 'getAbstractFileByPath').mockReturnValue(null);
		const updated = await plugin.shiftRoadmapItem(report, report.items[0]?.id ?? '', 1);
		expect(updated).toBe(0);
		spy.mockRestore();
		plugin.onunload();
	});
});
