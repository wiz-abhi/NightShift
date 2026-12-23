import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import test from 'node:test';
import { HeartbeatWriteError, LAST_MINUTE, startHeartbeat, WALL_MINUTE_MS, waitUntil } from '../long-contract.js';

const intervalMs = 30_000;

test('first heartbeat write failure cancels an outstanding trace deadline and stops the timer', async t => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const cause = new Error('simulated fsync failure at /private/run/triage.jsonl');
  let writes = 0;
  const heartbeat = startHeartbeat(() => { writes++; throw cause; }, intervalMs);
  t.after(heartbeat.stop);

  const deadline = LAST_MINUTE * WALL_MINUTE_MS;
  const watchdog = AbortSignal.timeout(1_000); // Bounds the regression without waiting for the trace deadline.
  let requestedMs;
  const pause = (ms, value, { signal } = {}) => {
    requestedMs = ms;
    return sleep(ms, value, { signal: signal ? AbortSignal.any([signal, watchdog]) : watchdog });
  };
  const waiting = waitUntil(deadline, () => 0, pause, heartbeat.signal);
  t.mock.timers.tick(intervalMs);
  await assert.rejects(waiting, error => {
    assert.ok(error instanceof HeartbeatWriteError);
    assert.equal(error.message, 'HEARTBEAT_WRITE_FAILED');
    assert.equal(error.cause, cause);
    return true;
  });
  assert.equal(requestedMs, deadline);
  t.mock.timers.tick(3 * intervalMs);
  assert.equal(writes, 1);
  await assert.rejects(waitUntil(0, () => 1, undefined, heartbeat.signal), error => error === heartbeat.signal.reason);
});

test('successful heartbeats leave absolute deadlines running until normal cleanup', async t => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  let writes = 0, now = 0;
  const heartbeat = startHeartbeat(() => { writes++; }, intervalMs);
  t.after(heartbeat.stop);

  const deadline = 2 * intervalMs;
  await waitUntil(deadline, () => now, async ms => {
    t.mock.timers.tick(ms / 2);
    t.mock.timers.tick(ms / 2);
    now += ms;
  }, heartbeat.signal);
  assert.equal(now, deadline);
  assert.equal(writes, 2);
  assert.equal(heartbeat.signal.aborted, false);
  heartbeat.stop();
  t.mock.timers.tick(intervalMs);
  assert.equal(writes, 2);
});
