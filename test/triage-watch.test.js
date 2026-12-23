import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { promisify } from 'node:util';
import { runLong } from '../long.js';
import { checkWatch, classifyResult, MODEL_ID, observationFromLedger, readJournal, ROOT, SAMPLES, verifyTiming } from '../triage-watch-check.mjs';

async function temp(t) {
  const dir = await realpath(await mkdtemp(join(tmpdir(), 'retryledger-watch-test-')));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

test('FAST observation tap copies only issued, synced evidence after the verified batch, separately from loss proof',
  { timeout: 120_000 }, async t => {
    const dir = join(await temp(t), 'trace');
    const seen = [], loss = [];
    const report = await runLong(dir, { fast: true,
      afterBatchDrained: proof => loss.push(proof),
      observeOrdinals: SAMPLES.map(([ordinal]) => ordinal),
      afterObservation(s) {
        const { ordinal, drain, workDir, observation } = s;
        assert.equal(workDir, dir);
        const ledger = readJournal(join(dir, 'events.jsonl'));
        assert.deepEqual({ drain, observation }, observationFromLedger(ledger, ordinal, drain.minute));
        assert.ok(ledger.some(e => e.kind === 'role-work' && e.role === 'Verifier' && e.minute === drain.minute && e.seq < drain.seq));
        assert.deepEqual(Object.keys(observation.receipt).sort(), ['eventId', 'intentId', 'orderId', 'source']);
        const db = new DatabaseSync(join(workDir, 'business.db'), { readOnly: true });
        try {
          assert.equal(db.prepare('SELECT count(*) AS n FROM labels WHERE source=? AND intentId=?')
            .get(observation.receipt.source, observation.receipt.intentId).n, 1);
        } finally { db.close(); }
        seen.push(s);
      }
    });
    assert.deepEqual(seen.map(s => [s.ordinal, s.drain.minute]), SAMPLES);
    assert.equal(new Set(seen.map(s => s.observation.observationId)).size, 10);
    assert.equal(loss.length, 1);
    assert.equal(loss[0].receipt.eventId, 'delivery-10');
    assert.deepEqual(seen[1].observation.events.map(e => e.kind), ['effect-result', 'attempt-stop', 'effect-result', 'ack', 'outcome']);
    for (const ordinal of [15, 75]) {
      assert.deepEqual(seen.find(s => s.ordinal === ordinal).observation.events.map(e => e.kind),
        ['effect-result', 'ack', 'effect-result', 'ack', 'outcome']);
    }
    assert.equal(report.finalized, 97);
    assert.equal(readJournal(join(dir, 'events.jsonl')).filter(e => e.kind === 'batch-drained').length, 82);
    assert.equal(report.qualifying, false);
  });

test('validator fixtures: agreement, wrong model answer, invalid answer and inference failure are distinct (no model proof)', () => {
  const observation = { observationId: 'fixture:10', events: [
    { kind: 'effect-result', disposition: 'CREATED' }, { kind: 'attempt-stop' },
    { kind: 'effect-result', disposition: 'REPLAY' }, { kind: 'ack' }, { kind: 'outcome', status: 'finalized' }
  ] };
  const hold = { schema: 1, observationId: observation.observationId, source: 'omega-local-model', modelId: MODEL_ID,
    action: 'HOLD_REVIEW', status: 'HOLD', reasonCode: 'MODEL_GUARD_DISAGREEMENT', rawModelLabel: 'CLEAN',
    workflowRunId: 'fixture-omega-id', modelCalls: 1, latencyMs: 100, validated: false, diagnostic: null };
  assert.deepEqual(classifyResult(hold, observation), { state: 'MODEL_HOLD', sampled: true,
    guard: 'REPLAY_WITNESS', proposal: 'PASS_OBSERVE' });
  const agreed = { ...hold, status: 'ACCEPTED', action: 'REPLAY_WITNESS', reasonCode: 'INDEPENDENT_EVIDENCE_MATCH',
    rawModelLabel: 'RETRY', validated: true, diagnostic: { ok: true, check: 'one-effect-replay', effectRows: 1, holdRows: 0 } };
  assert.equal(classifyResult(agreed, observation).state, 'MODEL_AGREED');
  assert.equal(classifyResult({ ...hold, reasonCode: 'INVALID_MODEL_OUTPUT', rawModelLabel: null }, observation).state, 'MODEL_HOLD');
  assert.equal(classifyResult({ ...hold, reasonCode: 'INFERENCE_OR_EVIDENCE_UNAVAILABLE', rawModelLabel: null }, observation).sampled, false);
  for (const invalid of [{ ...agreed, modelCalls: 0 }, { ...agreed, workflowRunId: null }, { ...agreed, observationId: 'other' },
    { ...agreed, diagnostic: { ...agreed.diagnostic, effectRows: 2 } }, { ...hold, rawModelLabel: 'RETRY' }]) {
    assert.throws(() => classifyResult(invalid, observation), { code: 'ERR_ASSERTION' });
  }
  assert.throws(() => classifyResult(hold, { ...observation, events: observation.events.filter(e => e.kind !== 'ack') }),
    { code: 'ERR_ASSERTION' });
});

test('synthetic clock fixture detects missing heartbeats and wall/monotonic divergence', () => {
  const end = 375 * 60_000;
  const base = Date.UTC(2026, 0, 1);
  const ledger = [{ at: new Date(base).toISOString() }, { at: new Date(base + end).toISOString() }];
  const rows = Array.from({ length: end / 30_000 + 1 }, (_, i) => ({
    kind: i === 0 ? 'watch-start' : i === end / 30_000 ? 'watch-stop' : 'heartbeat',
    seq: i + 1, ms: i * 30_000, wall: base + i * 30_000, cpu: { user: i, system: 0 }
  }));
  assert.equal(verifyTiming(rows, ledger, 'WALL_LOCAL').continuousWallClock, true);
  assert.equal(verifyTiming(rows, ledger, 'FAST_LOCAL').continuousWallClock, false);
  const missing = rows.filter(row => row.ms < 360 * 60_000 || row.ms > 362 * 60_000)
    .map((row, i) => ({ ...row, seq: i + 1 }));
  const gap = verifyTiming(missing, ledger, 'WALL_LOCAL');
  assert.equal(gap.noGap, false);
  assert.equal(gap.hours.at(-1).observed, false);
  const suspended = rows.map(row => ({ ...row, wall: row.wall + (row.ms >= 60_000 ? 30_000 : 0) }));
  assert.equal(verifyTiming(suspended, ledger, 'WALL_LOCAL').clockStable, false);
});

test('offline CLI and independent recheck: trace does not imply model, gate, or candidate approval',
  { timeout: 120_000 }, async t => {
    const dir = join(await temp(t), 'watch');
    const { stdout } = await promisify(execFile)(process.execPath, [join(ROOT, 'triage-watch.mjs'), dir], { timeout: 110_000 });
    const report = JSON.parse(stdout);
    assert.equal(report.mode, 'FAST_OFFLINE');
    assert.equal(report.trace.finalized, 97);
    assert.equal(report.traceClockComplete, false);
    assert.equal(report.sampledModelWorkEvidenced, false);
    assert.equal(report.privateRepairStatus, 'NOT_ATTEMPTED');
    assert.equal(report.candidateApproval, 'NOT_APPROVED');
    assert.deepEqual(report.sourceSonarGate, { decision: 'NOT_CHECKED' });
    assert.deepEqual(await checkWatch(dir), report);
    const journal = join(dir, 'triage.jsonl');
    const rows = readJournal(journal);
    await writeFile(journal, rows.slice(0, -1).map(row => JSON.stringify(row)).join('\n') + '\n');
    await assert.rejects(checkWatch(dir), { code: 'ERR_ASSERTION' });
  });
