import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { cp, mkdtemp, readFile, realpath, rm, symlink, truncate } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';
import { assertAttemptWork, ROOT } from '../triage-watch-check.mjs';

const original = '/capture/watch/trace';
const relocated = '/review/copy/trace';

test('known-case attempt fixtures: v2 requires the original path, v3 only the literal token', () => {
  const legacy = { workDir: original };
  const portable = { workRef: 'trace' };
  assertAttemptWork(2, legacy, original);
  assert.throws(() => assertAttemptWork(2, legacy, relocated));
  assertAttemptWork(3, portable, original);
  assertAttemptWork(3, portable, relocated);
  for (const row of [{}, portable, { ...legacy, ...portable }, { ...legacy, workRef: null },
    { workDir: 'trace' }, { workDir: original + '/' }, { workDir: null }]) {
    assert.throws(() => assertAttemptWork(2, row, original));
  }
  for (const row of [{}, legacy, { ...portable, ...legacy }, { ...portable, workDir: null },
    ...[null, false, 1, {}, ['trace'], '', 'other', 'Trace', 'trace ', './trace', '../trace', original]
      .map(workRef => ({ workRef }))]) {
    assert.throws(() => assertAttemptWork(3, row, original));
  }
  for (const schema of [undefined, '2', '3', 1, 4]) {
    assert.throws(() => assertAttemptWork(schema, portable, original));
  }
});

async function temp(t) {
  const dir = await realpath(await mkdtemp(join(tmpdir(), 'portable-watch-')));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

const run = promisify(execFile);
const cli = (script, dir) => run(process.execPath, [join(ROOT, script), dir], { timeout: 110_000 });

test('closed FAST_OFFLINE copy verifies independently without model proof; damaged copies fail',
  { timeout: 180_000 }, async t => {
    const source = join(await temp(t), 'watch');
    const destination = await temp(t);
    const completed = JSON.parse((await cli('triage-watch.mjs', source)).stdout);
    assert.equal(completed.trace.finalized, 97);
    assert.equal(JSON.parse(await readFile(join(source, 'watch.json'), 'utf8')).schema, 3);
    const copy = join(destination, 'review');
    await cp(source, copy, { recursive: true });
    const check = dir => cli('triage-watch-check.mjs', dir);
    const report = JSON.parse((await check(copy)).stdout);
    assert.equal(report.trace.runId, completed.trace.runId);
    assert.equal(report.mode, 'FAST_OFFLINE');
    assert.equal(report.sampledModelWorkEvidenced, false);
    assert.equal(report.wallLocalQualified, false);
    assert.equal(report.traceClockComplete, false);
    const journal = dir => join(dir, 'triage.jsonl');
    for (const name of ['missing', 'truncated', 'symlink']) {
      const damaged = join(destination, name);
      await cp(copy, damaged, { recursive: true });
      if (name === 'truncated') await truncate(journal(damaged), 10);
      else {
        await rm(journal(damaged));
        if (name === 'symlink') await symlink(journal(copy), journal(damaged));
      }
      await assert.rejects(check(damaged), { code: 1, stderr: /Watch evidence rejected:/ });
    }
  });
