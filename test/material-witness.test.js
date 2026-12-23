// Independent Astra QA, not Tirion-generated runtime or tests.
// These final-state oracle controls originated on schema 2. On schema 3 the
// scoped live witness also verifies trusted material; see docs/guides/SAMPLE-MATERIAL.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openSink } from '../src/sink.js';
import { inspect, verifyLabels } from '../src/verify.js';

const goods = [{ sku: 'BRUSH', units: 2 }, { sku: 'INK', units: 3 }];
const first = { source: 'shop', eventId: 'a', intentId: 'one', orderId: 'common', items: goods };
const events = {
  A: first,
  B: { ...first, eventId: 'b', items: [...goods].reverse() },
  C: { ...first, eventId: 'c', intentId: 'two' }
};
const expected = [events.A, events.C];
async function usingLedger(t, run) {
  const dir = await mkdtemp(join(tmpdir(), 'rl-independent-material-'));
  t.after(() => rm(dir, {recursive: true, force: true}));
  const file = join(dir, 'effects.db');
  const sink = openSink(file);
  try { await run(sink, file); } finally { sink.close(); }
}

for (const [order, outcomes] of Object.entries({
  ABC: ['CREATED','REPLAY','CREATED'], ACB: ['CREATED','CREATED','REPLAY'],
  BAC: ['CREATED','REPLAY','CREATED'], BCA: ['CREATED','CREATED','REPLAY'],
  CAB: ['CREATED','CREATED','REPLAY'], CBA: ['CREATED','CREATED','REPLAY']
})) {
  test('same-business-material receipts: ' + order, t => usingLedger(t, (sink, file) => {
    assert.deepEqual([...order].map(k => sink.receive(events[k])), outcomes);
    const {labels,envelopes,holds} = inspect(file);
    assert.equal(labels.length, 2);
    assert.deepEqual(labels.map(r => r.intentId).sort(), ['one','two']);
    for (const row of labels) {
      assert.deepEqual(JSON.parse(row.material), {
        source: 'shop', intentId: row.intentId, orderId: 'common',
        items: [{sku:'BRUSH',units:2},{sku:'INK',units:3}]
      });
    }
    assert.deepEqual(envelopes.map(e=>e.eventId).sort(), ['a','b','c']);
    assert.deepEqual(holds, []);
    assert.deepEqual(verifyLabels(file, expected), {labels:2,envelopes:3});
  }));
}

test('missing required identity creates a durable hold but binds no intent or envelope', t =>
  usingLedger(t,(sink,file) => {
    assert.equal(sink.receive({...first,intentId:null}), 'HOLD');
    const {holds,labels,envelopes} = inspect(file);
    assert.deepEqual(labels, []); assert.deepEqual(envelopes, []);
    assert.equal(holds.length, 1);
    assert.deepEqual([holds[0].reason, holds[0].source, holds[0].eventId], ['invalid identity','shop','a']);
  }));

for (const [name,items] of Object.entries({
  empty: [], wrongType:'BRUSH', zero:[{sku:'BRUSH',units:0}],
  fractional:[{sku:'BRUSH',units:0.5}], duplicate:[goods[0],goods[0]]
})) {
  test('malformed material causes no writes: ' + name, t => usingLedger(t,(sink,file) => {
    sink.receive(first);
    const before = inspect(file);
    assert.throws(() => sink.receive({...events.C,items}), /invalid (receipt|item)/);
    assert.deepEqual(inspect(file), before);
  }));
}

for (const [name,items] of Object.entries({
  wrongSKU: [{sku:'OTHER',units:2},goods[1]],
  wrongUnits: [{sku:'BRUSH',units:4},goods[1]]
})) {
  test('final read-only oracle rejects equal counts but ' + name, t => usingLedger(t,(sink,file) => {
    assert.equal(sink.receive({...first,items}), 'CREATED');
    assert.equal(inspect(file).labels.length, 1);
    assert.throws(() => verifyLabels(file, [first]), {code:'ERR_ASSERTION',operator:'deepStrictEqual'});
  }));
}
