import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from './helpers.js';

// Fixture sessions are dated August 2026; pin the server clock inside their 30-day window so the
// route actually has sessions to list (production uses the real clock — only tests pin it).
const FIXED_NOW = new Date('2026-08-25T12:00:00.000Z').getTime();

const srv = await startServer();
after(() => srv.close());

test('AC-11: an invalid (non-numeric) limit explains the fallback and uses the default 50', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: FIXED_NOW });
  const html = await srv.text('/?limit=abc');
  assert.match(html, /class="note"/);
  assert.match(html, /limit &quot;abc&quot; is not valid/);
});

test('AC-11: a limit above 1000 is silently clamped, no Note', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: FIXED_NOW });
  const html = await srv.text('/?limit=5000');
  assert.doesNotMatch(html, /is not valid/);
});

test('AC-11: a valid limit is used as-is and shrinks the session list', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: FIXED_NOW });
  const full = await srv.text('/');
  const limited = await srv.text('/?limit=1');
  const countRows = (html) => (html.match(/<td data-label="Session">/g) ?? []).length;
  assert.ok(countRows(full) > 1, 'the fixture set must have more than one session for this test to mean anything');
  assert.equal(countRows(limited), 1);
  assert.doesNotMatch(limited, /is not valid/);
});

test('AC-11: limit=0 falls back to the default with a Note, same branch as non-numeric', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: FIXED_NOW });
  const html = await srv.text('/?limit=0');
  assert.match(html, /limit &quot;0&quot; is not valid/);
});

test('no limit at all: default 50, no Note, page still renders the shell', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: FIXED_NOW });
  const html = await srv.text('/');
  assert.match(html, /<title>agent-ops<\/title>/);
  assert.doesNotMatch(html, /is not valid/);
});

test('an empty project filter ("" ) behaves as no filter at all', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: FIXED_NOW });
  const withEmptyProject = await srv.text('/?project=');
  const withoutProject = await srv.text('/');
  const countRows = (html) => (html.match(/<td data-label="Session">/g) ?? []).length;
  assert.equal(countRows(withEmptyProject), countRows(withoutProject));
});

test('AC-11/AC-14: a repeated q query key (Express turns it into an array) does not crash the page', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: FIXED_NOW });
  const res = await srv.get('/?q=a&q=b');
  assert.equal(res.status, 200);
});

test('AC-11/AC-14: a repeated project query key does not crash the page', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: FIXED_NOW });
  const res = await srv.get('/?project=a&project=b');
  assert.equal(res.status, 200);
});

test('AC-11/AC-14: a repeated limit query key does not crash the page', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: FIXED_NOW });
  const res = await srv.get('/?limit=50&limit=100');
  assert.equal(res.status, 200);
});
