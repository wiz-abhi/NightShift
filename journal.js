import { open, readFile, rename } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

export const digest = bytes => createHash('sha256').update(bytes).digest('hex');
export async function load(dir) {
  const bytes = await readFile(join(dir, 'journal.json'));
  return { state: JSON.parse(bytes), digest: digest(bytes) };
}

// One writer per run: the parent waits for worker exit before granting a successor access.
export async function save(dir, state) {
  const temp = join(dir, 'journal.json.tmp');
  const file = await open(temp, 'w', 0o600);
  try { await file.writeFile(JSON.stringify(state)); await file.sync(); }
  finally { await file.close(); }
  await rename(temp, join(dir, 'journal.json'));
  const directory = await open(dir, 'r');
  try { await directory.sync(); } finally { await directory.close(); }
}
