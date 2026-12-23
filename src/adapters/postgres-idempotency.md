# PostgreSQL job idempotency adapter

Apply [postgres-idempotency.sql](./postgres-idempotency.sql) once through your application’s migration process. Put `retryledger_jobs` in a schema on the job connections’ `search_path` and grant the job role `SELECT`, `INSERT`, and `UPDATE` access. The adapter uses a UTF-8 database and a caller-owned, `pg`-compatible connection pool. The caller closes the pool at shutdown.

Await `run({ scope, key, intent }, effect)` before acknowledging a delivery. Use a stable scope and key for the logical job and a canonical intent string that captures the requested write. Retain records for as long as the corresponding jobs can be retried.

| Status | Meaning |
| --- | --- |
| `CREATED` | The callback ran and its writes committed. `receipt` contains its JSON result. |
| `REPLAY` | This scope and key already committed with the same intent. `receipt` contains the original JSON result. |
| `HOLD` | This scope and key already committed with a different intent. `reason` is `intent conflict`. |

The callback receives the checked-out client for the active transaction. Await every database write on that client inside the callback and return a JSON-compatible receipt. The adapter owns transaction control, connection release, and `retryledger_jobs`. PostgreSQL commits the business writes and receipt together. Use the destination’s own idempotency mechanism for external side effects.

Concurrent deliveries for the same scope and key wait for the current transaction to finish, subject to PostgreSQL’s configured timeouts. The waiting delivery can run the callback if the first transaction rolls back. If a call throws or the connection drops during commit, retry with the same scope, key, and intent. A committed receipt can then be replayed.

For an application with `pg` and a `stock_movements` table, a handler can reuse the pool across deliveries.

```js
import { Pool } from 'pg';
import { openPostgresIdempotency } from './src/adapters/postgres-idempotency.js';

const pool = new Pool();
const jobs = openPostgresIdempotency(pool);

export function recordStockMovement({ deliveryId, sku, units }) {
  const job = {
    scope: 'stock-movement',
    key: deliveryId,
    intent: JSON.stringify({ sku, units }),
  };
  return jobs.run(job, async client => {
    const { rows: [movement] } = await client.query(
      'INSERT INTO stock_movements (sku, units) VALUES ($1, $2) RETURNING id',
      [sku, units],
    );
    return { movementId: movement.id };
  });
}
```
