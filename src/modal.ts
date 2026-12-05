import { Modal, type App } from 'obsidian';
import {
	buildGanttRoadmap,
	FREE_MAX_ITEMS,
	type GanttItem,
	type GanttRoadmapReport,
} from './engine';
import type BasesGanttRoadmapPlugin from './main';
import { isPro, LARGE_SCAN_PRO_LEAD, proNotice, ROLLUP_PRO_LEAD } from './pro';

export function renderGanttRoadmapElement(
	container: HTMLElement,
	report: GanttRoadmapReport,
	onOpenNote?: (path: string) => void,
	onShiftItem?: (itemId: string, deltaDays: number) => void,
): void {
	container.empty();

	const summary = container.createDiv({ cls: 'bgr-summary' });
	summary.createSpan({
		text: `${report.viewName} (${report.scannedItems} items, ${report.milestoneCount} milestones, ${report.avgProgress}% avg progress)`,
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

	const timeline = container.createDiv({ cls: 'bgr-timeline' });
	const minDay = Math.min(...report.items.map((i) => i.startDay));
	const totalSpan = Math.max(1, report.totalSpanDays);

	const renderRow = (parent: HTMLElement, item: GanttItem): void => {
		const row = parent.createDiv({ cls: 'bgr-row' });
		const labelWrap = row.createDiv({ cls: 'bgr-label' });
		const titleLink = labelWrap.createEl('a', {
			text: item.title,
			cls: 'bgr-task-link',
			href: '#',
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

		const bar = track.createDiv({
			cls: barCls,
			attr: {
				'data-left': String(leftPct),
				'data-width': String(widthPct),
				title: `${item.title} (${item.durationDays}d, slack ${item.slackDays}d, ${item.progress}%)`,
			},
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
				attr: { type: 'button', title: 'Shift task back 1 day' },
			});
			shiftBackBtn.addEventListener('click', () => onShiftItem(item.id, -1));

			const shiftBtn = row.createEl('button', {
				text: '+1d',
				cls: 'bgr-shift-btn',
				attr: { type: 'button', title: 'Shift task forward 1 day' },
			});
			shiftBtn.addEventListener('click', () => onShiftItem(item.id, 1));
		}
	};

	if (report.projectRollups.length > 0) {
		for (const group of report.projectRollups) {
			const section = timeline.createDiv({ cls: 'bgr-project-group' });
			const header = section.createDiv({ cls: 'bgr-project-header' });
			header.createSpan({ text: group.project, cls: 'bgr-project-title' });
			header.createSpan({
				text: `${group.itemCount} items, ${group.criticalCount} critical, ${group.avgProgress}% avg (${group.startDate} to ${group.endDate})`,
				cls: 'bgr-project-meta',
			});
			for (const item of group.items) {
				renderRow(section, item);
			}
		}
	} else {
		for (const item of report.items) {
			renderRow(timeline, item);
		}
	}
}

export class BasesGanttRoadmapModal extends Modal {
	private plugin: BasesGanttRoadmapPlugin;
	private baseYaml: string;
	private scopeFolder: string;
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
		folderField.createEl('label', { text: 'Folder scope' });
		const folderInput = folderField.createEl('input', {
			type: 'text',
			value: this.scopeFolder,
			attr: { placeholder: 'All folders' },
		});
		folderInput.addEventListener('change', () => {
			this.scopeFolder = folderInput.value.trim();
			this.refresh();
		});

		const critBtn = controls.createEl('button', {
			text: this.highlightCriticalPath ? 'Critical path on' : 'Critical path off',
			attr: { type: 'button' },
		});
		critBtn.addEventListener('click', () => {
			this.highlightCriticalPath = !this.highlightCriticalPath;
			critBtn.setText(this.highlightCriticalPath ? 'Critical path on' : 'Critical path off');
			this.refresh();
		});

		const rollupBtn = controls.createEl('button', {
			text: this.groupByProject ? 'Project rollup on' : 'Project rollup (Pro)',
			attr: { type: 'button' },
		});
		rollupBtn.addEventListener('click', () => {
			const wantsRollup = !this.groupByProject;
			if (wantsRollup && !isPro()) {
				proNotice(ROLLUP_PRO_LEAD);
			}
			this.groupByProject = wantsRollup;
			rollupBtn.setText(this.groupByProject ? 'Project rollup on' : 'Project rollup (Pro)');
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
		renderGanttRoadmapElement(
			this.boardHost,
			report,
			(path) => {
				void this.app.workspace.openLinkText(path, '');
				this.close();
			},
			(itemId, delta) => {
				void this.plugin.shiftRoadmapItem(report, itemId, delta).then(() => this.refresh());
			},
		);
	}

	onClose(): void {
		this.plugin.openModals.delete(this);
		this.contentEl.empty();
		this.boardHost = null;
	}
}
