// The dashboard's own data (ADR-0002): a single JSON file outside CLAUDE_HOME, keyed by session
// id. This module only reads it — writing is step 4 "workspace". Missing, empty or unreadable
// means an empty store, never an error (AC-13).
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const isRecord = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);

export function agentOpsHome() {
  return process.env.AGENT_OPS_HOME || join(homedir(), '.agent-ops');
}

export function readLabels() {
  try {
    const parsed = JSON.parse(readFileSync(join(agentOpsHome(), 'sessions.json'), 'utf8'));
    return isRecord(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function labelFor(id, labels) {
  return labels[id]?.label ?? null;
}
