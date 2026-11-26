// The demo (npm run demo) must stay inside the fixture sessions' 30-day window no matter the real
// wall-clock date. server.js's GET / route must honor a DEMO_NOW override when present, so the
// sanctioned demo path never shows an empty dashboard as real time drifts past August 2026.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from './helpers.js';

process.env.DEMO_NOW = '2026-08-25T12:00:00.000Z';

const srv = await startServer();
after(() => {
  delete process.env.DEMO_NOW;
  return srv.close();
});

test('GET / honors DEMO_NOW so the 30-day chart window ends on the pinned date, not the real wall-clock date', async () => {
  const html = await srv.text('/');
  // last30DayKeys(now) renders its final day as the chart's right-hand axis label. If the route
  // used the real wall clock instead of DEMO_NOW, this label would be today's real date instead.
  assert.match(
    html,
    />2026-08-25</,
    'the chart\'s last day label must be the DEMO_NOW date (2026-08-25), proving the route read DEMO_NOW instead of the real clock',
  );
});
