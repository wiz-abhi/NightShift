import { DatabaseSync } from 'node:sqlite';
import { types } from 'node:util';

export function openSqliteIdempotency(file) {
  const db = new DatabaseSync(file);
  let lookup, save;
  try {
    db.exec(`PRAGMA busy_timeout = 5000;
      PRAGMA synchronous = FULL;
      CREATE TABLE IF NOT EXISTS retryledger_jobs (
        scope TEXT NOT NULL,
        job_key TEXT NOT NULL,
        intent TEXT NOT NULL,
        receipt TEXT NOT NULL,
        PRIMARY KEY (scope, job_key)
      ) STRICT;`);
    lookup = db.prepare('SELECT intent, receipt FROM retryledger_jobs WHERE scope = ? AND job_key = ?');
    save = db.prepare('INSERT INTO retryledger_jobs(scope, job_key, intent, receipt) VALUES (?, ?, ?, ?)');
  } catch (error) {
    db.close();
    throw error;
  }

  return {
    close: () => db.close(),
    run({ scope, key, intent }, effect) {
      for (const [name, value] of Object.entries({ scope, key, intent })) {
        if (typeof value !== 'string' || value.length === 0) {
          throw new TypeError(`${name} must be a nonempty string`);
        }
      }
      if (typeof effect !== 'function' || types.isAsyncFunction(effect) || types.isGeneratorFunction(effect)) {
        throw new TypeError('effect must be a synchronous callback');
      }

      // JSON string literals preserve exact JavaScript strings, including NUL and lone surrogates.
      const identity = [scope, key].map(value => JSON.stringify(value));
      const material = JSON.stringify(intent);
      db.exec('BEGIN IMMEDIATE');
      try {
        const prior = lookup.get(...identity);
        let outcome;
        if (!prior) {
          const result = effect(db);
          if (types.isPromise(result)) {
            Promise.prototype.then.call(result, undefined, () => {});
            throw new TypeError('effect must return a synchronous receipt');
          }
          if (typeof result?.then === 'function') {
            throw new TypeError('effect must return a synchronous receipt');
          }
          const serialized = JSON.stringify(result);
          if (serialized === undefined) throw new TypeError('effect must return a JSON receipt');
          outcome = { status: 'CREATED', receipt: JSON.parse(serialized) };
          save.run(...identity, material, serialized);
        } else if (prior.intent === material) {
          outcome = { status: 'REPLAY', receipt: JSON.parse(prior.receipt) };
        } else {
          outcome = { status: 'HOLD', reason: 'intent conflict' };
        }
        db.exec('COMMIT');
        return outcome;
      } catch (error) {
        try {
          db.exec('ROLLBACK');
        } catch (rollbackError) {
          throw new AggregateError([error, rollbackError], 'SQLite job failed and rollback could not be confirmed');
        }
        throw error;
      }
    },
  };
}
