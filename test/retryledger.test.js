import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { digest } from '../src/journal.js';
import { openSink } from '../src/sink.js';
import { demonstrate } from '../src/supervisor.js';
import { inspect, verifyLabels } from '../src/verify.js';

const first = { source: 'alpha', eventId: 'evt-1', intentId: 'intent-1', orderId: 'order-1',
  items: [{ sku: 'A', units: 1 }, { sku: 'B', units: 2 }] };

async function workspace(t) {
  const dir = await mkdtemp(join(tmpdir(), 'retryledger-test-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

async function scenario(t, deliveries, dispositions) {
  const file = join(await workspace(t), 'business.db');
  const sink = openSink(file);
  try { assert.deepEqual(deliveries.map(e => sink.receive(e)), dispositions); }
  finally { sink.close(); }
  return file;
}

function checkHold(file, reason, incoming) {
  const rows = inspect(file);
  assert.equal(rows.labels.length, 1);
  const original = { source: first.source, intentId: first.intentId, orderId: first.orderId, items: first.items };
  assert.deepEqual(JSON.parse(rows.labels[0].material), original);
  assert.deepEqual(rows.holds.map(row => ({ source: row.source, eventId: row.eventId, reason: row.reason,
    original: JSON.parse(row.original), incoming: JSON.parse(row.incoming) })),
  [{ source: first.source, eventId: incoming.eventId, reason, original,
    incoming: { ...original, orderId: incoming.orderId, items: incoming.items } }]);
}

test('duplicate delivery, including changed attempt metadata, has one effect', async t => {
  const file = await scenario(t, [first, { ...first, attempt: 2 }], ['CREATED', 'REPLAY']);
  assert.deepEqual(verifyLabels(file, [first]), { labels: 1, envelopes: 1 });
});

test('distinct intents on the same order each create a label', async t => {
  const second = { ...first, eventId: 'evt-2', intentId: 'intent-2' };
  const file = await scenario(t, [first, second], ['CREATED', 'CREATED']);
  assert.deepEqual(verifyLabels(file, [first, second]), { labels: 2, envelopes: 2 });
});

test('alternate envelope and reordered items replay the same intent', async t => {
  const alternate = { ...first, eventId: 'evt-2', items: [...first.items].reverse() };
  const file = await scenario(t, [first, alternate], ['CREATED', 'REPLAY']);
  assert.deepEqual(verifyLabels(file, [first]), { labels: 1, envelopes: 2 });
});

test('a consistently renamed envelope replays the same intent without replacing its sink row', async t => {
  const second = { ...first, eventId: 'evt-2', intentId: 'intent-2' };
  const file = await scenario(t, [first, second], ['CREATED', 'CREATED']);
  const before = inspect(file);
  const renamed = { ...first, eventId: 'renamed-evt-1' };
  const sink = openSink(file);
  try {
    assert.equal(sink.receive(renamed), 'REPLAY');
    assert.equal(sink.receive({ ...renamed, attempt: 2 }), 'REPLAY');
  } finally { sink.close(); }
  const after = inspect(file);
  assert.deepEqual(after.labels, before.labels); // Includes the SQLite label IDs.
  assert.deepEqual(after.envelopes, [...before.envelopes, { ...before.envelopes[0], eventId: renamed.eventId }]);
  assert.deepEqual(verifyLabels(file, [first, second]), { labels: 2, envelopes: 3 });
});

test('absent or ambiguous identity enters HOLD without creating or binding an effect', async t => {
  const { intentId: omitted, ...missingIntent } = first;
  const ambiguous = { ...first, intentId: [omitted, 'intent-2'] };
  const noEnvelope = { ...first, eventId: null };
  const noSource = { ...first, source: '' };
  const file = await scenario(t, [missingIntent, ambiguous, noEnvelope, noSource], ['HOLD', 'HOLD', 'HOLD', 'HOLD']);
  const { labels, envelopes, holds } = inspect(file);
  assert.deepEqual(labels, []);
  assert.deepEqual(envelopes, []);
  const identity = { source: first.source, eventId: first.eventId, intentId: first.intentId, orderId: first.orderId };
  assert.deepEqual(holds, [{ ...identity, intentId: null }, { ...identity, intentId: null },
    { ...identity, eventId: null }, { ...identity, source: null }].map(incoming => ({
    source: incoming.source ?? '', eventId: incoming.eventId ?? '', reason: 'invalid identity',
    original: 'null', incoming: JSON.stringify(incoming)
  })));
});

test('same event id with conflicting material enters HOLD without altering the label', async t => {
  const conflict = { ...first, orderId: 'other-order' };
  const file = await scenario(t, [first, conflict], ['CREATED', 'HOLD']);
  checkHold(file, 'envelope conflict', conflict);
  assert.equal(inspect(file).envelopes[0].material, inspect(file).labels[0].material);
});

test('changed units under the same intent enter HOLD even with a fresh envelope', async t => {
  const conflict = { ...first, eventId: 'evt-2', items: [{ sku: 'A', units: 3 }, first.items[1]] };
  const file = await scenario(t, [first, conflict], ['CREATED', 'HOLD']);
  checkHold(file, 'intent conflict', conflict);
  assert.deepEqual(inspect(file).envelopes.map(r => r.held), [0, 1]);
});

test('both event and intent ids are scoped by source', async t => {
  const other = { ...first, source: 'beta', orderId: 'other-order' };
  const file = await scenario(t, [first, other], ['CREATED', 'CREATED']);
  assert.deepEqual(verifyLabels(file, [first, other]), { labels: 2, envelopes: 2 });
});

const distinctSameOrder = { ...first, eventId: 'evt-2', intentId: 'intent-2' };
const oracleDeliveries = [first, first, distinctSameOrder];
const oracleIntents = [first, distinctSameOrder];

test('label oracle accepts a replay plus a distinct same-order intent in the real sink', async t => {
  const file = await scenario(t, oracleDeliveries, ['CREATED', 'REPLAY', 'CREATED']);
  assert.deepEqual(verifyLabels(file, oracleIntents), { labels: 2, envelopes: 2 });
});

for (const [mutant, labelIntents] of [
  ['accept-all', [first.intentId, first.intentId, distinctSameOrder.intentId]],
  ['drop-all', []],
  ['suppress-by-order', [first.intentId]]
]) {
  test(`label oracle rejects the ${mutant} mutant`, async t => {
    const file = join(await workspace(t), 'business.db');
    if (mutant === 'accept-all') {
      const db = new DatabaseSync(file);
      try {
        // Countermodel: every delivery becomes an effect, with no intent uniqueness constraint.
        db.exec(`CREATE TABLE labels(label INTEGER PRIMARY KEY, source TEXT NOT NULL,
          intentId TEXT NOT NULL, material TEXT NOT NULL, hash TEXT NOT NULL)`);
        const insert = db.prepare('INSERT INTO labels(source,intentId,material,hash) VALUES (?,?,?,?)');
        for (const { source, intentId, orderId, items } of oracleDeliveries) {
          const material = JSON.stringify({ source, intentId, orderId, items });
          insert.run(source, intentId, material, digest(material));
        }
      } finally { db.close(); }
    }
    const sink = openSink(file);
    try {
      if (mutant === 'suppress-by-order') {
        const seen = new Set();
        for (const event of oracleDeliveries) {
          if (seen.has(event.orderId)) continue;
          seen.add(event.orderId);
          sink.receive(event);
        }
      }
      // The drop-all mutant never forwards a receipt to the sink.
    } finally { sink.close(); }
    assert.deepEqual(inspect(file).labels.map(row => row.intentId), labelIntents);
    assert.throws(() => verifyLabels(file, oracleIntents), { code: 'ERR_ASSERTION', operator: 'deepStrictEqual' });
  });
}

test('SIGKILL before COMMIT rolls back pending effect and envelope; retry creates the effect', { timeout: 10_000 }, async t => {
  const dir = await workspace(t);
  const child = fork(new URL('../fixtures/precommit-child.js', import.meta.url), [JSON.stringify(first)], {
    cwd: dir, env: { HOME: dir, TMPDIR: dir }, execArgv: [], stdio: ['ignore', 'pipe', 'inherit', 'ipc']
  });
  let output = '';
  child.stdout.setEncoding('utf8').on('data', chunk => { output += chunk; });
  t.after(() => { if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL'); });
  const exit = await new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', (code, signal) => resolve({ code, signal }));
  });
  assert.deepEqual(exit, { code: null, signal: 'SIGKILL' });
  assert.equal(output, 'pending label and envelope before COMMIT\n');

  const file = join(dir, 'business.db');
  // Read-only inspection may not recover a hot rollback journal. Reopen for recovery first.
  const sink = openSink(file);
  try {
    assert.deepEqual(inspect(file), { labels: [], envelopes: [], holds: [] });
    assert.equal(sink.receive(first), 'CREATED');
  } finally { sink.close(); }
  assert.deepEqual(verifyLabels(file, [first]), { labels: 1, envelopes: 1 });
});

for (const [mode, stop] of [['crash', 'commit-before-ack'], ['timeout', 'ack-timeout/unknown']]) {
  test(`${mode}: SIGKILL, Omega checkpoint resume, three attempts and two effects`, { timeout: 70_000 }, async t => {
    const dir = await workspace(t);
    const result = await demonstrate(dir, mode);
    assert.equal(result.signal, 'SIGKILL');
    assert.equal(result.stop, stop);
    assert.notEqual(result.firstPid, result.resumedPid);
    assert.ok(result.checkpoint);
    assert.match(result.checkpointFileHash, /^[a-f0-9]{64}$/);
    if (mode === 'crash') assert.equal(result.effectsBeforeResume, 1);
    else assert.ok([0, 1].includes(result.effectsBeforeResume));
    const attempts = result.attempts;
    assert.deepEqual(attempts.map(a => a.pid), [result.firstPid, result.resumedPid, result.resumedPid]);
    assert.equal(attempts[0].eventId, attempts[1].eventId);
    assert.notEqual(attempts[1].eventId, attempts[2].eventId);
    assert.deepEqual(result.completedActions.map(({ node, pid }) => [node, pid]), [
      ['input', result.firstPid], ['Surveyor', result.firstPid], ['Investigator', result.firstPid],
      ['Remediator', result.resumedPid], ['Verifier', result.resumedPid], ['final', result.resumedPid]
    ]);
    const { labels, envelopes, holds } = inspect(join(dir, 'business.db'));
    assert.equal(labels.length, 2);
    assert.deepEqual(holds, []);
    assert.deepEqual(envelopes.map(e => e.eventId).sort(), attempts.slice(1).map(a => a.eventId).sort());
    assert.deepEqual(labels.map(l => l.material).sort(), envelopes.map(e => e.material).sort());
  });
}
