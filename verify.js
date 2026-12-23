import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';

// Read only, through a new connection. No handler, receipt status or workflow imports.
export function inspect(file) {
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    return Object.fromEntries(['labels', 'envelopes', 'holds'].map(table =>
      [table, db.prepare(`SELECT * FROM ${table} ORDER BY rowid`).all().map(row => ({ ...row }))]));
  } finally { db.close(); }
}

// The crash scenario supplies distinct intended labels, NOT the sequence of delivery attempts.
export function verifyLabels(file, expected) {
  const rows = inspect(file);
  const view = ({ source, intentId, orderId, items }) => [source, intentId, orderId,
    items.map(({sku, units}) => [sku, units]).sort()];
  const actual = rows.labels.map(row => {
    const material = JSON.parse(row.material);
    assert.equal(material.source, row.source);
    assert.equal(material.intentId, row.intentId);
    return view(material);
  });
  assert.deepEqual(actual.sort(), expected.map(view).sort());
  assert.equal(rows.holds.length, 0, 'clean control must not enter HOLD');
  return { labels: rows.labels.length, envelopes: rows.envelopes.length };
}
