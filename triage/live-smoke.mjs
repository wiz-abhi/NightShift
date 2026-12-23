import { investigateObservation } from './investigate.mjs';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const {openSink}=await import(process.argv[2]?pathToFileURL(resolve(process.argv[2])).href:new URL('../sink.js',import.meta.url));
const t=await mkdtemp(join(tmpdir(),'local-omega-fixture-')); const db=openSink(join(t,'business.db'));
const rows=[];const cases=['clean','ack-loss','conflict','duplicate','clean','ack-loss'];
try{
  for(const [i,c] of cases.entries()){
    const id='case'+i;const e={source:'demo',eventId:'event'+i,intentId:'intent'+i,orderId:'order'+i,items:[{sku:'unit',units:1}]};
    const observed=[{kind:'effect-result',disposition:db.receive(e)}];
    if(c==='ack-loss') observed.push({kind:'attempt-stop',reason:'post-commit-ack-loss'},{kind:'effect-result',disposition:db.receive(e)});
    if(c==='duplicate') observed.push({kind:'ack'},{kind:'effect-result',disposition:db.receive(e)});
    if(c==='conflict')observed.push({kind:'effect-result',disposition:db.receive({...e,items:[{sku:'unit',units:3}]})});
    else observed.push({kind:'ack'});
    observed.push({kind:'outcome',status:c==='conflict'?'held':'finalized'});
    const r=await investigateObservation({observation:{observationId:id,receipt:e,events:observed},workDir:t});rows.push({c,...r});
  }
  console.log(JSON.stringify(rows,null,2));
  const classes={clean:'PASS_OBSERVE','ack-loss':'REPLAY_WITNESS',duplicate:'REPLAY_WITNESS',conflict:'HOLD_REVIEW'};
  if(rows.some(x=>x.status!=='ACCEPTED'||!x.validated||x.action!==classes[x.c]||x.modelCalls!==1||!x.diagnostic?.ok))process.exitCode=1;
}finally{db.close();await rm(t,{recursive:true,force:true});}
