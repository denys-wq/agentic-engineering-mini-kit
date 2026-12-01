import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sessionIndexPage } from '../views/session-index.js';

function baseData(overrides = {}) {
  return {
    summary: { sessions: 2, activeDays: 2, turns: 3, tokens: 1234 },
    dailyCharts: {
      days: ['2026-08-20'],
      sessionsByProjectPerDay: [{ day: '2026-08-20', byProject: { '-Users-demo-sources-checkout-api': 2 }, total: 2 }],
      tokensByTypePerDay: [{ day: '2026-08-20', output: 10, input: 20, cache: 5, total: 35 }],
    },
    modelsDistribution: [{ model: 'claude-opus-5', tokens: 1234, share: 1 }],
    projectsTable: [{ project: '-Users-demo-sources-checkout-api', sessions: 2, tokens: 1234, rank: 0, sparkline: [2] }],
    sessions: [
      {
        sessionId: 'aaaaaaaa-1111-4111-8111-111111111111',
        project: '-Users-demo-sources-checkout-api',
        mtimeMs: Date.now(),
        totalTokens: 1234,
        label: 'Fixture label',
        displaySignature: 'Fixture label',
      },
    ],
    skipped: [],
    searchHadNoMatch: false,
    limitNote: null,
    project: null,
    q: '',
    limit: 50,
    now: new Date(),
    ...overrides,
  };
}

test('default state: renders every default-state component', () => {
  const html = sessionIndexPage(baseData());
  assert.match(html, /class="stats"/);
  assert.match(html, /class="chart-host"/);
  assert.match(html, /class="models-bar"/);
  assert.match(html, /class="table-wrap"/);
  assert.match(html, /Fixture label/);
  assert.doesNotMatch(html, /class="empty"/);
});

test('empty — no projects/sessions: renders the empty state and nothing else', () => {
  const html = sessionIndexPage(
    baseData({
      summary: { sessions: 0, activeDays: 0, turns: 0, tokens: 0 },
      projectsTable: [],
      sessions: [],
      searchHadNoMatch: false,
    }),
  );
  assert.match(html, /class="empty"/);
  assert.match(html, /No sessions found in CLAUDE_HOME for the last 30 days\./);
  assert.doesNotMatch(html, /class="stats"/);
});

test('empty — catalog empty with skipped items: still shows the skipped Note', () => {
  const html = sessionIndexPage(
    baseData({
      summary: { sessions: 0, activeDays: 0, turns: 0, tokens: 0 },
      projectsTable: [],
      sessions: [],
      searchHadNoMatch: false,
      skipped: [{ name: 'bad.jsonl', reason: 'invalid json mid-file' }],
    }),
  );
  assert.match(html, /class="empty"/);
  assert.match(html, /class="note"/);
  assert.match(html, /1 item skipped/);
  assert.match(html, /bad\.jsonl/);
  assert.match(html, /invalid json mid-file/);
});

test('empty — search no match: retains the typed query and explains why it is empty', () => {
  const html = sessionIndexPage(
    baseData({
      summary: { sessions: 0, activeDays: 0, turns: 0, tokens: 0 },
      projectsTable: [],
      sessions: [],
      searchHadNoMatch: true,
      q: 'zzz-nothing',
    }),
  );
  assert.match(html, /class="empty"/);
  assert.match(html, /No sessions match &quot;zzz-nothing&quot;\./);
  assert.match(html, /value="zzz-nothing"/);
});

test('partial — skipped items: shows the skipped Note alongside the full default panel set', () => {
  const html = sessionIndexPage(
    baseData({ skipped: [{ name: 'broken.jsonl', reason: 'empty' }, { name: 'weird-project', reason: 'unreadable project' }] }),
  );
  assert.match(html, /class="note"/);
  assert.match(html, /2 items skipped/);
  assert.match(html, /broken\.jsonl/);
  assert.match(html, /unreadable project/);
  assert.match(html, /class="stats"/);
});

test('validation — invalid limit: shows the fallback Note alongside the full default panel set', () => {
  const html = sessionIndexPage(baseData({ limitNote: 'limit "abc" is not valid — showing default 50' }));
  assert.match(html, /class="note"/);
  assert.match(html, /limit &quot;abc&quot; is not valid/);
  assert.match(html, /class="stats"/);
});

test('projects table: each project name is a link into that project filter', () => {
  const html = sessionIndexPage(baseData({ q: 'checkout', limit: 50 }));
  const encodedProject = encodeURIComponent('-Users-demo-sources-checkout-api').replace(/%2D/g, '-');
  const hrefPattern = new RegExp(`<a href="/\\?[^"]*project=${encodedProject}[^"]*"[^>]*>[^<]*checkout-api`);
  assert.match(html, hrefPattern, 'project row should render as a link whose href carries project=<encoded-project>');
});

test('T17/AC-15: a project row with a known cwd renders the real hyphenated path intact, no derived-path marker', () => {
  const html = sessionIndexPage(
    baseData({
      projectsTable: [{ project: '-Users-demo-sources-web-shop', sessions: 2, tokens: 500, rank: 0, sparkline: [2], cwd: '/Users/demo/sources/web-shop' }],
      dailyCharts: {
        days: ['2026-08-22'],
        sessionsByProjectPerDay: [{ day: '2026-08-22', byProject: { '-Users-demo-sources-web-shop': 2 }, total: 2 }],
        tokensByTypePerDay: [{ day: '2026-08-22', output: 1, input: 1, cache: 1, total: 3 }],
      },
    }),
  );
  // The real cwd must render verbatim: the hyphen inside "web-shop" must survive, not be split
  // into a bogus extra path segment, and a known cwd must not carry the derived-path "*" marker.
  assert.match(html, /<span class="project-path">\/Users\/demo\/sources\/web-shop<\/span>/);
  assert.doesNotMatch(html, /\/Users\/demo\/sources\/web\/shop/);
  assert.doesNotMatch(html, /web-shop\*/);
});

test('T17: a project row with no known cwd still falls back to the derived dash-split path with the "*" marker, unchanged', () => {
  const html = sessionIndexPage(
    baseData({
      projectsTable: [{ project: '-Users-demo-notes', sessions: 1, tokens: 10, rank: 0, sparkline: [1], cwd: null }],
      dailyCharts: {
        days: ['2026-08-22'],
        sessionsByProjectPerDay: [{ day: '2026-08-22', byProject: { '-Users-demo-notes': 1 }, total: 1 }],
        tokensByTypePerDay: [{ day: '2026-08-22', output: 1, input: 1, cache: 1, total: 3 }],
      },
    }),
  );
  assert.match(html, /<span class="project-path">\/Users\/demo\/notes\*<\/span>/);
});

test('toolbar: clearing the project filter preserves a non-default limit', () => {
  const html = sessionIndexPage(baseData({ project: '-Users-demo-sources-checkout-api', limit: 1000 }));
  const clearLink = html.match(/Project:.*?<a href="([^"]+)">clear<\/a>/s);
  assert.ok(clearLink, 'project clear link not found in toolbar');
  assert.match(clearLink[1], /limit=1000/, 'clearing the project filter must keep the chosen limit');
});

test('toolbar: clearing the search query preserves a non-default limit', () => {
  const html = sessionIndexPage(baseData({ q: 'checkout', limit: 1000 }));
  const clearLink = html.match(/<a class="clear" href="([^"]+)">Clear<\/a>/);
  assert.ok(clearLink, 'search clear link not found in toolbar');
  assert.match(clearLink[1], /limit=1000/, 'clearing the search query must keep the chosen limit');
});

test('toolbar: the search form carries the current limit as a hidden field', () => {
  const html = sessionIndexPage(baseData({ limit: 1000 }));
  assert.match(
    html,
    /<form class="search"[^>]*>[\s\S]*?<input type="hidden" name="limit" value="1000">/,
    'submitting search must not drop a non-default limit',
  );
});

test('XSS regression: a project name containing markup is always escaped', () => {
  const evilProject = '-Users-demo-<script>evil()</script>';
  const html = sessionIndexPage(
    baseData({
      projectsTable: [{ project: evilProject, sessions: 1, tokens: 10, rank: 0, sparkline: [1] }],
      dailyCharts: {
        days: ['2026-08-20'],
        sessionsByProjectPerDay: [{ day: '2026-08-20', byProject: { [evilProject]: 1 }, total: 1 }],
        tokensByTypePerDay: [{ day: '2026-08-20', output: 1, input: 1, cache: 1, total: 3 }],
      },
      sessions: [
        {
          sessionId: 'bbbbbbbb-2222-4222-8222-222222222222',
          project: evilProject,
          mtimeMs: Date.now(),
          totalTokens: 10,
          label: null,
          displaySignature: '<img src=x onerror=alert(1)>',
        },
      ],
    }),
  );
  assert.doesNotMatch(html, /<script>evil/);
  assert.doesNotMatch(html, /<img src=x onerror/);
  assert.match(html, /&lt;script&gt;/);
});
