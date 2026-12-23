// Historical filename retained. Astra-authored negative control, not a live inference demo.
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openSink } from '../src/sink.js';
import { investigateObservation } from './investigate.mjs';

const label = 'Synthetic negative control: not model proof';
const cases = ['clean', 'ack-loss', 'duplicate', 'conflict'];

async function checkCase(kind, directory, sink) {
  const receipt = { source: 'demo', eventId: 'event-' + kind, intentId: 'intent-' + kind,
    orderId: 'order-' + kind, items: [{ sku: 'unit', units: 1 }] };
  const effect = (envelope) => ({ kind: 'effect-result', disposition: sink.receive(envelope) });
  const events = [effect(receipt)];
  if (kind === 'ack-loss') events.push({ kind: 'attempt-stop', reason: 'post-commit-ack-loss' }, effect(receipt));
  if (kind === 'duplicate') events.push({ kind: 'ack' }, effect(receipt));
  if (kind === 'conflict') events.push(effect({ ...receipt, items: [{ sku: 'unit', units: 3 }] }));
  else events.push({ kind: 'ack' });
  events.push({ kind: 'outcome', status: kind === 'conflict' ? 'held' : 'finalized' });
  // No independently issued trace material is present. No provider or live run is needed.
  const result = await investigateObservation({ observation: { observationId: kind, receipt, events }, workDir: directory });
  const pass = result.status === 'HOLD' && result.action === 'HOLD_REVIEW' && result.validated === false &&
    result.modelCalls === 0 && result.workflowRunId === null && result.rawModelLabel === null;
  return { example: kind, status: result.status, validated: result.validated, modelCalls: result.modelCalls, pass };
}

async function main() {
  if (process.argv.length !== 2) {
    console.error('Usage: node triage/live-smoke.mjs (no arguments; synthetic negative control only)');
    process.exitCode = 2;
    return;
  }
  const directory = await mkdtemp(join(tmpdir(), 'retryledger-negative-'));
  try {
    const sink = openSink(join(directory, 'business.db'));
    try {
      const observations = [];
      for (const kind of cases) observations.push(await checkCase(kind, directory, sink));
      const passed = observations.every(row => row.pass);
      console.log(JSON.stringify({ label, issuedTraceProvided: false, passed, observations }, null, 2));
      if (!passed) process.exitCode = 1;
    } finally { sink.close(); }
  } finally { await rm(directory, { recursive: true, force: true }); }
}
await main();
