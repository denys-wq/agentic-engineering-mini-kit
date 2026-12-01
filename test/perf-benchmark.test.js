import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import './helpers.js';
import { listSessionFiles } from '../lib/claude/scan.js';
import { aggregate } from '../lib/claude/metrics.js';

// Informational NFR report (spec.md §6, sad.md §10 QG-1) — p95 ≤ 500ms on ~200 synthetic
// sessions. This must never hard-fail the gate: a slower CI box is not a build break. There is
// no persisted cache to warm (ADR-0006 describes one, but no task in this epic builds it yet),
// so every repetition re-scans and re-parses from disk — this reports today's repeat-request
// latency, not a cache hit rate.
test('p95 response time on ~200 synthetic sessions stays an informational report, never a hard gate', () => {
  const tmpRoot = mkdtempSync(join(tmpdir(), 'session-index-perf-'));
  try {
    const PROJECT_COUNT = 10;
    const SESSION_COUNT = 200;
    for (let i = 0; i < SESSION_COUNT; i += 1) {
      const projectDir = join(tmpRoot, `project-${i % PROJECT_COUNT}`);
      mkdirSync(projectDir, { recursive: true });
      const ts = new Date(Date.now() - i * 60_000).toISOString();
      const lines = [
        JSON.stringify({ type: 'user', timestamp: ts, message: { role: 'user', content: 'hi' } }),
        JSON.stringify({
          type: 'assistant',
          timestamp: ts,
          message: { id: `m-${i}`, model: 'claude-opus-5', usage: { input_tokens: 120, output_tokens: 240, cache_read_input_tokens: 1000, cache_creation_input_tokens: 0 } },
        }),
      ];
      writeFileSync(join(projectDir, `${randomUUID()}.jsonl`), `${lines.join('\n')}\n`);
    }

    const runOnce = () => {
      const { sessions, skipped } = listSessionFiles(tmpRoot);
      return aggregate({ files: sessions, skipped, labels: {}, now: new Date() });
    };

    runOnce(); // warm-up

    const REPEATS = 20;
    const durations = [];
    for (let i = 0; i < REPEATS; i += 1) {
      const start = performance.now();
      runOnce();
      durations.push(performance.now() - start);
    }

    durations.sort((a, b) => a - b);
    const p95 = durations[Math.floor(durations.length * 0.95)];
    console.log(`[perf] p95 over ${REPEATS} requests on ${SESSION_COUNT} sessions: ${p95.toFixed(1)}ms (target: <=500ms)`);
    if (p95 > 500) console.log(`[perf] warning: p95 exceeds the 500ms NFR target on this machine — informational only, not a gate failure`);

    assert.equal(typeof p95, 'number');
    assert.ok(Number.isFinite(p95));
  } finally {
    rmSync(tmpRoot, { recursive: true, force: true });
  }
});
