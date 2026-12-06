import { Modal, type App } from 'obsidian';
import {
	buildGanttRoadmap,
	FREE_MAX_ITEMS,
	type GanttItem,
	type GanttRoadmapReport,
} from './engine';
import type BasesGanttRoadmapPlugin from './main';
import { isPro, LARGE_SCAN_PRO_LEAD, proNotice, ROLLUP_PRO_LEAD } from './pro';

function itemMatchesFilter(item: GanttItem, query: string): boolean {
	if (!query) return true;
	const needle = query.toLowerCase();
	if (item.title.toLowerCase().includes(needle)) return true;
	if (item.project && item.project.toLowerCase().includes(needle)) return true;
	return false;
}

export function renderGanttRoadmapElement(
	container: HTMLElement,
	report: GanttRoadmapReport,
	onOpenNote?: (path: string) => void,
	onShiftItem?: (itemId: string, deltaDays: number) => void,
	filterQuery = '',
): void {
	container.empty();
	container.setAttr('role', 'region');
	container.setAttr('aria-label', `${report.viewName} Gantt roadmap`);
	const query = filterQuery.trim();
	const visibleItems = query
		? report.items.filter((item) => itemMatchesFilter(item, query))
		: report.items;

	const summary = container.createDiv({
		cls: 'bgr-summary',
		attr: {
			role: 'status',
			'aria-live': 'polite',
		},
	});
	const summaryText = query
		? `${report.viewName} (${visibleItems.length} of ${report.scannedItems} items matching "${query}")`
		: `${report.viewName} (${report.scannedItems} items, ${report.milestoneCount} milestones, ${report.avgProgress}% avg progress)`;
	summary.createSpan({
		text: summaryText,
	});
	if (report.minDate && report.maxDate) {
		summary.createSpan({
			text: `${report.minDate} to ${report.maxDate} (${report.totalSpanDays}d)`,
		});
	}
	if (report.conflictCount > 0) {
		summary.createSpan({
			text: `${report.conflictCount} dependency conflicts`,
			cls: 'bgr-conflict-alert',
		});
	}
	if (report.cyclicIds.length > 0) {
		summary.createSpan({
			text: `Cycle detected: ${report.cyclicIds.join(', ')}`,
			cls: 'bgr-conflict-alert',
		});
	}

	if (report.items.length === 0) {
		container.createEl('p', {
			text: 'No notes with valid start or end dates matched the current filter.',
			cls: 'bgr-empty',
		});
		return;
	}

	if (visibleItems.length === 0) {
		container.createEl('p', {
			text: `No roadmap items matched "${query}".`,
			cls: 'bgr-empty',
		});
		return;
	}

	const timeline = container.createDiv({
		cls: 'bgr-timeline',
		attr: {
			role: 'list',
			'aria-label': `${report.viewName} timeline`,
		},
	});
	const minDay = Math.min(...report.items.map((i) => i.startDay));
	const totalSpan = Math.max(1, report.totalSpanDays);

	const renderRow = (parent: HTMLElement, item: GanttItem): void => {
		const row = parent.createDiv({
			cls: 'bgr-row',
			attr: {
				role: 'listitem',
				'aria-label': `${item.title}, ${item.startDate} to ${item.endDate}`,
			},
		});
		if (onShiftItem) {
			row.setAttr('tabindex', '0');
			row.setAttr('aria-keyshortcuts', 'Alt+ArrowLeft Alt+ArrowRight');
			row.addEventListener('keydown', (evt) => {
				if (evt.altKey && evt.key === 'ArrowLeft') {
					evt.preventDefault();
					onShiftItem(item.id, -1);
				} else if (evt.altKey && evt.key === 'ArrowRight') {
					evt.preventDefault();
					onShiftItem(item.id, 1);
				}
			});
		}

		const labelWrap = row.createDiv({ cls: 'bgr-label' });
		const titleLink = labelWrap.createEl('a', {
			text: item.title,
			cls: 'bgr-task-link',
			href: '#',
			attr: {
				'aria-label': `Open ${item.title}`,
			},
		});
		titleLink.addEventListener('click', (evt) => {
			evt.preventDefault();
			onOpenNote?.(item.path);
		});
		labelWrap.createSpan({
			text: `${item.startDate} to ${item.endDate}`,
			cls: 'bgr-dates',
		});

		const track = row.createDiv({ cls: 'bgr-track' });
		const leftPct = Math.round(((item.startDay - minDay) / totalSpan) * 100);
		const widthPct = item.isMilestone
			? 3
			: Math.max(4, Math.round(((item.endDay - item.startDay + 1) / totalSpan) * 100));

		const barCls = item.isMilestone
			? item.isCritical
				? 'bgr-milestone bgr-critical'
				: 'bgr-milestone'
			: item.hasConflict
				? 'bgr-bar bgr-conflict'
				: item.isCritical
					? 'bgr-bar bgr-critical'
					: 'bgr-bar';

		const barAttrs: Record<string, string> = item.isMilestone
			? {
					role: 'img',
					'aria-label': `Milestone ${item.title} on ${item.startDate}`,
					'data-left': String(leftPct),
					'data-width': String(widthPct),
					title: `${item.title} (${item.durationDays}d, slack ${item.slackDays}d, ${item.progress}%)`,
				}
			: {
					role: 'progressbar',
					'aria-valuemin': '0',
					'aria-valuemax': '100',
					'aria-valuenow': String(item.progress),
					'aria-label': `${item.title}, ${item.startDate} to ${item.endDate}, ${item.progress}% complete`,
					'data-left': String(leftPct),
					'data-width': String(widthPct),
					title: `${item.title} (${item.durationDays}d, slack ${item.slackDays}d, ${item.progress}%)`,
				};

		const bar = track.createDiv({
			cls: barCls,
			attr: barAttrs,
		});
		bar.style.setProperty('--bgr-left', `${leftPct}%`);
		bar.style.setProperty('--bgr-width', `${widthPct}%`);
		if (!item.isMilestone) {
			bar.createSpan({ text: `${item.progress}%`, cls: 'bgr-bar-text' });
		}

		if (onShiftItem) {
			const shiftBackBtn = row.createEl('button', {
				text: '-1d',
				cls: 'bgr-shift-btn',
				attr: {
					type: 'button',
					title: 'Shift task back 1 day',
					'aria-label': `Shift ${item.title} back 1 day`,
				},
			});
			shiftBackBtn.addEventListener('click', () => onShiftItem(item.id, -1));

			const shiftBtn = row.createEl('button', {
				text: '+1d',
				cls: 'bgr-shift-btn',
				attr: {
					type: 'button',
					title: 'Shift task forward 1 day',
					'aria-label': `Shift ${item.title} forward 1 day`,
				},
			});
			shiftBtn.addEventListener('click', () => onShiftItem(item.id, 1));
		}
	};

	if (report.projectRollups.length > 0) {
		for (const group of report.projectRollups) {
			const groupItems = query
				? group.items.filter((item) => itemMatchesFilter(item, query))
				: group.items;
			if (groupItems.length === 0) continue;
			const section = timeline.createDiv({
				cls: 'bgr-project-group',
				attr: {
					role: 'region',
					'aria-label': `Project ${group.project}`,
				},
			});
			const header = section.createDiv({ cls: 'bgr-project-header' });
			header.createSpan({ text: group.project, cls: 'bgr-project-title' });
			header.createSpan({
				text: `${group.itemCount} items, ${group.criticalCount} critical, ${group.avgProgress}% avg (${group.startDate} to ${group.endDate})`,
				cls: 'bgr-project-meta',
			});
			for (const item of groupItems) {
				renderRow(section, item);
			}
		}
	} else {
		for (const item of visibleItems) {
			renderRow(timeline, item);
		}
	}
}

export class BasesGanttRoadmapModal extends Modal {
	private plugin: BasesGanttRoadmapPlugin;
	private baseYaml: string;
	private scopeFolder: string;
	private filterQuery = '';
	private groupByProject: boolean;
	private highlightCriticalPath: boolean;
	private boardHost: HTMLElement | null = null;
	private currentReport: GanttRoadmapReport | null = null;

	constructor(app: App, plugin: BasesGanttRoadmapPlugin, baseYaml = '') {
		super(app);
		this.plugin = plugin;
		this.baseYaml = baseYaml;
		this.scopeFolder = plugin.settings.scopeFolder;
		this.groupByProject = plugin.settings.groupByProject;
		this.highlightCriticalPath = plugin.settings.highlightCriticalPath;
	}

	onOpen(): void {
		this.plugin.openModals.add(this);
		const { contentEl } = this;
		contentEl.empty();
		contentEl.addClass('bgr-modal');

		contentEl.createEl('h2', { text: 'Bases Gantt roadmap' });

		const controls = contentEl.createDiv({ cls: 'bgr-controls' });

		const folderField = controls.createDiv({ cls: 'bgr-field' });
		folderField.createEl('label', {
			text: 'Folder scope',
			attr: { for: 'bgr-folder-scope' },
		});
		const folderInput = folderField.createEl('input', {
			type: 'text',
			value: this.scopeFolder,
			attr: {
				id: 'bgr-folder-scope',
				placeholder: 'All folders',
			},
		});
		folderInput.addEventListener('change', () => {
			this.scopeFolder = folderInput.value.trim();
			this.refresh();
		});

		const filterField = controls.createDiv({ cls: 'bgr-field' });
		filterField.createEl('label', {
			text: 'Filter tasks',
			attr: { for: 'bgr-filter-input' },
		});
		const filterInput = filterField.createEl('input', {
			type: 'search',
			value: this.filterQuery,
			attr: {
				id: 'bgr-filter-input',
				placeholder: 'Task or project',
				'aria-label': 'Filter roadmap items by title or project',
			},
		});
		filterInput.addEventListener('input', () => {
			this.filterQuery = filterInput.value;
			this.renderCurrentReport();
		});
		filterInput.addEventListener('keydown', (evt) => {
			if (evt.key === 'Escape' && filterInput.value) {
				evt.stopPropagation();
				filterInput.value = '';
				this.filterQuery = '';
				this.renderCurrentReport();
			}
		});

		const critBtn = controls.createEl('button', {
			text: this.highlightCriticalPath ? 'Critical path on' : 'Critical path off',
			attr: {
				type: 'button',
				'aria-pressed': String(this.highlightCriticalPath),
			},
		});
		critBtn.addEventListener('click', () => {
			this.highlightCriticalPath = !this.highlightCriticalPath;
			critBtn.setText(this.highlightCriticalPath ? 'Critical path on' : 'Critical path off');
			critBtn.setAttr('aria-pressed', String(this.highlightCriticalPath));
			this.refresh();
		});

		const rollupBtn = controls.createEl('button', {
			text: this.groupByProject ? 'Project rollup on' : 'Project rollup (Pro)',
			attr: {
				type: 'button',
				'aria-pressed': String(this.groupByProject),
			},
		});
		rollupBtn.addEventListener('click', () => {
			const wantsRollup = !this.groupByProject;
			if (wantsRollup && !isPro()) {
				proNotice(ROLLUP_PRO_LEAD);
			}
			this.groupByProject = wantsRollup;
			rollupBtn.setText(this.groupByProject ? 'Project rollup on' : 'Project rollup (Pro)');
			rollupBtn.setAttr('aria-pressed', String(this.groupByProject));
			this.refresh();
		});

		const actions = controls.createDiv({ cls: 'bgr-actions' });
		const copyBtn = actions.createEl('button', {
			text: 'Copy Markdown',
			attr: { type: 'button' },
		});
		copyBtn.addEventListener('click', () => {
			if (this.currentReport) {
				void this.plugin.copyRoadmapMarkdown(this.currentReport);
			}
		});

		const exportBtn = actions.createEl('button', {
			text: 'Export SVG and Markdown (Pro)',
			cls: 'mod-cta',
			attr: { type: 'button' },
		});
		exportBtn.addEventListener('click', () => {
			if (this.currentReport) {
				void this.plugin.exportRoadmapToVault(this.currentReport);
			}
		});

		this.boardHost = contentEl.createDiv({ cls: 'bgr-host' });
		this.refresh();
	}

	private renderCurrentReport(): void {
		if (!this.boardHost || !this.currentReport) return;
		const report = this.currentReport;
		renderGanttRoadmapElement(
			this.boardHost,
			report,
			(path) => {
				void this.app.workspace.openLinkText(path, '');
				this.close();
			},
			(itemId, delta) => {
				void this.plugin.shiftRoadmapItem(report, itemId, delta).then((updated) => {
					if (updated > 0) this.refresh();
				});
			},
			this.filterQuery,
		);
	}

	private refresh(): void {
		if (!this.boardHost) return;
		if (this.plugin.settings.maxItems > FREE_MAX_ITEMS && !isPro()) {
			proNotice(LARGE_SCAN_PRO_LEAD);
		}
		const report = buildGanttRoadmap({
			records: this.plugin.collectVaultRecords(),
			baseYaml: this.baseYaml,
			startProperty: this.plugin.settings.startProperty,
			endProperty: this.plugin.settings.endProperty,
			dependencyProperty: this.plugin.settings.dependencyProperty,
			projectProperty: this.plugin.settings.projectProperty,
			milestoneProperty: this.plugin.settings.milestoneProperty,
			progressProperty: this.plugin.settings.progressProperty,
			scopeFolder: this.scopeFolder,
			scopeTag: this.plugin.settings.scopeTag,
			groupByProject: this.groupByProject,
			highlightCriticalPath: this.highlightCriticalPath,
			maxItems: this.plugin.settings.maxItems,
			isPro: isPro(),
		});
		this.currentReport = report;
		this.renderCurrentReport();
	}

	onClose(): void {
		this.plugin.openModals.delete(this);
		this.contentEl.empty();
		this.boardHost = null;
		this.currentReport = null;
	}
}
