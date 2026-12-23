import { createHash } from 'node:crypto';
import { isAbsolute, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const id = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(value);
function keys(value, allowed) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).some(k => !allowed.includes(k))) throw new Error('unexpected receipt fields');
}

const identityFields = ['source', 'eventId', 'intentId', 'orderId'];

// Attempts and the order of distinct item lines are presentation only.
function canonical(event, { source, intentId, orderId }) {
  if (!Array.isArray(event.items) || !event.items.length) throw new Error('invalid receipt');
  const seen = new Set();
  const items = event.items.map(item => {
    keys(item, ['sku', 'units']);
    if (!id(item.sku) || seen.has(item.sku) || !Number.isSafeInteger(item.units) || item.units < 1)
      throw new Error('invalid item');
    seen.add(item.sku);
    return { sku: item.sku, units: item.units };
  }).sort((a, b) => a.sku < b.sku ? -1 : a.sku > b.sku ? 1 : 0);
  return JSON.stringify({ source, intentId, orderId, items });
}

export function openSink(file) {
  if (typeof file !== 'string' || !file.trim() || file.includes('\0')) {
    throw new Error('invalid SQLite sink path');
  }
  const target = file === ':memory:' ? file : (isAbsolute(file) ? file : resolve(file));
  if (target !== ':memory:' && /^(?:file|sqlite):/i.test(file.trim())) {
    throw new Error('SQLite URI connection strings are not allowed');
  }
  const db = new DatabaseSync(target); // NOSONAR: validated local file path (NUL-free, URI schemes rejected)
  db.exec(`PRAGMA busy_timeout=5000; PRAGMA synchronous=FULL;
    CREATE TABLE IF NOT EXISTS labels(label INTEGER PRIMARY KEY, source TEXT NOT NULL, intentId TEXT NOT NULL,
      material TEXT NOT NULL, hash TEXT NOT NULL, UNIQUE(source,intentId));
    CREATE TABLE IF NOT EXISTS envelopes(source TEXT NOT NULL, eventId TEXT NOT NULL, material TEXT NOT NULL,
      hash TEXT NOT NULL, held INTEGER NOT NULL, PRIMARY KEY(source,eventId));
    CREATE TABLE IF NOT EXISTS holds(source TEXT NOT NULL,eventId TEXT NOT NULL,reason TEXT NOT NULL,
      original TEXT NOT NULL,incoming TEXT NOT NULL);`);
  return {
    close: () => db.close(),
    receive(event) {
      keys(event, [...identityFields, 'items', 'attempt']);
      const identity = Object.fromEntries(identityFields.map(key => {
        const value = Object.hasOwn(event, key) ? event[key] : null;
        return [key, id(value) ? value : null];
      }));
      if (Object.values(identity).includes(null)) {
        // Audit incomplete or ambiguous identities without binding an envelope or intent.
        db.prepare('INSERT INTO holds VALUES(?,?,?,?,?)').run(identity.source ?? '', identity.eventId ?? '',
          'invalid identity', 'null', JSON.stringify(identity));
        return 'HOLD';
      }
      const material = canonical(event, identity);
      const hash = createHash('sha256').update(material).digest('hex');
      const { source, intentId, eventId } = identity;
      const matches = row => row.hash === hash && row.material === material;
      db.exec('BEGIN IMMEDIATE');
      try {
        const env = db.prepare('SELECT * FROM envelopes WHERE source=? AND eventId=?').get(source, eventId);
        const label = db.prepare('SELECT * FROM labels WHERE source=? AND intentId=?').get(source, intentId);
        let reason, original;
        if (env && !matches(env)) { reason = 'envelope conflict'; original = env.material; }
        else if (label && !matches(label)) { reason = 'intent conflict'; original = label.material; }
        else if (env?.held) { reason = 'held envelope'; original = env.material; }
        if (!env) db.prepare('INSERT INTO envelopes VALUES(?,?,?,?,?)').run(source,eventId,material,hash,Number(!!reason));
        if (reason) db.prepare('INSERT INTO holds VALUES(?,?,?,?,?)').run(source,eventId,reason,original,material);
        else if (!label) db.prepare('INSERT INTO labels(source,intentId,material,hash) VALUES(?,?,?,?)').run(source,intentId,material,hash);
        db.exec('COMMIT');
        return reason ? 'HOLD' : label ? 'REPLAY' : 'CREATED';
      } catch (error) { db.exec('ROLLBACK'); throw error; }
    }
  };
}
