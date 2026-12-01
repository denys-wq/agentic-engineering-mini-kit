import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startServer } from './helpers.js';

// Fixture sessions are dated August 2026; pin the server clock inside their 30-day window.
const FIXED_NOW = new Date('2026-08-25T12:00:00.000Z').getTime();

const srv = await startServer();
after(() => srv.close());

const countSessionRows = (html) => (html.match(/<td data-label="Session">/g) ?? []).length;

test('GET / with no params renders a coherent default page end to end', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: FIXED_NOW });
  const html = await srv.text('/');
  assert.match(html, /class="stats"/);
  assert.match(html, /class="table-wrap"/);
  assert.ok(countSessionRows(html) > 0);
});

test('AC-05: filtering by project narrows the summary, charts and table to that project only', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: FIXED_NOW });
  const full = await srv.text('/');
  const narrowed = await srv.text('/?project=-Users-demo-sources-web-shop');

  assert.ok(countSessionRows(narrowed) < countSessionRows(full), 'narrowing by project must show fewer sessions than the full set');
  assert.doesNotMatch(narrowed, /Idempotency key test fix/, 'a session title from a different project must not leak into the narrowed page');
  // Every data-tip JSON on the narrowed page must only ever mention the filtered project.
  const tips = [...narrowed.matchAll(/data-tip="([^"]*)"/g)].map((m) => m[1].replace(/&quot;/g, '"'));
  for (const raw of tips) {
    const parsed = JSON.parse(raw);
    for (const row of parsed.rows) {
      if (row.label && row.label.startsWith('-Users-demo-')) {
        assert.equal(row.label, '-Users-demo-sources-web-shop');
      }
    }
  }
});

test('AC-05/AC-14: searching by aiTitle narrows every panel the same way a project filter would', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: FIXED_NOW });
  const html = await srv.text('/?q=Cart%20rewrite');
  assert.equal(countSessionRows(html), 1);
  assert.match(html, /Cart rewrite/);
});

test('AC-14: a search with no matches shows the "nothing found" empty state, not a blank page', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: FIXED_NOW });
  const html = await srv.text('/?q=no-such-session-anywhere-zz');
  assert.match(html, /class="empty"/);
  assert.match(html, /No sessions match/);
});

test('AC-11: the three limit branches hold end to end through real HTTP', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: FIXED_NOW });
  const invalid = await srv.text('/?limit=abc');
  assert.match(invalid, /limit &quot;abc&quot; is not valid — showing default 50/);

  const over = await srv.text('/?limit=5000');
  assert.doesNotMatch(over, /is not valid/);

  const one = await srv.text('/?limit=1');
  assert.equal(countSessionRows(one), 1);
});

test('project and limit combined: the limit applies after the project filter', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: FIXED_NOW });
  const html = await srv.text('/?project=-Users-demo-sources-checkout-api&limit=1');
  assert.equal(countSessionRows(html), 1);
});

test('project and search combined act as AND, not OR', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: FIXED_NOW });
  // "Cart rewrite" belongs to web-shop; filtering to checkout-api as well must leave nothing.
  const html = await srv.text('/?project=-Users-demo-sources-checkout-api&q=Cart%20rewrite');
  assert.match(html, /class="empty"/);
});

test('AC-12: an empty CLAUDE_HOME renders the empty state, never a 500 or a thrown error', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: FIXED_NOW });
  const tmpHome = mkdtempSync(join(tmpdir(), 'session-index-empty-home-'));
  const prev = process.env.CLAUDE_HOME;
  process.env.CLAUDE_HOME = tmpHome;
  try {
    const res = await srv.get('/');
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /class="empty"/);
    assert.match(html, /No sessions found in CLAUDE_HOME/);
  } finally {
    process.env.CLAUDE_HOME = prev;
    rmSync(tmpHome, { recursive: true, force: true });
  }
});

test('AC-12: an empty CLAUDE_HOME with a search query still shows "no sessions", not "nothing found"', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: FIXED_NOW });
  const tmpHome = mkdtempSync(join(tmpdir(), 'session-index-empty-home-q-'));
  const prev = process.env.CLAUDE_HOME;
  process.env.CLAUDE_HOME = tmpHome;
  try {
    const html = await srv.text('/?q=anything');
    assert.match(html, /No sessions found in CLAUDE_HOME/);
    assert.doesNotMatch(html, /No sessions match/);
  } finally {
    process.env.CLAUDE_HOME = prev;
    rmSync(tmpHome, { recursive: true, force: true });
  }
});

test('privacy: no raw conversation text from any fixture ever reaches the rendered page', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: FIXED_NOW });
  const html = await srv.text('/');
  assert.doesNotMatch(html, /Зроби зведення нотаток за тиждень/);
  assert.doesNotMatch(html, /Полагодь падаючий тест на idempotency ключі/);
  assert.doesNotMatch(html, /expected 409, got 500/);
});

test('AC-10 regression on the composed session-index page: theme.js loads before the stylesheet', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: FIXED_NOW });
  const html = await srv.text('/');
  assert.ok(html.indexOf('<script src="/theme.js">') < html.indexOf('<link rel="stylesheet"'));
  assert.match(html, /data-theme-toggle/);
});
