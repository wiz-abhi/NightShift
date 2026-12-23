import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { openSink } from '../src/sink.js';
import { inspect, verifyLabels } from '../src/verify.js';

const receiptWorker = new URL('./receipt-worker.mjs', import.meta.url);
const precommitWorker = new URL('../fixtures/precommit-child.js', import.meta.url);
const first = {
  source: 'benchmark',
  eventId: 'event-1',
  intentId: 'intent-1',
  orderId: 'shared-order',
  items: [{ sku: 'A', units: 1 }, { sku: 'B', units: 2 }]
};
const second = { ...first, eventId: 'event-2', intentId: 'intent-2' };
const alternate = { ...first, eventId: 'alternate-event-1', items: [...first.items].reverse() };

function start(script, cwd, args = []) {
  const child = fork(script, args, {
    cwd, execArgv: [], stdio: ['ignore', 'pipe', 'pipe', 'ipc']
  });
  let stdout = '';
  let stderr = '';
  let spawnError;
  child.stdout.setEncoding('utf8').on('data', chunk => { stdout += chunk; });
  child.stderr.setEncoding('utf8').on('data', chunk => { stderr += chunk; });
  child.on('error', error => { spawnError = error; });
  const messages = [];
  child.on('message', message => messages.push(message));
  const timer = setTimeout(() => child.kill('SIGKILL'), 15_000);
  const closed = new Promise(resolve => {
    child.once('close', (code, signal) => {
      clearTimeout(timer);
      resolve({ code, signal, stdout, stderr, spawnError });
    });
  });
  return {
    pid: child.pid,
    send: message => child.send(message),
    kill: () => child.kill('SIGKILL'),
    closed,
    async phase(name) {
      const seen = messages.find(message => message.phase === name);
      if (seen) return seen;
      let listener;
      const observed = new Promise(resolve => {
        listener = message => {
          if (message.phase === name) resolve(message);
        };
        child.on('message', listener);
      });
      try {
        return await Promise.race([observed, closed.then(outcome => {
          throw new Error(`Worker exited before ${name}: ${JSON.stringify(outcome)}`);
        })]);
      } finally { child.off('message', listener); }
    }
  };
}

async function withProcesses(run) {
  const children = [];
  try {
    return await run((...args) => {
      const worker = start(...args);
      children.push(worker);
      return worker;
    });
  } finally {
    for (const child of children) child.kill();
    await Promise.all(children.map(child => child.closed));
  }
}

async function completed(worker) {
  const { dispositions } = await worker.phase('finished');
  const outcome = await worker.closed;
  assert.equal(outcome.code, 0, JSON.stringify(outcome));
  return dispositions;
}

async function killed(worker, selfKilled) {
  const outcome = await worker.closed;
  // Windows reports the fixture's self-SIGKILL as process exit code 1.
  const expected = selfKilled && process.platform === 'win32'
    ? { code: 1, signal: null }
    : { code: null, signal: 'SIGKILL' };
  assert.deepEqual({ code: outcome.code, signal: outcome.signal }, expected, JSON.stringify(outcome));
  return outcome;
}

function verify(file, intents, events) {
  const counts = verifyLabels(file, intents);
  const { labels, envelopes } = inspect(file);
  assert.deepEqual(
    envelopes.map(({ eventId, source }) => [source, eventId]).sort(),
    events.map(({ eventId, source }) => [source, eventId]).sort()
  );
  for (const envelope of envelopes) {
    const { intentId } = JSON.parse(envelope.material);
    const label = labels.find(row => row.source === envelope.source && row.intentId === intentId);
    assert.equal(envelope.held, 0);
    assert.equal(envelope.material, label?.material);
    assert.equal(envelope.hash, label?.hash);
  }
  return { ...counts, holds: 0 };
}

async function concurrentDuplicates({ dir, file, workers, spawn }) {
  openSink(file).close();
  const children = Array.from({ length: workers }, () => spawn(receiptWorker, dir, [file]));
  await Promise.all(children.map(child => child.phase('ready')));

  const started = performance.now();
  children.forEach((child, index) => child.send({
    receipts: [{ ...(index % 2 === 0 ? first : alternate), attempt: index + 1 }]
  }));
  const dispositions = (await Promise.all(children.map(completed))).flat();
  const elapsedMs = performance.now() - started;
  assert.deepEqual(dispositions.toSorted((a, b) => a.localeCompare(b, 'en')), ['CREATED', ...Array(workers - 1).fill('REPLAY')]);
  assert.equal(new Set(children.map(child => child.pid)).size, workers);
  return {
    workers: children.map((child, index) => ({ pid: child.pid, disposition: dispositions[index] })),
    elapsedMs,
    durableState: verify(file, [first], [first, alternate])
  };
}

async function recover({ dir, file, spawn }, boundary) {
  const started = performance.now();
  const beforeCommit = boundary === 'beforeCommit';
  const faulted = beforeCommit
    ? spawn(precommitWorker, dir, [JSON.stringify(first)])
    : spawn(receiptWorker, dir, [file]);
  if (!beforeCommit) {
    await faulted.phase('ready');
    faulted.send({ receipts: [first], crash: true });
    await faulted.phase('committed');
    faulted.kill();
  }
  const outcome = await killed(faulted, beforeCommit);
  if (beforeCommit) assert.equal(outcome.stdout, 'pending label and envelope before COMMIT\n');
  const faultMs = performance.now() - started;

  const recoveryStarted = performance.now();
  // A writable connection can recover a hot rollback journal before read-only inspection.
  openSink(file).close();
  const expectedBefore = beforeCommit ? [] : [first];
  const beforeRetry = verify(file, expectedBefore, expectedBefore);
  const resumed = spawn(receiptWorker, dir, [file]);
  await resumed.phase('ready');
  resumed.send({ receipts: [{ ...first, attempt: 2 }, second] });
  const dispositions = await completed(resumed);
  assert.notEqual(faulted.pid, resumed.pid);
  assert.deepEqual(dispositions, [beforeCommit ? 'CREATED' : 'REPLAY', 'CREATED']);
  const durableState = verify(file, [first, second], [first, second]);
  return {
    faultedPid: faulted.pid, resumedPid: resumed.pid,
    exit: { code: outcome.code, signal: outcome.signal },
    faultMs, recoveryMs: performance.now() - recoveryStarted,
    beforeRetry, dispositions, durableState
  };
}

function summarize(samples, field) {
  const sorted = samples.map(sample => sample[field]).sort((a, b) => a - b);
  const percentile = fraction => sorted[Math.ceil(sorted.length * fraction) - 1];
  return { min: sorted[0], p50: percentile(0.5), p95: percentile(0.95), max: sorted.at(-1) };
}

function integer(value, name, min, max) {
  const parsed = Number(value);
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
    throw new Error(`${name} must be an integer between ${min} and ${max}`);
  }
  return parsed;
}

async function main() {
  const { values } = parseArgs({
    options: {
      iterations: { type: 'string', default: '5' },
      workers: { type: 'string', default: '4' }
    }
  });
  const iterations = integer(values.iterations, '--iterations', 1, 100);
  const workers = integer(values.workers, '--workers', 2, 32);
  const scenarios = [
    ['concurrentDuplicates', concurrentDuplicates, ['elapsedMs']],
    ['crashBeforeCommit', context => recover(context, 'beforeCommit'), ['faultMs', 'recoveryMs']],
    ['crashAfterCommitBeforeAck', context => recover(context, 'afterCommit'), ['faultMs', 'recoveryMs']]
  ];
  const results = {};
  const root = await mkdtemp(join(tmpdir(), 'nightshift-sqlite-'));
  try {
    for (const [name, run, timingFields] of scenarios) {
      const samples = [];
      for (let index = 0; index < iterations; index++) {
        const dir = await mkdtemp(join(root, `${name}-`));
        const file = join(dir, 'business.db');
        samples.push(await withProcesses(spawn => run({ dir, file, workers, spawn })));
      }
      const timing = Object.fromEntries(timingFields.map(field => [field, summarize(samples, field)]));
      results[name] = { timing, samples };
    }
  } finally { await rm(root, { recursive: true, force: true }); }

  console.log(JSON.stringify({
    node: process.version, sqlite: process.versions.sqlite, platform: process.platform,
    arch: process.arch, iterations, workers, scenarios: results
  }, null, 2));
}

await main();
