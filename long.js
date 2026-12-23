import { randomUUID } from 'node:crypto';
import { closeSync, fsyncSync, openSync, writeFileSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { AgentWorkflowRunner, defineWorkflow, OmegaRuntime, toolStep } from '@future-agi/omega-core';
import { tool } from '@future-agi/omega-sdk';
import { InMemoryMemoryStore } from '@future-agi/omega-memory';
import { digest } from './src/journal.js';
import { FAST_MINUTE_MS, LAST_MINUTE, POLICY, SOURCES, WALL_MINUTE_MS, parseTrace, waitUntil } from './long-contract.js';
import { assertBatchDeadline, assertEventClock, checkLong } from './long-check.js';
import { openSink } from './src/sink.js';
import { verifyLabels } from './src/verify.js';

const sourceUrl = path => new URL(path, import.meta.url);
const receipt = ({ ordinal, lines }) => ({ source: 'uci-trace', orderId: `order-${ordinal}`,
  eventId: `delivery-${ordinal}`, intentId: `intent-${ordinal}`, items: [{ sku: 'trace-line-count', units: lines }] });
const injection = ordinal => ordinal % POLICY.ackLossEvery === 0 ? 'post-commit-ack-loss'
  : ordinal % POLICY.duplicateEvery === 0 ? 'duplicate-delivery' : 'none';

export async function runLong(dir, { fast = false, afterBatchDrained, observeOrdinals = [], afterObservation, signal } = {}) {
  signal?.throwIfAborted();
  const selected = new Set(observeOrdinals);
  const workDir = resolve(dir);
  const mode = fast ? 'FAST_NOT_QUALIFYING' : 'LONG', minuteMs = fast ? FAST_MINUTE_MS : WALL_MINUTE_MS;
  const runId = randomUUID(), sources = {};
  await mkdir(dir, { mode: 0o700 }); // Exclusive: never overwrite or silently resume an old ledger.
  let rows;
  for (const name of SOURCES) {
    signal?.throwIfAborted();
    const bytes = await readFile(sourceUrl(name));
    const snapshot = join(dir, 'inputs', name);
    await mkdir(dirname(snapshot), { recursive: true });
    await writeFile(snapshot, bytes, { flag: 'wx', mode: 0o444 });
    sources[name] = digest(bytes);
    if (name === 'data/trace.csv') rows = parseTrace(bytes.toString('utf8'));
  }
  const manifest = JSON.stringify({ schema: 1, runId, mode, minuteMs, sources, policy: POLICY, node: process.version }, null, 2);
  await writeFile(join(dir, 'manifest.json'), manifest, { flag: 'wx', mode: 0o444 });

  signal?.throwIfAborted();
  const batches = new Map();
  for (const row of rows) {
    if (!batches.has(row.minute)) batches.set(row.minute, []);
    batches.get(row.minute).push(row);
  }
  const file = join(dir, 'business.db'), sink = openSink(file);
  let fd;
  try {
    fd = openSync(join(dir, 'events.jsonl'), 'ax', 0o600);
    let seq = 0, origin, start, activeMs = 0, batchMinute, expected = [], observed, notified = false;
    const elapsed = () => performance.now() - origin;
    const record = (kind, data = {}) => {
      const event = { ...data, kind, runId, seq: seq + 1, at: new Date().toISOString(), elapsedMs: elapsed() };
      if (!fast && start && !(kind === 'run-stop' && data.status === 'failed')) {
        assertEventClock(start, event);
        if (kind === 'release' || kind === 'batch-drained') assertBatchDeadline(event, data.minute);
      }
      writeFileSync(fd, `${JSON.stringify(event)}\n`);
      fsyncSync(fd);
      seq = event.seq;
      return event;
    };
    const role = (name, inputFrom, execute) => toolStep(name, tool({ name,
      description: `Offline RetryLedger trace ${name}`, inputSchema: { type: 'object' }, execute(input) {
        signal?.throwIfAborted();
        const work = execute(input);
        record('role-work', { minute: batchMinute, role: name, work });
        return work;
      }
    }), { inputFrom });
    const bundle = defineWorkflow({ name: 'RetryLedgerTrace', steps: [
      role('Surveyor', 'input', ({ batch }) => ({ candidates: batch.map(row => ({ ordinal: row.ordinal, event: receipt(row) })) })),
      role('Investigator', 'nodes.Surveyor.content', ({ candidates }) => ({ plan: candidates.map(candidate =>
        ({ ...candidate, injection: injection(candidate.ordinal) })) })),
      role('Remediator', 'nodes.Investigator.content', ({ plan }) => {
        let attempts = 0;
        for (const { ordinal, event, injection } of plan) {
          const details = { ordinal, minute: batchMinute, eventId: event.eventId };
          record('candidate', { ...details, event, injection });
          let disposition, committed, stopped, replayed, ack;
          const limit = injection === 'none' ? 1 : POLICY.maxAttempts;
          for (let attempt = 1; attempt <= limit; attempt++) {
            const delivery = { ...details, attempt };
            if (attempt > 1) record('retry', { ...delivery, reason: injection });
            record('attempt-start', delivery);
            disposition = sink.receive({ ...event, attempt });
            attempts++;
            const effect = record('effect-result', { ...delivery, disposition });
            if (attempt === 1) committed = effect;
            else replayed = effect;
            if (disposition === 'HOLD') {
              record('outcome', { ...details, status: 'held' });
              throw new Error(`trace candidate ${ordinal} entered HOLD`);
            }
            if (attempt === 1 && injection === 'post-commit-ack-loss') {
              stopped = record('attempt-stop', { ...delivery, reason: injection, synthetic: true });
            } else ack = record('ack', delivery);
          }
          const outcome = record('outcome', { ...details, status: 'finalized', disposition });
          if (afterBatchDrained && !notified && !observed && committed?.disposition === 'CREATED' &&
              stopped && replayed?.disposition === 'REPLAY' && ack?.attempt === 2) {
            observed = { receipt: event, events: [committed, stopped, replayed, ack, outcome] };
          }
        }
        return { finalized: plan.length, attempts };
      }),
      role('Verifier', 'nodes.Remediator.content', () => verifyLabels(file, expected))
    ] });
    const runtime = new OmegaRuntime({ memory: new InMemoryMemoryStore(), autoTracing: false, journal: false });
    for (const t of bundle.tools) runtime.tools.register(t);
    const runner = new AgentWorkflowRunner({ runtime, journal: false, onEvent(e) {
      if (e.kind === 'workflow.checkpointed') record('omega-checkpoint', {
        minute: batchMinute, executionId: e.workflowRunId, checkpoint: e.checkpoint
      });
      if (e.kind === 'workflow.step.finished') record('omega-step', {
        minute: batchMinute, executionId: e.workflowRunId, role: e.nodeId
      });
    } });

    origin = performance.now();
    start = record('run-start', { mode, minuteMs, manifestHash: digest(manifest) });
    try {
      for (const [minute, batch] of batches) {
        await waitUntil(origin + minute * minuteMs, () => performance.now(), undefined, signal);
        signal?.throwIfAborted();
        batchMinute = minute;
        expected = expected.concat(batch.map(receipt));
        const release = record('release', { minute, ordinals: batch.map(row => row.ordinal) });
        const result = await runner.run(bundle.workflow, { input: { batch }, sessionId: `${runId}-${minute}`, signal });
        signal?.throwIfAborted();
        if (result.status !== 'succeeded') throw new Error(`Omega failed at minute ${minute}: ${result.status}`);
        const drain = record('batch-drained', { minute, executionId: result.id });
        activeMs += drain.elapsedMs - release.elapsedMs;
        if (observed && !notified) {
          notified = true;
          await afterBatchDrained(structuredClone({ ...observed, drain }));
        }
        signal?.throwIfAborted();
        if (afterObservation && batch.some(row => selected.has(row.ordinal))) {
          // Use only records already written and synced, after the independent Verifier step.
          const ledger = (await readFile(join(workDir, 'events.jsonl'), 'utf8')).trimEnd().split('\n').map(JSON.parse);
          for (const { ordinal } of batch.filter(row => selected.has(row.ordinal))) {
            signal?.throwIfAborted();
            const issued = ledger.find(e => e.kind === 'candidate' && e.ordinal === ordinal && e.minute === minute);
            if (!issued || issued.seq >= drain.seq) throw new Error('missing issued observation receipt');
            const { source, eventId, intentId, orderId, items } = issued.event;
            const events = ledger.filter(e => e.seq > issued.seq && e.seq < drain.seq &&
              e.ordinal === ordinal && e.minute === minute && e.eventId === eventId &&
              ['effect-result', 'attempt-stop', 'ack', 'outcome'].includes(e.kind));
            await afterObservation({ ordinal, drain: structuredClone(drain), workDir, observation: {
              observationId: `${runId}:${ordinal}`, receipt: { source, eventId, intentId, orderId }, issuedItems: structuredClone(items), events
            } });
          }
        }
      }
      await waitUntil(origin + LAST_MINUTE * minuteMs, () => performance.now(), undefined, signal);
      for (const name of SOURCES) {
        signal?.throwIfAborted();
        if (digest(await readFile(sourceUrl(name))) !== sources[name]) throw new Error(`source changed during run: ${name}`);
      }
      signal?.throwIfAborted();
      record('run-stop', { status: 'drained', activeMs });
    } catch (error) {
      // Cancellation leaves incomplete evidence and does not depend on another journal write.
      signal?.throwIfAborted();
      record('run-stop', { status: 'failed', error: String(error) });
      throw error;
    }
  } finally {
    try { if (fd !== undefined) closeSync(fd); } finally { sink.close(); }
  }
  return checkLong(dir);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [dir, ...flags] = process.argv.slice(2);
  if (!dir || dir.startsWith('-') || flags.length > 1 || (flags.length && flags[0] !== '--fast')) {
    console.error('usage: node long.js NEW_RUN_DIRECTORY [--fast]');
    process.exitCode = 2;
  } else console.log(JSON.stringify(await runLong(dir, { fast: flags.includes('--fast') }), null, 2));
}
