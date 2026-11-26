import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import './helpers.js';
import { sessionFacts, factsFromRecords } from '../lib/claude/metrics.js';
import { dedupUsageSum } from './oracle.js';
import { fixtureHome } from './helpers.js';

const dir = join(fixtureHome, 'projects', '-Users-demo-sources-checkout-api');
const USAGE_FIELDS = ['input_tokens', 'output_tokens', 'cache_read_input_tokens', 'cache_creation_input_tokens'];

function oracleTotal(path) {
  return USAGE_FIELDS.reduce((sum, field) => sum + dedupUsageSum([path], field), 0);
}

test('AC-01: dedup-by-message.id total tokens matches the oracle (last record per id wins)', () => {
  const path = join(dir, 'aaaaaaaa-1111-4111-8111-111111111111.jsonl');
  const facts = sessionFacts({ project: '-Users-demo-sources-checkout-api', path, filename: 'aaaaaaaa-1111-4111-8111-111111111111.jsonl', mtimeMs: 1 });
  assert.equal(facts.skipped, null);
  assert.equal(facts.turns, 3);
  assert.equal(facts.totalTokens, oracleTotal(path));
  assert.equal(facts.aiTitle, 'Idempotency key test fix');
});

test('AC-02: an empty session file is reported only as skipped, nothing else computed', () => {
  const path = join(dir, '11111111-aaaa-4bbb-8ccc-000000000001.jsonl');
  const facts = sessionFacts({ project: '-Users-demo-sources-checkout-api', path, filename: '11111111-aaaa-4bbb-8ccc-000000000001.jsonl', mtimeMs: 1 });
  assert.deepEqual(facts, { skipped: { name: '11111111-aaaa-4bbb-8ccc-000000000001.jsonl', reason: 'empty' } });
});

test('AC-02: a mid-file garbage line reports skipped: invalid json mid-file', () => {
  const path = join(dir, '22222222-aaaa-4bbb-8ccc-000000000002.jsonl');
  const facts = sessionFacts({ project: '-Users-demo-sources-checkout-api', path, filename: '22222222-aaaa-4bbb-8ccc-000000000002.jsonl', mtimeMs: 1 });
  assert.deepEqual(facts, { skipped: { name: '22222222-aaaa-4bbb-8ccc-000000000002.jsonl', reason: 'invalid json mid-file' } });
});

test('AC-08: an unterminated tail is ignored, facts are built from the completed lines', () => {
  const path = join(dir, '33333333-aaaa-4bbb-8ccc-000000000003.jsonl');
  const facts = sessionFacts({ project: '-Users-demo-sources-checkout-api', path, filename: '33333333-aaaa-4bbb-8ccc-000000000003.jsonl', mtimeMs: 1 });
  assert.equal(facts.skipped, null);
  assert.equal(facts.turns, 1);
  assert.equal(facts.totalTokens, oracleTotal(path));
});

test('AC-08: zero completed lines is not corrupted, facts are zeroed', () => {
  const path = join(dir, '44444444-aaaa-4bbb-8ccc-000000000004.jsonl');
  const facts = sessionFacts({ project: '-Users-demo-sources-checkout-api', path, filename: '44444444-aaaa-4bbb-8ccc-000000000004.jsonl', mtimeMs: 1 });
  assert.equal(facts.skipped, null);
  assert.equal(facts.turns, 0);
  assert.equal(facts.totalTokens, 0);
  assert.deepEqual(facts.tokensByModel, {});
  assert.equal(facts.firstTimestamp, undefined);
});

test('a record with no message.usage is treated as zero usage, not thrown (edge case)', () => {
  const path = join(fixtureHome, 'projects', '-Users-demo-sources-web-shop', 'dddddddd-4444-4444-8444-444444444444.jsonl');
  const facts = sessionFacts({ project: '-Users-demo-sources-web-shop', path, filename: 'dddddddd-4444-4444-8444-444444444444.jsonl', mtimeMs: 1 });
  assert.equal(facts.skipped, null);
  assert.equal(facts.turns, 1);
  assert.equal(facts.totalTokens, 0);
});

test('AC-03: only the ADR-0001 allowlisted fields are ever read off a record — anything else throws', () => {
  function trap(name, data) {
    return new Proxy(data, {
      get(target, prop) {
        if (typeof prop === 'symbol') return undefined;
        if (prop in target) return target[prop];
        throw new Error(`disallowed field access on ${name}: ${String(prop)}`);
      },
    });
  }
  const spyUsage = trap('usage', { input_tokens: 10, output_tokens: 20, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 });
  const spyMessage = trap('message', { id: 'm_spy', model: 'claude-spy', usage: spyUsage });
  const spyRecord = trap('record', { type: 'assistant', timestamp: '2026-08-20T00:00:00.000Z', cwd: '/spy', message: spyMessage });

  const facts = factsFromRecords([spyRecord]);
  assert.equal(facts.turns, 1);
  assert.equal(facts.tokensByModel['claude-spy'], 30);
});

test('AC-02: a non-object record (e.g. a JSONL line that parsed to null) does not throw and is treated as absent', () => {
  const facts = factsFromRecords([null]);
  assert.equal(facts.aiTitle, null);
  assert.equal(facts.turns, 0);
  assert.equal(facts.totalTokens, 0);
});

test('AC-02: a non-string aiTitle on an ai-title record does not throw and is treated as absent', () => {
  const facts = factsFromRecords([{ type: 'ai-title', aiTitle: 12345 }]);
  assert.equal(facts.aiTitle, null);
});
