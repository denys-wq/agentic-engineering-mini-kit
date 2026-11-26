// Per-session facts: the smallest unit T6 later filters and aggregates. Reads exactly the
// ADR-0001 allowlisted fields off each record — type, timestamp, message.id/model/usage — and
// never anything else (AC-03). Dedupes by message.id, last record in the file wins (AC-01).
import { parseSessionFile } from './parse.js';

const num = (value) => (typeof value === 'number' ? value : 0);
const sessionIdFromFilename = (filename) => filename.replace(/\.jsonl$/, '');

function usageTotal(usage) {
  return (
    num(usage?.input_tokens) +
    num(usage?.output_tokens) +
    num(usage?.cache_read_input_tokens) +
    num(usage?.cache_creation_input_tokens)
  );
}

export function factsFromRecords(records) {
  const aiTitleRecord = records.find((r) => r.type === 'ai-title');
  const aiTitle = aiTitleRecord ? aiTitleRecord.aiTitle : null;

  const firstTimestampRecord = records.find((r) => (r.type === 'user' || r.type === 'assistant') && r.timestamp);
  const firstTimestamp = firstTimestampRecord ? firstTimestampRecord.timestamp : undefined;

  const byTurn = new Map();
  for (const r of records) {
    if (r.type !== 'assistant' || !r.message?.id) continue;
    byTurn.set(r.message.id, { model: r.message.model, usage: r.message.usage });
  }

  const tokensByModel = {};
  let totalTokens = 0;
  for (const { model, usage } of byTurn.values()) {
    const amount = usageTotal(usage);
    const key = model ?? 'unknown';
    tokensByModel[key] = (tokensByModel[key] ?? 0) + amount;
    totalTokens += amount;
  }

  return { firstTimestamp, aiTitle, turns: byTurn.size, tokensByModel, totalTokens };
}

export function sessionFacts({ project, path, filename, mtimeMs }) {
  const parsed = parseSessionFile(path);
  if (parsed.corrupted) return { skipped: { name: filename, reason: parsed.reason } };

  const facts = factsFromRecords(parsed.records);
  return {
    project,
    sessionId: sessionIdFromFilename(filename),
    mtimeMs,
    skipped: null,
    ...facts,
  };
}
