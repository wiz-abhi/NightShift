import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { createBullMqProcessor } from '../src/adapters/bullmq-processor.js';
import { openSqliteIdempotency } from '../src/adapters/sqlite-idempotency.js';

class UnrecoverableError extends Error {}

const delivery = { id: '1', attemptsMade: 0, data: { requestId: 'restock-001', sku: 'A', units: 2 } };

function describe({ data }) {
  const { requestId, sku, units } = data;
  return { scope: 'stock-movement', key: requestId, intent: JSON.stringify({ sku, units }) };
}

function insertMovement(db, { data }) {
  const { lastInsertRowid } = db.prepare('INSERT INTO movements(sku, units) VALUES (?, ?)')
    .run(data.sku, data.units);
  return { movementId: lastInsertRowid };
}

function useDatabase(file, options, callback) {
  const db = new DatabaseSync(file, options);
  try { return callback(db); }
  finally { db.close(); }
}

async function databaseFile(t) {
  const directory = await mkdtemp(join(tmpdir(), 'retryledger-bullmq-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const file = join(directory, 'jobs.db');
  useDatabase(file, {}, db => {
    db.exec('CREATE TABLE movements(id INTEGER PRIMARY KEY, sku TEXT NOT NULL, units INTEGER NOT NULL) STRICT');
  });
  return file;
}

function movements(file) {
  return useDatabase(file, { readOnly: true }, db =>
    db.prepare('SELECT id, sku, units FROM movements ORDER BY id').all().map(row => ({ ...row })));
}

test('redelivery after commit replays across queue IDs and rejects conflicting intent permanently', async t => {
  const file = await databaseFile(t);
  const original = openSqliteIdempotency(file);
  try {
    const process = createBullMqProcessor({ idempotency: original, describe, effect: insertMovement, UnrecoverableError });
    assert.deepEqual(await process(delivery), { movementId: 1 });
  } finally { original.close(); }

  const reopened = openSqliteIdempotency(file);
  try {
    const process = createBullMqProcessor({
      idempotency: reopened, describe, effect: () => assert.fail('repeated key ran the effect'), UnrecoverableError,
    });
    assert.deepEqual(await process({ ...delivery, attemptsMade: 1 }), { movementId: 1 });
    assert.deepEqual(await process({ ...delivery, id: '2' }), { movementId: 1 });
    await assert.rejects(process({ ...delivery, id: '3', data: { ...delivery.data, units: 4 } }), {
      constructor: UnrecoverableError, message: 'RetryLedger intent conflict',
    });
    assert.deepEqual(await process({ ...delivery, id: '4' }), { movementId: 1 });
  } finally { reopened.close(); }
  assert.deepEqual(movements(file), [{ id: 1, sku: 'A', units: 2 }]);
});

test('effect errors roll back and propagate so BullMQ can retry', async t => {
  const file = await databaseFile(t);
  const idempotency = openSqliteIdempotency(file);
  try {
    const failure = new Error('temporary failure');
    const process = createBullMqProcessor({
      idempotency, describe, UnrecoverableError,
      effect(db, job) {
        const receipt = insertMovement(db, job);
        if (job.attemptsMade === 0) throw failure;
        return receipt;
      },
    });
    await assert.rejects(process(delivery), error => error === failure);
    assert.deepEqual(movements(file), []);
    assert.deepEqual(await process({ ...delivery, attemptsMade: 1 }), { movementId: 1 });
  } finally { idempotency.close(); }
  assert.deepEqual(movements(file), [{ id: 1, sku: 'A', units: 2 }]);
});

test('missing business identity and async effects cannot run writes', async t => {
  const file = await databaseFile(t);
  const idempotency = openSqliteIdempotency(file);
  try {
    const options = { idempotency, describe, UnrecoverableError };
    assert.throws(() => createBullMqProcessor({ ...options, effect: async () => {} }), /synchronous callback/);
    const process = createBullMqProcessor({ ...options, effect: insertMovement });
    await assert.rejects(process({ ...delivery, data: { sku: 'A', units: 2 } }), /key must be a nonempty string/);
  } finally { idempotency.close(); }
  assert.deepEqual(movements(file), []);
});
