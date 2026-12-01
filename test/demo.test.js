// scripts/demo.mjs is the one sanctioned local run path (AGENTS.md §Межі). It must never read the
// developer's real ~/.agent-ops/sessions.json, and it must keep the August-2026 fixture sessions
// inside the dashboard's 30-day window regardless of the real wall-clock date.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixtureAgentOpsHome } from './helpers.js';
import { demoEnvironment } from '../scripts/demo.mjs';

test('demoEnvironment() points AGENT_OPS_HOME at the fixtures label store, never the inherited value', () => {
  const inherited = { AGENT_OPS_HOME: '/bogus/real-home/.agent-ops', OTHER: 'kept' };
  const env = demoEnvironment(inherited);
  assert.equal(env.AGENT_OPS_HOME, fixtureAgentOpsHome);
  assert.notEqual(env.AGENT_OPS_HOME, '/bogus/real-home/.agent-ops');
  assert.equal(env.OTHER, 'kept', 'unrelated inherited keys must still pass through');
});

test('demoEnvironment() sets DEMO_NOW to an ISO timestamp inside the fixtures\' August 2026 window', () => {
  const env = demoEnvironment({});
  assert.ok(env.DEMO_NOW, 'DEMO_NOW must be set so the demo clock does not drift with real wall-clock time');
  const parsed = new Date(env.DEMO_NOW);
  assert.ok(!Number.isNaN(parsed.getTime()), `DEMO_NOW "${env.DEMO_NOW}" must be a valid date`);
  assert.ok(
    parsed.getTime() >= new Date('2026-08-01T00:00:00.000Z').getTime() &&
      parsed.getTime() <= new Date('2026-09-01T00:00:00.000Z').getTime(),
    'DEMO_NOW must land inside the fixture sessions\' August 2026 date range',
  );
});
