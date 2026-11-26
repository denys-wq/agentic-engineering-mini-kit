import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import * as fs from 'node:fs';
import * as os from 'node:os';
import './helpers.js';
import { parseSessionFile } from '../lib/claude/parse.js';
import { fixtureHome } from './helpers.js';

const dir = join(fixtureHome, 'projects', '-Users-demo-sources-checkout-api');

test('an empty (0-byte) session file is corrupted: empty (AC-02)', () => {
  const r = parseSessionFile(join(dir, '11111111-aaaa-4bbb-8ccc-000000000001.jsonl'));
  assert.equal(r.corrupted, true);
  assert.equal(r.reason, 'empty');
  assert.deepEqual(r.records, []);
});

test('an unparseable line in the middle of the file discards the whole session (AC-02)', () => {
  const r = parseSessionFile(join(dir, '22222222-aaaa-4bbb-8ccc-000000000002.jsonl'));
  assert.equal(r.corrupted, true);
  assert.equal(r.reason, 'invalid json mid-file');
  assert.deepEqual(r.records, []);
});

test('only the last line being unterminated is not an error: earlier complete lines parse (AC-08)', () => {
  const r = parseSessionFile(join(dir, '33333333-aaaa-4bbb-8ccc-000000000003.jsonl'));
  assert.equal(r.corrupted, false);
  assert.equal(r.records.length, 2);
  assert.equal(r.records[1].message.id, 'msg_fixture_tail');
});

test('a file with exactly one unterminated line yields zero records, not corrupted (AC-08)', () => {
  const r = parseSessionFile(join(dir, '44444444-aaaa-4bbb-8ccc-000000000004.jsonl'));
  assert.equal(r.corrupted, false);
  assert.deepEqual(r.records, []);
});

test('a trailing newline is just an empty final line, not an unterminated tail', () => {
  const r = parseSessionFile(join(dir, 'aaaaaaaa-1111-4111-8111-111111111111.jsonl'));
  assert.equal(r.corrupted, false);
  assert.ok(r.records.length > 0);
});

test('an unreadable file never throws and is reported as corrupted: unreadable', () => {
  const r = parseSessionFile(join(dir, 'does-not-exist.jsonl'));
  assert.equal(r.corrupted, true);
  assert.equal(r.reason, 'unreadable');
});

test('a mid-file line that is valid JSON but not a plain object (null) is treated as corrupted, same as unparseable (AC-02)', (t) => {
  const tmpRoot = fs.mkdtempSync(join(os.tmpdir(), 'session-index-t13-parse-'));
  t.after(() => fs.rmSync(tmpRoot, { recursive: true, force: true }));
  const path = join(tmpRoot, 'non-object-mid-file.jsonl');
  fs.writeFileSync(
    path,
    [
      JSON.stringify({ type: 'user', timestamp: '2026-08-20T00:00:00.000Z', message: { role: 'user', content: 'hi' } }),
      'null',
      '',
    ].join('\n'),
  );

  const r = parseSessionFile(path);
  assert.equal(r.corrupted, true);
  assert.equal(r.reason, 'invalid json mid-file');
  assert.deepEqual(r.records, []);
});
