import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { openSqliteIdempotency } from '../src/adapters/sqlite-idempotency.js';

const job = { scope: 'inventory', key: 'job-1', intent: JSON.stringify({ sku: 'A', units: 2 }) };
const otherJob = { ...job, key: 'job-2' };
const receipt = { effectId: 1, units: 2 };

const insertMovement = db => {
  const { lastInsertRowid } = db.prepare('INSERT INTO movements(units) VALUES (?)').run(2);
  return { effectId: lastInsertRowid, units: 2 };
};

async function databaseFile(t) {
  const directory = await mkdtemp(join(tmpdir(), 'retryledger-adapter-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const file = join(directory, 'jobs.db');
  const db = new DatabaseSync(file);
  try { db.exec('CREATE TABLE movements(id INTEGER PRIMARY KEY, units INTEGER NOT NULL) STRICT'); }
  finally { db.close(); }
  return file;
}

function movementIds(file) {
  const db = new DatabaseSync(file, { readOnly: true });
  try { return db.prepare('SELECT id FROM movements ORDER BY id').all().map(row => row.id); }
  finally { db.close(); }
}

test('SQLite adapter replays a durable receipt and holds conflicting intent without running the effect', async t => {
  const file = await databaseFile(t);
  const original = openSqliteIdempotency(file);
  try { assert.deepEqual(original.run(job, insertMovement), { status: 'CREATED', receipt }); }
  finally { original.close(); }

  const retry = openSqliteIdempotency(file);
  const unexpectedEffect = () => assert.fail('duplicate delivery ran the effect');
  try {
    assert.deepEqual(retry.run(job, unexpectedEffect), { status: 'REPLAY', receipt });
    assert.deepEqual(retry.run({ ...job, intent: '{"sku":"A","units":3}' }, unexpectedEffect),
      { status: 'HOLD', reason: 'intent conflict' });
    assert.deepEqual(retry.run(job, unexpectedEffect), { status: 'REPLAY', receipt });
    assert.equal(retry.run(otherJob, insertMovement).status, 'CREATED');
    assert.equal(retry.run({ ...job, scope: 'returns' }, insertMovement).status, 'CREATED');
  } finally { retry.close(); }
  assert.deepEqual(movementIds(file), [1, 2, 3]);
});

test('SQLite adapter rolls back a write if the callback, receipt encoding, or callback contract fails', async t => {
  const file = await databaseFile(t);
  const adapter = openSqliteIdempotency(file);
  try {
    const failure = new Error('effect failed');
    assert.throws(() => adapter.run(job, db => {
      insertMovement(db);
      throw failure;
    }), error => error === failure);
    assert.throws(() => adapter.run(job, db => {
      insertMovement(db);
      return undefined;
    }), /must return a JSON receipt/);
    assert.throws(() => adapter.run(job, db => {
      insertMovement(db);
      return Promise.reject(failure);
    }), /must return a synchronous receipt/);
    assert.throws(() => adapter.run(job, async () => {
      assert.fail('async effect started');
    }), /must be a synchronous callback/);
    assert.deepEqual(movementIds(file), []);
    assert.deepEqual(adapter.run(job, insertMovement), { status: 'CREATED', receipt });
  } finally { adapter.close(); }
  assert.deepEqual(movementIds(file), [1]);
});

test('SQLite adapter rolls back a business write when committing the transaction fails', async t => {
  const file = await databaseFile(t);
  const setup = new DatabaseSync(file);
  try {
    setup.exec(`CREATE TABLE parents(id INTEGER PRIMARY KEY);
      CREATE TABLE children(parent_id INTEGER REFERENCES parents(id) DEFERRABLE INITIALLY DEFERRED);`);
  } finally { setup.close(); }

  const adapter = openSqliteIdempotency(file);
  try {
    assert.throws(() => adapter.run(job, db => {
      db.exec('INSERT INTO children VALUES (1)');
      return insertMovement(db);
    }), /FOREIGN KEY constraint failed/);
    assert.deepEqual(movementIds(file), []);
    assert.deepEqual(adapter.run(job, insertMovement), { status: 'CREATED', receipt });
  } finally { adapter.close(); }
  assert.deepEqual(movementIds(file), [1]);
});

test('SQLite adapter recovers after child exit before commit and replays after exit before acknowledgement', async t => {
  const file = await databaseFile(t);
  const moduleUrl = new URL('../src/adapters/sqlite-idempotency.js', import.meta.url).href;
  const childScript = `
    const [moduleUrl, file, job, exitBeforeCommit] = process.argv.slice(1);
    const { openSqliteIdempotency } = await import(moduleUrl);
    const adapter = openSqliteIdempotency(file);
    adapter.run(JSON.parse(job), db => {
      const { lastInsertRowid } = db.prepare('INSERT INTO movements(units) VALUES (2)').run();
      if (exitBeforeCommit === 'yes') process.exit(30);
      return { effectId: lastInsertRowid, units: 2 };
    });
    process.exit(31);
  `;
  for (const [beforeCommit, code, ids] of [['yes', 30, []], ['no', 31, [1]]]) {
    const child = spawnSync(process.execPath,
      ['--input-type=module', '-e', childScript, moduleUrl, file, JSON.stringify(job), beforeCommit],
      { encoding: 'utf8', timeout: 10000 });
    assert.ifError(child.error);
    assert.equal(child.status, code, child.stderr);
    assert.deepEqual(movementIds(file), ids);
  }

  const adapter = openSqliteIdempotency(file);
  try {
    assert.deepEqual(adapter.run(job, () => assert.fail('replay ran the effect')), { status: 'REPLAY', receipt });
  } finally { adapter.close(); }
  assert.deepEqual(movementIds(file), [1]);
});
