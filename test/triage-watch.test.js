import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, realpath, rm, truncate, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { promisify } from 'node:util';
import { runLong } from '../long.js';
import { assertSidecarArgv, checkWatch, classifyResult, entranceHolds, HANDOVER_ORDINALS, MODEL_ID, notRequested,
  observationFromLedger, ordinalCompare, readJournal, RELEASE_LIMIT, ROOT, SAMPLES, sanitizeHandover,
  sonarVerdict, sourceSubject, verifyHandovers, verifySourceReceipt, verifyTiming } from '../triage-watch-check.mjs';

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
        assert.deepEqual(Object.keys(observation.receipt).sort(ordinalCompare), ['eventId', 'intentId', 'orderId', 'source']);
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

test('argv unit fixtures require the exact offline CPU launcher and bounds (no process proof)', () => {
  const binary = '/local/bin/llama-server', model = '/local/models/public.gguf';
  const argv = [binary, '--offline', '-m', model, '--alias', 'retryledger-qwen', '--host', '127.0.0.1', '--port', '18092',
    '--threads', '3', '--threads-batch', '3', '--ctx-size', '2048', '--parallel', '1', '--n-predict', '8'];
  const check = (args, terminator = '\0') => assertSidecarArgv(Buffer.from(args.join('\0') + terminator), { binary, model });
  check(argv);
  for (const invalid of [argv.slice(1), argv.filter(s => s !== '--offline'), [binary, '--model', model, '--n-gpu-layers', '0'],
    [...argv.slice(0, -1), '9'], [...argv, '--log-file', '/tmp/anything'],
    [...argv.slice(0, 10), ...argv.slice(12, 14), ...argv.slice(10, 12), ...argv.slice(14)]]) assert.throws(() => check(invalid));
  assert.throws(() => check(argv, ''));
});

test('source-gate unit receipts fail closed for wrong SHA, missing analysis, red/unknown and failed Omega (no Sonar or Omega proof)', () => {
  const sha = 'a'.repeat(40), subject = sourceSubject(sha);
  const labels = { subject: 'public-source', privatePatch: 'NOT_ATTEMPTED', checkedAt: '2026-01-01T00:00:00.000Z',
    workflowRunId: 'fixture-source', workflowStatus: 'SUCCEEDED', toolCalls: 1 };
  const raw = { ...subject, decision: 'PASS', gateStatus: 'OK', analysisId: 'fixture-analysis' };
  const green = { ...sonarVerdict(raw, sha), ...labels };
  assert.equal(verifySourceReceipt(green, sha), true);
  for (const bad of [{ ...raw, sha: 'b'.repeat(40) }, { ...raw, branch: 'other' }, { ...raw, analysisId: '' },
    { ...raw, decision: 'HOLD', gateStatus: 'ERROR' }, { ...raw, gateStatus: 'MAYBE' }]) {
    assert.equal(verifySourceReceipt({ ...sonarVerdict(bad, sha), ...labels }, sha), false);
  }
  const unavailable = sonarVerdict({ ...subject, decision: 'HOLD', reason: 'analysis search unavailable: internal detail' }, sha);
  assert.equal(unavailable.reason, 'SONAR_UNAVAILABLE');
  assert.ok(!JSON.stringify(unavailable).includes('internal detail'));
  assert.equal(verifySourceReceipt({ ...green, workflowStatus: 'FAILED', decision: 'HOLD', reason: 'OMEGA_UNVERIFIED' }, sha), false);
  assert.throws(() => verifySourceReceipt({ ...green, workflowRunId: null }, sha));
  assert.throws(() => verifySourceReceipt({ ...green, toolCalls: 0 }, sha));
  assert.throws(() => verifySourceReceipt({ ...green, analysisId: null }, sha));
  assert.equal(verifySourceReceipt(notRequested(), sha), false);
  assert.deepEqual(entranceHolds('FAST_LOCAL', false, { status: 'unverified' }, 'unavailable'), []);
  assert.deepEqual(entranceHolds('WALL_LOCAL', false, { status: 'unverified' }, 'unavailable'),
    ['SOURCE_EXACT_GREEN_REQUIRED', 'SIDECAR_UNVERIFIED', 'HANDOVER_MODULE_UNAVAILABLE']);
  assert.deepEqual(entranceHolds('WALL_LOCAL', true, { status: 'verified' }, 'unavailable'), ['HANDOVER_MODULE_UNAVAILABLE']);
  assert.deepEqual(entranceHolds('WALL_LOCAL', true, { status: 'verified' }, 'ready'), []);
});

const modelRun = n => `workflow_run_00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const handoverFixture = (observationId, n, [action, rawModelLabel, check, holdRows, choice]) => {
  const upstream = { schema: 1, observationId, source: 'omega-local-model', modelId: MODEL_ID, action, rawModelLabel,
    status: 'ACCEPTED', validated: true, reasonCode: 'INDEPENDENT_EVIDENCE_MATCH', workflowRunId: modelRun(n),
    modelCalls: 1, latencyMs: 100, diagnostic: { ok: true, check, effectRows: 1, holdRows } };
  const result = { schema: 1, observationId, upstreamWorkflowRunId: upstream.workflowRunId,
    workflowRunId: modelRun(n + 1), role: 'handover-editor', candidate: choice, decision: choice,
    guardStatus: 'ACCEPTED', modelCalls: 1, latencyMs: 20, source: 'omega-local-model' };
  return { upstream, result };
};
const cleanHandover = ['PASS_OBSERVE', 'CLEAN', 'one-clean-effect', 0, 'SUMMARY'];
const replayHandover = ['REPLAY_WITNESS', 'RETRY', 'one-effect-replay', 0, 'CROSSCHECK'];
const holdHandover = ['HOLD_REVIEW', 'CONFLICT', 'durable-hold', 1, 'MANUAL'];

test('handover receipt unit fixtures bind advice to verified first-role evidence (no second-role proof)', () => {
  assert.deepEqual(HANDOVER_ORDINALS, [10, 97]);
  for (const route of [cleanHandover, replayHandover, holdHandover]) {
    const { upstream, result } = handoverFixture('fixture:97', 1, route);
    assert.deepEqual(sanitizeHandover(result, upstream, result.observationId), result);
  }
  const { upstream, result } = handoverFixture('fixture:10', 1, replayHandover);
  const check = (raw, parent = upstream) => sanitizeHandover(raw, parent, result.observationId);
  assert.deepEqual(check({ ...result, accepted: true, caption: 'not retained', providerTrace: 'not retained' }), result);
  const disagreement = { ...result, candidate: 'SUMMARY', decision: 'ABSTAIN', guardStatus: 'WITHHELD' };
  assert.deepEqual(check(disagreement), disagreement);
  const noModel = { ...disagreement, candidate: null, modelCalls: 0 };
  assert.deepEqual(check(noModel), noModel);
  // A failed editor workflow can withhold even after recording the matching candidate.
  const failed = { ...disagreement, candidate: result.candidate };
  assert.deepEqual(check(failed), failed);
  for (const invalid of [{ ...result, observationId: 'fixture:97' }, { ...result, upstreamWorkflowRunId: modelRun(3) },
    { ...result, workflowRunId: upstream.workflowRunId }, { ...result, workflowRunId: 'not-a-model-run' },
    { ...result, decision: 'APPLY' }, { ...disagreement, guardStatus: 'REJECTED' }, { ...result, guardStatus: 'raw log line' },
    { ...result, candidate: 'SUMMARY', decision: 'SUMMARY' }, { ...result, candidate: 'SUMMARY' },
    { ...disagreement, accepted: true, decision: 'SUMMARY' }, { ...disagreement, guardStatus: 'ACCEPTED' },
    { ...result, modelCalls: 2 }, { ...result, modelCalls: 0 }, { ...disagreement, modelCalls: 0 },
    { ...result, latencyMs: Infinity }]) assert.throws(() => check(invalid), { code: 'ERR_ASSERTION' });
  for (const invalid of [{ ...upstream, observationId: 'fixture:97' }, { ...upstream, validated: false },
    { ...upstream, status: 'HOLD', validated: true }, { ...upstream, rawModelLabel: 'CLEAN' },
    { ...upstream, action: 'PASS_OBSERVE' }, { ...upstream, modelCalls: 0 },
    { ...upstream, diagnostic: { ...upstream.diagnostic, effectRows: 2 } }])
    assert.throws(() => check(result, invalid), { code: 'ERR_ASSERTION' });
  const hold = handoverFixture('fixture:97', 3, holdHandover);
  const broaderHold = { ...hold.upstream, diagnostic: { ...hold.upstream.diagnostic, holdRows: 2 } };
  assert.throws(() => sanitizeHandover(hold.result, broaderHold, hold.result.observationId), { code: 'ERR_ASSERTION' });
});

test('advisory journal unit fixtures distinguish attempts, actual responses and abstentions, and reject repeated IDs', () => {
  const pin = { mode: 'FAST_LOCAL', pid: 500, handoverModule: 'ready' };
  const sidecar = { status: 'verified', pid: pin.pid, startTicks: 1234, sessionId: 123, cpuTicks: 20 };
  const samples = HANDOVER_ORDINALS.map((ordinal, i) => ({ ordinal, minute: i ? 375 : 43,
    observationId: `fixture:${ordinal}`, state: 'MODEL_AGREED', nextBoundaryWall: 100 + i * 100 }));
  const receipts = samples.map(({ observationId }, i) => handoverFixture(observationId, 2 * i + 1,
    i ? cleanHandover : replayHandover));
  const attempts = receipts.flatMap(({ upstream }, i) => [{ seq: 1 + i * 3 }, {
    seq: 2 + i * 3, ms: 50 + i * 100, wall: 50 + i * 100, sidecar, result: upstream
  }]);
  const advisoryRows = samples.map(({ ordinal, minute, observationId }, i) => ({ kind: 'handover', ordinal, minute, observationId,
    seq: 3 + i * 3, wall: 75 + i * 100, ms: 75 + i * 100, durationMs: 25, parentPid: 600, cpu: { user: 0, system: 0 },
    sidecar, status: 'valid', result: i ? { ...receipts[i].result, candidate: 'CROSSCHECK', decision: 'ABSTAIN',
      guardStatus: 'WITHHELD' } : receipts[i].result }));
  const check = (rows, pinned = pin) => verifyHandovers([...rows, { kind: 'watch-stop', seq: 7 }], attempts, samples,
    pinned, new Set(receipts.map(({ upstream }) => upstream.workflowRunId)));
  const { advisoryOnly, attempted, valid, actual, abstained, evidenced } = check(advisoryRows);
  assert.deepEqual([advisoryOnly, attempted, valid, actual, abstained, evidenced], [true, 2, 2, 2, 1, true]);
  const [first, second] = advisoryRows;
  const zeroCall = check([first, { ...second, result: { ...second.result, modelCalls: 0, candidate: null } }]);
  assert.deepEqual([zeroCall.valid, zeroCall.actual, zeroCall.abstained, zeroCall.evidenced], [2, 1, 1, false]);
  assert.equal(check(advisoryRows.map(row => ({ ...row, status: 'unavailable', result: null })),
    { ...pin, handoverModule: 'unavailable' }).attempted, 0);
  assert.throws(() => check([first, { ...second, result: { ...second.result, workflowRunId: first.result.workflowRunId } }]),
    /reused handover workflow/);
  assert.throws(() => check([{ ...advisoryRows[0], detail: 'not allowed' }, advisoryRows[1]]));
  assert.throws(() => check([advisoryRows[0], { ...advisoryRows[1], ordinal: 10 }]));
});

test('release JSONL reader rejects oversized files before parsing', async t => {
  const path = join(await temp(t), 'evidence.jsonl');
  await writeFile(path, '{"ok":true}\n');
  assert.deepEqual(readJournal(path), [{ ok: true }]);
  await truncate(path, RELEASE_LIMIT + 1);
  assert.throws(() => readJournal(path), /oversized/);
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
    assert.deepEqual(report.sourceSonarGate, notRequested());
    assert.equal(report.sourceSonarRecheck, null);
    assert.equal(report.wallLocalQualified, false);
    assert.equal(report.handoverModule, 'not-requested');
    assert.equal(report.cooperativeTwoRoleEvidence.actual, 0);
    assert.equal(report.cooperativeTwoRoleEvidence.attempted, 0);
    assert.deepEqual(await checkWatch(dir), report);
    const journal = join(dir, 'triage.jsonl');
    const rows = readJournal(journal);
    await writeFile(journal, rows.slice(0, -1).map(row => JSON.stringify(row)).join('\n') + '\n');
    await assert.rejects(checkWatch(dir), { code: 'ERR_ASSERTION' });
  });
