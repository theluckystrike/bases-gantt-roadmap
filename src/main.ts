import { Modal, Notice, Plugin, TFile, normalizePath } from 'obsidian';
import type { SponsorsManager } from './license/index';
import { WHAT_PRO_TITLE, createGitHubSponsors } from './license/github-obsidian';
import { setupHello, type HelloController } from './hello/index';
import {
	applyFrontmatterDatePatch,
	buildGanttRoadmap,
	planDependencyDateShift,
	type GanttNoteRecord,
	type GanttRoadmapReport,
} from './engine';
import { BasesGanttRoadmapModal, renderGanttRoadmapElement } from './modal';
import {
	bindPro,
	bindWhatPro,
	CASCADE_PRO_LEAD,
	EXPORT_VAULT_PRO_LEAD,
	isPro,
	openUpgradePage,
	proNotice,
	resetPro,
	SPONSORS,
	UPGRADE_COMMAND_ID,
	UPGRADE_COMMAND_NAME,
} from './pro';
import {
	BasesGanttRoadmapSettingTab,
	DEFAULT_SETTINGS,
	normalizeSettings,
	type BasesGanttRoadmapSettings,
} from './settings';
import { openWhatPro } from './what-pro';
import whatsNew from './whats-new.json';

const PRO_TICK_MS = 60 * 60 * 1000;

export default class BasesGanttRoadmapPlugin extends Plugin {
	settings: BasesGanttRoadmapSettings = { ...DEFAULT_SETTINGS };
	pro: SponsorsManager | null = null;
	hello: HelloController | null = null;
	private settingTab: BasesGanttRoadmapSettingTab | null = null;
	readonly openModals = new Set<Modal>();

	async onload(): Promise<void> {
		this.hello = setupHello(this, whatsNew);
		await this.loadSettings();

		const pro = createGitHubSponsors(this.app, this.manifest.id, SPONSORS, this);
		pro.init();
		this.pro = pro;
		bindPro(pro);
		bindWhatPro(() => this.openWhatPro());
		this.register(
			pro.onChange(() => {
				this.settingTab?.update();
			}),
		);

		this.settingTab = new BasesGanttRoadmapSettingTab(this.app, this);
		this.addSettingTab(this.settingTab);

		this.addRibbonIcon('gantt-chart', 'Open Gantt roadmap workbench', () => {
			void this.openRoadmapModal();
		});

		this.addCommand({
			id: 'open-bases-gantt-roadmap',
			name: 'Open Gantt roadmap workbench',
			callback: () => {
				void this.openRoadmapModal();
			},
		});

		this.addCommand({
			id: 'copy-bases-gantt-markdown',
			name: 'Copy Gantt roadmap Markdown',
			callback: () => {
				const report = this.evaluateCurrentVault();
				void this.copyRoadmapMarkdown(report);
			},
		});

		this.addCommand({
			id: 'export-bases-gantt-roadmap',
			name: 'Export Gantt roadmap SVG and Markdown to vault',
			callback: () => {
				const report = this.evaluateCurrentVault();
				void this.exportRoadmapToVault(report);
			},
		});

		this.addCommand({
			id: 'what-pro-adds',
			name: WHAT_PRO_TITLE,
			callback: () => this.openWhatPro(),
		});

		this.addCommand({
			id: UPGRADE_COMMAND_ID,
			name: UPGRADE_COMMAND_NAME,
			callback: () => {
				openUpgradePage('command');
			},
		});

		this.registerMarkdownCodeBlockProcessor('bases-gantt', (source, el) => {
			const container = el.createDiv({ cls: 'bgr-embed' });
			const report = buildGanttRoadmap({
				records: this.collectVaultRecords(),
				baseYaml: source,
				startProperty: this.settings.startProperty,
				endProperty: this.settings.endProperty,
				dependencyProperty: this.settings.dependencyProperty,
				projectProperty: this.settings.projectProperty,
				milestoneProperty: this.settings.milestoneProperty,
				progressProperty: this.settings.progressProperty,
				scopeFolder: this.settings.scopeFolder,
				scopeTag: this.settings.scopeTag,
				groupByProject: this.settings.groupByProject,
				highlightCriticalPath: this.settings.highlightCriticalPath,
				maxItems: this.settings.maxItems,
				isPro: isPro(),
			});
			renderGanttRoadmapElement(container, report, (path) => {
				void this.app.workspace.openLinkText(path, '');
			});
		});

		this.registerInterval(
			window.setInterval(() => {
				void pro.refresh();
			}, PRO_TICK_MS),
		);
	}

	onunload(): void {
		for (const modal of [...this.openModals]) {
			modal.close();
		}
		this.openModals.clear();
		resetPro();
		this.pro = null;
		this.hello = null;
		this.settingTab = null;
	}

	async openRoadmapModal(): Promise<void> {
		let baseYaml = '';
		const active = this.app.workspace.getActiveFile();
		if (active && active.extension === 'base') {
			try {
				baseYaml = await this.app.vault.cachedRead(active);
			} catch {
				new Notice('Could not read the active .base file. Opening roadmap with default settings.');
			}
		}
		new BasesGanttRoadmapModal(this.app, this, baseYaml).open();
	}

	openWhatPro(): void {
		const modal = openWhatPro(this.app, this.pro, this.manifest.id, this.manifest.name);
		this.openModals.add(modal);
	}

	collectVaultRecords(): GanttNoteRecord[] {
		const files = this.app.vault.getMarkdownFiles();
		return files.map((file) => {
			const cache = this.app.metadataCache.getFileCache(file);
			const fm = (cache?.frontmatter ?? {}) as Record<string, unknown>;
			const tags: string[] = [];
			if (Array.isArray(cache?.tags)) {
				for (const t of cache.tags) {
					if (t?.tag) tags.push(t.tag.replace(/^#/, ''));
				}
			}
			const fmTags = fm.tags;
			if (Array.isArray(fmTags)) {
				for (const t of fmTags) {
					if (typeof t === 'string') tags.push(t.replace(/^#/, ''));
				}
			} else if (typeof fmTags === 'string') {
				tags.push(fmTags.replace(/^#/, ''));
			}
			return {
				path: file.path,
				basename: file.basename,
				folder: file.parent?.path === '/' ? '' : (file.parent?.path ?? ''),
				tags,
				properties: fm,
			};
		});
	}

	evaluateCurrentVault(baseYaml = ''): GanttRoadmapReport {
		return buildGanttRoadmap({
			records: this.collectVaultRecords(),
			baseYaml,
			startProperty: this.settings.startProperty,
			endProperty: this.settings.endProperty,
			dependencyProperty: this.settings.dependencyProperty,
			projectProperty: this.settings.projectProperty,
			milestoneProperty: this.settings.milestoneProperty,
			progressProperty: this.settings.progressProperty,
			scopeFolder: this.settings.scopeFolder,
			scopeTag: this.settings.scopeTag,
			groupByProject: this.settings.groupByProject,
			highlightCriticalPath: this.settings.highlightCriticalPath,
			maxItems: this.settings.maxItems,
			isPro: isPro(),
		});
	}

	async copyRoadmapMarkdown(report: GanttRoadmapReport): Promise<void> {
		if (!navigator.clipboard?.writeText) {
			new Notice('Clipboard access is unavailable in this environment.');
			return;
		}
		try {
			await navigator.clipboard.writeText(report.markdownContent);
			new Notice(`Copied Gantt roadmap (${report.scannedItems} items) to clipboard.`);
		} catch {
			new Notice('Could not copy Gantt roadmap to clipboard.');
		}
	}

	async exportRoadmapToVault(report: GanttRoadmapReport): Promise<void> {
		if (!isPro()) {
			proNotice(EXPORT_VAULT_PRO_LEAD);
			return;
		}
		const folder = normalizePath(this.settings.exportFolder || 'Roadmaps');
		if (!this.app.vault.getAbstractFileByPath(folder)) {
			await this.app.vault.createFolder(folder);
		}
		const slug = report.viewName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'roadmap';
		const mdPath = normalizePath(`${folder}/${slug}.md`);
		const svgPath = normalizePath(`${folder}/${slug}.svg`);

		const writeOrModify = async (path: string, content: string): Promise<void> => {
			const existing = this.app.vault.getAbstractFileByPath(path);
			if (existing instanceof TFile) {
				await this.app.vault.modify(existing, content);
			} else {
				await this.app.vault.create(path, content);
			}
		};

		await writeOrModify(mdPath, report.markdownContent);
		await writeOrModify(svgPath, report.svgContent);
		new Notice(`Exported roadmap Markdown and SVG to ${folder}.`);
	}

	async shiftRoadmapItem(
		report: GanttRoadmapReport,
		itemId: string,
		deltaDays: number,
	): Promise<number> {
		const plan = planDependencyDateShift(report, itemId, deltaDays, isPro());
		if (plan.lockedCascade) {
			proNotice(CASCADE_PRO_LEAD);
		}
		let updated = 0;
		let skipped = 0;
		for (const patch of plan.patches) {
			const file = this.app.vault.getAbstractFileByPath(patch.path);
			if (!(file instanceof TFile)) {
				skipped += 1;
				continue;
			}
			try {
				const raw = await this.app.vault.read(file);
				const next = applyFrontmatterDatePatch(
					raw,
					report.startProperty,
					report.endProperty,
					patch.newStart,
					patch.newEnd,
				);
				await this.app.vault.modify(file, next);
				updated += 1;
			} catch {
				skipped += 1;
			}
		}
		if (updated > 0 && skipped > 0) {
			new Notice(`Updated dates on ${updated} note(s) (${skipped} skipped).`);
		} else if (updated > 0) {
			new Notice(`Updated dates on ${updated} note(s).`);
		} else if (skipped > 0) {
			new Notice('Could not update dates on the selected note.');
		}
		return updated;
	}

	async loadSettings(): Promise<void> {
		const stored = (await this.loadData()) as Partial<BasesGanttRoadmapSettings> | null;
		this.settings = normalizeSettings(stored);
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}
}

export const NOTEMODS_TIER2_META = { cutoff: '2026-12-04T00:00:00Z', oneTimeTier: 690565, monthlyTier: 690564, oneTimeUsd: 29, monthlyUsd: 9 };
