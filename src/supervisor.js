import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { load } from './journal.js';
import { inspect, verifyLabels } from './verify.js';

export async function disposable(fn) {
  const dir = await mkdtemp(fileURLToPath(new URL('../.retryledger-', import.meta.url)));
  try { return await fn(dir); } finally { await rm(dir, { recursive: true, force: true }); }
}

// Wait for exit, not just the last IPC message, before opening a successor.
function launch(dir, request) {
  return new Promise((resolve, reject) => {
    const child = fork(new URL('./worker.js', import.meta.url), [], {
      cwd: dir, env: { HOME: dir, TMPDIR: dir }, execArgv: [], stdio: ['ignore', 'ignore', 'inherit', 'ipc']
    });
    let result, error, stopReason, timer;
    const kill = reason => { stopReason = reason; child.kill('SIGKILL'); };
    const arm = (ms, reason) => { clearTimeout(timer); timer = setTimeout(() => kill(reason), ms); };
    arm(30_000, 'worker deadline');
    child.on('error', err => { error = err; });
    child.on('message', msg => {
      if (msg.kind === 'commit-barrier' && request.mode === 'crash') kill('commit-before-ack');
      if (msg.kind === 'attempting' && request.mode === 'timeout') arm(200, 'ack-timeout/unknown');
      if (msg.kind === 'error') error = new Error(msg.error);
      if (msg.kind === 'done') result = msg;
    });
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      if (error) return reject(error);
      if (stopReason === 'worker deadline') return reject(new Error(stopReason));
      if (signal === 'SIGKILL' && stopReason || code === 0 && result)
        return resolve({ pid: child.pid, code, signal, stopReason, result });
      reject(new Error(`unexpected worker exit: code=${code} signal=${signal}`));
    });
    child.send(request);
  });
}

export async function demonstrate(dir, mode = 'crash', onCheckpoint = () => {}) {
  assert.ok(['crash', 'timeout'].includes(mode));
  const expected = Array.from({ length: 2 }, () => ({ source: 'offline', intentId: randomUUID(),
    orderId: randomUUID(), items: [{ sku: 'box', units: 1 }] }));
  const deliveries = expected.map(e => ({ ...e, eventId: randomUUID() }));
  const first = await launch(dir, { mode, input: { deliveries, expected, session: randomUUID() } });
  assert.equal(first.signal, 'SIGKILL');
  const { state, digest } = await load(dir);
  const cp = state.boundary.checkpoint;
  assert.deepEqual(cp.nextNodeIds, ['Remediator']);
  assert.ok(cp.completedNodeIds.includes('Investigator'));
  assert.ok(!state.finished.some(e => e.node === 'Remediator'));
  const file = join(dir, 'business.db');
  const before = inspect(file).labels.length;
  if (mode === 'crash') verifyLabels(file, expected.slice(0, 1));
  onCheckpoint({ pid: first.pid, signal: first.signal, stop: first.stopReason,
    checkpoint: cp.id, next: cp.nextNodeIds[0], labels: before });
  const second = await launch(dir, { mode: 'resume', checkpointDigest: digest });
  assert.notEqual(second.pid, first.pid);
  assert.deepEqual(second.result.resumed, { digest, checkpointId: cp.id, runId: state.runId });
  assert.equal(second.result.runId, state.runId);
  const final = (await load(dir)).state;
  for (const { node } of state.finished) assert.ok(!final.finished.some(e => e.pid === second.pid && e.node === node));
  const outcomes = verifyLabels(file, expected);
  return { runId: state.runId, checkpoint: cp.id, checkpointFileHash: digest,
    firstPid: first.pid, resumedPid: second.pid, firstExecution: state.boundary.workflowRunId,
    resumedExecution: second.result.executionId, stop: first.stopReason, signal: first.signal,
    effectsBeforeResume: before, attempts: final.attempts, completedActions: final.finished, outcomes };
}
