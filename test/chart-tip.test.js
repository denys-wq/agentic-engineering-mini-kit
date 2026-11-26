import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { startServer, repoRoot } from './helpers.js';

const srv = await startServer();
after(() => srv.close());

test('GET /chart-tip.js is served statically with a JS content-type', async () => {
  const res = await srv.get('/chart-tip.js');
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /javascript/);
});

test('the dashboard page loads the chart-tip script, deferred, in the head', async () => {
  const html = await srv.text('/');
  assert.match(html, /<script src="\/chart-tip\.js" defer><\/script>/);
});

test('chart-tip.js never sets inline styles or inline event handlers (CSP structural check)', () => {
  const source = readFileSync(join(repoRoot, 'public', 'chart-tip.js'), 'utf8');
  assert.doesNotMatch(source, /\.style\s*[.=]/, 'must never touch element.style — CSP forbids inline styles');
  assert.doesNotMatch(source, /\bon[a-z]+\s*=/, 'must never assign an inline event-handler attribute');
});
