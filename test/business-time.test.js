import assert from 'node:assert/strict';
import test from 'node:test';
import { assertBatchDeadline, assertEventClock } from '../long-check.js';
import { WALL_MINUTE_MS } from '../long-contract.js';

// Trace ordinals 29 and 30 share minute 145; neither is an observation sample.
const minute = 145;
const due = minute * WALL_MINUTE_MS;
const startUtc = Date.UTC(2025, 0, 1);
const start = { kind: 'run-start', seq: 1, at: new Date(startUtc).toISOString(), elapsedMs: 250 };
const eventAt = (kind, seq, elapsedMs, driftMs = 0) => ({
  kind, seq, elapsedMs, at: new Date(startUtc + elapsedMs - start.elapsedMs + driftMs).toISOString()
});

test('LONG rejects an unsampled interior cohort late release', () => {
  const release = eventAt('release', 20, due + 120_001);
  assertEventClock(start, release);
  assert.throws(() => assertBatchDeadline(release, minute), /late release at minute 145/);
});

test('LONG rejects an unsampled interior cohort late drain against the original due minute', () => {
  const release = eventAt('release', 20, due + 100_000);
  const drain = eventAt('batch-drained', 21, due + 120_001);
  assertBatchDeadline(release, minute);
  assertEventClock(start, drain);
  assert.throws(() => assertBatchDeadline(drain, minute), /late batch-drained at minute 145/);
});

test('LONG rejects interior UTC drift against the first row even when adjacent changes are small', () => {
  assertEventClock(start, eventAt('release', 20, due, 5_000));
  assert.throws(() => assertEventClock(start, eventAt('role-work', 21, due + 1, 5_001)),
    /UTC drift at event 21 \(role-work\)/);
  assertEventClock(start, eventAt('batch-drained', 22, due + 10_000));
});

test('LONG accepts inclusive UTC drift and due-minute boundaries, but never early releases or drains', () => {
  for (const kind of ['release', 'batch-drained']) {
    const onTime = eventAt(kind, 20, due, -5_000);
    const atLimit = eventAt(kind, 20, due + 120_000, 5_000);
    assertEventClock(start, onTime);
    assertBatchDeadline(onTime, minute);
    assertEventClock(start, atLimit);
    assertBatchDeadline(atLimit, minute);
    assert.throws(() => assertBatchDeadline(eventAt(kind, 20, due - 1), minute), /early/);
    assert.throws(() => assertEventClock(start, eventAt(kind, 20, due, -5_001)), /UTC drift/);
  }
});
