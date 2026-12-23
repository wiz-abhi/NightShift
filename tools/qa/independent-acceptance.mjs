// Independently authored Astra auxiliary QA; this is not the Tirion-built handler.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const inputs = {
  K1: ['A E01 I01 O70 2 1'],
  K2: ['A E02 I02 O71 4 1','A E02 I02 O71 4 2'],
  K3: ['A E03 I03 O72 1 1','A E04 I04 O72 1 1'],
  H1: ['A E11 I11 O80 3 1','A E12 I11 O80 3 1','A E12 I11 O80 3 2'],
  H2: ['A E21 I21 O81 2 1','B E21 I21 O81 2 1'],
  H3: ['A E31 I31 O82 2 1','A E31 I31 O82 9 2','A E31 I31 O82 2 3'],
  H4: ['A E41 I41 O83 1 1','A E42 I41 O83 7 1','A E43 I42 O83 7 1'],
  H7: ['A E71 I71 O86 2 1','A E72 I72 O86 2 1','A E71 I71 O86 2 2','A E73 I73 O87 1 1','A E72 I72 O86 8 2','A E73 I73 O87 1 2']
};
// Literal expected additions. Never derive the correct result by deduplicating observed inputs.
const book = {
  K1: ['A I01 O70 2'], K2: ['A I02 O71 4'], K3: ['A I03 O72 1','A I04 O72 1'],
  H1: ['A I11 O80 3'], H2: ['A I21 O81 2','B I21 O81 2'], H3: ['A I31 O82 2'],
  H4: ['A I41 O83 1','A I42 O83 7'],
  H7: ['A I71 O86 2','A I72 O86 2','A I73 O87 1']
};
// c advances by one expected effect, r preserves state, h additionally demands a durable HOLD.
const patterns = {K1:'c',K2:'cr',K3:'cc',H1:'crr',H2:'cc',H3:'chr',H4:'chc',H7:'ccrchr'};
const holdEvidence = {
  H3: {at:1, source:'A',eventId:'E31',reason:'envelope conflict',old:'A I31 O82 2',incoming:'A I31 O82 9'},
  H4: {at:1, source:'A',eventId:'E42',reason:'intent conflict',old:'A I41 O83 1',incoming:'A I41 O83 7'},
  H7: {at:4, source:'A',eventId:'E72',reason:'envelope conflict',old:'A I72 O86 2',incoming:'A I72 O86 8'}
};
const disposition = {c:'CREATED',r:'REPLAY',h:'HOLD'};
function event(text) {
  const [source,eventId,intentId,orderId,n,attempt] = text.split(' ');
  return {source,eventId,intentId,orderId,items:[{sku:'unit',units:Number(n)}],attempt:Number(attempt)};
}
function material(raw) {
  const m = JSON.parse(raw);
  assert.equal(m.items.length,1); assert.equal(m.items[0].sku,'unit');
  assert.ok(Number.isSafeInteger(m.items[0].units));
  return [m.source,m.intentId,m.orderId,m.items[0].units].join(' ');
}
function observe(file) {
  const db = new DatabaseSync(file,{readOnly:true});
  try {
    return {
      effects:db.prepare('SELECT label,source,intentId,material FROM labels ORDER BY label').all().map(row=>{
        const value=material(row.material), [source,intentId]=value.split(' ');
        assert.equal(row.source,source); assert.equal(row.intentId,intentId);
        return {id:row.label,value};
      }),
      holds:db.prepare('SELECT source,eventId,reason,original,incoming FROM holds ORDER BY rowid').all().map(row=>({
        source:row.source,eventId:row.eventId,reason:row.reason,old:material(row.original),incoming:material(row.incoming)
      }))
    };
  } finally { db.close(); }
}
class EffectMismatch extends Error {}
function checkEffects(want,got) {
  // Compare a multiset, not just its size. Preserve multiplicity and inspect exact business fields.
  const compareOrdinal = (a, b) => {
    if (a < b) return -1;
    return a > b ? 1 : 0;
  };
  const expected = [...want].sort(compareOrdinal);
  const observed = got.map(r => r.value).sort(compareOrdinal);
  if (JSON.stringify(expected) !== JSON.stringify(observed))
    throw new EffectMismatch('Expected '+JSON.stringify(want)+'; observed '+JSON.stringify(got));
}
async function runCase(name,open) {
  const dir=await mkdtemp(join(tmpdir(),'retryledger-qa-'));
  const file=join(dir,'effects.db');
  let writer;
  try {
    writer=open(file);
    const priorIDs=new Map(), transcript=[]; let n=0;
    for (const [i,line] of inputs[name].entries()) {
      const code=patterns[name][i], outcome=writer.receive(event(line));
      const got=observe(file);
      if(code==='c') n++;
      try { checkEffects(book[name].slice(0,n),got.effects); }
      catch(e) { if(e instanceof EffectMismatch) e.message=name+' step '+(i+1)+': '+e.message; throw e; }
      for(const row of got.effects) {
        assert.ok(Number.isSafeInteger(row.id));
        if (priorIDs.has(row.value)) assert.equal(row.id,priorIDs.get(row.value),'stable effect row ID');
        priorIDs.set(row.value,row.id);
      }
      assert.equal(outcome,disposition[code],name+' disposition #'+(i+1));
      const h=holdEvidence[name];
      const expectedHolds=h && i>=h.at ? [{source:h.source,eventId:h.eventId,reason:h.reason,old:h.old,incoming:h.incoming}] : [];
      assert.deepEqual(got.holds,expectedHolds,'durable scoped HOLD with original/incoming material');
      transcript.push({delivery:i+1,outcome,effects:got.effects,holds:got.holds});
    }
    assert.equal(n,book[name].length);
    return transcript;
  } finally { try { writer?.close(); } finally { await rm(dir,{recursive:true,force:true}); } }
}
// Three deliberately incorrect disposable synthetic writers calibrate the verifier itself.
// These are NOT three vendor implementations or three actual defects in the reviewed subject.
function mutant(policy) {
  return file=>{
    const db=new DatabaseSync(file);
    db.exec('CREATE TABLE labels(label INTEGER PRIMARY KEY,source TEXT,intentId TEXT,material TEXT); CREATE TABLE holds(source TEXT,eventId TEXT,reason TEXT,original TEXT,incoming TEXT);');
    const orders=new Set();
    return {close:()=>db.close(),receive(e){
      const order=[e.source,e.orderId].join(':');
      if(policy==='drop-all' || (policy==='order-only' && orders.has(order))) return 'REPLAY';
      orders.add(order);
      const {source,intentId,orderId,items}=e;
      db.prepare('INSERT INTO labels(source,intentId,material) VALUES(?,?,?)').run(source,intentId,JSON.stringify({source,intentId,orderId,items}));
      return 'CREATED';
    }};
  };
}
async function main() {
  const args=process.argv.slice(2);
  if(args.length && !(args.length===2 && args[0]==='--sink')) throw Error('usage: node tools/qa/independent-acceptance.mjs [--sink path/to/sink.js]');
  const path=args.length?resolve(args[1]):fileURLToPath(new URL('../../src/sink.js',import.meta.url));
  const hash=createHash('sha256').update(await readFile(path)).digest('hex');
  const {openSink}=await import(pathToFileURL(path).href);
  const report={suite:'Astra auxiliary offline acceptance',subjectSha256:hash,startedAt:new Date().toISOString(),cases:{},calibration:{},pending:{H5:'physical pre-effect recovery not run by this harness',H6:'physical post-effect recovery not run by this harness'}};
  let failed=0, deliveries=0;
  for(const name of Object.keys(inputs)) {
    try {const steps=await runCase(name,openSink); report.cases[name]={status:'PASS',steps}; deliveries+=steps.length;}
    catch(e){failed++; report.cases[name]={status:'FAIL',error:e.message};}
  }
  // Require rejection by the effects multiset on the expected step, not a bad fixture/DB exception.
  for(const [policy,step] of [['drop-all',1],['accept-all',3],['order-only',2]]) {
    try {await runCase('H7',mutant(policy)); failed++; report.calibration[policy]={status:'FAIL',reason:'mutant accepted'};}
    catch(e){ const ok=e instanceof EffectMismatch && e.message.startsWith('H7 step '+step+':');
      report.calibration[policy]={status:ok?'REJECTED_AS_EXPECTED':'FAIL',reason:e.message};
      if(!ok) failed++; }
  }
  report.finishedAt=new Date().toISOString();
  report.summary={candidatePassed:Object.values(report.cases).filter(c=>c.status==='PASS').length,candidateRun:8,deliveriesInPassingCases:deliveries,physicalPending:2,mutantsRejectedAsExpected:Object.values(report.calibration).filter(c=>c.status==='REJECTED_AS_EXPECTED').length,failedChecks:failed};
  console.log(JSON.stringify(report,null,2)); if(failed) process.exitCode=1;
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
