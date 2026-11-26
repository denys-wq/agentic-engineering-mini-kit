// Tolerant JSONL parser: an agent actively writing a session leaves only its last line
// unterminated, and that is not an error (AC-08). A corrupted line anywhere else in the file
// discards the whole session (AC-02). Never surfaces the exception message or a line fragment
// (spec §6.1 abuse cases) — only a short, closed-list reason.
import { readFileSync } from 'node:fs';

const isRecord = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);

export function parseSessionFile(path) {
  let text;
  try { text = readFileSync(path, 'utf8'); } catch { return { records: [], corrupted: true, reason: 'unreadable' }; }

  if (text === '') return { records: [], corrupted: true, reason: 'empty' };

  const lines = text.split('\n');
  const lastIndex = lines.length - 1;
  const records = [];

  for (let i = 0; i < lastIndex; i += 1) {
    const line = lines[i];
    if (!line.trim()) continue;
    try {
      const parsed = JSON.parse(line);
      if (!isRecord(parsed)) return { records: [], corrupted: true, reason: 'invalid json mid-file' };
      records.push(parsed);
    } catch {
      return { records: [], corrupted: true, reason: 'invalid json mid-file' };
    }
  }

  const last = lines[lastIndex];
  if (last.trim()) {
    try {
      const parsed = JSON.parse(last);
      if (isRecord(parsed)) records.push(parsed);
      // else: valid JSON but not an object — treated like an unterminated tail, not pushed.
    } catch {
      // Unterminated tail: the agent is still writing this line. Not an error (AC-08).
    }
  }

  return { records, corrupted: false, reason: null };
}
