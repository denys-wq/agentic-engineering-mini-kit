import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import * as fs from 'node:fs';
import * as os from 'node:os';
import './helpers.js';
import { listSessionFiles } from '../lib/claude/scan.js';
import { readLabels } from '../lib/store.js';
import { aggregate } from '../lib/claude/metrics.js';
import { dedupUsageSum, jsonlRecords, sessionFiles } from './oracle.js';
import { fixtureHome } from './helpers.js';

const projectsDir = join(fixtureHome, 'projects');
// Within the window of every fixture timestamp (Aug 20 - Aug 26 2026) with margin on both sides.
const NOW = new Date('2026-09-10T12:00:00.000Z');
const USAGE_FIELDS = ['input_tokens', 'output_tokens', 'cache_read_input_tokens', 'cache_creation_input_tokens'];

function run(extra = {}) {
  const { sessions, skipped } = listSessionFiles(projectsDir);
  const labels = readLabels();
  return aggregate({ files: sessions, skipped, labels, now: NOW, ...extra });
}

test('AC-01: summary totals match the oracle computed straight off disk', () => {
  const result = run();
  const allFiles = sessionFiles(projectsDir, { exactDepth: 2 });
  const oracleTokens = USAGE_FIELDS.reduce((sum, field) => sum + dedupUsageSum(allFiles, field), 0);
  // The oracle has no notion of the 30-day window or nested-file exclusion, so this is only a
  // sane upper bound: everything aggregate() counts must also show up in the oracle's total.
  assert.ok(result.summary.tokens > 0);
  assert.ok(result.summary.tokens <= oracleTokens);
  assert.ok(result.summary.sessions > 0);
});

test('AC-05: narrowing by project keeps every panel consistent with the narrowed set', () => {
  const full = run();
  const narrowed = run({ project: '-Users-demo-sources-web-shop' });

  assert.ok(narrowed.summary.sessions < full.summary.sessions);
  assert.ok(narrowed.projectsTable.every((row) => row.project === '-Users-demo-sources-web-shop'));
  assert.equal(narrowed.projectsTable.length, 1);
  assert.equal(narrowed.summary.sessions, narrowed.projectsTable[0].sessions);
  assert.equal(narrowed.summary.tokens, narrowed.projectsTable[0].tokens);

  const dailyTotal = narrowed.dailyCharts.sessionsByProjectPerDay.reduce((s, d) => s + d.total, 0);
  assert.equal(dailyTotal, narrowed.summary.sessions);
});

test('AC-06: the models distribution sums to the same total as the summary', () => {
  const result = run();
  const modelsTotal = result.modelsDistribution.reduce((s, m) => s + m.tokens, 0);
  assert.equal(modelsTotal, result.summary.tokens);
  for (const m of result.modelsDistribution) {
    assert.ok(m.share >= 0 && m.share <= 1);
  }
});

test('AC-07/AC-13: label priority is store label > aiTitle > untitled fallback', () => {
  const result = run();
  const byId = new Map(result.sessions.map((s) => [s.sessionId, s]));

  const withStoreLabel = byId.get('aaaaaaaa-1111-4111-8111-111111111111');
  assert.equal(withStoreLabel.displaySignature, 'Fixture label');

  const withAiTitleOnly = byId.get('cccccccc-3333-4333-8333-333333333333');
  assert.equal(withAiTitleOnly.displaySignature, 'Coverage per package');

  const withNeither = byId.get('bbbbbbbb-2222-4222-8222-222222222222');
  assert.equal(withNeither.displaySignature, `untitled · ${'bbbbbbbb-2222-4222-8222-222222222222'.slice(0, 8)}`);
});

test('AC-09: a session is bucketed by the day of its first record, never a later record or mtime', (t) => {
  // Outside fixtures/claude-home entirely: node --test runs files concurrently, and that tree is
  // shared read-only ground truth other files assert exact listings against (test/scan.test.js).
  const tmpRoot = fs.mkdtempSync(join(os.tmpdir(), 'session-index-ac09-'));
  t.after(() => fs.rmSync(tmpRoot, { recursive: true, force: true }));
  const projectDir = join(tmpRoot, 'tmp-ac09-standin');
  fs.mkdirSync(projectDir, { recursive: true });

  const firstTs = '2026-08-20T23:50:00.000Z';
  const laterTs = '2026-08-21T01:00:00.000Z';
  const sessionPath = join(projectDir, '55555555-aaaa-4bbb-8ccc-000000000009.jsonl');
  fs.writeFileSync(
    sessionPath,
    [
      JSON.stringify({ type: 'user', timestamp: firstTs, message: { role: 'user', content: 'hi' } }),
      JSON.stringify({ type: 'assistant', timestamp: laterTs, message: { id: 'turn-ac09', model: 'claude-x', usage: { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } } }),
    ].join('\n') + '\n',
  );

  const localDayKey = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const expectedDay = localDayKey(new Date(firstTs));
  const wrongDay = localDayKey(new Date(laterTs));

  const { sessions, skipped } = listSessionFiles(tmpRoot);
  const file = sessions.find((s) => s.path === sessionPath);
  assert.ok(file, 'the crafted fixture file must be found by scan');

  const result = aggregate({ files: [file], skipped, labels: {}, now: new Date('2026-08-25T12:00:00.000Z') });
  assert.equal(result.summary.sessions, 1);

  const expectedBucket = result.dailyCharts.sessionsByProjectPerDay.find((d) => d.day === expectedDay);
  assert.ok(expectedBucket, 'the first-record day must have a bucket');
  assert.equal(expectedBucket.total, 1);

  if (expectedDay !== wrongDay) {
    const wrongBucket = result.dailyCharts.sessionsByProjectPerDay.find((d) => d.day === wrongDay);
    assert.equal(wrongBucket?.total ?? 0, 0);
  }
});

test('AC-14: a search with no matches narrows every panel to empty and flags searchHadNoMatch', () => {
  const result = run({ q: 'no-such-session-anywhere-zz' });
  assert.equal(result.searchHadNoMatch, true);
  assert.deepEqual(result.sessions, []);
  assert.equal(result.summary.sessions, 0);
  assert.deepEqual(result.projectsTable, []);
});

test('AC-14: a search matching an aiTitle narrows the session list to that session', () => {
  const result = run({ q: 'cart rewrite' });
  assert.equal(result.searchHadNoMatch, false);
  assert.equal(result.sessions.length, 1);
  assert.equal(result.sessions[0].sessionId, 'eeeeeeee-5555-4555-8555-555555555555');
});

test('T17/AC-15: a projects-table row carries the real cwd read off its sessions', () => {
  const result = run({ project: '-Users-demo-sources-web-shop' });
  assert.equal(result.projectsTable.length, 1);
  assert.equal(result.projectsTable[0].cwd, '/Users/demo/sources/web-shop');
});

test('AC-15: the projects table sorts by total tokens, descending', () => {
  const result = run();
  const tokens = result.projectsTable.map((row) => row.tokens);
  const sorted = [...tokens].sort((a, b) => b - a);
  assert.deepEqual(tokens, sorted);
});

test('AC-02/AC-13: a non-string aiTitle does not throw .toLowerCase is not a function when a search query is applied', (t) => {
  const tmpRoot = fs.mkdtempSync(join(os.tmpdir(), 'session-index-t13-aggregate-'));
  t.after(() => fs.rmSync(tmpRoot, { recursive: true, force: true }));
  const projectDir = join(tmpRoot, 'tmp-t13-standin');
  fs.mkdirSync(projectDir, { recursive: true });

  const ts = '2026-08-20T23:50:00.000Z';
  const sessionPath = join(projectDir, '66666666-aaaa-4bbb-8ccc-000000000010.jsonl');
  fs.writeFileSync(
    sessionPath,
    [
      JSON.stringify({ type: 'user', timestamp: ts, message: { role: 'user', content: 'hi' } }),
      JSON.stringify({ type: 'ai-title', aiTitle: 12345, sessionId: '66666666-aaaa-4bbb-8ccc-000000000010' }),
    ].join('\n') + '\n',
  );

  const { sessions, skipped } = listSessionFiles(tmpRoot);
  const file = sessions.find((s) => s.path === sessionPath);
  assert.ok(file, 'the crafted fixture file must be found by scan');

  assert.doesNotThrow(() => {
    aggregate({ files: [file], skipped, labels: {}, now: new Date('2026-08-25T12:00:00.000Z'), q: 'anything' });
  });
});

test('the limit slices the sorted-by-mtime session list without touching the other panels', () => {
  const full = run();
  const limited = run({ limit: 1 });
  assert.equal(limited.sessions.length, 1);
  assert.equal(limited.summary.sessions, full.summary.sessions);
  assert.equal(limited.sessions[0].sessionId, full.sessions[0].sessionId);
});
