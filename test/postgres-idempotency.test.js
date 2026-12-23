import assert from 'node:assert/strict';
import test from 'node:test';
import { openPostgresIdempotency } from '../src/adapters/postgres-idempotency.js';

const job = { scope: 'inventory', key: 'delivery\0\ud800', intent: '{"units":2}' };
const unexpectedEffect = () => assert.fail('the effect ran again');

function transactionPool() {
  const records = new Map();
  const reservations = new Map();
  const releases = [];
  const writes = [];
  const waiting = Promise.withResolvers();

  return {
    records, releases, writes, waiting: waiting.promise,
    async connect() {
      const stagedWrites = [];
      let stagedRecord;
      return {
        async query(sql, args) {
          if (sql === 'BEGIN ISOLATION LEVEL READ COMMITTED') return { command: 'BEGIN' };
          if (sql.startsWith('INSERT INTO retryledger_jobs')) {
            assert.match(sql, /ON CONFLICT \(identity_digest\) DO NOTHING/);
            const [digest, identity, intent] = args;
            assert.equal(digest.length, 32);
            const id = digest.toString('hex');
            while (reservations.has(id)) {
              waiting.resolve();
              await reservations.get(id).promise;
            }
            if (records.has(id)) return { rowCount: 0 };
            reservations.set(id, Promise.withResolvers());
            stagedRecord = { id, identity, intent, receipt: 'null' };
            return { rowCount: 1 };
          }
          if (sql.startsWith('SELECT identity, intent, receipt')) {
            const record = records.get(args[0].toString('hex'));
            return { rows: record ? [record] : [] };
          }
          if (sql.startsWith('UPDATE retryledger_jobs')) {
            assert.equal(args[0].toString('hex'), stagedRecord.id);
            stagedRecord.receipt = args[1];
            return { rowCount: 1 };
          }
          if (sql === 'INSERT INTO movements (units) VALUES ($1)') {
            stagedWrites.push(args[0]);
            return { rowCount: 1 };
          }
          assert.match(sql, /^(COMMIT|ROLLBACK)$/);
          if (sql === 'COMMIT') {
            if (stagedRecord) records.set(stagedRecord.id, stagedRecord);
            writes.push(...stagedWrites);
          }
          if (stagedRecord) {
            const signal = reservations.get(stagedRecord.id);
            reservations.delete(stagedRecord.id);
            signal.resolve();
          }
          return { command: sql };
        },
        release(discard) { releases.push(discard); },
      };
    },
  };
}

async function movement(client) {
  await client.query('INSERT INTO movements (units) VALUES ($1)', [2]);
  return { units: 2, id: 'movement-1' };
}

test('PostgreSQL serializes concurrent deliveries and returns replay and conflict outcomes', async () => {
  const pool = transactionPool();
  const first = openPostgresIdempotency(pool);
  const concurrent = openPostgresIdempotency(pool);
  const entered = Promise.withResolvers();
  const unblock = Promise.withResolvers();
  const created = first.run(job, async client => {
    entered.resolve();
    await unblock.promise;
    return movement(client);
  });
  await entered.promise;
  const replay = concurrent.run(job, unexpectedEffect);
  const conflict = concurrent.run({ ...job, intent: '{"units":3}' }, unexpectedEffect);
  await pool.waiting;
  unblock.resolve();

  const receipt = { units: 2, id: 'movement-1' };
  assert.deepEqual(await Promise.all([created, replay, conflict]), [
    { status: 'CREATED', receipt },
    { status: 'REPLAY', receipt },
    { status: 'HOLD', reason: 'intent conflict' },
  ]);
  assert.deepEqual(pool.writes, [2]);
  assert.deepEqual(pool.releases, [false, false, false]);
  assert.equal((await concurrent.run({ ...job, scope: 'returns' }, movement)).status, 'CREATED');
  assert.equal((await concurrent.run({ ...job, key: 'delivery\0\ufffd' }, movement)).status, 'CREATED');
});

test('PostgreSQL lets a waiting retry acquire a reservation after rollback', async () => {
  const pool = transactionPool();
  const adapter = openPostgresIdempotency(pool);
  const entered = Promise.withResolvers();
  const unblock = Promise.withResolvers();
  const invalid = assert.rejects(adapter.run(job, async client => {
    await movement(client);
    entered.resolve();
    await unblock.promise;
  }), /must return a JSON receipt/);
  await entered.promise;
  const retry = adapter.run(job, movement);
  await pool.waiting;
  unblock.resolve();

  await invalid;
  assert.equal((await retry).status, 'CREATED');
  assert.deepEqual(pool.writes, [2]);
  assert.deepEqual(pool.releases, [false, false]);
});

test('PostgreSQL propagates callback failures and rolls back partial business writes', async () => {
  const pool = transactionPool();
  const adapter = openPostgresIdempotency(pool);
  const failure = new Error('callback failed');
  await assert.rejects(adapter.run(job, async client => {
    await movement(client);
    throw failure;
  }), error => error === failure);
  assert.equal(pool.records.size, 0);
  assert.deepEqual(pool.writes, []);
  assert.equal((await adapter.run(job, movement)).status, 'CREATED');
});

test('PostgreSQL discards a connection when rollback cannot be confirmed', async () => {
  const pool = transactionPool();
  const connect = pool.connect.bind(pool);
  const commitError = new Error('connection lost during commit');
  const rollbackError = new Error('connection lost during rollback');
  pool.connect = async () => {
    const client = await connect();
    return {
      ...client,
      async query(sql, args) {
        if (sql === 'COMMIT') throw commitError;
        if (sql === 'ROLLBACK') throw rollbackError;
        return client.query(sql, args);
      },
    };
  };
  const adapter = openPostgresIdempotency(pool);

  await assert.rejects(adapter.run(job, movement), error => {
    assert.ok(error instanceof AggregateError);
    assert.deepEqual(error.errors, [commitError, rollbackError]);
    return true;
  });
  assert.deepEqual(pool.releases, [true]);
});
