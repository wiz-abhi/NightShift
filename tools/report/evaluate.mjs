import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const labels = new Map([['REPLAY','RETRY'], ['HOLD','CONFLICT']]);
const editor = { CLEAN: 'SUMMARY', RETRY: 'CROSSCHECK', CONFLICT: 'MANUAL' };
const guards = { CLEAN: 'PASS_OBSERVE', RETRY: 'REPLAY_WITNESS', CONFLICT: 'HOLD_REVIEW' };
function requireData(condition, message) {
  if (!condition) throw new Error(message);
}
function lines(data) {
  return data.trim().split(/\r?\n/).filter(Boolean).map(parseReceipt);
}
function parseReceipt(text) {
  try { return JSON.parse(text); }
  catch { throw new Error('Invalid receipt JSON'); }
}
function readJournal(dir, trace) {
  const root = existsSync(join(dir, 'events.jsonl')) ? dir : join(dir, 'watch');
  const raw = readFileSync(join(root, root === dir ? '' : 'trace', 'events.jsonl'));
  const stop = lines(readFileSync(join(root, 'triage.jsonl'), 'utf8')).at(-1);
  const digest = data => createHash('sha256').update(data).digest('hex');
  const saved = stop?.traceHashes?.['events.jsonl'];
  const exact = saved === digest(raw);
  requireData(stop?.kind === 'watch-stop' && stop.traceRunId === trace.runId &&
    (exact || saved === digest(raw.toString().replaceAll('\r\n','\n'))), 'Journal hash or watch ID mismatch');
  const events = lines(raw.toString());
  requireData(events.at(-1)?.status === 'drained' && events.every((e,i) => e.seq === i+1 && e.runId === trace.runId),
    'Incomplete or mixed event journal');
  const expected = new Map();
  for (const e of events.filter(e => e.kind === 'effect-result')) {
    requireData(['HOLD','REPLAY','CREATED'].includes(e.disposition), 'Unknown disposition');
    const previous = expected.get(e.ordinal);
    if (!previous || e.disposition === 'HOLD' || (previous === 'CLEAN' && e.disposition === 'REPLAY'))
      expected.set(e.ordinal, labels.get(e.disposition) ?? 'CLEAN');
  }
  return { expected, journalHash: exact ? 'exact' : 'matched after CRLF to LF conversion' };
}

function index(rows, samples) {
  const result = new Map();
  for (const row of rows) {
    const sample = samples.get(row.ordinal);
    requireData(sample && sample.observationId === row.observationId && !result.has(row.ordinal),
      'Unbound or duplicate observation');
    result.set(row.ordinal, row);
  }
  return result;
}

function score(rows) {
  const counts = { matches: 0, disagreements: 0, abstentions: 0, unavailable: 0 };
  const exceptions = [];
  for (const [ordinal, expected, answer] of rows) {
    let status = 'matches';
    if (!answer) status = 'unavailable';
    else if (answer === 'ABSTAIN') status = 'abstentions';
    else if (answer !== expected) status = 'disagreements';
    counts[status]++;
    if (status !== 'matches') exceptions.push({ ordinal, expected, status });
  }
  return { observations: rows.length, ...counts, exceptions };
}

function cloudAnswer(row, provider) {
  if (!row) return null;
  const found = row.rows.filter(item => item.provider === provider);
  requireData(found.length <= 1, 'Duplicate cloud provider');
  return found[0]?.status === 'ANSWER' ? found[0].answer : null;
}

export function evaluate(dir) {
  const verified = parseReceipt(readFileSync(join(dir, 'verified.json'), 'utf8'));
  const { trace, samples, sha } = verified;
  const { expected, journalHash } = readJournal(dir, trace);
  const byOrdinal = new Map(samples.map(s => [s.ordinal, s]));
  const scheduled = [1, 10, 11, 15, 25, 36, 56, 75, 85, 97];
  requireData(samples.length === scheduled.length && scheduled.every(n => byOrdinal.has(n)),
    'Missing or duplicated samples');
  const edits = index(verified.cooperativeTwoRoleEvidence.advisories, byOrdinal);
  const file = join(dir, 'cloud.jsonl');
  const cloud = index(existsSync(file) ? lines(readFileSync(file, 'utf8')) : [], byOrdinal);
  const groups = { localInspector: [], localEditor: [], groq: [], gemini: [] };
  const classes = { CLEAN: 0, RETRY: 0, CONFLICT: 0 };
  for (const s of samples) {
    const n = s.ordinal, label = expected.get(n), remote = cloud.get(n);
    requireData(label && s.observationId === trace.runId + ':' + n && s.guard === guards[label],
      'Sample differs from event history');
    requireData(!remote || (remote.sha === sha && remote.action === s.action), 'Cloud source or action mismatch');
    classes[label]++;
    groups.localInspector.push([n, label, labels.get(s.rawModelLabel) ?? s.rawModelLabel]);
    groups.groq.push([n, label, cloudAnswer(remote, 'groq')]);
    if ([10, 97].includes(n)) {
      groups.localEditor.push([n, editor[label], edits.get(n)?.result?.candidate]);
      groups.gemini.push([n, editor[label], cloudAnswer(remote, 'gemini')]);
    }
  }
  return { runId: trace.runId, journalHash, classes,
    scope: 'Recorded sample agreement with journal dispositions only. Missing or absent providers count as unavailable. No inference or release approval.',
    reviewers: Object.fromEntries(Object.entries(groups).map(([name, rows]) => [name, score(rows)])) };
}
