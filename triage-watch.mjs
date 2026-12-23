import assert from 'node:assert/strict';
import { closeSync, fsyncSync, lstatSync, mkdirSync, openSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { HeartbeatWriteError, startHeartbeat, WALL_MINUTE_MS } from './long-contract.js';
import {
  assertModelPins, checkWatch, classifyResult, CLOCK_SKEW_MS, DRAIN_LIMIT_MS, ENDPOINT, entranceHolds, HANDOVER,
  HANDOVER_ORDINALS, hashFile, INTERVAL_MS, MODEL_ID, notRequested, outsideRepo, PROVIDER,
  readConfig, runtimePin, sampleSidecar, SAMPLES, sanitizeHandover, sonarVerdict, sourceSubject, verifySourceReceipt
} from './triage-watch-check.mjs';

function syncDir(path) {
  const fd = openSync(path, 'r');
  try { fsyncSync(fd); } finally { closeSync(fd); }
}

async function runSourceGate(sha) {
  const expected = Object.freeze({ ...sourceSubject(sha), scope: 'branch' });
  let observed, toolCalls = 0, workflowRunId = null, succeeded = false;
  try {
    const { AgentWorkflowRunner, defineWorkflow, OmegaRuntime, toolStep } = await import('@future-agi/omega-core');
    const { InMemoryMemoryStore } = await import('@future-agi/omega-memory');
    const { tool } = await import('@future-agi/omega-sdk');
    const { SONAR_WORKFLOW_TIMEOUT_MS, verifySonarGate } = await import('./gate/exact-sonar.mjs');
    const verify = tool({ name: 'verify_exact_public_source',
      description: 'Reads the public Sonar gate for the immutable source revision only.', inputSchema: { type: 'object' },
      async execute() {
        assert.equal(toolCalls, 0, 'duplicate source query');
        toolCalls++;
        observed = sonarVerdict(await verifySonarGate(expected), sha);
        return observed;
      } });
    const workflow = defineWorkflow({ name: 'ExactPublicSourceGate', steps: [toolStep('SourceGate', verify, { inputFrom: 'input' })] });
    const runtime = new OmegaRuntime({ memory: new InMemoryMemoryStore(), journal: false, autoTracing: false });
    for (const t of workflow.tools) runtime.tools.register(t);
    const runner = new AgentWorkflowRunner({ runtime, journal: false, onEvent(event) {
      workflowRunId ??= event.workflowRunId ?? null;
    } });
    const result = await runner.run(workflow.workflow, {
      input: expected, signal: AbortSignal.timeout(SONAR_WORKFLOW_TIMEOUT_MS)
    });
    succeeded = result.status === 'succeeded' && result.id === workflowRunId && toolCalls === 1 && !!observed;
    workflowRunId = result.id ?? workflowRunId;
  } catch { /* No exception text, request data or transport details in evidence. */ }
  const verdict = observed ?? sonarVerdict(null, sha);
  return { ...verdict, ...(succeeded ? {} : { decision: 'HOLD', reason: 'OMEGA_UNVERIFIED' }),
    subject: 'public-source', privatePatch: 'NOT_ATTEMPTED', workflowRunId,
    workflowStatus: succeeded ? 'SUCCEEDED' : 'FAILED', toolCalls, checkedAt: new Date().toISOString() };
}

function hasLoopbackProxyExclusion() {
  // Read only routing switches, never proxy credentials/URLs. Do not mutate settings.
  const usesProxy = process.env.NODE_USE_ENV_PROXY === '1' || process.execArgv.includes('--use-env-proxy') ||
    /(?:^|[\s"'])--use-env-proxy(?:$|[\s"'])/.test(process.env.NODE_OPTIONS ?? '');
  if (!usesProxy) return true;
  const excludesLoopback = value => value?.split(',').some(entry => ['127.0.0.1', '127.0.0.1:18092'].includes(entry.trim()));
  // If both spellings are set, require both to be safe regardless of precedence.
  const exclusions = [process.env.no_proxy, process.env.NO_PROXY].filter(value => value);
  return exclusions.length > 0 && exclusions.every(excludesLoopback);
}

async function run(dir, mode, configPath, querySource) {
  outsideRepo(dir);
  const parent = dirname(dir);
  assert.equal(realpathSync(parent), parent, 'use a canonical run-directory parent');
  const config = configPath ? await readConfig(configPath) : null;
  if (config) assertModelPins(config);
  const sha = config?.sha ?? null;
  const runtime = await runtimePin(sha);
  mkdirSync(dir, { mode: 0o700 });
  syncDir(parent);
  const workDir = join(dir, 'trace');
  const pinPath = join(dir, 'watch.json');
  // Gate evidence is produced and synced before either the watch origin or LONG schedule.
  const sourceSonarGate = querySource ? await runSourceGate(sha) : notRequested();
  const sourceGreen = verifySourceReceipt(sourceSonarGate, sha);
  let review;
  if (runtime[HANDOVER]) {
    try {
      const loaded = await import('./handover/review.mjs');
      if (typeof loaded.reviewVerifiedHandover === 'function') review = loaded.reviewVerifiedHandover;
    } catch { /* Missing/unloadable module is not cooperative work. */ }
  }
  const handoverModule = !config ? 'not-requested' : review ? 'ready' : 'unavailable';
  const loopbackDirect = !config || hasLoopbackProxyExclusion();
  const initial = config && !loopbackDirect ? { status: 'unverified', pid: config.pid } : sampleSidecar(config);
  const holds = entranceHolds(mode, sourceGreen, initial, handoverModule);
  const pin = { schema: 3, mode, sha, runtime, node: process.version, parentPid: process.pid,
    sourceSonarGate, handoverModule, entranceSidecar: initial, entranceHolds: holds,
    ...(config && { pid: config.pid, modelId: MODEL_ID, endpoint: ENDPOINT, provider: PROVIDER, sidecarBuild: 'CPU_ONLY',
      modelSha256: config.modelSha256, configSha256: config.configSha256, binarySha256: config.binarySha256 }) };
  const pinFd = openSync(pinPath, 'wx', 0o400);
  try {
    writeFileSync(pinFd, `${JSON.stringify(pin, null, 2)}\n`);
    fsyncSync(pinFd);
  } finally { closeSync(pinFd); }
  syncDir(dir);
  if (holds.length) return checkWatch(dir);
  const cloud = config && process.env.RETRYLEDGER_CLOUD === '1'
    ? (await import('./triage/cloud.mjs')).cloudJournal(join(parent, 'cloud.jsonl'), sha) : null;
  const { runLong } = await import('./long.js');
  const native = config ? await import('./triage/investigate.mjs') : null;
  if (native) assert.equal(native.localModelIdentity, MODEL_ID);
  const probe = () => loopbackDirect ? sampleSidecar(config) : initial;
  const pinHash = await hashFile(pinPath);
  const fd = openSync(join(dir, 'triage.jsonl'), 'ax', 0o600);
  let seq = 0, heartbeat;
  const origin = performance.now();
  const record = (kind, data, since) => {
    const ms = performance.now() - origin;
    const row = { ...data, kind, seq: ++seq, parentPid: process.pid, ms,
      wall: Date.now(), cpu: process.cpuUsage(), ...(since === undefined ? {} : { durationMs: ms - since }) };
    writeFileSync(fd, `${JSON.stringify(row)}\n`);
    fsyncSync(fd);
    return row;
  };
  try {
    record('watch-start', { pinHash, sidecar: initial });
    syncDir(dir);
    heartbeat = startHeartbeat(() => record('heartbeat', { sidecar: probe() }), INTERVAL_MS);
    const { signal } = heartbeat;
    const trace = await runLong(workDir, {
      signal, fast: mode !== 'WALL_LOCAL', observeOrdinals: SAMPLES.map(([ordinal]) => ordinal),
      afterObservation: native ? async ({ ordinal, observation, drain, workDir: verifiedDir }) => {
        assert.equal(verifiedDir, workDir);
        assert.equal(realpathSync(verifiedDir), verifiedDir);
        const witness = join(verifiedDir, 'business.db');
        assert.ok(realpathSync(witness) === witness && lstatSync(witness).isFile());
        const minute = drain.minute;
        assert.ok(SAMPLES.some(([expected, offset]) => expected === ordinal && offset === minute));
        const sidecar = probe();
        const start = record('attempt-start', { ordinal, minute, observation, workRef: 'trace', drainSeq: drain.seq, sidecar });
        // Native inference only: no injected provider, substitute results, repair, or retry.
        const inWindow = mode !== 'WALL_LOCAL' || (drain.elapsedMs >= minute * WALL_MINUTE_MS &&
          drain.elapsedMs <= minute * WALL_MINUTE_MS + DRAIN_LIMIT_MS && start.wall >= Date.parse(drain.at) &&
          start.wall <= Date.parse(drain.at) + CLOCK_SKEW_MS);
        // Await in-flight, time-limited model work rather than racing it and leaving it behind.
        const result = inWindow && initial.status === 'verified' && sidecar.status === 'verified' && initial.startTicks === sidecar.startTicks
          ? await native.investigateObservation({ observation, workDir: verifiedDir }) : null;
        signal.throwIfAborted();
        const end = record('attempt-end', { ordinal, minute, observationId: observation.observationId,
          sidecar: probe(), result }, start.ms);
        if (HANDOVER_ORDINALS.includes(ordinal)) {
          let status = 'unavailable', advisory = null;
          if (review) {
            const validated = result && classifyResult(result, observation, { requireMaterial: pin.schema >= 3 }).state === 'MODEL_AGREED' &&
              end.sidecar.status === 'verified' && end.sidecar.startTicks === sidecar.startTicks && end.sidecar.cpuTicks >= sidecar.cpuTicks;
            status = 'upstream-not-validated';
            if (validated) {
              // Pass the same native receipt, including its independent witness. No retry or fallback.
              status = 'failed';
              try {
                const raw = await review({ upstream: result, observationId: observation.observationId });
                status = 'invalid';
                advisory = sanitizeHandover(raw, result, observation.observationId);
                status = 'valid';
              } catch { /* No raw advisory or provider error in evidence. */ }
            }
          }
          signal.throwIfAborted();
          record('handover', { ordinal, minute, observationId: observation.observationId, status, result: advisory,
            sidecar: probe() }, end.ms);
        }
        if (cloud) {
          const verified = result && classifyResult(result, observation, { requireMaterial: true }).state === 'MODEL_AGREED';
          cloud.enqueue(ordinal, observation, verified ? result.action : null, HANDOVER_ORDINALS.includes(ordinal));
        }
      } : undefined
    });
    signal.throwIfAborted();
    assert.deepEqual(await runtimePin(sha), runtime, 'runtime changed during watch');
    signal.throwIfAborted();
    if (config) assert.deepEqual(await readConfig(configPath), config, 'sidecar inputs changed during watch');
    const traceHashes = {};
    for (const name of ['events.jsonl', 'business.db', 'manifest.json']) {
      signal.throwIfAborted();
      traceHashes[name] = await hashFile(join(workDir, name));
    }
    signal.throwIfAborted();
    heartbeat.stop();
    record('watch-stop', { traceRunId: trace.runId, pinsRechecked: true, traceHashes, sidecar: probe() });
    syncDir(workDir);
    syncDir(dir);
    await cloud?.finish();
  } finally {
    heartbeat?.stop();
    // A cleanup error must not mask the heartbeat failure reported by the CLI.
    try { closeSync(fd); } finally { heartbeat?.signal.throwIfAborted(); }
  }
  return checkWatch(dir);
}

const [dir, flag, config, ...rest] = process.argv.slice(2);
try {
  assert.ok(dir && ((!flag && !config && !rest.length) || (['--fast-local', '--wall-local'].includes(flag) && config &&
    (!rest.length || (flag === '--fast-local' && rest.length === 1 && rest[0] === '--source-gate')))),
  'usage: node triage-watch.mjs ABS_NEW_RUN_DIR [--fast-local ABS_SIDECAR_CONFIG [--source-gate] | --wall-local ABS_SIDECAR_CONFIG]');
  const mode = flag === '--wall-local' ? 'WALL_LOCAL' : flag === '--fast-local' ? 'FAST_LOCAL' : 'FAST_OFFLINE';
  const report = await run(dir, mode, config, mode === 'WALL_LOCAL' || rest.length === 1);
  console.log(JSON.stringify(report, null, 2));
  if (mode === 'WALL_LOCAL' && !report.wallLocalQualified) process.exitCode = 1;
} catch (error) {
  console.error(error instanceof HeartbeatWriteError ? 'HEARTBEAT_WRITE_FAILED' : `Watch failed or evidence rejected: ${error.message}`);
  process.exitCode = 1;
}
