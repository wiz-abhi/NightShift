import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, constants, createReadStream, fstatSync, lstatSync, openSync, readFileSync, readlinkSync,
  readSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { isAbsolute, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { checkLong } from './long-check.js';
import { referenceMaterial, checkScopedDatabase } from './triage/material-authority.mjs';
import { SOURCES, WALL_MINUTE_MS } from './long-contract.js';

export const ROOT = realpathSync(fileURLToPath(new URL('.', import.meta.url)));
export const SAMPLES = Object.freeze([ [1, 0], [10, 43], [11, 66], [15, 75], [25, 123],
  [36, 181], [56, 241], [75, 305], [85, 366], [97, 375] ].map(Object.freeze));
export const KINDS = ['effect-result', 'attempt-stop', 'ack', 'outcome'];
export const MODEL_HASH = '74a4da8c9fdbcd15bd1f6d01d621410d31c6fc00986f5eb687824e7b93d7a9db';
// CPU-only llama-server executable, not the runtime archive.
export const RUNTIME_BINARY_SHA256 = 'cb7033cf8c2a236a31f333666e0d86d31f4abea8df2c74c1792152c455eb56a5';
export const MODEL_ID = `Qwen2.5-0.5B-Instruct-Q4_K_M@${MODEL_HASH}`;
export const ENDPOINT = 'http://127.0.0.1:18092/v1';
export const PROVIDER = 'local:receipt-triage';
export const ordinalCompare = (a, b) => a < b ? -1 : a > b ? 1 : 0;
export const RUNTIME = [...SOURCES, 'triage/cloud.mjs', 'triage/investigate.mjs', 'triage/material-authority.mjs', 'triage-watch.mjs', 'triage-watch-check.mjs', 'gate/exact-sonar.mjs'].sort(ordinalCompare);
export const HANDOVER = 'handover/review.mjs';
export const HANDOVER_ORDINALS = Object.freeze([10, 97]);
export const RELEASE_LIMIT = 16 * 1024 * 1024;
const SMALL_JSON_LIMIT = 64 * 1024;
export const INTERVAL_MS = 30_000;
const GAP_MS = 90_000, ATTEMPT_LIMIT_MS = 35_000;
export const HANDOVER_LIMIT_MS = 35_000;
export const CLOCK_SKEW_MS = 5_000, DRAIN_LIMIT_MS = 120_000;
const SHA = /^[a-f0-9]{40}$/, HASH = /^[a-f0-9]{64}$/;
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const json = path => JSON.parse(readBounded(path, SMALL_JSON_LIMIT));
const exec = promisify(execFile);

function regular(path) {
  assert.ok(isAbsolute(path) && realpathSync(path) === path && lstatSync(path).isFile(), 'expected absolute, canonical regular file');
  return path;
}

function checkSize(stat, limit) {
  assert.ok(stat.isFile() && stat.size <= limit, 'oversized or nonregular release artifact');
}

function openRegular(path) {
  return openSync(regular(path), constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
}

function readBounded(path, limit = RELEASE_LIMIT) {
  const fd = openRegular(path);
  try {
    const stat = fstatSync(fd);
    checkSize(stat, limit);
    const bytes = Buffer.alloc(stat.size + 1);
    let offset = 0;
    while (offset < bytes.length) {
      const count = readSync(fd, bytes, offset, bytes.length - offset, null);
      if (!count) break;
      offset += count;
    }
    assert.equal(offset, stat.size, 'release artifact changed size while reading');
    return bytes.subarray(0, offset);
  } finally { closeSync(fd); }
}

export function outsideRepo(path) {
  assert.ok(isAbsolute(path) && resolve(path) === path && path !== ROOT && !path.startsWith(ROOT + sep),
    'expected canonical absolute path outside the checkout');
  return path;
}

export async function runtimePin(sha) {
  const git = async (...args) => (await exec('git', ['--no-replace-objects', '-C', ROOT, ...args], {
    encoding: 'buffer', maxBuffer: 8 * 1024 * 1024, timeout: 15_000
  })).stdout;
  if (sha !== null) {
    assert.match(sha, SHA);
    assert.equal((await git('rev-parse', '--show-toplevel')).toString().trim(), ROOT);
    assert.equal((await git('rev-parse', '--verify', 'HEAD')).toString().trim(), sha);
    assert.equal((await git('cat-file', '-t', sha)).toString().trim(), 'commit');
  }
  const hashes = {};
  const handoverPath = join(ROOT, HANDOVER);
  const trackedHandover = sha !== null && (await git('ls-tree', sha, '--', HANDOVER)).length > 0;
  const names = trackedHandover && lstatSync(handoverPath, { throwIfNoEntry: false }) ? [...RUNTIME, HANDOVER] : RUNTIME;
  for (const name of names) {
    const bytes = readBounded(join(ROOT, name));
    if (sha !== null) {
      const entry = (await git('ls-tree', sha, '--', name)).toString();
      assert.match(entry, /^100(?:644|755) blob /, `not a regular Git blob: ${name}`);
      assert.ok(bytes.equals(await git('cat-file', 'blob', `${sha}:${name}`)), `checkout differs from ${sha}: ${name}`);
    }
    hashes[name] = sha256(bytes);
  }
  return hashes;
}

export async function hashFile(path) {
  const hash = createHash('sha256');
  for await (const bytes of createReadStream(regular(path))) hash.update(bytes);
  return hash.digest('hex');
}

function fileIdentity(stat) {
  assert.ok(stat.isFile(), 'expected a pinned regular file');
  return [stat.dev, stat.ino, stat.size, stat.mtimeNs, stat.ctimeNs].map(String);
}

async function hashSidecarFile(path) {
  const fd = openRegular(outsideRepo(path));
  try {
    const identity = fileIdentity(fstatSync(fd, { bigint: true }));
    const hash = createHash('sha256');
    for await (const bytes of createReadStream(path, { fd, autoClose: false })) hash.update(bytes);
    assert.deepEqual(fileIdentity(fstatSync(fd, { bigint: true })), identity, 'sidecar input changed during hashing');
    return { identity, hash: hash.digest('hex') };
  } finally { closeSync(fd); }
}

function assertRuntimeBinaryPin(digest) {
  assert.equal(digest, RUNTIME_BINARY_SHA256, 'declared sidecar binary hash does not match reviewed CPU executable');
}

export async function readConfig(path) {
  const bytes = readBounded(outsideRepo(path), SMALL_JSON_LIMIT);
  const config = JSON.parse(bytes);
  assert.deepEqual(Object.keys(config).sort(ordinalCompare), ['binary', 'binarySha256', 'model', 'pid', 'sha']);
  assert.match(config.sha, SHA);
  assertRuntimeBinaryPin(config.binarySha256);
  assert.ok(Number.isSafeInteger(config.pid) && config.pid > 1 && config.pid !== process.pid);
  const binary = await hashSidecarFile(config.binary);
  const model = await hashSidecarFile(config.model);
  return { ...config, configSha256: sha256(bytes), modelSha256: model.hash, modelIdentity: model.identity,
    actualBinarySha256: binary.hash, binaryIdentity: binary.identity };
}

export function assertSidecarArgv(bytes, { binary, model }) {
  const argv = [binary, '--offline', '-m', model, '--alias', 'retryledger-qwen', '--host', '127.0.0.1',
    '--port', '18092', '--threads', '3', '--threads-batch', '3', '--ctx-size', '2048', '--parallel', '1',
    '--n-predict', '8', ''];
  // No argv from proc (even on failure) escapes to logs or evidence.
  assert.ok(bytes.equals(Buffer.from(argv.join('\0'))), 'sidecar argv did not match fixed launcher');
}

function procStat(path) {
  const text = readFileSync(path, 'utf8');
  return text.slice(text.lastIndexOf(')') + 2).trim().split(/\s+/);
}

// Linux-only sidecar identity: no command line or environment is written to evidence.
export function sampleSidecar(config) {
  if (!config) return null;
  const { pid, binary, model } = config;
  const proc = `/proc/${pid}`;
  try {
    const fields = procStat(`${proc}/stat`);
    const startTicks = Number(fields[19]);
    const cpuTicks = Number(fields[11]) + Number(fields[12]);
    const sessionId = Number(fields[3]);
    const ownSession = Number(procStat('/proc/self/stat')[3]);
    assert.ok(Number.isSafeInteger(sessionId) && sessionId > 0 && sessionId === ownSession);
    assert.ok(Number.isSafeInteger(startTicks) && startTicks > 0 && Number.isSafeInteger(cpuTicks) && cpuTicks >= 0);
    const verifyExecutable = () => {
      assert.equal(config.actualBinarySha256, config.binarySha256);
      assert.equal(readlinkSync(`${proc}/exe`), binary);
      assert.deepEqual(fileIdentity(statSync(`${proc}/exe`, { bigint: true })), config.binaryIdentity);
      assert.equal(Number(procStat(`${proc}/stat`)[19]), startTicks);
    };
    assert.ok(/^[RSID]$/.test(fields[0]) && readlinkSync(`${proc}/ns/net`) === readlinkSync('/proc/self/ns/net'));
    verifyExecutable();
    assertSidecarArgv(readFileSync(`${proc}/cmdline`), config);
    const listening = readFileSync(`${proc}/net/tcp`, 'utf8').split('\n').slice(1).map(s => s.trim().split(/\s+/))
      .filter(fields => fields[3] === '0A' && fields[1]?.endsWith(':46AC')); // TCP 18092
    const ipv6 = readFileSync(`${proc}/net/tcp6`, 'utf8').split('\n').slice(1).map(s => s.trim().split(/\s+/))
      .some(fields => fields[3] === '0A' && fields[1]?.endsWith(':46AC'));
    const own = listening.length === 1 && listening[0][1] === '0100007F:46AC' && !ipv6 &&
      readdirSync(`${proc}/fd`).some(fd => {
        try { return readlinkSync(`${proc}/fd/${fd}`) === `socket:[${listening[0][9]}]`; } catch { return false; }
      });
    assert.ok(own);
    assert.deepEqual(fileIdentity(lstatSync(model, { bigint: true })), config.modelIdentity);
    const [, inode] = config.modelIdentity;
    const mapped = readFileSync(`${proc}/maps`, 'utf8').split('\n').some(line => {
      const parts = line.trim().split(' ');
      if (parts.length < 6 || !/^\d+$/.test(parts[4])) return false;
      return parts[4] === inode && parts.slice(5).join(' ').trimStart() === model;
    });
    assert.ok(mapped, 'sidecar has not mapped the pinned model');
    verifyExecutable();
    return { status: 'verified', pid, sessionId, startTicks, cpuTicks };
  } catch (error) {
    if (error.code === 'ENOENT') {
      try {
        if (lstatSync('/proc/self/stat').isFile() && !lstatSync(proc, { throwIfNoEntry: false })) return { status: 'absent', pid };
      } catch { /* no readable procfs evidence */ }
    }
    return { status: 'unverified', pid };
  }
}

export function assertModelPins(config) {
  assert.equal(config.modelSha256, MODEL_HASH, 'model hash does not match native module');
  assertRuntimeBinaryPin(config.binarySha256);
  assert.equal(config.actualBinarySha256, config.binarySha256, 'sidecar binary hash mismatch');
}

export function readJournal(path) {
  const text = readBounded(path).toString('utf8');
  assert.ok(text.endsWith('\n'), 'incomplete evidence journal');
  return text.slice(0, -1).split('\n').map(JSON.parse);
}

export function observationFromLedger(ledger, ordinal, minute, { includeMaterial = true } = {}) {
  const issued = ledger.find(e => e.kind === 'candidate' && e.ordinal === ordinal && e.minute === minute);
  const drain = ledger.find(e => e.kind === 'batch-drained' && e.minute === minute);
  assert.ok(issued && drain && issued.seq < drain.seq, 'unverified issued receipt');
  const { source, eventId, intentId, orderId, items } = issued.event;
  return { drain, observation: { observationId: `${issued.runId}:${ordinal}`, receipt: { source, eventId, intentId, orderId }, ...(includeMaterial ? {issuedItems: structuredClone(items)} : {}),
    events: ledger.filter(e => KINDS.includes(e.kind) && e.seq > issued.seq && e.seq < drain.seq &&
      e.minute === minute && e.ordinal === ordinal && e.eventId === eventId) } };
}

const ACTIONS = { CLEAN: 'PASS_OBSERVE', RETRY: 'REPLAY_WITNESS', REPLAY: 'REPLAY_WITNESS',
  CONFLICT: 'HOLD_REVIEW', HOLD: 'HOLD_REVIEW' };
const ID = /^[A-Za-z0-9_.:-]{1,160}$/;
const int = n => Number.isSafeInteger(n) && n >= 0;
const finite = n => Number.isFinite(n) && n >= 0;

// A fixture can exercise these branches; this function alone does not attest to inference.
export function classifyResult(result, observation, { requireMaterial = false } = {}) {
  const { observationId, events } = observation;
  const effects = events.filter(e => e.kind === 'effect-result').map(e => e.disposition);
  assert.ok(effects.length && effects.every(e => ['CREATED', 'REPLAY', 'HOLD'].includes(e)));
  const guard = effects.includes('HOLD') ? 'HOLD_REVIEW' : effects.includes('REPLAY') ? 'REPLAY_WITNESS' : 'PASS_OBSERVE';
  assert.ok(guard === 'HOLD_REVIEW' || events.some(e => e.kind === 'ack'));
  assert.deepEqual(Object.keys(result).sort(ordinalCompare), ['action', 'diagnostic', 'latencyMs', 'modelCalls', 'modelId',
    'observationId', 'rawModelLabel', 'reasonCode', 'schema', 'source', 'status', 'validated', 'workflowRunId']);
  const { schema, source, modelId, modelCalls, latencyMs, status, action, validated, rawModelLabel,
    reasonCode, workflowRunId, diagnostic } = result;
  assert.deepEqual([schema, source, modelId, result.observationId], [1, 'omega-local-model', MODEL_ID, observationId]);
  assert.ok(int(latencyMs) && latencyMs <= ATTEMPT_LIMIT_MS && [0, 1].includes(modelCalls));
  assert.ok(workflowRunId === null || (typeof workflowRunId === 'string' && ID.test(workflowRunId)));
  assert.ok(rawModelLabel === null || (typeof rawModelLabel === 'string' && Object.hasOwn(ACTIONS, rawModelLabel)));
  const proposal = rawModelLabel === null ? null : ACTIONS[rawModelLabel];
  const resultView = (state, sampled) => ({ state, sampled, guard, proposal });
  if (reasonCode === 'INDEPENDENT_EVIDENCE_MATCH') {
    assert.deepEqual([status, action, validated], ['ACCEPTED', guard, true]);
    assert.ok(proposal === guard && modelCalls === 1 && workflowRunId);
    const check = { PASS_OBSERVE: 'one-clean-effect', REPLAY_WITNESS: 'one-effect-replay', HOLD_REVIEW: 'durable-hold' }[guard];
    assert.equal(diagnostic?.check, check);
    assert.equal(diagnostic.ok, true);
    if (requireMaterial) assert.equal(diagnostic.materialVerified, true, 'sample material not independently verified');
    assert.ok(guard === 'HOLD_REVIEW' ? int(diagnostic.effectRows) && diagnostic.effectRows <= 2 &&
      int(diagnostic.holdRows) && diagnostic.holdRows >= 1 : diagnostic.effectRows === 1 && diagnostic.holdRows === 0);
    return resultView('MODEL_AGREED', true);
  }
  assert.deepEqual([status, action, validated], ['HOLD', 'HOLD_REVIEW', false]);
  if (reasonCode === 'MODEL_GUARD_DISAGREEMENT' || reasonCode === 'INVALID_MODEL_OUTPUT') {
    assert.ok(modelCalls === 1 && workflowRunId && diagnostic === null);
    assert.ok(reasonCode === 'INVALID_MODEL_OUTPUT' ? proposal === null : proposal && proposal !== guard);
    return resultView('MODEL_HOLD', true);
  }
  // A workflow failure does not prove that the model produced a response. A ledger
  // disagreement is an evidence fault (the deterministic checker expects no holds).
  assert.ok(['INFERENCE_OR_EVIDENCE_UNAVAILABLE', 'INVALID_OR_UNAVAILABLE'].includes(reasonCode),
    'unexpected or inconsistent native evidence');
  assert.equal(diagnostic, null);
  return resultView('INFERENCE_UNAVAILABLE_OR_UNVERIFIED', false);
}

const SONAR_PROJECT = 'wiz-abhi_NightShift', SONAR_BRANCH = 'main';
const ANALYSIS_ID = /^[A-Za-z0-9_.:-]{1,255}$/;
const validId = (value, pattern = ID) => typeof value === 'string' && pattern.exec(value)?.[0] === value;
export const sourceSubject = sha => ({ sha, projectKey: SONAR_PROJECT, branch: SONAR_BRANCH });

export function sonarVerdict(raw, sha) {
  const subject = sourceSubject(sha);
  const bound = raw?.sha === sha && raw.projectKey === subject.projectKey && raw.branch === subject.branch;
  const analysisId = bound && validId(raw.analysisId, ANALYSIS_ID) ? raw.analysisId : null;
  const gateStatus = bound && ['OK', 'ERROR', 'WARN', 'NONE'].includes(raw.gateStatus) ? raw.gateStatus : null;
  const pass = raw?.decision === 'PASS' && analysisId !== null && gateStatus === 'OK';
  const reason = pass ? 'EXACT_GREEN' : analysisId && ['ERROR', 'WARN', 'NONE'].includes(gateStatus) ? 'QUALITY_GATE_NOT_GREEN' :
    bound && /^(analysis search|quality gate) (timeout|unavailable)(:|$)/.test(raw.reason) ? 'SONAR_UNAVAILABLE' :
    bound && raw.reason === 'no exact SHA analysis in scanned records' ? 'NO_EXACT_ANALYSIS' : 'UNVERIFIED';
  return { decision: pass ? 'PASS' : 'HOLD', ...subject, analysisId, gateStatus: !pass && gateStatus === 'OK' ? null : gateStatus, reason };
}

export const notRequested = () => ({ decision: 'NOT_REQUESTED', subject: 'public-source', privatePatch: 'NOT_ATTEMPTED' });

export function verifySourceReceipt(receipt, sha) {
  if (receipt?.decision === 'NOT_REQUESTED') {
    assert.deepEqual(receipt, notRequested());
    return false;
  }
  assert.ok(sha !== null);
  const { subject, privatePatch, checkedAt, workflowRunId, workflowStatus, toolCalls, ...verdict } = receipt;
  assert.deepEqual([subject, privatePatch], ['public-source', 'NOT_ATTEMPTED']);
  assert.equal(new Date(checkedAt).toISOString(), checkedAt);
  assert.ok(workflowRunId === null || validId(workflowRunId));
  assert.ok(['SUCCEEDED', 'FAILED'].includes(workflowStatus) && [0, 1].includes(toolCalls));
  assert.deepEqual(Object.keys(verdict).sort(ordinalCompare), ['analysisId', 'branch', 'decision', 'gateStatus', 'projectKey', 'reason', 'sha']);
  assert.deepEqual([verdict.sha, verdict.projectKey, verdict.branch], [sha, SONAR_PROJECT, SONAR_BRANCH]);
  assert.ok(verdict.analysisId === null || validId(verdict.analysisId, ANALYSIS_ID));
  assert.ok([null, 'OK', 'ERROR', 'WARN', 'NONE'].includes(verdict.gateStatus));
  if (workflowStatus === 'FAILED') {
    assert.deepEqual([verdict.decision, verdict.reason], ['HOLD', 'OMEGA_UNVERIFIED']);
    assert.ok(toolCalls === 1 || (verdict.analysisId === null && verdict.gateStatus === null));
    return false;
  }
  assert.ok(workflowRunId && toolCalls === 1);
  if (verdict.decision === 'PASS') {
    assert.ok(verdict.analysisId && verdict.gateStatus === 'OK' && verdict.reason === 'EXACT_GREEN');
    return true;
  }
  assert.equal(verdict.decision, 'HOLD');
  assert.ok(['QUALITY_GATE_NOT_GREEN', 'SONAR_UNAVAILABLE', 'NO_EXACT_ANALYSIS', 'UNVERIFIED'].includes(verdict.reason));
  if (verdict.reason === 'QUALITY_GATE_NOT_GREEN') assert.ok(verdict.analysisId && ['ERROR', 'WARN', 'NONE'].includes(verdict.gateStatus));
  if (verdict.reason === 'NO_EXACT_ANALYSIS') assert.deepEqual([verdict.analysisId, verdict.gateStatus], [null, null]);
  assert.notEqual(verdict.gateStatus, 'OK');
  return false;
}

export function entranceHolds(mode, sourceGreen, sidecar, handoverModule) {
  if (mode !== 'WALL_LOCAL') return [];
  return [!sourceGreen && 'SOURCE_EXACT_GREEN_REQUIRED', sidecar?.status !== 'verified' && 'SIDECAR_UNVERIFIED',
    handoverModule !== 'ready' && 'HANDOVER_MODULE_UNAVAILABLE'].filter(Boolean);
}

const HANDOVER_PLANS = {
  PASS_OBSERVE: { choice: 'SUMMARY', check: 'one-clean-effect', holds: 0 },
  REPLAY_WITNESS: { choice: 'CROSSCHECK', check: 'one-effect-replay', holds: 0 },
  HOLD_REVIEW: { choice: 'MANUAL', check: 'durable-hold', holds: 1 },
};
const HANDOVER_WORDS = [...Object.values(HANDOVER_PLANS).map(plan => plan.choice), 'ABSTAIN'];
const MODEL_RUN_ID = /^workflow_run_[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/iu;

// Check provenance independently of the editor. The caller also checks the
// first-role receipt against the observed ledger. Only advisory fields travel to disk.
export function sanitizeHandover(raw, upstream, observationId) {
  const { schema, observationId: id, upstreamWorkflowRunId, workflowRunId, role, candidate, decision,
    guardStatus, modelCalls, latencyMs, source } = raw;
  assert.ok(validId(observationId, /^[A-Za-z0-9_.:-]{1,100}$/u));
  assert.deepEqual([schema, id, upstreamWorkflowRunId, role, source],
    [1, observationId, upstream.workflowRunId, 'handover-editor', 'omega-local-model']);
  assert.ok(validId(upstreamWorkflowRunId, MODEL_RUN_ID) && validId(workflowRunId, MODEL_RUN_ID) &&
    workflowRunId !== upstreamWorkflowRunId);
  assert.deepEqual([upstream.schema, upstream.observationId, upstream.source, upstream.modelId, upstream.status,
    upstream.validated, upstream.reasonCode, upstream.modelCalls],
    [1, observationId, source, MODEL_ID, 'ACCEPTED', true, 'INDEPENDENT_EVIDENCE_MATCH', 1]);
  assert.ok(int(upstream.latencyMs) && upstream.latencyMs <= ATTEMPT_LIMIT_MS);
  const { action, diagnostic, rawModelLabel } = upstream;
  assert.ok(typeof action === 'string' && Object.hasOwn(HANDOVER_PLANS, action) &&
    typeof rawModelLabel === 'string' && Object.hasOwn(ACTIONS, rawModelLabel) && ACTIONS[rawModelLabel] === action);
  const plan = HANDOVER_PLANS[action];
  assert.ok(diagnostic?.ok === true && diagnostic.check === plan.check);
  const matchesPlan = diagnostic.effectRows === 1 && diagnostic.holdRows === plan.holds;
  assert.ok(matchesPlan || (action === 'HOLD_REVIEW' && int(diagnostic.effectRows) && diagnostic.effectRows <= 2 &&
    int(diagnostic.holdRows) && diagnostic.holdRows >= 1));
  assert.ok([0, 1].includes(modelCalls) && (candidate === null || (modelCalls === 1 && HANDOVER_WORDS.includes(candidate))));
  if (guardStatus === 'ACCEPTED') {
    assert.ok(matchesPlan && modelCalls === 1 && candidate === plan.choice && decision === plan.choice);
  } else {
    assert.deepEqual([guardStatus, decision], ['WITHHELD', 'ABSTAIN']);
  }
  assert.ok(finite(latencyMs) && latencyMs <= HANDOVER_LIMIT_MS);
  return { schema, observationId: id, upstreamWorkflowRunId, workflowRunId, role, candidate, decision,
    guardStatus, modelCalls, latencyMs, source };
}

export function verifyTiming(rows, ledger, mode) {
  const start = rows[0], stop = rows.at(-1), traceStart = Date.parse(ledger[0].at);
  assert.equal(start?.kind, 'watch-start');
  assert.equal(stop?.kind, 'watch-stop');
  for (const [i, row] of rows.entries()) {
    assert.equal(row.seq, i + 1);
    assert.ok(finite(row.ms) && int(row.wall) && int(row.cpu?.user) && int(row.cpu?.system));
    if (i) {
      const prior = rows[i - 1];
      assert.ok(row.ms >= prior.ms && row.cpu.user >= prior.cpu.user && row.cpu.system >= prior.cpu.system);
    }
  }
  assert.ok(start.wall <= traceStart && stop.wall >= Date.parse(ledger.at(-1).at));
  const beats = rows.filter(row => row.kind === 'heartbeat');
  const clockStable = rows.every(row => Math.abs((row.wall - start.wall) - (row.ms - start.ms)) <= CLOCK_SKEW_MS);
  const chain = [start, ...beats, stop];
  const noGap = chain.slice(1).every((row, i) => row.ms - chain[i].ms <= GAP_MS && row.wall - chain[i].wall <= GAP_MS);
  const hours = [1, 2, 3, 4, 5, 6].map(hour => {
    const target = traceStart + hour * 60 * 60_000;
    const beat = beats.find(row => row.wall >= target && row.wall <= target + GAP_MS);
    return { hour, observed: !!beat, wall: beat?.wall ?? null, sidecar: beat?.sidecar?.status ?? null };
  });
  return { traceStart, hours, clockStable, noGap,
    continuousWallClock: mode === 'WALL_LOCAL' && clockStable && noGap && hours.every(h => h.observed) };
}

function sidecarIsVerified(sample, pin) {
  assert.ok(sample && sample.pid === pin.pid && ['verified', 'unverified', 'absent'].includes(sample.status));
  if (sample.status !== 'verified') return false;
  assert.ok(int(sample.startTicks) && sample.startTicks > 0 && int(sample.cpuTicks) && int(sample.sessionId) && sample.sessionId > 0);
  return true;
}

async function recheckSonar(requested, sha, integrated) {
  if (!requested || sha === null) return null;
  const { verifySonarGate } = await import('./gate/exact-sonar.mjs');
  const verdict = sonarVerdict(await verifySonarGate({ ...sourceSubject(sha), scope: 'branch' }), sha);
  const comparison = integrated.decision === 'NOT_REQUESTED' ? 'NO_INTEGRATED_QUERY' :
    !integrated.analysisId || !verdict.analysisId ? 'ANALYSIS_NOT_COMPARABLE' :
    integrated.analysisId !== verdict.analysisId ? 'DIFFERENT_ANALYSIS' :
    integrated.gateStatus === verdict.gateStatus ? 'SAME_ANALYSIS_AND_STATUS' : 'SAME_ANALYSIS_STATUS_DIFFERS';
  return { ...verdict, checkedAt: new Date().toISOString(), subject: 'public-source', comparison };
}

export function verifyHandovers(rows, attempts, samples, pin, workflowIds) {
  const handovers = rows.filter(row => row.kind === 'handover');
  assert.equal(handovers.length, pin.mode === 'FAST_OFFLINE' ? 0 : HANDOVER_ORDINALS.length);
  const advisories = handovers.map((row, i) => {
    assert.deepEqual(Object.keys(row).sort(ordinalCompare), ['cpu', 'durationMs', 'kind', 'minute', 'ms', 'observationId',
      'ordinal', 'parentPid', 'result', 'seq', 'sidecar', 'status', 'wall']);
    const ordinal = HANDOVER_ORDINALS[i];
    const index = samples.findIndex(s => s.ordinal === ordinal);
    const sample = samples[index], end = attempts[index * 2 + 1];
    const next = attempts[index * 2 + 2] ?? rows.at(-1);
    assert.deepEqual([row.ordinal, row.minute, row.observationId], [ordinal, sample.minute, sample.observationId]);
    const boundary = sample.nextBoundaryWall;
    assert.ok(row.seq > end.seq && row.seq < next.seq && row.wall >= end.wall && row.wall <= boundary &&
      row.durationMs === row.ms - end.ms && row.durationMs <= HANDOVER_LIMIT_MS, 'handover outside its observation window');
    const after = sidecarIsVerified(row.sidecar, pin);
    const stable = after && row.sidecar.startTicks === end.sidecar.startTicks && row.sidecar.sessionId === end.sidecar.sessionId &&
      row.sidecar.cpuTicks >= end.sidecar.cpuTicks;
    const { status, result } = row;
    if (pin.handoverModule !== 'ready') assert.equal(status, 'unavailable');
    else if (sample.state !== 'MODEL_AGREED') assert.equal(status, 'upstream-not-validated');
    else assert.ok(['valid', 'invalid', 'failed'].includes(status));
    if (status !== 'valid') assert.equal(result, null);
    else {
      assert.deepEqual(result, sanitizeHandover(result, end.result, sample.observationId));
      assert.ok(result.latencyMs <= row.durationMs + 1 && !workflowIds.has(result.workflowRunId), 'misbound or reused handover workflow');
      workflowIds.add(result.workflowRunId);
    }
    return { ordinal, observationId: sample.observationId, status, attempted: ['valid', 'invalid', 'failed'].includes(status),
      actual: status === 'valid' && stable && result.modelCalls === 1, result };
  });
  const actual = advisories.filter(a => a.actual).length;
  return { advisoryOnly: true, expected: HANDOVER_ORDINALS.length, attempted: advisories.filter(a => a.attempted).length,
    valid: advisories.filter(a => a.status === 'valid').length, actual,
    abstained: advisories.filter(a => a.result?.decision === 'ABSTAIN').length,
    evidenced: actual === HANDOVER_ORDINALS.length, advisories };
}

export function assertLocalWatchPin(pin) {
  assert.match(pin.sha, SHA);
  assert.equal(pin.modelId, MODEL_ID);
  assert.equal(pin.endpoint, ENDPOINT);
  assert.equal(pin.provider, PROVIDER);
  assert.equal(pin.modelSha256, MODEL_HASH);
  assert.match(pin.configSha256, HASH);
  assertRuntimeBinaryPin(pin.binarySha256);
  assert.ok(int(pin.pid) && pin.pid > 1 && pin.pid !== pin.parentPid);
  assert.equal(pin.sidecarBuild, 'CPU_ONLY');
  sidecarIsVerified(pin.entranceSidecar, pin);
  assert.ok(['ready', 'unavailable'].includes(pin.handoverModule));
}

function assertWatchSchema(schema) {
  assert.ok(schema === 2 || schema === 3, 'unsupported watch schema');
}

export function assertAttemptWork(schema, start, traceDir) {
  assertWatchSchema(schema);
  if (schema === 2) {
    assert.ok(!Object.hasOwn(start, 'workRef'));
    assert.equal(start.workDir, traceDir);
  } else {
    // Logical identity only. The checker selects the real directory independently.
    assert.ok(!Object.hasOwn(start, 'workDir'));
    assert.equal(start.workRef, 'trace');
  }
}

export async function checkWatch(dir, { sourceGate = false } = {}) {
  outsideRepo(dir);
  assert.equal(realpathSync(dir), dir);
  const pin = json(join(dir, 'watch.json'));
  const { mode, sha } = pin;
  const local = mode !== 'FAST_OFFLINE';
  assertWatchSchema(pin.schema);
  assert.ok(['FAST_OFFLINE', 'FAST_LOCAL', 'WALL_LOCAL'].includes(mode));
  assert.equal(typeof sourceGate, 'boolean');
  assert.ok(int(pin.parentPid) && pin.parentPid > 1);
  if (local) {
    assertLocalWatchPin(pin);
  } else {
    assert.equal(sha, null);
    assert.equal(pin.entranceSidecar, null);
    assert.equal(pin.handoverModule, 'not-requested');
    assert.deepEqual(pin.sourceSonarGate, notRequested());
  }
  assert.deepEqual(pin.runtime, await runtimePin(sha));
  if (pin.handoverModule === 'ready') assert.match(pin.runtime[HANDOVER], HASH);
  const gate = pin.sourceSonarGate;
  const sourceGreen = verifySourceReceipt(gate, sha);
  if (mode === 'WALL_LOCAL') assert.notEqual(gate.decision, 'NOT_REQUESTED');
  const holds = entranceHolds(mode, sourceGreen, pin.entranceSidecar, pin.handoverModule);
  assert.deepEqual(pin.entranceHolds, holds);
  const traceDir = join(dir, 'trace');
  if (holds.length) {
    for (const path of [traceDir, join(dir, 'triage.jsonl')]) assert.equal(lstatSync(path, { throwIfNoEntry: false }), undefined);
    return { mode, sha, trace: null, entranceHolds: holds, wallLocalQualified: false,
      traceClockComplete: false, sampledModelWorkEvidenced: false, cooperativeTwoRoleEvidence: null,
      sidecarBuild: pin.sidecarBuild, entranceSidecar: pin.entranceSidecar, handoverModule: pin.handoverModule,
      sourceSonarGate: gate, sourceSonarRecheck: await recheckSonar(sourceGate, sha, gate),
      privateRepairStatus: 'NOT_ATTEMPTED', privatePatch: 'NOT_ATTEMPTED', candidateApproval: 'NOT_APPROVED', published: false };
  }
  for (const key of ['business.db-journal', 'business.db-wal', 'business.db-shm'])
    assert.equal(lstatSync(join(traceDir, key), { throwIfNoEntry: false }), undefined);
  for (const key of ['business.db', 'events.jsonl', 'manifest.json', ...SOURCES.map(name => `inputs/${name}`)])
    checkSize(lstatSync(regular(join(traceDir, key))), key === 'manifest.json' ? SMALL_JSON_LIMIT : RELEASE_LIMIT);
  const ledger = readJournal(join(traceDir, 'events.jsonl'));
  const rows = readJournal(join(dir, 'triage.jsonl'));
  assert.deepEqual(json(join(traceDir, 'manifest.json')).sources, Object.fromEntries(SOURCES.map(name => [name, pin.runtime[name]])));
  const trace = await checkLong(traceDir);
  assert.equal(trace.qualifying, mode === 'WALL_LOCAL');
  assert.ok(rows.every(row => row.parentPid === pin.parentPid));
  assert.ok(rows.slice(1, -1).every(row => ['heartbeat', 'attempt-start', 'attempt-end', 'handover'].includes(row.kind)));
  assert.equal(rows[0].pinHash, await hashFile(join(dir, 'watch.json')));
  assert.deepEqual(rows[0].sidecar, pin.entranceSidecar);
  if (gate.decision !== 'NOT_REQUESTED') assert.ok(Date.parse(gate.checkedAt) <= rows[0].wall);
  assert.equal(rows.at(-1).traceRunId, trace.runId);
  assert.equal(rows.at(-1).pinsRechecked, true);
  for (const name of ['events.jsonl', 'business.db', 'manifest.json'])
    assert.equal(rows.at(-1).traceHashes[name], await hashFile(join(traceDir, name)));
  const timing = verifyTiming(rows, ledger, mode);
  const endpoints = rows.filter(row => ['watch-start', 'heartbeat', 'watch-stop'].includes(row.kind));
  const sidecar = local && endpoints.every(row => sidecarIsVerified(row.sidecar, pin));
  const attempts = rows.filter(row => row.kind.startsWith('attempt-'));
  assert.equal(attempts.length, local ? 2 * SAMPLES.length : 0, 'missing or duplicated attempts');
  const workflowIds = new Set(ledger.filter(row => row.kind === 'batch-drained').map(row => row.executionId));
  if (gate.workflowRunId) {
    assert.ok(!workflowIds.has(gate.workflowRunId), 'reused source-gate workflow id');
    workflowIds.add(gate.workflowRunId);
  }
  let lastTicks = null, providerStable = sidecar;
  for (const row of rows) {
    if (row.sidecar === undefined) continue;
    if (!local) { assert.equal(row.sidecar, null); continue; }
    if (!sidecarIsVerified(row.sidecar, pin)) { providerStable = false; continue; }
    if (lastTicks && (row.sidecar.startTicks !== lastTicks.startTicks || row.sidecar.sessionId !== lastTicks.sessionId ||
        row.sidecar.cpuTicks < lastTicks.cpuTicks)) providerStable = false;
    lastTicks = row.sidecar;
  }
  const samples = local ? SAMPLES.map(([ordinal, minute], i) => {
    const [start, end] = attempts.slice(i * 2, i * 2 + 2);
    assert.deepEqual([start.kind, end.kind, start.ordinal, end.ordinal, start.minute, end.minute],
      ['attempt-start', 'attempt-end', ordinal, ordinal, minute, minute]);
    const { observation, drain } = observationFromLedger(ledger, ordinal, minute, { includeMaterial: pin.schema >= 3 });
    assertAttemptWork(pin.schema, start, traceDir);
    assert.deepEqual(start.observation, observation);
    assert.equal(start.drainSeq, drain.seq);
    assert.equal(end.observationId, observation.observationId);
    const durationMs = end.ms - start.ms;
    assert.ok(end.seq > start.seq && durationMs <= ATTEMPT_LIMIT_MS && end.durationMs === durationMs);
    const drainWall = Date.parse(drain.at);
    const nextTraceBoundary = ledger.find(e => e.seq > drain.seq && (e.kind === 'release' || e.kind === 'run-stop'));
    assert.ok(start.wall >= drainWall && end.wall >= start.wall && end.wall <= Date.parse(nextTraceBoundary?.at),
      'attempt not between drain and next trace boundary');
    if (mode === 'WALL_LOCAL') {
      const due = minute * WALL_MINUTE_MS;
      assert.ok(drain.elapsedMs >= due && drain.elapsedMs <= due + DRAIN_LIMIT_MS &&
        start.wall >= drainWall && start.wall <= drainWall + CLOCK_SKEW_MS &&
        end.wall <= timing.traceStart + due + DRAIN_LIMIT_MS + ATTEMPT_LIMIT_MS + CLOCK_SKEW_MS,
      'selected observation outside its wall-clock window');
    }
    const before = sidecarIsVerified(start.sidecar, pin), after = sidecarIsVerified(end.sidecar, pin);
    let view;
    if (end.result === null) {
      assert.ok(!before || start.sidecar.startTicks !== rows[0].sidecar.startTicks);
      view = { state: start.sidecar.status === 'absent' ? 'PROVIDER_ABSENT' : 'PROVIDER_UNVERIFIED', sampled: false };
    } else {
      assert.ok(before && start.sidecar.startTicks === rows[0].sidecar.startTicks);
      view = classifyResult(end.result, observation, { requireMaterial: pin.schema >= 3 });
      assert.ok(end.result.latencyMs <= durationMs + 1);
      const id = end.result.workflowRunId;
      if (id !== null) { assert.ok(!workflowIds.has(id), 'reused Omega workflow id'); workflowIds.add(id); }
      if (!after || end.sidecar.startTicks !== start.sidecar.startTicks || end.sidecar.cpuTicks < start.sidecar.cpuTicks)
        view = { ...view, state: 'PROVIDER_UNVERIFIED', sampled: false };
    }
    return { ordinal, minute, observationId: observation.observationId, drainElapsedMs: drain.elapsedMs,
      startedAt: new Date(start.wall).toISOString(), workflowRunId: end.result?.workflowRunId ?? null,
      modelCalls: end.result?.modelCalls ?? 0, rawModelLabel: end.result?.rawModelLabel ?? null,
      action: end.result?.action ?? null, reasonCode: end.result?.reasonCode ?? null,
      diagnostic: end.result?.diagnostic ?? null, durationMs, nextBoundaryWall: Date.parse(nextTraceBoundary.at), ...view };
  }) : [];
  // Schema 3 independently reopens the final ledger, not just its recorded diagnostic flag.
  // The 97 scheduled synthetic intents are immutable after issuance; v2 has no such per-sample claim.
  if (pin.schema >= 3) for (const sample of samples) {
    if (sample.reasonCode !== 'INDEPENDENT_EVIDENCE_MATCH') continue;
    const { observation } = observationFromLedger(ledger, sample.ordinal, sample.minute);
    const wanted = await referenceMaterial(traceDir, observation);
    assert.deepEqual(sample.diagnostic, checkScopedDatabase(join(traceDir, 'business.db'), wanted, sample.action),
      'recorded per-sample diagnostic does not match independent end readback');
  }
  const final = samples.at(-1), firstSidecar = rows[0].sidecar, lastSidecar = rows.at(-1).sidecar;
  const cpuWork = providerStable && lastSidecar.cpuTicks > firstSidecar.cpuTicks;
  const cooperativeTwoRoleEvidence = verifyHandovers(rows, attempts, samples, pin, workflowIds);
  const sampledModelWorkEvidenced = local && cpuWork && samples.every(s => s.sampled);
  const { nextBoundaryWall: _boundary, ...finalObservedWork } = final ?? {};
  return { mode, sha, trace, traceClockComplete: timing.continuousWallClock, entranceHolds: holds,
    wallLocalQualified: timing.continuousWallClock && sourceGreen && sampledModelWorkEvidenced && cooperativeTwoRoleEvidence.evidenced,
    heartbeat: { noGap: timing.noGap, clockStable: timing.clockStable, hours: timing.hours, providerStable },
    sampledModelWorkEvidenced, handoverModule: pin.handoverModule, cooperativeTwoRoleEvidence,
    samples: samples.map(({ nextBoundaryWall, ...sample }) => sample),
    model: local ? { id: pin.modelId, endpoint: pin.endpoint, provider: pin.provider, pid: pin.pid,
      sidecarBuild: pin.sidecarBuild, binarySha256: pin.binarySha256, configSha256: pin.configSha256, modelSha256: pin.modelSha256,
      corpusSha256: pin.runtime['data/trace.csv'], startCpuTicks: firstSidecar.cpuTicks ?? null,
      endCpuTicks: lastSidecar.cpuTicks ?? null } : null,
    parentPid: pin.parentPid, parentCpuMicros: rows.at(-1).cpu,
    finalObservedWork: final ? finalObservedWork : null, privateRepairStatus: 'NOT_ATTEMPTED', privatePatch: 'NOT_ATTEMPTED',
    sourceSonarGate: gate, sourceSonarRecheck: await recheckSonar(sourceGate, sha, gate),
    candidateApproval: 'NOT_APPROVED', published: false };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [dir, ...flags] = process.argv.slice(2);
  try {
    assert.ok(dir && (flags.length === 0 || (flags.length === 1 && flags[0] === '--source-gate')),
      'usage: node triage-watch-check.mjs ABS_RUN_DIR [--source-gate]');
    const report = await checkWatch(dir, { sourceGate: flags.length === 1 });
    console.log(JSON.stringify(report, null, 2));
    if (report.mode === 'WALL_LOCAL' && !report.wallLocalQualified) process.exitCode = 1;
  } catch (error) {
    console.error(`Watch evidence rejected: ${error.message}`);
    process.exitCode = 1;
  }
}
