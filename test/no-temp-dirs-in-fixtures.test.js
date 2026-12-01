import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Guard against test files creating mkdtempSync() directories inside the
// committed fixtures/ tree (fixtureHome / fixtureAgentOpsHome). An
// interrupted run leaves stray directories in a committed tree, and
// node --test can run files concurrently against that shared read-only
// ground truth (see test/metrics-aggregate.test.js's own comment on the
// same hazard). Temp dirs belong under os.tmpdir() instead.
//
// resolveDir must use fileURLToPath, not raw URL#pathname: pathname stays
// percent-encoded, so a repo path with a space or non-ASCII character
// (e.g. a Cyrillic Windows username) breaks fs.readdirSync below.
function resolveDir(url) {
  return dirname(fileURLToPath(url));
}
const testDir = resolveDir(import.meta.url);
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

test('resolveDir() must survive a directory name with a space and a non-ASCII character', () => {
  const dir = fs.mkdtempSync(join(tmpdir(), 'no-temp-dirs-check é -'));
  try {
    fs.writeFileSync(join(dir, 'probe.test.js'), '// probe\n');
    const url = pathToFileURL(join(dir, 'self.test.js'));
    assert.deepEqual(fs.readdirSync(resolveDir(url)), ['probe.test.js']);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
