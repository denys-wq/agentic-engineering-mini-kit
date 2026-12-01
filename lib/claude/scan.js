// Lists the top-level projects and session files under CLAUDE_HOME/projects, without ever
// reading file contents. A session is exactly one `.jsonl` file one level under a project
// directory (AC-04) — nested subagent transcripts and tool-result folders are never sessions.
import fs from 'node:fs';
import { join } from 'node:path';

export function listSessionFiles(projectsDir) {
  let entries;
  try { entries = fs.readdirSync(projectsDir); } catch { return { sessions: [], skipped: [] }; }

  const sessions = [];
  const skipped = [];

  for (const project of entries) {
    const projectDir = join(projectsDir, project);
    let st;
    try { st = fs.lstatSync(projectDir); } catch { skipped.push({ name: project, reason: 'unreadable project' }); continue; }
    if (st.isSymbolicLink()) { skipped.push({ name: project, reason: 'symlink' }); continue; }
    if (!st.isDirectory()) { skipped.push({ name: project, reason: 'unreadable project' }); continue; }

    let files;
    try { files = fs.readdirSync(projectDir); } catch { skipped.push({ name: project, reason: 'unreadable project' }); continue; }

    for (const name of files) {
      if (!name.endsWith('.jsonl')) continue;
      const path = join(projectDir, name);
      let fileStat;
      try { fileStat = fs.lstatSync(path); } catch { skipped.push({ name, reason: 'unreadable' }); continue; }
      if (fileStat.isSymbolicLink()) { skipped.push({ name, reason: 'symlink' }); continue; }
      if (!fileStat.isFile()) { skipped.push({ name, reason: 'unreadable' }); continue; }
      sessions.push({ project, path, filename: name, mtimeMs: fileStat.mtimeMs });
    }
  }

  return { sessions, skipped };
}
