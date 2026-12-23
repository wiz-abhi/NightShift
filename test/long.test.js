import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { checkLong } from '../long-check.js';
import { FAST_MINUTE_MS, LAST_MINUTE, waitUntil } from '../long-contract.js';
import { runLong } from '../long.js';

test('absolute monotonic deadlines recheck early wakeups and do not accumulate work delay', async () => {
  let now = 100;
  const waits = [];
  const clock = () => now;
  const pause = async ms => {
    waits.push(ms);
    now += waits.length === 1 ? ms - 1 : ms;
  };
  const origin = now;
  await waitUntil(origin + 10, clock, pause);
  assert.equal(now, 110);
  now += 7; // Processing consumes time but does not move the next scheduled release.
  await waitUntil(origin + 20, clock, pause);
  assert.equal(now, 120);
  now += 500; // Overdue work releases immediately, without a timer call.
  await waitUntil(origin + 30, clock, pause);
  assert.deepEqual(waits, [10, 1, 3]);
});

test('a UTC jump fails the long runner before the first batch releases', async t => {
  const root = await mkdtemp(join(tmpdir(), 'retryledger-clock-test-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const dir = join(root, 'run');
  const format = Date.prototype.toISOString;
  let offset = 0;
  t.mock.method(Date.prototype, 'toISOString', function () {
    offset += 10_000;
    return format.call(new Date(this.getTime() + offset));
  });
  await assert.rejects(runLong(dir), /UTC drift at event 2 \(release\)/);
  const log = await readFile(join(dir, 'events.jsonl'), 'utf8');
  const events = log.trimEnd().split('\n').map(JSON.parse);
  assert.deepEqual(events.map(({ seq, kind }) => [seq, kind]), [[1, 'run-start'], [2, 'run-stop']]);
  assert.equal(events[1].status, 'failed');
});

test('FAST drains all real Omega batches with synthetic retries, never qualifying as LONG', { timeout: 120_000 }, async t => {
  const root = await mkdtemp(join(tmpdir(), 'retryledger-trace-test-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const dir = join(root, 'run');
  const report = await runLong(dir, { fast: true });
  assert.equal(report.mode, 'FAST_NOT_QUALIFYING');
  assert.equal(report.qualifying, false);
  assert.ok(report.elapsedMs >= LAST_MINUTE * FAST_MINUTE_MS);
  const { finalized, held, pending, attempts, retries, ackLosses, acks, lastMinute } = report;
  assert.deepEqual({ finalized, held, pending, attempts, retries, ackLosses, acks, lastMinute },
    { finalized: 97, held: 0, pending: 0, attempts: 109, retries: 12, ackLosses: 9, acks: 100, lastMinute: 375 });

  const log = join(dir, 'events.jsonl');
  const jsonl = await readFile(log, 'utf8');
  const entries = jsonl.trimEnd().split('\n').map(JSON.parse);
  const finalRelease = entries.find(e => e.kind === 'release' && e.minute === 375);
  assert.deepEqual(finalRelease.ordinals, [97]);
  assert.ok(finalRelease.elapsedMs >= 375 * FAST_MINUTE_MS);
  assert.equal(entries.at(-2).kind, 'batch-drained');
  assert.equal(entries.at(-2).minute, 375);
  assert.equal(entries.at(-1).status, 'drained');

  await writeFile(log, jsonl.slice(0, jsonl.lastIndexOf('\n', jsonl.length - 2) + 1));
  await assert.rejects(checkLong(dir), /run-stop/);
  await writeFile(log, jsonl);
  const db = new DatabaseSync(join(dir, 'business.db'));
  try { db.prepare('DELETE FROM labels WHERE intentId = ?').run('intent-97'); }
  finally { db.close(); }
  await assert.rejects(checkLong(dir), { code: 'ERR_ASSERTION' });
});
