import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { digest } from './journal.js';
import { FAST_MINUTE_MS, LAST_MINUTE, POLICY, SOURCES, WALL_MINUTE_MS, parseTrace } from './long-contract.js';
import { inspect, verifyLabels } from './verify.js';

// Read-only. No Omega, runner, sink handler, or reported receipt status is used as an effect oracle.
export async function checkLong(dir) {
  const manifestBytes = await readFile(join(dir, 'manifest.json'));
  const manifest = JSON.parse(manifestBytes.toString('utf8'));
  const { runId, mode, minuteMs, sources } = manifest;
  assert.equal(manifest.schema, 1);
  assert.match(runId, /^[a-f0-9-]{36}$/);
  const qualifying = mode === 'LONG';
  assert.ok(qualifying || mode === 'FAST_NOT_QUALIFYING');
  assert.equal(minuteMs, qualifying ? WALL_MINUTE_MS : FAST_MINUTE_MS);
  assert.deepEqual(manifest.policy, POLICY);
  assert.deepEqual(Object.keys(sources).sort(), [...SOURCES].sort());
  let trace;
  for (const path of SOURCES) {
    const bytes = await readFile(join(dir, 'inputs', path));
    assert.equal(digest(bytes), sources[path], `snapshot hash mismatch: ${path}`);
    if (path === 'data/trace.csv') trace = parseTrace(bytes.toString('utf8'));
  }
  const jsonl = await readFile(join(dir, 'events.jsonl'), 'utf8');
  assert.ok(jsonl.endsWith('\n'), 'incomplete JSONL row');
  const events = jsonl.slice(0, -1).split('\n').map(line => JSON.parse(line));
  let last = 0;
  for (const [i, event] of events.entries()) {
    assert.equal(event.seq, i + 1);
    assert.equal(event.runId, runId);
    assert.equal(new Date(event.at).toISOString(), event.at);
    assert.ok(Number.isFinite(event.elapsedMs) && event.elapsedMs >= last, 'non-monotonic evidence');
    last = event.elapsedMs;
  }
  const start = events.shift(), stop = events.pop();
  assert.equal(start?.kind, 'run-start');
  assert.deepEqual([start.mode, start.minuteMs, start.manifestHash], [mode, minuteMs, digest(manifestBytes)]);
  assert.equal(stop?.kind, 'run-stop');
  assert.equal(stop.status, 'drained');
  assert.ok(stop.elapsedMs >= LAST_MINUTE * minuteMs, 'run stopped before minute 375');
  assert.ok(Number.isFinite(stop.activeMs) && stop.activeMs > 0 && stop.activeMs <= stop.elapsedMs);

  const expected = trace.map(({ ordinal, lines }) => ({ source: 'uci-trace', intentId: `intent-${ordinal}`,
    orderId: `order-${ordinal}`, items: [{ sku: 'trace-line-count', units: lines }] }));
  const minutes = [...new Set(trace.map(row => row.minute))];
  const roles = ['Surveyor', 'Investigator', 'Remediator', 'Verifier'];
  const executions = new Set();
  let cursor = 0, retries = 0, ackLosses = 0, acks = 0, attempts = 0, activeMs = 0;
  for (const minute of minutes) {
    const batch = trace.filter(row => row.minute === minute);
    const release = events[cursor++];
    assert.equal(release?.kind, 'release');
    assert.equal(release.minute, minute);
    assert.deepEqual(release.ordinals, batch.map(row => row.ordinal));
    assert.ok(release.elapsedMs >= minute * minuteMs, `early release at minute ${minute}`);
    const work = [], steps = [], checkpoints = [], deliveries = [];
    let drain;
    while (cursor < events.length) {
      const event = events[cursor++];
      assert.equal(event.minute, minute);
      if (event.kind === 'batch-drained') { drain = event; break; }
      if (event.kind === 'role-work') work.push(event);
      else if (event.kind === 'omega-step') steps.push(event);
      else if (event.kind === 'omega-checkpoint') checkpoints.push(event);
      else deliveries.push(event);
    }
    assert.ok(drain?.executionId, `missing completed Omega batch at minute ${minute}`);
    activeMs += drain.elapsedMs - release.elapsedMs;
    assert.ok(!executions.has(drain.executionId));
    executions.add(drain.executionId);
    assert.deepEqual(steps.map(e => e.role), ['input', ...roles, 'final']);
    assert.deepEqual(work.map(e => e.role), roles);
    assert.ok(steps.every(event => event.executionId === drain.executionId));
    const roleSteps = steps.slice(1, -1);
    assert.ok(steps[0].seq < work[0].seq);
    assert.ok(roleSteps.every((event, i) =>
      work[i].seq < event.seq && event.seq < (work[i + 1] ?? steps.at(-1)).seq));
    assert.ok(checkpoints.length && checkpoints.every(e => e.executionId === drain.executionId && e.checkpoint?.id));
    assert.ok(checkpoints.some(e => e.seq > roleSteps[1].seq && e.seq < work[2].seq &&
      e.checkpoint.nextNodeIds.includes('Remediator')));
    assert.ok(deliveries.length && deliveries.every(e => e.seq > roleSteps[1].seq && e.seq < work[2].seq));
    const take = (kind, row, fields = {}) => {
      const event = deliveries.shift();
      assert.equal(event?.kind, kind, `order ${row.ordinal}: missing or reordered ${kind}`);
      assert.equal(event.ordinal, row.ordinal);
      assert.equal(event.eventId, `delivery-${row.ordinal}`);
      for (const [key, value] of Object.entries(fields)) assert.deepEqual(event[key], value, `${kind}.${key}`);
      return event;
    };
    const candidates = [], plan = [];
    let batchAttempts = 0;
    for (const row of batch) {
      const lost = row.ordinal % POLICY.ackLossEvery === 0;
      const duplicate = !lost && row.ordinal % POLICY.duplicateEvery === 0;
      const injection = lost ? 'post-commit-ack-loss' : duplicate ? 'duplicate-delivery' : 'none';
      const event = { ...expected[row.ordinal - 1], eventId: `delivery-${row.ordinal}` };
      candidates.push({ ordinal: row.ordinal, event });
      plan.push({ ordinal: row.ordinal, event, injection });
      take('candidate', row, { event, injection });
      take('attempt-start', row, { attempt: 1 });
      take('effect-result', row, { attempt: 1, disposition: 'CREATED' });
      batchAttempts++;
      if (lost) {
        take('attempt-stop', row, { attempt: 1, reason: injection, synthetic: true });
        ackLosses++;
      } else { take('ack', row, { attempt: 1 }); acks++; }
      if (lost || duplicate) {
        take('retry', row, { attempt: 2, reason: injection });
        take('attempt-start', row, { attempt: 2 });
        take('effect-result', row, { attempt: 2, disposition: 'REPLAY' });
        take('ack', row, { attempt: 2 });
        batchAttempts++;
        retries++;
        acks++;
      }
      take('outcome', row, { status: 'finalized', disposition: lost || duplicate ? 'REPLAY' : 'CREATED' });
    }
    assert.deepEqual(deliveries, []);
    assert.deepEqual(work.map(e => e.work), [{ candidates }, { plan }, { finalized: batch.length, attempts: batchAttempts },
      { labels: batch.at(-1).ordinal, envelopes: batch.at(-1).ordinal }]);
    attempts += batchAttempts;
  }
  assert.equal(cursor, events.length, 'unexpected events after final drain');
  assert.equal(stop.activeMs, activeMs, 'active duration must agree with releases and drains');

  const file = join(dir, 'business.db');
  const { labels, envelopes } = verifyLabels(file, expected);
  const rows = inspect(file);
  const envelopeById = new Map(rows.envelopes.map(row => [row.eventId, row]));
  const labelByIntent = new Map(rows.labels.map(row => [row.intentId, row]));
  assert.equal(envelopes, trace.length);
  for (const { ordinal } of trace) {
    const envelope = envelopeById.get(`delivery-${ordinal}`);
    const label = labelByIntent.get(`intent-${ordinal}`);
    assert.ok(envelope && label);
    assert.equal(envelope.source, 'uci-trace');
    assert.equal(envelope.held, 0);
    assert.equal(envelope.material, label.material);
    assert.equal(label.hash, digest(label.material));
    assert.equal(envelope.hash, label.hash);
  }
  return { runId, mode, qualifying, elapsedMs: stop.elapsedMs, activeMs: stop.activeMs,
    idleMs: stop.elapsedMs - stop.activeMs, finalized: labels, held: rows.holds.length, pending: trace.length - labels,
    attempts, retries, ackLosses, acks, lastMinute: LAST_MINUTE };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 3) {
    console.error('usage: node long-check.js RUN_DIRECTORY');
    process.exitCode = 2;
  } else console.log(JSON.stringify(await checkLong(process.argv[2]), null, 2));
}
