# Bases Gantt Roadmap

Bases Gantt Roadmap turns Obsidian Bases `.base` files and note frontmatter into an interactive Gantt chart and milestone timeline directly inside your vault. You can plot date-range bars, mark milestone diamonds, trace dependency links, and spot your zero-slack critical path without leaving Obsidian. Every schedule calculation runs locally in memory with zero cloud syncing and zero telemetry.

<img src="https://raw.githubusercontent.com/theluckystrike/bases-gantt-roadmap/HEAD/docs/bases-gantt-roadmap.gif" alt="Bases Gantt Roadmap workbench showing date bars, milestone diamonds, critical path highlights, and multi-project rollups" width="720">

## Features

### Interactive Gantt bars and milestone diamonds from Bases files

<img src="https://raw.githubusercontent.com/theluckystrike/bases-gantt-roadmap/HEAD/docs/gantt-workbench.png" alt="Bases Gantt Roadmap workbench showing task bars, dates, completion percentages, and milestone diamonds" width="720">

Tracking multi-week launches in flat property tables hides how tasks overlap on a calendar. You end up clicking through ten separate notes just to see whether a milestone sits on time or slips past its launch window.

Bases Gantt Roadmap reads your `.base` YAML filters or folder and tag scopes right inside Obsidian. It maps each matching note from its `start` and `end` frontmatter dates onto a proportional timeline bar, displays completion percentages directly on the bar, and renders zero-day or flagged milestones as crisp diamond markers.

The Free MIT core includes `.base` YAML filter parsing, folder and tag scopes, proportional date-range bars, milestone diamonds, live `bases-gantt` code block embeds, up to 120 items per timeline, and one-click Markdown copy with a Mermaid Gantt block.

### Dependency links with critical path highlight and conflict checks

<img src="https://raw.githubusercontent.com/theluckystrike/bases-gantt-roadmap/HEAD/docs/gantt-critical-path.png" alt="Bases Gantt Roadmap highlighting the zero-slack critical path and flagging dependency date conflicts" width="720">

When a design review slips by three days, finding out which downstream notes actually delay the final release takes manual math. Parallel tracks with spare slack look identical to bottleneck tasks in a plain list.

Bases Gantt Roadmap runs a local Critical Path Method pass over your `depends_on` frontmatter links. It computes early and late dates, highlights zero-slack bottleneck tasks on the critical path, flags any successor scheduled before its predecessor finishes, and catches circular dependency loops safely without freezing your vault.

You can also nudge a single note forward from the workbench and update its YAML frontmatter dates cleanly without touching the note body.

### Multi-project rollups, shift cascades, and vault SVG export

<img src="https://raw.githubusercontent.com/theluckystrike/bases-gantt-roadmap/HEAD/docs/gantt-project-rollup.png" alt="Bases Gantt Roadmap grouping tasks into multi-project swimlane rollups and exporting local SVG and Markdown files" width="720">

Large quarterly roadmaps get crowded when engineering, design, and launch workstreams share one flat stack of rows. Sharing a visual snapshot with teammates or updating twenty linked notes after a slip also turns into repetitive busywork.

NoteMods Pro adds multi-project swimlane rollups that group tasks by any frontmatter property such as `project` or `stream`, complete with per-project date spans, milestone counts, critical counts, and average completion. Pro also unlocks downstream dependency shift cascades that move every dependent note in one batch, expands local timeline scans from 120 items up to 5,000 notes, and writes standalone SVG charts and Markdown roadmaps straight into your vault export folder.

## Install

Install from Obsidian Community plugins by opening Settings, choosing Community plugins, selecting Browse, searching for Bases Gantt Roadmap, and enabling it.

For manual installation, download `main.js`, `manifest.json`, and `styles.css` from the latest GitHub release. Copy those files into `<vault>/.obsidian/plugins/bases-gantt-roadmap/` and enable the plugin in Settings.

## Usage

Open the command palette and run `Open Gantt roadmap workbench`, or click the Gantt chart icon in the left ribbon. When a `.base` file is active in your editor, the workbench reads its `file.inFolder`, `file.hasTag`, and custom property mappings automatically.

Add frontmatter properties to your project notes so they appear on the timeline.

```yaml
---
start: 2026-12-01
end: 2026-12-08
depends_on:
  - "[[API-Spec]]"
project: Core
progress: 65
milestone: false
---
```

Embed a live roadmap inside any Markdown note with a `bases-gantt` fenced code block.

```bases-gantt
name: Q4 Launch Timeline
filters:
  and:
    - file.inFolder("Projects")
    - file.hasTag("q4")
```

Click any task title to open the underlying note. Use the `+1d` button on a row to shift its dates forward, or run `Copy Gantt roadmap Markdown` to copy the Markdown table, critical path chain, and Mermaid Gantt block to your clipboard. Pro users can run `Export Gantt roadmap SVG and Markdown to vault` to write `.svg` and `.md` snapshots into the configured export folder.

## Settings

Open Settings and select Bases Gantt Roadmap to adjust how frontmatter fields and scopes map onto your timeline.

| Setting | Default | Description |
| --- | --- | --- |
| Start date property | `start` | Frontmatter field storing task start dates in YYYY-MM-DD format |
| End date property | `end` | Frontmatter field storing task end or due dates in YYYY-MM-DD format |
| Dependency property | `depends_on` | Frontmatter list or comma-separated links to predecessor notes |
| Project property | `project` | Frontmatter field used to group Pro multi-project rollups |
| Default folder scope | Empty | Optional vault folder prefix when no `.base` filter is active |
| Default tag scope | Empty | Optional tag without `#` to filter roadmap notes |
| Highlight critical path | On | Emphasize zero-slack critical path bars and links |
| Multi-project rollup (Pro) | Off | Group rows by project with per-project spans and completion |
| Maximum scanned items | `120` | Free scans up to 120 items and Pro expands scans up to 5,000 notes |
| Vault export folder | `Roadmaps` | Destination folder for Pro SVG and Markdown roadmap exports |

## FAQ

### Does Bases Gantt Roadmap modify my `.base` files

No. The plugin reads `.base` files as plain text to extract folder filters, tag filters, and property names. It only edits note frontmatter when you explicitly trigger a date shift action.

### How are milestones detected

Any note with `milestone: true` in frontmatter, or any note whose start and end dates fall on the same day, renders as a diamond milestone marker on the timeline and in the exported SVG.

### What happens if two notes depend on each other

The engine runs Kahn topological sorting before calculating slack. Any notes inside a circular loop are reported in the cycle banner at the top of the workbench without freezing Obsidian.

### Can I embed a Gantt view inside my daily or project notes

Yes. Add a `bases-gantt` fenced code block anywhere in a note to render an interactive timeline filtered by your inline YAML settings.

## NoteMods Pro

One sponsorship activates Pro in this plugin and across every NoteMods plugin. After 150 licenses sold, the $15 founding tier is closed. The current Tier 2 price is $29 once on [GitHub Sponsors one-time tier](https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690565), before the next tier moves to $49 and the final tier reaches $79. You can also choose the [$9 a month tier](https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690564).

| Plan | Price | Included |
| --- | --- | --- |
| Free | $0 | Core Gantt bars, milestones, critical path, conflict detection, `bases-gantt` embeds, and 120 items |
| NoteMods Pro | $29 once (Tier 2, next $49, final $79) or $9 a month | Multi-project rollups, vault SVG and Markdown export, shift cascades, 5,000 items, and all NoteMods plugins |

Explore the [NoteMods starter vault](https://notemods.com/starter-vault/) or follow the [quick install guide](https://notemods.com/install-now/) to try more local-first tools.

## Payment, account and network

The core features are free. Pro features need a GitHub Sponsors sponsorship of theluckystrike: $9 a month or more, or $29 once. A total payment of $29 meets the payment requirement for Pro without further payment. Sign-in and the checks below still apply. Your notes stay readable and editable with or without Pro.

[One payment turns on Pro in every NoteMods plugin](https://notemods.com/pro/).

GitHub handles the payment. Sponsor at https://github.com/sponsors/theluckystrike?frequency=one-time&metadata_source=bases-gantt-roadmap. You need no account for the free features. Pro needs the GitHub account that sponsors.

Until you select "Sign in with GitHub" in the settings, Bases Gantt Roadmap makes no network requests. Sign in uses the GitHub device flow. Bases Gantt Roadmap sends its public client ID and the scope `read:user` to `https://github.com/login/device/code` and shows you a code. While you enter the code at https://github.com/login/device, it asks `https://github.com/login/oauth/access_token` every few seconds to check the sign-in status. The scope permits profile reads only. GitHub needs this access to show the sponsorship tier. It grants no repository scope and no write access.

After sign in, Bases Gantt Roadmap sends one query to `https://api.github.com/graphql`. It checks if the signed-in account sponsors theluckystrike. It asks for the tier and the total payment to theluckystrike. The plugin reuses a successful check for 7 days. Failed checks can retry after 6 hours. Select Refresh to request an earlier check. It sends no note content, file names or other vault data, and it has no telemetry.

After a successful check, Pro can work offline for up to 14 days. Sign out or a negative sponsorship answer turns Pro off. The plugin stores the GitHub token through the secret storage API of Obsidian. It does not put the token in its saved settings or its local sponsorship data. The local storage of this device keeps your GitHub login, the tier and the time of the last check. Sign out clears the token. You can also revoke the access in your GitHub settings, under Applications.

## Support

Report bugs or request features in the GitHub issues tab at https://github.com/theluckystrike/bases-gantt-roadmap/issues. Documentation and guides live at https://notemods.com/docs/bases-gantt-roadmap/.
