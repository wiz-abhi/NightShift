import test from 'node:test';
import assert from 'node:assert/strict';
import { investigateObservation as run } from './investigate.mjs';
for(const [name,request] of [
  ['no observation',{}],['no usable events',{observation:{observationId:'invalid-fixture',receipt:{source:'demo',eventId:'e',intentId:'i',orderId:'o'},events:[]}}],
  ['unsupported event',{observation:{observationId:'fixture',receipt:{source:'demo',eventId:'e',intentId:'i',orderId:'o'},events:[{kind:'not-a-receipt-event'}]}}]
]){
  test('deterministic input rejection: '+name, async()=>{
    const result=await run(request);
    assert.equal(result.status,'HOLD'); assert.equal(result.modelCalls,0); assert.equal(result.validated,false);
    assert.equal(result.workflowRunId,null); assert.equal(result.rawModelLabel,null);
  });
}
