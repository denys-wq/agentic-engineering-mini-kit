import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as os from 'node:os';
import { join } from 'node:path';
import './helpers.js';
import { listSessionFiles } from '../lib/claude/scan.js';
import { sessionFiles } from './oracle.js';
import { fixtureHome } from './helpers.js';

const projectsDir = join(fixtureHome, 'projects');

test('lists exactly the top-level session files the oracle sees, never nested subagent transcripts (AC-04)', () => {
  const { sessions } = listSessionFiles(projectsDir);
  const oraclePaths = sessionFiles(projectsDir, { exactDepth: 2 }).sort();
  const scanPaths = sessions.map((s) => s.path).sort();
  assert.deepEqual(scanPaths, oraclePaths);
  assert.ok(!scanPaths.some((p) => p.includes('subagents')), 'nested subagent transcripts must never be counted as sessions');
});

test('each session carries project, path, filename and mtimeMs', () => {
  const { sessions } = listSessionFiles(projectsDir);
  const one = sessions.find((s) => s.filename === 'aaaaaaaa-1111-4111-8111-111111111111.jsonl');
  assert.ok(one);
  assert.equal(one.project, '-Users-demo-sources-checkout-api');
  assert.equal(typeof one.mtimeMs, 'number');
  assert.ok(one.mtimeMs > 0);
});

test('a project with zero top-level .jsonl files contributes no sessions and is not skipped as an error (AC-12)', () => {
  const { sessions, skipped } = listSessionFiles(projectsDir);
  assert.ok(!sessions.some((s) => s.project === '-Users-demo-sources-archived-cli'));
  assert.ok(!skipped.some((s) => s.name === '-Users-demo-sources-archived-cli'));
});

test('missing projects home dir returns an empty result, never throws (AC-12)', () => {
  const { sessions, skipped } = listSessionFiles(join(fixtureHome, 'does-not-exist'));
  assert.deepEqual(sessions, []);
  assert.deepEqual(skipped, []);
});

test('empty projects home dir returns an empty result (AC-12)', (t) => {
  const tmp = fs.mkdtempSync(join(os.tmpdir(), 'tmp-empty-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const { sessions, skipped } = listSessionFiles(tmp);
  assert.deepEqual(sessions, []);
  assert.deepEqual(skipped, []);
});

test('an unreadable project (e.g. a symlink) is skipped with a short reason, scan continues with readable projects (AC-12)', (t) => {
  const real = fs.lstatSync;
  const tmp = fs.mkdtempSync(join(os.tmpdir(), 'tmp-mixed-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  fs.mkdirSync(join(tmp, 'good-project'));
  fs.writeFileSync(join(tmp, 'good-project', 'session-one.jsonl'), '{"type":"user","timestamp":"2026-08-20T00:00:00.000Z"}\n');
  fs.mkdirSync(join(tmp, 'broken-symlink-project'));

  t.mock.method(fs, 'lstatSync', (p) => {
    if (String(p).endsWith('broken-symlink-project')) throw new Error('ELOOP: too many symbolic links encountered');
    return real(p);
  });

  const { sessions, skipped } = listSessionFiles(tmp);
  assert.equal(sessions.length, 1);
  assert.equal(sessions[0].project, 'good-project');
  assert.equal(skipped.length, 1);
  assert.equal(skipped[0].name, 'broken-symlink-project');
  assert.equal(skipped[0].reason, 'unreadable project');
});

test('a symlinked project dir is skipped with reason "symlink", distinct from a stat failure (AC-12, spec §6.1)', (t) => {
  const real = fs.lstatSync;
  const tmp = fs.mkdtempSync(join(os.tmpdir(), 'tmp-project-symlink-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  fs.mkdirSync(join(tmp, 'good-project'));
  fs.writeFileSync(join(tmp, 'good-project', 'session-one.jsonl'), '{"type":"user","timestamp":"2026-08-20T00:00:00.000Z"}\n');
  fs.mkdirSync(join(tmp, 'linked-project'));

  t.mock.method(fs, 'lstatSync', (p) => {
    if (String(p).endsWith('linked-project')) {
      return { isSymbolicLink: () => true, isDirectory: () => false, isFile: () => false };
    }
    return real(p);
  });

  const { sessions, skipped } = listSessionFiles(tmp);
  assert.equal(sessions.length, 1);
  assert.equal(sessions[0].project, 'good-project');
  assert.equal(skipped.length, 1);
  assert.equal(skipped[0].name, 'linked-project');
  assert.equal(skipped[0].reason, 'symlink');
});

test('a symlinked/unreadable session file is skipped and counted, never read as a session (AC-02, AC-12, spec §6.1)', (t) => {
  const real = fs.lstatSync;
  const tmp = fs.mkdtempSync(join(os.tmpdir(), 'tmp-session-symlink-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  fs.mkdirSync(join(tmp, 'mixed-project'));
  fs.writeFileSync(join(tmp, 'mixed-project', 'real-session.jsonl'), '{"type":"user","timestamp":"2026-08-20T00:00:00.000Z"}\n');
  fs.writeFileSync(join(tmp, 'mixed-project', 'broken-link.jsonl'), '');

  t.mock.method(fs, 'lstatSync', (p) => {
    if (String(p).endsWith('broken-link.jsonl')) throw new Error('ELOOP: too many symbolic links encountered');
    return real(p);
  });

  const { sessions, skipped } = listSessionFiles(tmp);
  assert.equal(sessions.length, 1);
  assert.equal(sessions[0].filename, 'real-session.jsonl');
  assert.equal(skipped.length, 1);
  assert.equal(skipped[0].name, 'broken-link.jsonl');
  assert.ok(skipped[0].reason && skipped[0].reason.length > 0);
});
