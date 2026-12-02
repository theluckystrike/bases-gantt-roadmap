import { describe, expect, it } from 'vitest';
import { App } from 'obsidian';
import BasesGanttRoadmapPlugin from '../src/main';
import { DEFAULT_SETTINGS, normalizeSettings } from '../src/settings';
import { isPro, SPONSOR_MONTHLY_URL, SPONSOR_ONE_TIME_URL } from '../src/pro';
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

	it('exposes the live GitHub Sponsors tier URLs', () => {
		expect(SPONSOR_ONE_TIME_URL).toBe(
			'https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690565',
		);
		expect(SPONSOR_MONTHLY_URL).toBe(
			'https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690564',
		);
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
});
