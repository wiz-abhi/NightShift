# SQLite job idempotency adapter

Use this adapter when a Node.js job can perform all of its business writes in one local SQLite database. The adapter commits those writes and the receipt together. A delivery retried after commit gets the stored receipt, including when the previous process exited before it could acknowledge the job.

`run({ scope, key, intent }, effect)` returns one of these objects.

| Status | Meaning |
| --- | --- |
| `CREATED` | The callback ran and committed. `receipt` contains its JSON result. |
| `REPLAY` | This scope and key already committed with the same intent. `receipt` contains the original JSON result. |
| `HOLD` | This scope and key already committed with a different intent. `reason` is `intent conflict`. |

Choose a stable key for the logical job and keep it across delivery attempts. A scope namespaces keys by job type, tenant, or both. Supply a canonical intent string containing all inputs that affect the requested write. Build it from validated fields in a stable order and omit attempt metadata. A changed intent under the same key needs application handling. The original record stays authoritative.

The callback receives the SQLite connection for the active transaction and must complete synchronously. Use that connection for the job's SQLite writes, then return a JSON value such as an object with a stable effect ID. The adapter manages transaction control and connection lifetime. Keep statements and connection use inside the callback. A callback error, a receipt serialization error, or a commit error throws to the caller and rolls back the transaction. Concurrent writers wait up to five seconds for SQLite's write lock, after which a lock error can be retried with the same identity and intent.

Run this example as an ES module from the repository root on Node.js 22.18 or later. It writes to `inventory.db` in the current directory. The first invocation of a fresh database prints the same movement ID for `CREATED` and `REPLAY`.

```js
import { DatabaseSync } from 'node:sqlite';
import { openSqliteIdempotency } from './src/adapters/sqlite-idempotency.js';

const file = 'inventory.db';
const setup = new DatabaseSync(file);
try {
  setup.exec(`CREATE TABLE IF NOT EXISTS stock_movements (
    id INTEGER PRIMARY KEY,
    sku TEXT NOT NULL,
    units INTEGER NOT NULL
  ) STRICT`);
} finally {
  setup.close();
}

const sku = 'BOX-A';
const units = 5;
const job = { scope: 'stock-movement', key: 'restock-2026-001', intent: JSON.stringify({ sku, units }) };
const jobs = openSqliteIdempotency(file);
try {
  const recordMovement = db => {
    const statement = db.prepare('INSERT INTO stock_movements (sku, units) VALUES (?, ?)');
    const { lastInsertRowid } = statement.run(sku, units);
    return { movementId: lastInsertRowid };
  };
  console.log(jobs.run(job, recordMovement));
  console.log(jobs.run(job, recordMovement));
} finally {
  jobs.close();
}
```

Handle the returned outcome before acknowledging the delivery. SQLite transaction guarantees cover writes to that database. Use the remote system's own idempotency mechanism for API calls or other external effects. Retain records in `retryledger_jobs` for as long as the corresponding jobs may be retried.
