// Per-session facts: the smallest unit T6 later filters and aggregates. Reads exactly the
// ADR-0001 allowlisted fields off each record — type, timestamp, message.id/model/usage — and
// never anything else (AC-03). Dedupes by message.id, last record in the file wins (AC-01).
import { parseSessionFile } from './parse.js';
import { labelFor } from '../store.js';

const num = (value) => (typeof value === 'number' ? value : 0);
const sessionIdFromFilename = (filename) => filename.replace(/\.jsonl$/, '');

function usageTotal(usage) {
  return (
    num(usage?.input_tokens) +
    num(usage?.output_tokens) +
    num(usage?.cache_read_input_tokens) +
    num(usage?.cache_creation_input_tokens)
  );
}

export function factsFromRecords(records) {
  const validRecords = records.filter((r) => r && typeof r === 'object');

  const aiTitleRecord = validRecords.find((r) => r.type === 'ai-title');
  const aiTitle = aiTitleRecord && typeof aiTitleRecord.aiTitle === 'string' ? aiTitleRecord.aiTitle : null;

  const firstTimestampRecord = validRecords.find((r) => (r.type === 'user' || r.type === 'assistant') && r.timestamp);
  const firstTimestamp = firstTimestampRecord ? firstTimestampRecord.timestamp : undefined;

  const cwdRecord = validRecords.find((r) => typeof r.cwd === 'string');
  const cwd = cwdRecord ? cwdRecord.cwd : null;

  const byTurn = new Map();
  for (const r of validRecords) {
    if (r.type !== 'assistant' || !r.message?.id) continue;
    byTurn.set(r.message.id, { model: r.message.model, usage: r.message.usage });
  }

  const tokensByModel = {};
  const tokensByType = { output: 0, input: 0, cache: 0 };
  let totalTokens = 0;
  for (const { model, usage } of byTurn.values()) {
    const amount = usageTotal(usage);
    const key = model ?? 'unknown';
    tokensByModel[key] = (tokensByModel[key] ?? 0) + amount;
    tokensByType.output += num(usage?.output_tokens);
    tokensByType.input += num(usage?.input_tokens);
    tokensByType.cache += num(usage?.cache_read_input_tokens) + num(usage?.cache_creation_input_tokens);
    totalTokens += amount;
  }

  return { firstTimestamp, aiTitle, cwd, turns: byTurn.size, tokensByModel, tokensByType, totalTokens };
}

export function sessionFacts({ project, path, filename, mtimeMs }) {
  const parsed = parseSessionFile(path);
  if (parsed.corrupted) return { skipped: { name: filename, reason: parsed.reason } };

  const facts = factsFromRecords(parsed.records);
  return {
    project,
    sessionId: sessionIdFromFilename(filename),
    mtimeMs,
    skipped: null,
    ...facts,
  };
}

// ---- aggregate: the one shared pipeline every dashboard panel reads from (ADR-0001 of this
// feature). Period + project + search are applied exactly once; every panel below is built from
// the same narrowed set, so AC-05 (cross-panel consistency) is structural, not a discipline.

// A session without a firstTimestamp (AC-08, zero completed lines) has no first-record moment to
// bucket by; its file's own mtime is the least-wrong stand-in so it still shows up somewhere.
const anchorDate = (facts) => new Date(facts.firstTimestamp ?? facts.mtimeMs);

function dayKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function last30DayKeys(now) {
  const localMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const lowerBound = new Date(localMidnight);
  lowerBound.setDate(lowerBound.getDate() - 29);
  const keys = [];
  const cursor = new Date(lowerBound);
  for (let i = 0; i < 30; i += 1) {
    keys.push(dayKey(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return { lowerBound, dayKeys: keys };
}

// Rank by activity over all time, not the narrowed period (ADR-0005) — the color a project wears
// must not jump around as the period/filter changes.
function rankProjects(allValidFacts) {
  const counts = new Map();
  for (const f of allValidFacts) counts.set(f.project, (counts.get(f.project) ?? 0) + 1);
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([project]) => project);
  return new Map(ranked.map((project, i) => [project, i]));
}

function buildSummary(sessions) {
  const activeDays = new Set(sessions.map((f) => dayKey(anchorDate(f))));
  return {
    sessions: sessions.length,
    activeDays: activeDays.size,
    turns: sessions.reduce((sum, f) => sum + f.turns, 0),
    tokens: sessions.reduce((sum, f) => sum + f.totalTokens, 0),
  };
}

function buildDailyCharts(sessions, dayKeys) {
  const indexByDay = new Map(dayKeys.map((k, i) => [k, i]));
  const sessionsByProjectPerDay = dayKeys.map((day) => ({ day, byProject: {}, total: 0 }));
  const tokensByTypePerDay = dayKeys.map((day) => ({ day, output: 0, input: 0, cache: 0, total: 0 }));

  for (const f of sessions) {
    const idx = indexByDay.get(dayKey(anchorDate(f)));
    if (idx === undefined) continue;
    const sBucket = sessionsByProjectPerDay[idx];
    sBucket.byProject[f.project] = (sBucket.byProject[f.project] ?? 0) + 1;
    sBucket.total += 1;
    const tBucket = tokensByTypePerDay[idx];
    tBucket.output += f.tokensByType.output;
    tBucket.input += f.tokensByType.input;
    tBucket.cache += f.tokensByType.cache;
    tBucket.total += f.tokensByType.output + f.tokensByType.input + f.tokensByType.cache;
  }

  return { days: dayKeys, sessionsByProjectPerDay, tokensByTypePerDay };
}

function buildModelsDistribution(sessions) {
  const totals = {};
  for (const f of sessions) {
    for (const [model, tokens] of Object.entries(f.tokensByModel)) {
      totals[model] = (totals[model] ?? 0) + tokens;
    }
  }
  const grand = Object.values(totals).reduce((a, b) => a + b, 0);
  return Object.entries(totals)
    .map(([model, tokens]) => ({ model, tokens, share: grand ? tokens / grand : 0 }))
    .sort((a, b) => b.tokens - a.tokens);
}

function buildProjectsTable(sessions, projectRank, dayKeys) {
  const byProject = new Map();
  for (const f of sessions) {
    if (!byProject.has(f.project)) {
      byProject.set(f.project, { project: f.project, sessions: 0, tokens: 0, cwd: null, byDay: new Map(dayKeys.map((d) => [d, 0])) });
    }
    const row = byProject.get(f.project);
    row.sessions += 1;
    row.tokens += f.totalTokens;
    if (!row.cwd && f.cwd) row.cwd = f.cwd;
    const key = dayKey(anchorDate(f));
    if (row.byDay.has(key)) row.byDay.set(key, row.byDay.get(key) + 1);
  }
  return [...byProject.values()]
    .map((row) => ({
      project: row.project,
      sessions: row.sessions,
      tokens: row.tokens,
      cwd: row.cwd ?? null,
      rank: projectRank.get(row.project) ?? null,
      sparkline: dayKeys.map((d) => row.byDay.get(d)),
    }))
    .sort((a, b) => b.tokens - a.tokens);
}

export function aggregate({ files = [], skipped: scanSkipped = [], labels = {}, project, q, limit = 50, now = new Date() }) {
  const allFacts = files.map((f) => sessionFacts(f));
  const validFacts = [];
  const factSkipped = [];
  for (const f of allFacts) {
    if (f.skipped) factSkipped.push(f.skipped);
    else validFacts.push(f);
  }
  const skipped = [...scanSkipped, ...factSkipped];
  const projectRank = rankProjects(validFacts);

  const { lowerBound, dayKeys } = last30DayKeys(now);
  const inPeriod = validFacts.filter((f) => anchorDate(f) >= lowerBound);

  const withSignature = inPeriod.map((f) => {
    const storedLabel = labelFor(f.sessionId, labels);
    const label = (typeof storedLabel === 'string' ? storedLabel : null) ?? f.aiTitle ?? null;
    return { ...f, label, displaySignature: label ?? `untitled · ${f.sessionId.slice(0, 8)}` };
  });

  const byProject = project ? withSignature.filter((f) => f.project === project) : withSignature;
  const needle = (q ?? '').trim().toLowerCase();
  const searched = needle
    ? byProject.filter((f) => {
        const label = typeof f.label === 'string' ? f.label : null;
        const aiTitle = typeof f.aiTitle === 'string' ? f.aiTitle : null;
        return (label ?? '').toLowerCase().includes(needle) || (aiTitle ?? '').toLowerCase().includes(needle);
      })
    : byProject;
  // "No match" only makes sense when there was something to search within — an empty catalog
  // (no sessions in period/project at all) stays the "no sessions" state, never "no match", even
  // with a query typed in (screens.md SCR-01 edge case: empty project home dir + q still set).
  const searchHadNoMatch = Boolean(needle) && searched.length === 0 && byProject.length > 0;

  const summary = buildSummary(searched);
  const dailyCharts = buildDailyCharts(searched, dayKeys);
  const modelsDistribution = buildModelsDistribution(searched);
  const projectsTable = buildProjectsTable(searched, projectRank, dayKeys);
  const sessions = [...searched].sort((a, b) => b.mtimeMs - a.mtimeMs).slice(0, limit);

  return { summary, dailyCharts, modelsDistribution, projectsTable, sessions, skipped, searchHadNoMatch, now };
}
