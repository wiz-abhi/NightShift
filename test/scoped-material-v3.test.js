// Independent synthetic fixtures only. No model calls, shipping, mutating upstream or real consumer inputs.
import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { openSink } from '../src/sink.js';
import { referenceMaterial, checkScopedDatabase } from '../triage/material-authority.mjs';
import { classifyResult, MODEL_ID, observationFromLedger } from '../triage-watch-check.mjs';
import { investigateObservation } from '../triage/investigate.mjs';

const runId='12121212-1212-4121-8121-121212121212', ordinal=1, minute=0;
const receipt={source:'uci-trace',eventId:'delivery-1',intentId:'intent-1',orderId:'order-1',items:[{sku:'trace-line-count',units:7}]};
const diff=(sku,units)=>({...receipt,items:[{sku,units}]});
const hash='6d480e9ae6886cac8351a0fc29fb97ef1e6de25a74039edd8083d8d90c67327d';
async function fixture(t,issued=receipt){
  const dir=await mkdtemp(join(tmpdir(),'material-v3-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const base={runId,ordinal,minute,eventId:receipt.eventId};
  const records=[{...base,kind:'candidate',event:issued,seq:1},{...base,kind:'effect-result',disposition:'CREATED',seq:2},
    {...base,kind:'ack',seq:3},{...base,kind:'batch-drained',seq:4}];
  await writeFile(join(dir,'manifest.json'),JSON.stringify({runId,sources:{'data/trace.csv':hash}}));
  await writeFile(join(dir,'events.jsonl'),records.map(r=>JSON.stringify(r)).join('\n')+'\n');
  return {dir,file:join(dir,'business.db'),obs:observationFromLedger(records,ordinal,minute).observation};
}
test('admission reference is the separate frozen trace, not caller or persisted candidate',async t=>{
  const f=await fixture(t,diff('trace-line-count',8));
  await assert.rejects(referenceMaterial(f.dir,f.obs),/UNVERIFIED/);
  const ok=await fixture(t);
  const expected=await referenceMaterial(ok.dir,ok.obs);
  assert.deepEqual(expected,receipt);
  await assert.rejects(referenceMaterial(ok.dir,{...ok.obs,issuedItems:[{sku:'trace-line-count',units:8}]}),/UNVERIFIED/);
  await assert.rejects(referenceMaterial(ok.dir,{...ok.obs,events:[...ok.obs.events].reverse()}),/UNVERIFIED/);
  await assert.rejects(referenceMaterial(ok.dir,{...ok.obs,observationId:runId+':2'}),/UNVERIFIED/);
});
test('standalone submitted-looking observation with no evidence is withheld before inference',async t=>{
  const f=await fixture(t);
  const result=await investigateObservation({workDir:f.dir,observation:{...f.obs,observationId:'case1'}});
  assert.deepEqual([result.status,result.validated,result.modelCalls,result.workflowRunId],['HOLD',false,0,null]);
});
for (const [name,e,expected] of [
  ['matching',receipt,true],['wrong SKU same count',diff('other',7),false],
  ['wrong units same count',diff('trace-line-count',8),false],
  ['wrong order',{...receipt,orderId:'order-other'},false],
  ['wrong source',{...receipt,source:'other'},false],
  ['different intent',{...receipt,intentId:'other'},false],
  ['wrong envelope',{...receipt,eventId:'different'},false]
]) test('independent per-sample material: '+name,async t=>{
  const f=await fixture(t), want=await referenceMaterial(f.dir,f.obs);
  const sink=openSink(f.file); try{sink.receive(e);}finally{sink.close();}
  for(const action of ['PASS_OBSERVE','REPLAY_WITNESS']){
    const d=checkScopedDatabase(f.file,want,action);
    assert.deepEqual([d.ok,d.materialVerified],[expected,expected]);
  }
});
for(const [name,old,incoming,valid] of [
  ['true envelope conflict',diff('trace-line-count',5),receipt,true],
  ['true intent conflict',{...diff('trace-line-count',5),eventId:'old-envelope'},receipt,true],
  ['scoped hold with wrong incoming',receipt,diff('trace-line-count',9),false],
  ['unrelated held envelope',diff('trace-line-count',5),{...receipt,eventId:'different'},false]
]) test(name,async t=>{
  const f=await fixture(t),want=await referenceMaterial(f.dir,f.obs);
  const sink=openSink(f.file);try{assert.equal(sink.receive(old),'CREATED');assert.equal(sink.receive(incoming),'HOLD');}finally{sink.close();}
  const d=checkScopedDatabase(f.file,want,'HOLD_REVIEW');
  assert.deepEqual([d.ok,d.materialVerified],[valid,valid]);
});
test('v3 checker cannot upgrade legacy count-only diagnostic into material evidence',async t=>{
  const f=await fixture(t);const original={
    schema:1,observationId:f.obs.observationId,source:'omega-local-model',modelId:MODEL_ID,
    action:'PASS_OBSERVE',status:'ACCEPTED',reasonCode:'INDEPENDENT_EVIDENCE_MATCH',rawModelLabel:'CLEAN',
    workflowRunId:'workflow_run_12121212-1212-4121-8121-121212121212',modelCalls:1,latencyMs:4,validated:true,
    diagnostic:{check:'one-clean-effect',effectRows:1,holdRows:0,ok:true}
  };
  assert.equal(classifyResult(original,f.obs).state,'MODEL_AGREED'); // legacy, not a material claim
  assert.throws(()=>classifyResult(original,f.obs,{requireMaterial:true}),/material not independently verified/);
  assert.equal(classifyResult({...original,diagnostic:{...original.diagnostic,materialVerified:true}},f.obs,{requireMaterial:true}).state,'MODEL_AGREED');
});
test('all ten real FAST tap samples cross-check against pinned inputs and independent physical SQLite (no model or WALL)',async t=>{
  const {runLong}=await import('../long.js');
  const {SAMPLES}=await import('../triage-watch-check.mjs');
  const parent=await mkdtemp(join(tmpdir(),'material-tap-v3-')); t.after(()=>rm(parent,{recursive:true,force:true}));
  let checked=0;
  const result=await runLong(join(parent,'run'),{fast:true,observeOrdinals:SAMPLES.map(([n])=>n),
    afterObservation:async({observation,workDir})=>{
      const expected=await referenceMaterial(workDir,observation);
      assert.equal(checkScopedDatabase(join(workDir,'business.db'),expected,'PASS_OBSERVE').materialVerified,true);
      checked++;
    }});
  assert.equal(checked,10);assert.equal(result.finalized,97);assert.equal(result.qualifying,false);
});

for(const [name, mutate] of [
  ['wrong retained original','UPDATE holds SET original=incoming'],
  ['unrelated reason',"UPDATE holds SET reason='invalid identity'"],
  ['missing underlying envelope','DELETE FROM envelopes'],
  ['unbound underlying effect','DELETE FROM labels']
]) test('hold count alone is insufficient: '+name,async t=>{
  const f=await fixture(t),want=await referenceMaterial(f.dir,f.obs);
  const sink=openSink(f.file);
  try{sink.receive(diff('trace-line-count',5));sink.receive(receipt);}finally{sink.close();}
  const db=new DatabaseSync(f.file);try{db.exec(mutate);}finally{db.close();}
  const r=checkScopedDatabase(f.file,want,'HOLD_REVIEW');
  assert.deepEqual([r.holdRows,r.ok,r.materialVerified],[1,false,false]);
});
