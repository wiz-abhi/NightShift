import { readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { renderDashboard } from './dashboard-view.mjs';

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const isCount = value => Number.isSafeInteger(value) && value >= 0;
const traceCounts = ['finalized', 'held', 'pending', 'attempts', 'retries', 'ackLosses', 'acks', 'lastMinute'];

async function readOptional(file) {
  try {
    return await readFile(file, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return undefined;
    throw error;
  }
}

async function readEvents(runDir, runId, warnings) {
  const candidates = ['events.jsonl', 'watch/trace/events.jsonl', 'trace/events.jsonl'];
  for (const source of candidates) {
    const contents = await readOptional(join(runDir, source));
    if (contents === undefined) continue;
    const events = [];
    let malformed = 0;
    let unrelated = 0;
    for (const line of contents.replace(/^\uFEFF/, '').split('\n')) {
      if (!line.trim()) continue;
      let event;
      try {
        event = JSON.parse(line);
      } catch {
        malformed += 1;
        continue;
      }
      if (!isObject(event) || typeof event.kind !== 'string') malformed += 1;
      else if (event.runId !== runId) unrelated += 1;
      else events.push(event);
    }
    if (malformed) warnings.push(`${malformed} malformed log records were skipped. The timeline and incident list may be incomplete.`);
    if (unrelated) warnings.push(`${unrelated} log records were skipped because their run ID differs from trace.json.`);
    if (!events.length) throw new Error(`${source} has no usable records for the trace run ID`);
    return { source, events };
  }
  throw new Error('Could not find events.jsonl in the run directory or either supported trace subdirectory');
}

async function readVerification(runDir, trace, warnings) {
  const contents = await readOptional(join(runDir, 'verified.json'));
  if (contents === undefined) return undefined;
  let verified;
  try {
    verified = JSON.parse(contents.replace(/^\uFEFF/, ''));
  } catch {
    warnings.push('verified.json is malformed. Verifier evidence is unavailable.');
    return undefined;
  }
  if (!isObject(verified?.trace) || Object.keys(trace).some(key => trace[key] !== verified.trace[key])) {
    warnings.push('The trace summary in verified.json differs from trace.json. Verifier evidence was omitted.');
    return undefined;
  }
  return verified;
}

function collectDeliveries(events) {
  const deliveries = new Map();
  const getDelivery = ordinal => {
    if (!deliveries.has(ordinal)) {
      deliveries.set(ordinal, { ordinal, released: false, attempts: 0, retries: 0, reasons: new Set(), history: [] });
    }
    return deliveries.get(ordinal);
  };

  for (const event of events) {
    if (event.kind === 'release' && Array.isArray(event.ordinals)) {
      for (const ordinal of event.ordinals.filter(value => isCount(value) && value > 0)) {
        const delivery = getDelivery(ordinal);
        delivery.released = true;
        if (isCount(event.minute)) delivery.minute = event.minute;
      }
    }
    if (!isCount(event.ordinal) || event.ordinal === 0) continue;
    const delivery = getDelivery(event.ordinal);
    if (isCount(event.minute)) delivery.minute ??= event.minute;
    if (typeof event.eventId === 'string') delivery.eventId ??= event.eventId;
    if (event.kind === 'attempt-start') delivery.attempts += 1;
    if (event.kind === 'retry') delivery.retries += 1;
    if (event.disposition === 'HOLD') delivery.status = 'held';
    if (event.kind === 'outcome' && ['finalized', 'held'].includes(event.status)) {
      delivery.status = event.status;
      delivery.disposition = event.disposition;
    }
    if (['retry', 'attempt-stop'].includes(event.kind) && typeof event.reason === 'string') {
      delivery.reasons.add(event.reason);
    }
    if (event.kind === 'attempt-stop' && event.synthetic === true) delivery.synthetic = true;
    if (['attempt-start', 'effect-result', 'attempt-stop', 'ack', 'retry', 'outcome'].includes(event.kind)) {
      delivery.history.push(event);
    }
  }
  return [...deliveries.values()].sort((a, b) => a.ordinal - b.ordinal);
}

function classify(delivery) {
  if (delivery.status === 'held') return 'Held';
  if (!delivery.status && (delivery.released || delivery.attempts)) return 'Outcome missing';
  if (delivery.reasons.has('post-commit-ack-loss')) return 'Ack loss';
  if (delivery.retries) return 'Retry';
  if (delivery.reasons.size) return 'Attempt stopped';
  return undefined;
}

function buildTimeline(deliveries, incidents, lastMinute) {
  const end = deliveries.reduce((max, delivery) => Math.max(delivery.minute ?? 0, max), lastMinute);
  const width = Math.max(30, 30 * Math.ceil(end / (30 * 20)));
  const bins = Array.from({ length: Math.floor(end / width) + 1 }, (_, index) => ({
    start: index * width,
    end: Math.min((index + 1) * width - 1, end),
    released: 0,
    incidents: 0
  }));
  const binFor = minute => bins[Math.floor(minute / width)];
  for (const delivery of deliveries) {
    if (delivery.released && isCount(delivery.minute)) binFor(delivery.minute).released += 1;
  }
  for (const incident of incidents) {
    if (isCount(incident.minute)) {
      const bin = binFor(incident.minute);
      incident.bin = bin.start;
      bin.incidents += 1;
    }
  }
  return bins;
}

export async function buildDashboard(runDirectory) {
  const runDir = resolve(runDirectory);
  const input = JSON.parse((await readFile(join(runDir, 'trace.json'), 'utf8')).replace(/^\uFEFF/, ''));
  if (!isObject(input) || typeof input.runId !== 'string' || !input.runId.trim() ||
    typeof input.mode !== 'string' || !input.mode.trim()) {
    throw new Error('trace.json must contain a run ID and mode');
  }
  const trace = { runId: input.runId, mode: input.mode };
  if (typeof input.qualifying === 'boolean') trace.qualifying = input.qualifying;
  for (const key of traceCounts) {
    if (!isCount(input[key])) throw new Error(`trace.json has an invalid ${key} count`);
    trace[key] = input[key];
  }
  for (const key of ['elapsedMs', 'activeMs', 'idleMs']) {
    if (!Number.isFinite(input[key]) || input[key] < 0 || input[key] > Number.MAX_SAFE_INTEGER) {
      throw new Error(`trace.json has an invalid ${key} duration`);
    }
    trace[key] = input[key];
  }

  const warnings = [];
  const { events, source } = await readEvents(runDir, trace.runId, warnings);
  const start = events.find(event => event.kind === 'run-start');
  const stop = events.findLast(event => event.kind === 'run-stop');
  if (start?.mode !== trace.mode) warnings.push('A matching run-start record is missing from the log.');
  if (stop?.status !== 'drained') warnings.push('The log has no drained run-stop record. Treat this as a partial report.');
  const verified = await readVerification(runDir, trace, warnings);
  const deliveries = collectDeliveries(events);
  const incidents = deliveries.flatMap(delivery => {
    const category = classify(delivery);
    return category ? [{ ...delivery, category }] : [];
  });
  const bins = buildTimeline(deliveries, incidents, trace.lastMinute);
  return renderDashboard({ trace, start, stop, verified, incidents, bins, source, warnings });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [runDir, output, ...extra] = process.argv.slice(2);
  if (!runDir || !output || !/\.html$/i.test(output) || extra.length) {
    console.error('Usage: node tools/report/dashboard.mjs RUN_DIR OUTPUT.html');
    process.exitCode = 2;
  } else {
    try {
      await writeFile(output, await buildDashboard(runDir), { encoding: 'utf8', flag: 'wx' });
      console.log(`Dashboard written to ${output}`);
    } catch (error) {
      console.error(`Dashboard generation failed: ${error.message}`);
      process.exitCode = 1;
    }
  }
}
