import { createHash } from 'node:crypto';
import { types } from 'node:util';

const reserve = `INSERT INTO retryledger_jobs (identity_digest, identity, intent, receipt)
  VALUES ($1, $2, $3, 'null') ON CONFLICT (identity_digest) DO NOTHING`;
const lookup = 'SELECT identity, intent, receipt FROM retryledger_jobs WHERE identity_digest = $1';
const save = 'UPDATE retryledger_jobs SET receipt = $2 WHERE identity_digest = $1';

export function openPostgresIdempotency(pool) {
  if (typeof pool?.connect !== 'function') throw new TypeError('pool must provide connect()');

  return {
    async run({ scope, key, intent }, effect) {
      for (const [name, value] of Object.entries({ scope, key, intent })) {
        if (typeof value !== 'string' || value.length === 0) {
          throw new TypeError(`${name} must be a nonempty string`);
        }
      }
      if (typeof effect !== 'function' || types.isGeneratorFunction(effect)) {
        throw new TypeError('effect must be a callback');
      }

      // JSON literals preserve NUL and lone surrogates. The fixed-size key avoids the
      // B-tree index entry limit, and the original identity guards against collisions.
      const identity = JSON.stringify([scope, key]);
      const digest = createHash('sha256').update(identity).digest();
      const material = JSON.stringify(intent);
      const client = await pool.connect();
      let discardClient = false;
      try {
        await client.query('BEGIN ISOLATION LEVEL READ COMMITTED');
        const reservation = await client.query(reserve, [digest, identity, material]);
        let outcome;
        if (reservation.rowCount === 1) {
          const serialized = JSON.stringify(await effect(client));
          if (serialized === undefined) throw new TypeError('effect must return a JSON receipt');
          const saved = await client.query(save, [digest, serialized]);
          if (saved.rowCount !== 1) throw new Error('PostgreSQL job reservation disappeared');
          outcome = { status: 'CREATED', receipt: JSON.parse(serialized) };
        } else {
          // A fresh statement snapshot can see the row after a concurrent owner commits.
          const { rows: [prior] } = await client.query(lookup, [digest]);
          if (!prior) throw new Error('PostgreSQL job record disappeared');
          if (prior.identity !== identity) throw new Error('PostgreSQL job identity digest collision');
          outcome = prior.intent === material
            ? { status: 'REPLAY', receipt: JSON.parse(prior.receipt) }
            : { status: 'HOLD', reason: 'intent conflict' };
        }
        const { command } = await client.query('COMMIT');
        if (command !== 'COMMIT') throw new Error('PostgreSQL job commit was not confirmed');
        return outcome;
      } catch (error) {
        try {
          await client.query('ROLLBACK');
        } catch (rollbackError) {
          discardClient = true;
          throw new AggregateError([error, rollbackError], 'PostgreSQL job failed and rollback could not be confirmed');
        }
        throw error;
      } finally {
        client.release(discardClient);
      }
    },
  };
}
