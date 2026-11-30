// SCR-01 — the dashboard home screen. Composes the object aggregate() (lib/claude/metrics.js)
// returns into the five states screens.md declares; it renders, it never recomputes a number.
import { esc, icon, empty } from './layout.js';

// Only this page has charts, so the chart-tip script is this page's own head addition, not
// layout()'s — a future chart-less page should not pay for it.
export const sessionIndexHead = '<script src="/chart-tip.js" defer></script>';

function fmtTokens(n) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
  return String(n);
}

function relativeTime(mtimeMs) {
  const diffMs = Date.now() - mtimeMs;
  const hours = diffMs / 3_600_000;
  if (hours < 1) return 'just now';
  if (hours < 24) return `${Math.round(hours)}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

function markClass(rank) {
  if (rank === null || rank === undefined || rank > 5) return 'mark mark-other';
  return rank === 0 ? 'mark' : `mark mark-${rank}`;
}

// public/style.css only defines `background` for .mark-N (table/legend swatches), never `fill` —
// the chart bars are SVG, so they get their color through the `fill` presentation attribute
// (not the `style` attribute CSP forbids) referencing the very same token.
function markFillVar(rank) {
  if (rank === null || rank === undefined || rank > 5) return 'var(--line-strong)';
  return `var(--mark-${rank})`;
}

const TOKEN_TYPE_FILL = { output: 'var(--tok-out)', input: 'var(--tok-in)', cache: 'var(--tok-cache)' };

function restorePath(encodedProject) {
  const segments = encodedProject.replace(/^-/, '').split('-');
  return `/${segments.join('/')}`;
}

function shortProjectName(encodedProject) {
  const segments = encodedProject.replace(/^-/, '').split('-');
  return segments.slice(-2).join('-');
}

function renderChart(buckets, seriesOf, fillOf, unitLabel) {
  const colW = 18;
  const gap = 4;
  const barMax = 64;
  const axisH = 16;
  const totals = buckets.map((b) => seriesOf(b).reduce((sum, seg) => sum + seg.value, 0));
  const max = Math.max(1, ...totals);
  const width = buckets.length * (colW + gap);
  const height = barMax + axisH;

  const cols = buckets
    .map((bucket, i) => {
      const segments = seriesOf(bucket);
      const total = segments.reduce((sum, seg) => sum + seg.value, 0);
      let y = barMax;
      const rects = segments
        .map((seg) => {
          const h = max ? (seg.value / max) * barMax : 0;
          y -= h;
          return `<rect x="0" y="${y.toFixed(1)}" width="${colW}" height="${h.toFixed(1)}" fill="${fillOf(seg.key)}"/>`;
        })
        .join('');
      const hit = `<rect class="hit" x="0" y="0" width="${colW}" height="${barMax}" fill="transparent"/>`;
      const tip = { title: bucket.day, subtitle: `${total} ${unitLabel}`, rows: segments.map((s) => ({ label: s.key, value: s.value })) };
      const x = i * (colW + gap);
      return `<g class="col" tabindex="0" transform="translate(${x},0)" data-tip="${esc(JSON.stringify(tip))}"><title>${esc(bucket.day)}: ${total} ${esc(unitLabel)}</title>${hit}${rects}</g>`;
    })
    .join('');

  const first = buckets[0]?.day ?? '';
  const last = buckets[buckets.length - 1]?.day ?? '';
  return `<div class="chart-host"><svg viewBox="0 0 ${width} ${height}" class="chart" role="img" aria-label="${esc(unitLabel)} per day">
<line class="grid" x1="0" y1="0" x2="${width}" y2="0"/>
<line class="axis" x1="0" y1="${barMax}" x2="${width}" y2="${barMax}"/>
${cols}
<text x="0" y="${height - 2}">${esc(first)}</text>
<text x="${width}" y="${height - 2}" text-anchor="end">${esc(last)}</text>
</svg></div>`;
}

function renderSessionsByProjectChart(dailyCharts, projectRank) {
  return renderChart(
    dailyCharts.sessionsByProjectPerDay,
    (bucket) => Object.entries(bucket.byProject).map(([project, value]) => ({ key: project, value })),
    (project) => markFillVar(projectRank.get(project) ?? null),
    'sessions',
  );
}

function renderTokensByTypeChart(dailyCharts) {
  return renderChart(
    dailyCharts.tokensByTypePerDay,
    (bucket) => [
      { key: 'output', value: bucket.output },
      { key: 'input', value: bucket.input },
      { key: 'cache', value: bucket.cache },
    ],
    (key) => TOKEN_TYPE_FILL[key],
    'tokens',
  );
}

function renderModelsBar(modelsDistribution) {
  if (!modelsDistribution.length) return '';
  let x = 0;
  const rects = modelsDistribution
    .map((m, i) => {
      const cls = i < 4 ? `model-${i}` : 'model-other';
      const w = m.share * 100;
      const rect = `<rect x="${x.toFixed(2)}" width="${w.toFixed(2)}" height="8" class="${cls}"/>`;
      x += w;
      return rect;
    })
    .join('');
  const rows = modelsDistribution
    .map((m, i) => {
      const cls = i < 4 ? `model-${i}` : 'model-other';
      return `<li><span class="mark ${cls}"></span><span class="model-name">${esc(m.model)}</span><span class="dim">${fmtTokens(m.tokens)} tok · ${(m.share * 100).toFixed(0)}%</span></li>`;
    })
    .join('');
  return `<div class="panel">
<svg class="models-bar" viewBox="0 0 100 8" preserveAspectRatio="none">${rects}</svg>
<ul class="models">${rows}</ul>
</div>`;
}

function renderSparkline(counts) {
  const max = Math.max(1, ...counts);
  const n = counts.length;
  const w = 160;
  const h = 22;
  const barW = Math.max(1, w / n - 1);
  let lastActive = -1;
  counts.forEach((c, i) => { if (c > 0) lastActive = i; });
  const total = counts.reduce((a, b) => a + b, 0);
  const bars = counts
    .map((c, i) => {
      const bh = max ? (c / max) * h : 0;
      const x = i * (w / n);
      const y = h - bh;
      const cls = i === lastActive ? 'hot' : '';
      return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" class="${cls}"/>`;
    })
    .join('');
  const label = `${total} sessions over the last 30 days`;
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}"><title>${esc(label)}</title>${bars}</svg>`;
}

function renderStatStrip(summary) {
  const stats = [
    ['sessions', 'sessions', summary.sessions],
    ['calendar', 'active days', summary.activeDays],
    ['turns', 'turns', summary.turns],
    ['tokens', 'tokens', fmtTokens(summary.tokens)],
  ];
  return `<div class="stats">${stats
    .map(([iconName, label, value]) => `<div class="stat"><span class="stat-value">${esc(value)}</span><span class="stat-label">${icon(iconName)}${esc(label)}</span></div>`)
    .join('')}</div>`;
}

function renderToolbar({ project, q, limit }) {
  const projectNote = project
    ? `<span class="control">${icon('project')}Project: <strong>${esc(project)}</strong> <a href="${buildQuery({ q, limit })}">clear</a></span>`
    : '';
  const limitLinks = [50, 100, 1000]
    .map((value) => {
      const current = (limit ?? 50) === value;
      const label = value === 1000 ? 'All' : String(value);
      return `<a href="${buildQuery({ project, q, limit: value })}"${current ? ' aria-current="true"' : ''}>${label}</a>`;
    })
    .join('');
  return `<div class="toolbar">
${projectNote}
<form class="search" method="get">
${project ? `<input type="hidden" name="project" value="${esc(project)}">` : ''}
${limit ? `<input type="hidden" name="limit" value="${esc(limit)}">` : ''}
<input type="text" name="q" value="${esc(q ?? '')}" placeholder="Search sessions">
<button type="submit">${icon('search')}Search</button>
${q ? `<a class="clear" href="${buildQuery({ project, limit })}">Clear</a>` : ''}
</form>
<span class="control"><span class="label">Limit</span><span class="segmented">${limitLinks}</span></span>
</div>`;
}

function buildQuery({ project, q, limit }) {
  const params = new URLSearchParams();
  if (project) params.set('project', project);
  if (q) params.set('q', q);
  if (limit) params.set('limit', String(limit));
  const qs = params.toString();
  return qs ? `/?${qs}` : '/';
}

function renderSkippedNote(skipped) {
  if (!skipped.length) return '';
  const items = skipped.map((s) => `<li>${esc(s.name)} — ${esc(s.reason)}</li>`).join('');
  return `<div class="note">${skipped.length} item${skipped.length === 1 ? '' : 's'} skipped (unreadable or corrupted) <details><summary>show details</summary><ul>${items}</ul></details></div>`;
}

function renderLimitNote(limitNote) {
  if (!limitNote) return '';
  return `<div class="note">${esc(limitNote)}</div>`;
}

function renderProjectsTable(projectsTable, projectRank, { q, limit } = {}) {
  if (!projectsTable.length) return '';
  const rows = projectsTable
    .map((row) => {
      const rank = projectRank.get(row.project) ?? row.rank ?? null;
      const path = row.cwd ? esc(row.cwd) : `${esc(restorePath(row.project))}*`;
      return `<tr>
<td data-label="Project"><span class="project"><span class="${markClass(rank)}"></span><a href="${buildQuery({ project: row.project, q, limit })}" class="project-name">${esc(shortProjectName(row.project))}</a><span class="project-path">${path}</span></span></td>
<td class="num" data-label="Sessions">${row.sessions}</td>
<td class="num" data-label="Tokens">${fmtTokens(row.tokens)}</td>
<td data-label="Activity" class="spark-cell">${renderSparkline(row.sparkline)}</td>
</tr>`;
    })
    .join('');
  return `<div class="panel">
<h2>${icon('project')}Projects</h2>
<div class="table-wrap"><table>
<thead><tr><th>Project</th><th class="num">Sessions</th><th class="num">Tokens</th><th>Activity</th></tr></thead>
<tbody>${rows}</tbody>
</table></div>
</div>`;
}

function renderSessionsTable(sessions) {
  const rows = sessions
    .map((s) => {
      const labelClass = s.label ? 'title' : 'untitled';
      return `<tr>
<td data-label="Session"><span class="${labelClass} id" title="${esc(s.sessionId)}">${esc(s.displaySignature)}</span></td>
<td class="id" data-label="Project">${esc(s.project)}</td>
<td class="when" data-label="When">${esc(relativeTime(s.mtimeMs))}</td>
<td class="num" data-label="Tokens">${fmtTokens(s.totalTokens)}</td>
</tr>`;
    })
    .join('');
  return `<div class="panel">
<h2>${icon('sessions')}Sessions</h2>
<div class="table-wrap"><table>
<thead><tr><th>Session</th><th>Project</th><th>When</th><th class="num">Tokens</th></tr></thead>
<tbody>${rows}</tbody>
</table></div>
</div>`;
}

function renderDefaultPanels(data, filters) {
  const projectRank = new Map(data.projectsTable.map((row) => [row.project, row.rank]));
  return `${renderStatStrip(data.summary)}
${renderToolbar(filters)}
<div class="charts">
<div class="panel"><h2>Sessions by project</h2>${renderSessionsByProjectChart(data.dailyCharts, projectRank)}</div>
<div class="panel"><h2>Tokens by type</h2>${renderTokensByTypeChart(data.dailyCharts)}</div>
</div>
${renderModelsBar(data.modelsDistribution)}
${renderProjectsTable(data.projectsTable, projectRank, filters)}
${renderSessionsTable(data.sessions)}`;
}

export function sessionIndexPage(data) {
  const { summary, skipped, searchHadNoMatch, limitNote, project, q, limit } = data;
  const filters = { project, q, limit };
  const heading = `<h1>Dashboard</h1><p class="sub">Showing last 30 days</p>`;

  // "No match" only makes sense when there was something to search within; a genuinely empty
  // catalog always wins and shows the "no sessions" state, even with a query typed in.
  const catalogEmpty = summary.sessions === 0 && !searchHadNoMatch;

  if (catalogEmpty) {
    return `${heading}${renderToolbar(filters)}${renderLimitNote(limitNote)}${renderSkippedNote(skipped)}${empty('No sessions found in CLAUDE_HOME for the last 30 days.')}`;
  }

  if (searchHadNoMatch) {
    return `${heading}${renderToolbar(filters)}${renderLimitNote(limitNote)}${renderSkippedNote(skipped)}${empty(`No sessions match "${q}".`)}`;
  }

  return `${heading}${renderLimitNote(limitNote)}${renderSkippedNote(skipped)}${renderDefaultPanels(data, filters)}`;
}
