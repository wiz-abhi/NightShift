import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import test from 'node:test';

const exec = promisify(execFile);
const benchmark = fileURLToPath(new URL('../benchmarks/sqlite-recovery.mjs', import.meta.url));

test('SQLite benchmark verifies a process race and both crash boundaries', { timeout: 60_000 }, async () => {
  const { stdout } = await exec(process.execPath, [benchmark, '--iterations', '2', '--workers', '3']);
  const report = JSON.parse(stdout);
  assert.equal(report.iterations, 2);
  assert.equal(report.workers, 3);
  const { concurrentDuplicates, crashBeforeCommit, crashAfterCommitBeforeAck } = report.scenarios;
  for (const { samples, timing } of [concurrentDuplicates, crashBeforeCommit, crashAfterCommitBeforeAck]) {
    assert.equal(samples.length, 2);
    for (const [field, range] of Object.entries(timing)) {
      const durations = samples.map(sample => sample[field]);
      assert.ok(durations.every(value => Number.isFinite(value) && value >= 0));
      assert.equal(range.min, Math.min(...durations));
      assert.equal(range.max, Math.max(...durations));
      assert.equal(range.p50, range.min);
      assert.equal(range.p95, range.max);
    }
  }

  for (const { workers, durableState } of concurrentDuplicates.samples) {
    assert.equal(new Set(workers.map(worker => worker.pid)).size, 3);
    assert.deepEqual(workers.map(worker => worker.disposition).sort(), ['CREATED', 'REPLAY', 'REPLAY']);
    assert.deepEqual(durableState, { labels: 1, envelopes: 2, holds: 0 });
  }
  for (const [scenario, recovered, retryDisposition] of [
    [crashBeforeCommit, 0, 'CREATED'], [crashAfterCommitBeforeAck, 1, 'REPLAY']
  ]) {
    for (const sample of scenario.samples) {
      assert.notEqual(sample.faultedPid, sample.resumedPid);
      assert.deepEqual(sample.beforeRetry, { labels: recovered, envelopes: recovered, holds: 0 });
      assert.deepEqual(sample.dispositions, [retryDisposition, 'CREATED']);
      assert.deepEqual(sample.durableState, { labels: 2, envelopes: 2, holds: 0 });
      const selfKillOnWindows = scenario === crashBeforeCommit && process.platform === 'win32';
      assert.deepEqual(sample.exit, selfKillOnWindows
        ? { code: 1, signal: null }
        : { code: null, signal: 'SIGKILL' });
    }
  }
});

test('SQLite benchmark rejects invalid worker counts before starting a run', async () => {
  await assert.rejects(exec(process.execPath, [benchmark, '--workers', '1']), error => {
    assert.equal(error.code, 1);
    assert.equal(error.stdout, '');
    assert.match(error.stderr, /--workers must be an integer between 2 and 32/);
    return true;
  });
});
