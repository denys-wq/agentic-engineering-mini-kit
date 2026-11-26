import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { join } from 'node:path';

// Guard against test files creating mkdtempSync() directories inside the
// committed fixtures/ tree (fixtureHome / fixtureAgentOpsHome). An
// interrupted run leaves stray directories in a committed tree, and
// node --test can run files concurrently against that shared read-only
// ground truth (see test/metrics-aggregate.test.js's own comment on the
// same hazard). Temp dirs belong under os.tmpdir() instead.
const testDir = new URL('.', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const selfFile = 'no-temp-dirs-in-fixtures.test.js';
const forbiddenSubstrings = ['mkdtempSync(join(fixtureHome', 'mkdtempSync(join(fixtureAgentOpsHome'];

test('no test file calls mkdtempSync() with a path built from fixtureHome or fixtureAgentOpsHome', () => {
  const offenders = [];
  const files = fs.readdirSync(testDir).filter((name) => name.endsWith('.test.js') && name !== selfFile);

  for (const name of files) {
    const filePath = join(testDir, name);
    const source = fs.readFileSync(filePath, 'utf8');
    const lines = source.split('\n');
    lines.forEach((line, index) => {
      for (const needle of forbiddenSubstrings) {
        if (line.includes(needle)) {
          offenders.push(`${name}:${index + 1}: ${line.trim()}`);
        }
      }
    });
  }

  assert.deepEqual(offenders, [], `found mkdtempSync() calls targeting the committed fixture tree:\n${offenders.join('\n')}`);
});
