import express from 'express';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { claudeHome, projectsDir } from './lib/claude/index.js';
import { listSources } from './lib/sources.js';
import { listSessionFiles } from './lib/claude/scan.js';
import { readLabels } from './lib/store.js';
import { aggregate } from './lib/claude/metrics.js';
import { layout } from './views/layout.js';
import { sessionIndexPage, sessionIndexHead } from './views/session-index.js';

const here = dirname(fileURLToPath(import.meta.url));
export const app = express();

app.use(express.static(join(here, 'public')));

app.get('/api/health', (req, res) => {
  res.json({ ok: true, sources: listSources(), claudeHome: claudeHome() });
});

// AC-11: limit must be a number in 1-1000. Non-numeric or out of range falls back to the
// default 50 with an explanation; above 1000 is silently clamped to the ceiling.
function resolveLimit(raw) {
  const value = typeof raw === 'string' ? raw : undefined;
  if (value === undefined) return { value: 50, note: null };
  const n = Number(value);
  if (!Number.isFinite(n) || n < 1) return { value: 50, note: `limit "${value}" is not valid — showing default 50` };
  if (n > 1000) return { value: 1000, note: null };
  return { value: Math.floor(n), note: null };
}

app.get('/', (req, res) => {
  const project = typeof req.query.project === 'string' ? req.query.project : undefined;
  const q = typeof req.query.q === 'string' ? req.query.q : undefined;
  const { value: limit, note: limitNote } = resolveLimit(req.query.limit);

  const { sessions, skipped } = listSessionFiles(projectsDir());
  const labels = readLabels();
  const now = process.env.DEMO_NOW ? new Date(process.env.DEMO_NOW) : new Date();
  const result = aggregate({ files: sessions, skipped, labels, project, q, limit, now });

  res.type('html').send(layout({
    title: 'agent-ops',
    source: 'Claude Code',
    home: claudeHome(),
    head: sessionIndexHead,
    body: sessionIndexPage({ ...result, limitNote, project, q, limit }),
  }));
});

const PORT = Number(process.env.PORT || 4180);
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  app.listen(PORT, '127.0.0.1', () => {
    console.log(`agent-ops on http://127.0.0.1:${PORT}  (CLAUDE_HOME=${claudeHome()})`);
  });
}
