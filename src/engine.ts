export const FREE_MAX_ITEMS = 120;
export const PRO_MAX_ITEMS = 5000;
const DAY_MS = 86_400_000;

export interface GanttNoteRecord {
	path: string;
	basename: string;
	folder: string;
	tags: string[];
	properties: Record<string, unknown>;
}

export interface ParsedBaseGanttConfig {
	viewName: string;
	scopeFolder: string;
	scopeTag: string;
	startProperty: string;
	endProperty: string;
	dependencyProperty: string;
	projectProperty: string;
	milestoneProperty: string;
	progressProperty: string;
}

export interface GanttRoadmapInput {
	records: GanttNoteRecord[];
	baseYaml?: string;
	viewName?: string;
	startProperty?: string;
	endProperty?: string;
	dependencyProperty?: string;
	projectProperty?: string;
	milestoneProperty?: string;
	progressProperty?: string;
	scopeFolder?: string;
	scopeTag?: string;
	groupByProject?: boolean;
	highlightCriticalPath?: boolean;
	maxItems?: number;
	isPro?: boolean;
}

export interface GanttItem {
	id: string;
	path: string;
	title: string;
	project: string;
	startDate: string;
	endDate: string;
	startDay: number;
	endDay: number;
	durationDays: number;
	progress: number;
	isMilestone: boolean;
	dependsOn: string[];
	slackDays: number;
	isCritical: boolean;
	hasConflict: boolean;
}

export interface GanttDependencyEdge {
	fromId: string;
	toId: string;
	isCritical: boolean;
	isConflict: boolean;
}

export interface GanttProjectRollup {
	project: string;
	itemCount: number;
	milestoneCount: number;
	criticalCount: number;
	avgProgress: number;
	startDate: string;
	endDate: string;
	spanDays: number;
	items: GanttItem[];
}

export interface GanttRoadmapReport {
	viewName: string;
	startProperty: string;
	endProperty: string;
	dependencyProperty: string;
	projectProperty: string;
	totalMatching: number;
	scannedItems: number;
	truncatedByFreeLimit: boolean;
	lockedFeatures: string[];
	minDate: string;
	maxDate: string;
	totalSpanDays: number;
	criticalPathIds: string[];
	cyclicIds: string[];
	conflictCount: number;
	milestoneCount: number;
	avgProgress: number;
	items: GanttItem[];
	edges: GanttDependencyEdge[];
	projectRollups: GanttProjectRollup[];
	svgContent: string;
	markdownContent: string;
}

export interface GanttDateShiftPatch {
	itemId: string;
	path: string;
	oldStart: string;
	newStart: string;
	oldEnd: string;
	newEnd: string;
}

export interface GanttDateShiftPlan {
	rootItemId: string;
	deltaDays: number;
	cascaded: boolean;
	lockedCascade: boolean;
	patches: GanttDateShiftPatch[];
}

export function parseIsoDateToDay(raw: unknown): number | null {
	if (raw instanceof Date && Number.isFinite(raw.getTime())) {
		const utc = Date.UTC(raw.getUTCFullYear(), raw.getUTCMonth(), raw.getUTCDate());
		return Math.floor(utc / DAY_MS);
	}
	if (typeof raw === 'number' && Number.isFinite(raw)) {
		return Math.floor(raw);
	}
	if (typeof raw !== 'string') return null;
	const trimmed = raw.trim();
	const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
	if (!m) return null;
	const year = Number(m[1]);
	const month = Number(m[2]);
	const day = Number(m[3]);
	if (month < 1 || month > 12 || day < 1 || day > 31) return null;
	const utc = Date.UTC(year, month - 1, day);
	const dt = new Date(utc);
	if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day) {
		return null;
	}
	return Math.floor(utc / DAY_MS);
}

export function dayToIsoDate(day: number): string {
	const dt = new Date(day * DAY_MS);
	const y = String(dt.getUTCFullYear()).padStart(4, '0');
	const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
	const d = String(dt.getUTCDate()).padStart(2, '0');
	return `${y}-${m}-${d}`;
}

function unquote(val: string): string {
	const t = val.trim();
	if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) {
		return t.slice(1, -1).trim();
	}
	return t;
}

export function parseBaseGanttYaml(yaml: string): ParsedBaseGanttConfig {
	const cfg: ParsedBaseGanttConfig = {
		viewName: '',
		scopeFolder: '',
		scopeTag: '',
		startProperty: '',
		endProperty: '',
		dependencyProperty: '',
		projectProperty: '',
		milestoneProperty: '',
		progressProperty: '',
	};
	if (!yaml || !yaml.trim()) return cfg;

	const folderMatch = /file\.inFolder\(\s*["']([^"']+)["']\s*\)/.exec(yaml);
	if (folderMatch?.[1]) cfg.scopeFolder = folderMatch[1].trim();

	const tagMatch = /file\.hasTag\(\s*["']#?([^"']+)["']\s*\)/.exec(yaml);
	if (tagMatch?.[1]) cfg.scopeTag = tagMatch[1].trim();

	const kvPatterns: Array<[keyof ParsedBaseGanttConfig, RegExp]> = [
		['viewName', /^\s*(?:viewName|name)\s*:\s*(.+)$/m],
		['startProperty', /^\s*startProperty\s*:\s*(.+)$/m],
		['endProperty', /^\s*endProperty\s*:\s*(.+)$/m],
		['dependencyProperty', /^\s*dependencyProperty\s*:\s*(.+)$/m],
		['projectProperty', /^\s*projectProperty\s*:\s*(.+)$/m],
		['milestoneProperty', /^\s*milestoneProperty\s*:\s*(.+)$/m],
		['progressProperty', /^\s*progressProperty\s*:\s*(.+)$/m],
	];

	for (const [key, re] of kvPatterns) {
		const m = re.exec(yaml);
		if (m?.[1]) {
			cfg[key] = unquote(m[1]);
		}
	}

	return cfg;
}

function normalizeLinkToken(raw: string): string {
	let s = raw.trim();
	if (s.startsWith('[[') && s.endsWith(']]')) {
		s = s.slice(2, -2);
	}
	const pipeIdx = s.indexOf('|');
	if (pipeIdx >= 0) s = s.slice(0, pipeIdx);
	const hashIdx = s.indexOf('#');
	if (hashIdx >= 0) s = s.slice(0, hashIdx);
	const slashIdx = s.lastIndexOf('/');
	if (slashIdx >= 0) s = s.slice(slashIdx + 1);
	if (s.toLowerCase().endsWith('.md')) s = s.slice(0, -3);
	return s.trim();
}

function parseDependencies(raw: unknown): string[] {
	if (Array.isArray(raw)) {
		return raw
			.map((v) => (typeof v === 'string' ? normalizeLinkToken(v) : ''))
			.filter(Boolean);
	}
	if (typeof raw === 'string' && raw.trim()) {
		return raw
			.split(',')
			.map((v) => normalizeLinkToken(v))
			.filter(Boolean);
	}
	return [];
}

function parseProgress(raw: unknown): number {
	if (typeof raw === 'number' && Number.isFinite(raw)) {
		const scaled = raw > 0 && raw <= 1 ? Math.round(raw * 100) : Math.round(raw);
		return Math.max(0, Math.min(100, scaled));
	}
	if (typeof raw === 'string') {
		const trimmed = raw.trim();
		const hasPercent = trimmed.endsWith('%');
		const cleaned = hasPercent ? trimmed.slice(0, -1).trim() : trimmed;
		if (!cleaned) return 0;
		const num = Number(cleaned);
		if (Number.isFinite(num)) {
			const scaled = !hasPercent && num > 0 && num <= 1 ? Math.round(num * 100) : Math.round(num);
			return Math.max(0, Math.min(100, scaled));
		}
	}
	return 0;
}

function parseBool(raw: unknown): boolean {
	if (typeof raw === 'boolean') return raw;
	if (typeof raw === 'string') {
		const lower = raw.trim().toLowerCase();
		return lower === 'true' || lower === 'yes' || lower === '1';
	}
	return false;
}

function escapeXml(str: string): string {
	return str
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;');
}

function renderSvgChart(
	items: GanttItem[],
	edges: GanttDependencyEdge[],
	minDay: number,
	totalSpanDays: number,
	highlightCritical: boolean,
): string {
	const leftPad = 180;
	const topPad = 36;
	const rowH = 28;
	const chartW = 540;
	const width = leftPad + chartW + 32;
	const height = Math.max(120, topPad + items.length * rowH + 24);
	const span = Math.max(1, totalSpanDays);
	const xOf = (day: number): number => leftPad + Math.round(((day - minDay) / span) * chartW);

	const rowIndex = new Map<string, number>();
	items.forEach((it, idx) => rowIndex.set(it.id, idx));

	const lines: string[] = [
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="Gantt roadmap chart">`,
		`<rect x="0" y="0" width="${width}" height="${height}" fill="#181b20" rx="8"/>`,
		`<text x="16" y="22" fill="#e5e7eb" font-family="sans-serif" font-size="12" font-weight="600">Task</text>`,
		`<text x="${leftPad}" y="22" fill="#9ca3af" font-family="sans-serif" font-size="11">${dayToIsoDate(minDay)}</text>`,
		`<text x="${leftPad + chartW - 68}" y="22" fill="#9ca3af" font-family="sans-serif" font-size="11">${dayToIsoDate(minDay + span - 1)}</text>`,
	];

	for (const edge of edges) {
		const fromIdx = rowIndex.get(edge.fromId);
		const toIdx = rowIndex.get(edge.toId);
		if (fromIdx === undefined || toIdx === undefined) continue;
		const fromItem = items[fromIdx];
		const toItem = items[toIdx];
		if (!fromItem || !toItem) continue;
		const x1 = xOf(fromItem.endDay + (fromItem.isMilestone ? 0 : 1));
		const y1 = topPad + fromIdx * rowH + 12;
		const x2 = xOf(toItem.startDay);
		const y2 = topPad + toIdx * rowH + 12;
		const stroke = edge.isConflict
			? '#f87171'
			: highlightCritical && edge.isCritical
				? '#fbbf24'
				: '#64748b';
		lines.push(
			`<path d="M ${x1} ${y1} L ${Math.max(x1 + 8, x2 - 8)} ${y1} L ${Math.max(x1 + 8, x2 - 8)} ${y2} L ${x2} ${y2}" fill="none" stroke="${stroke}" stroke-width="1.5"/>`,
		);
	}

	items.forEach((it, idx) => {
		const y = topPad + idx * rowH;
		const label = escapeXml(it.title.slice(0, 22));
		lines.push(
			`<text x="16" y="${y + 16}" fill="#e5e7eb" font-family="sans-serif" font-size="11">${label}</text>`,
		);
		const barColor =
			highlightCritical && it.isCritical
				? '#f59e0b'
				: it.hasConflict
					? '#ef4444'
					: '#38bdf8';
		if (it.isMilestone) {
			const cx = xOf(it.startDay);
			const cy = y + 12;
			lines.push(
				`<polygon points="${cx},${cy - 7} ${cx + 7},${cy} ${cx},${cy + 7} ${cx - 7},${cy}" fill="${barColor}"/>`,
			);
		} else {
			const x = xOf(it.startDay);
			const xEnd = xOf(it.endDay + 1);
			const w = Math.max(8, xEnd - x);
			lines.push(`<rect x="${x}" y="${y + 4}" width="${w}" height="16" rx="4" fill="${barColor}"/>`);
		}
	});

	lines.push('</svg>');
	return lines.join('\n');
}

function renderMarkdownRoadmap(
	viewName: string,
	items: GanttItem[],
	criticalPathIds: string[],
	projectRollups: GanttProjectRollup[],
): string {
	const lines: string[] = [
		`# ${viewName}`,
		'',
		'| Task | Project | Start | End | Days | Progress | Critical | Milestone |',
		'| --- | --- | --- | --- | --- | --- | --- | --- |',
	];

	for (const it of items) {
		lines.push(
			`| ${it.title} | ${it.project} | ${it.startDate} | ${it.endDate} | ${it.durationDays} | ${it.progress}% | ${it.isCritical ? 'Yes' : 'No'} | ${it.isMilestone ? 'Yes' : 'No'} |`,
		);
	}

	if (criticalPathIds.length > 0) {
		lines.push('', `Critical path: ${criticalPathIds.join(' -> ')}`);
	}

	if (projectRollups.length > 0) {
		lines.push('', '## Project rollups', '', '| Project | Items | Milestones | Critical | Avg progress | Span |', '| --- | --- | --- | --- | --- | --- |');
		for (const r of projectRollups) {
			lines.push(
				`| ${r.project} | ${r.itemCount} | ${r.milestoneCount} | ${r.criticalCount} | ${r.avgProgress}% | ${r.startDate} to ${r.endDate} |`,
			);
		}
	}

	lines.push('', '```mermaid', 'gantt', `    title ${viewName}`, '    dateFormat YYYY-MM-DD');
	for (const it of items) {
		const tag = it.isMilestone ? 'milestone, ' : it.isCritical ? 'crit, ' : '';
		const dur = it.isMilestone ? '0d' : `${it.durationDays}d`;
		lines.push(`    ${it.title.replace(/:/g, ' ')} :${tag}${it.id}, ${it.startDate}, ${dur}`);
	}
	lines.push('```');
	return lines.join('\n');
}

export function buildGanttRoadmap(input: GanttRoadmapInput): GanttRoadmapReport {
	const parsed = parseBaseGanttYaml(input.baseYaml ?? '');
	const isPro = Boolean(input.isPro);
	const viewName = (input.viewName?.trim() || parsed.viewName || 'Gantt Roadmap').trim();
	const startProperty = (input.startProperty?.trim() || parsed.startProperty || 'start').trim();
	const endProperty = (input.endProperty?.trim() || parsed.endProperty || 'end').trim();
	const dependencyProperty = (
		input.dependencyProperty?.trim() ||
		parsed.dependencyProperty ||
		'depends_on'
	).trim();
	const projectProperty = (input.projectProperty?.trim() || parsed.projectProperty || 'project').trim();
	const milestoneProperty = (
		input.milestoneProperty?.trim() ||
		parsed.milestoneProperty ||
		'milestone'
	).trim();
	const progressProperty = (input.progressProperty?.trim() || parsed.progressProperty || 'progress').trim();
	const scopeFolder = (input.scopeFolder?.trim() || parsed.scopeFolder || '').replace(/^\/+|\/+$/g, '');
	const scopeTag = (input.scopeTag?.trim() || parsed.scopeTag || '').replace(/^#/, '');
	const highlightCritical = input.highlightCriticalPath !== false;

	const lockedFeatures: string[] = [];
	const wantsRollup = Boolean(input.groupByProject);
	const effectiveRollup = isPro && wantsRollup;
	if (wantsRollup && !isPro) {
		lockedFeatures.push('multi-project-rollup');
	}

	const requestedMax =
		typeof input.maxItems === 'number' && Number.isFinite(input.maxItems)
			? Math.max(1, Math.round(input.maxItems))
			: isPro
				? PRO_MAX_ITEMS
				: FREE_MAX_ITEMS;

	const cap = isPro ? Math.min(PRO_MAX_ITEMS, requestedMax) : Math.min(FREE_MAX_ITEMS, requestedMax);
	if (!isPro && requestedMax > FREE_MAX_ITEMS) {
		lockedFeatures.push('large-roadmap-scans');
	}

	const filtered = input.records.filter((rec) => {
		if (scopeFolder) {
			const folder = rec.folder.replace(/^\/+|\/+$/g, '');
			if (folder !== scopeFolder && !folder.startsWith(`${scopeFolder}/`)) {
				return false;
			}
		}
		if (scopeTag) {
			const hasTag = rec.tags.some((t) => t.replace(/^#/, '').toLowerCase() === scopeTag.toLowerCase());
			if (!hasTag) return false;
		}
		const sDay = parseIsoDateToDay(rec.properties[startProperty]);
		const eDay = parseIsoDateToDay(rec.properties[endProperty]);
		return sDay !== null || eDay !== null;
	});

	const totalMatching = filtered.length;
	const truncatedByFreeLimit = !isPro && totalMatching > cap;
	if (truncatedByFreeLimit && !lockedFeatures.includes('large-roadmap-scans')) {
		lockedFeatures.push('large-roadmap-scans');
	}

	const rawItems: GanttItem[] = filtered.slice(0, cap).map((rec) => {
		const sRaw = parseIsoDateToDay(rec.properties[startProperty]);
		const eRaw = parseIsoDateToDay(rec.properties[endProperty]);
		const startDay = sRaw ?? eRaw ?? 0;
		const endDay = Math.max(startDay, eRaw ?? startDay);
		const explicitMilestone = parseBool(rec.properties[milestoneProperty]);
		const isMilestone = explicitMilestone || (sRaw !== null && eRaw !== null && sRaw === eRaw);
		const durationDays = isMilestone ? 0 : endDay - startDay + 1;
		const projRaw = rec.properties[projectProperty];
		const project =
			typeof projRaw === 'string' && projRaw.trim()
				? projRaw.trim()
				: rec.folder || 'General';
		return {
			id: rec.basename,
			path: rec.path,
			title: rec.basename,
			project,
			startDate: dayToIsoDate(startDay),
			endDate: dayToIsoDate(endDay),
			startDay,
			endDay,
			durationDays,
			progress: parseProgress(rec.properties[progressProperty]),
			isMilestone,
			dependsOn: parseDependencies(rec.properties[dependencyProperty]),
			slackDays: 0,
			isCritical: false,
			hasConflict: false,
		};
	});

	rawItems.sort((a, b) => a.startDay - b.startDay || a.endDay - b.endDay || a.title.localeCompare(b.title));

	const byId = new Map<string, GanttItem>();
	for (const it of rawItems) {
		byId.set(it.id, it);
	}

	// Build adjacency for CPM
	const preds = new Map<string, string[]>();
	const succs = new Map<string, string[]>();
	const inDegree = new Map<string, number>();
	for (const it of rawItems) {
		preds.set(it.id, []);
		succs.set(it.id, []);
		inDegree.set(it.id, 0);
	}

	for (const it of rawItems) {
		const validDeps: string[] = [];
		for (const dep of it.dependsOn) {
			if (dep !== it.id && byId.has(dep) && !validDeps.includes(dep)) {
				validDeps.push(dep);
				preds.get(it.id)?.push(dep);
				succs.get(dep)?.push(it.id);
				inDegree.set(it.id, (inDegree.get(it.id) ?? 0) + 1);
			}
		}
		it.dependsOn = validDeps;
	}

	// Kahn's topological sort for cycle detection + CPM passes
	const queue: string[] = [];
	for (const it of rawItems) {
		if ((inDegree.get(it.id) ?? 0) === 0) queue.push(it.id);
	}
	const topo: string[] = [];
	let qHead = 0;
	while (qHead < queue.length) {
		const cur = queue[qHead++];
		if (!cur) break;
		topo.push(cur);
		for (const nxt of succs.get(cur) ?? []) {
			const deg = (inDegree.get(nxt) ?? 0) - 1;
			inDegree.set(nxt, deg);
			if (deg === 0) queue.push(nxt);
		}
	}

	const topoSet = new Set(topo);
	const cyclicIds = rawItems.filter((it) => !topoSet.has(it.id)).map((it) => it.id);

	const earlyStart = new Map<string, number>();
	const earlyFinish = new Map<string, number>();
	for (const id of topo) {
		const it = byId.get(id);
		if (!it) continue;
		const depFinish = (preds.get(id) ?? []).reduce(
			(maxVal, pId) => Math.max(maxVal, earlyFinish.get(pId) ?? 0),
			0,
		);
		const es = depFinish;
		const ef = es + Math.max(1, it.durationDays);
		earlyStart.set(id, es);
		earlyFinish.set(id, ef);
	}

	const projectFinish = topo.reduce((maxVal, id) => Math.max(maxVal, earlyFinish.get(id) ?? 0), 0);
	const lateFinish = new Map<string, number>();
	const lateStart = new Map<string, number>();
	for (let i = topo.length - 1; i >= 0; i--) {
		const id = topo[i];
		if (!id) continue;
		const it = byId.get(id);
		if (!it) continue;
		const children = succs.get(id) ?? [];
		const lf =
			children.length === 0
				? projectFinish
				: children.reduce((minVal, cId) => Math.min(minVal, lateStart.get(cId) ?? projectFinish), projectFinish);
		const ls = lf - Math.max(1, it.durationDays);
		lateFinish.set(id, lf);
		lateStart.set(id, ls);
		const slack = Math.max(0, ls - (earlyStart.get(id) ?? 0));
		it.slackDays = slack;
		it.isCritical = projectFinish > 0 && slack === 0;
	}

	const edges: GanttDependencyEdge[] = [];
	let conflictCount = 0;
	for (const it of rawItems) {
		for (const depId of it.dependsOn) {
			const pred = byId.get(depId);
			if (!pred) continue;
			const isConflict = it.startDay < pred.endDay;
			if (isConflict) {
				it.hasConflict = true;
				conflictCount += 1;
			}
			edges.push({
				fromId: depId,
				toId: it.id,
				isCritical: pred.isCritical && it.isCritical,
				isConflict,
			});
		}
	}

	const criticalPathIds = topo.filter((id) => byId.get(id)?.isCritical);

	let minDay = 0;
	let maxDay = 0;
	if (rawItems.length > 0) {
		minDay = rawItems[0]?.startDay ?? 0;
		maxDay = rawItems[0]?.endDay ?? 0;
		for (let i = 1; i < rawItems.length; i++) {
			const it = rawItems[i];
			if (!it) continue;
			if (it.startDay < minDay) minDay = it.startDay;
			if (it.endDay > maxDay) maxDay = it.endDay;
		}
	}
	const totalSpanDays = rawItems.length > 0 ? maxDay - minDay + 1 : 0;
	const milestoneCount = rawItems.filter((i) => i.isMilestone).length;
	const avgProgress =
		rawItems.length > 0
			? Math.round(rawItems.reduce((sum, i) => sum + i.progress, 0) / rawItems.length)
			: 0;

	const projectRollups: GanttProjectRollup[] = [];
	if (effectiveRollup) {
		const grouped = new Map<string, GanttItem[]>();
		for (const it of rawItems) {
			const list = grouped.get(it.project) ?? [];
			list.push(it);
			grouped.set(it.project, list);
		}
		for (const [project, list] of [...grouped.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
			let pMin = list[0]?.startDay ?? 0;
			let pMax = list[0]?.endDay ?? 0;
			for (let i = 1; i < list.length; i++) {
				const it = list[i];
				if (!it) continue;
				if (it.startDay < pMin) pMin = it.startDay;
				if (it.endDay > pMax) pMax = it.endDay;
			}
			projectRollups.push({
				project,
				itemCount: list.length,
				milestoneCount: list.filter((i) => i.isMilestone).length,
				criticalCount: list.filter((i) => i.isCritical).length,
				avgProgress: Math.round(list.reduce((s, i) => s + i.progress, 0) / list.length),
				startDate: dayToIsoDate(pMin),
				endDate: dayToIsoDate(pMax),
				spanDays: pMax - pMin + 1,
				items: list,
			});
		}
	}

	const svgContent = renderSvgChart(rawItems, edges, minDay, totalSpanDays, highlightCritical);
	const markdownContent = renderMarkdownRoadmap(viewName, rawItems, criticalPathIds, projectRollups);

	return {
		viewName,
		startProperty,
		endProperty,
		dependencyProperty,
		projectProperty,
		totalMatching,
		scannedItems: rawItems.length,
		truncatedByFreeLimit,
		lockedFeatures,
		minDate: rawItems.length > 0 ? dayToIsoDate(minDay) : '',
		maxDate: rawItems.length > 0 ? dayToIsoDate(maxDay) : '',
		totalSpanDays,
		criticalPathIds,
		cyclicIds,
		conflictCount,
		milestoneCount,
		avgProgress,
		items: rawItems,
		edges,
		projectRollups,
		svgContent,
		markdownContent,
	};
}

export function planDependencyDateShift(
	report: GanttRoadmapReport,
	itemId: string,
	deltaDays: number,
	isPro: boolean,
): GanttDateShiftPlan {
	const byId = new Map(report.items.map((it) => [it.id, it]));
	const root = byId.get(itemId);
	if (!root || deltaDays === 0) {
		return {
			rootItemId: itemId,
			deltaDays,
			cascaded: false,
			lockedCascade: false,
			patches: [],
		};
	}

	const succs = new Map<string, string[]>();
	for (const e of report.edges) {
		const list = succs.get(e.fromId) ?? [];
		list.push(e.toId);
		succs.set(e.fromId, list);
	}

	const hasDownstream = (succs.get(itemId)?.length ?? 0) > 0;
	if (!isPro) {
		return {
			rootItemId: itemId,
			deltaDays,
			cascaded: false,
			lockedCascade: hasDownstream,
			patches: [
				{
					itemId: root.id,
					path: root.path,
					oldStart: root.startDate,
					newStart: dayToIsoDate(root.startDay + deltaDays),
					oldEnd: root.endDate,
					newEnd: dayToIsoDate(root.endDay + deltaDays),
				},
			],
		};
	}

	const visited = new Set<string>([itemId]);
	const queue: string[] = [itemId];
	const ordered: string[] = [];
	let qHead = 0;
	while (qHead < queue.length) {
		const cur = queue[qHead++];
		if (!cur) break;
		ordered.push(cur);
		for (const nxt of succs.get(cur) ?? []) {
			if (!visited.has(nxt)) {
				visited.add(nxt);
				queue.push(nxt);
			}
		}
	}

	const patches: GanttDateShiftPatch[] = ordered
		.map((id) => byId.get(id))
		.filter((it): it is GanttItem => Boolean(it))
		.map((it) => ({
			itemId: it.id,
			path: it.path,
			oldStart: it.startDate,
			newStart: dayToIsoDate(it.startDay + deltaDays),
			oldEnd: it.endDate,
			newEnd: dayToIsoDate(it.endDay + deltaDays),
		}));

	return {
		rootItemId: itemId,
		deltaDays,
		cascaded: patches.length > 1,
		lockedCascade: false,
		patches,
	};
}

export function applyFrontmatterDatePatch(
	content: string,
	startProperty: string,
	endProperty: string,
	newStart: string,
	newEnd: string,
): string {
	const fmMatch = /^---\r?\n([\s\S]*?)\r?\n---(\r?\n|$)/.exec(content);
	if (!fmMatch) {
		return `---\n${startProperty}: ${newStart}\n${endProperty}: ${newEnd}\n---\n${content}`;
	}
	let yamlBody = fmMatch[1] ?? '';
	const rest = content.slice(fmMatch[0].length);
	const newline = fmMatch[2] || '\n';

	const setProp = (body: string, key: string, val: string): string => {
		const re = new RegExp(`^(${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*:\\s*).*$`, 'm');
		if (re.test(body)) {
			return body.replace(re, `$1${val}`);
		}
		return `${body}\n${key}: ${val}`;
	};

	yamlBody = setProp(yamlBody, startProperty, newStart);
	yamlBody = setProp(yamlBody, endProperty, newEnd);
	return `---\n${yamlBody}\n---${newline}${rest}`;
}
