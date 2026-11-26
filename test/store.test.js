import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import * as fs from 'node:fs';
import './helpers.js';
import { readLabels, labelFor, agentOpsHome } from '../lib/store.js';
import { fixtureAgentOpsHome } from './helpers.js';

test('agentOpsHome() reads AGENT_OPS_HOME (set by test/helpers.js)', () => {
  assert.equal(agentOpsHome(), fixtureAgentOpsHome);
});

test('readLabels() returns the fixture store contents', () => {
  const labels = readLabels();
  assert.equal(labels['aaaaaaaa-1111-4111-8111-111111111111'].label, 'Fixture label');
});

test('labelFor() returns the label for a known session (AC-13)', () => {
  const labels = readLabels();
  assert.equal(labelFor('aaaaaaaa-1111-4111-8111-111111111111', labels), 'Fixture label');
});

test('labelFor() returns null when the id has no store record (AC-13)', () => {
  const labels = readLabels();
  assert.equal(labelFor('bbbbbbbb-2222-4222-8222-222222222222', labels), null);
});

test('a missing store file is an empty store, not an error (AC-13)', (t) => {
  const prev = process.env.AGENT_OPS_HOME;
  process.env.AGENT_OPS_HOME = join(fixtureAgentOpsHome, 'does-not-exist');
  t.after(() => { process.env.AGENT_OPS_HOME = prev; });
  assert.deepEqual(readLabels(), {});
});

test('a corrupted (non-JSON) store file is an empty store, not an error (AC-13)', (t) => {
  const tmp = fs.mkdtempSync(join(fixtureAgentOpsHome, 'tmp-store-'));
  t.after(() => { fs.rmSync(tmp, { recursive: true, force: true }); process.env.AGENT_OPS_HOME = prev; });
  fs.writeFileSync(join(tmp, 'sessions.json'), 'not valid json {{{');
  const prev = process.env.AGENT_OPS_HOME;
  process.env.AGENT_OPS_HOME = tmp;
  assert.deepEqual(readLabels(), {});
});

test('a store file that is valid JSON but parses to null is an empty store, not an error (AC-13)', (t) => {
  const tmp = fs.mkdtempSync(join(fixtureAgentOpsHome, 'tmp-store-'));
  t.after(() => { fs.rmSync(tmp, { recursive: true, force: true }); process.env.AGENT_OPS_HOME = prev; });
  fs.writeFileSync(join(tmp, 'sessions.json'), 'null');
  const prev = process.env.AGENT_OPS_HOME;
  process.env.AGENT_OPS_HOME = tmp;
  assert.deepEqual(readLabels(), {});
});

test('a store file that is valid JSON but parses to an array is an empty store, not an error (AC-13)', (t) => {
  const tmp = fs.mkdtempSync(join(fixtureAgentOpsHome, 'tmp-store-'));
  t.after(() => { fs.rmSync(tmp, { recursive: true, force: true }); process.env.AGENT_OPS_HOME = prev; });
  fs.writeFileSync(join(tmp, 'sessions.json'), '[1,2]');
  const prev = process.env.AGENT_OPS_HOME;
  process.env.AGENT_OPS_HOME = tmp;
  assert.deepEqual(readLabels(), {});
});

test('a store file that is valid JSON but parses to a string is an empty store, not an error (AC-13)', (t) => {
  const tmp = fs.mkdtempSync(join(fixtureAgentOpsHome, 'tmp-store-'));
  t.after(() => { fs.rmSync(tmp, { recursive: true, force: true }); process.env.AGENT_OPS_HOME = prev; });
  fs.writeFileSync(join(tmp, 'sessions.json'), '"x"');
  const prev = process.env.AGENT_OPS_HOME;
  process.env.AGENT_OPS_HOME = tmp;
  assert.deepEqual(readLabels(), {});
});
