// Auxiliary local inference integration. This module never writes effects, changes code, or uses cloud credentials.
import { agent, agentStep, defineWorkflow, AgentWorkflowRunner, OmegaRuntime, ProviderRegistry, ChatCompletionsCompatibleProvider, toolStep } from '@future-agi/omega-core';
import { InMemoryMemoryStore } from '@future-agi/omega-memory';
import { tool } from '@future-agi/omega-sdk';
import { DatabaseSync } from 'node:sqlite';
import { lstat, realpath } from 'node:fs/promises';
import { join, resolve } from 'node:path';
const HOST='http://127.0.0.1:18092/v1';
const MODEL='retryledger-qwen';
export const localModelIdentity='Qwen2.5-0.5B-Instruct-Q4_K_M@74a4da8c9fdbcd15bd1f6d01d621410d31c6fc00986f5eb687824e7b93d7a9db';
const SAFE=/^[A-Za-z0-9_.:-]{1,100}$/u;
const WORDS={CLEAN:'PASS_OBSERVE',RETRY:'REPLAY_WITNESS',REPLAY:'REPLAY_WITNESS',CONFLICT:'HOLD_REVIEW',HOLD:'HOLD_REVIEW'};
const PROMPT='You classify warehouse event logs. Output one category, nothing else. If any event shows HOLD or inconsistent material, output CONFLICT. Otherwise if any event shows REPLAY or the ACK was lost, output RETRY. Otherwise output CLEAN.';
function inputFacts(obs){
  if (typeof obs?.observationId!=='string' || !SAFE.test(obs.observationId) || !obs?.receipt || !['source','eventId','intentId','orderId'].every(k=>typeof obs.receipt[k]==='string' && SAFE.test(obs.receipt[k]))) throw Error('INVALID_OBSERVATION');
  if(!Array.isArray(obs.events)||obs.events.length<1||obs.events.length>32) throw Error('INVALID_EVENTS');
  const facts=[]; const outcome=[];
  for(const e of obs.events) {
    if(e?.eventId && e.eventId!==obs.receipt.eventId) throw Error('MIXED_ENVELOPES');
    if(e?.kind==='effect-result'){
      const word=({CREATED:'first delivery creates a label',REPLAY:'a later delivery has disposition REPLAY',HOLD:'a delivery has conflicting material and disposition HOLD'})[e.disposition];
      if(!word) throw Error('INVALID_DISPOSITION'); facts.push(word); outcome.push(e.disposition);
    }else if(e?.kind==='ack') facts.push('the ACK arrives');
    else if(e?.kind==='attempt-stop') facts.push('the ACK is missing');
    else if(e?.kind==='outcome' && !['finalized','held'].includes(e.status)) throw Error('INVALID_OUTCOME');
    else if(!['outcome','candidate','attempt-start','retry'].includes(e?.kind)) throw Error('UNKNOWN_EVENT');
  }
  const held=outcome.includes('HOLD'); const repeat=outcome.includes('REPLAY'); const ack=obs.events.some(x=>x.kind==='ack');
  if(!outcome.length || (!held && !ack)) throw Error('INCOMPLETE_OBSERVATION');
  return {prompt:'Observed events in order: '+facts.join('; ')+'.',guard:held?'HOLD_REVIEW':repeat?'REPLAY_WITNESS':'PASS_OBSERVE'};
}
async function readWitness(workDir,receipt,action){
  const target=join(await realpath(resolve(workDir)),'business.db');
  if(!(await lstat(target)).isFile()) throw Error('NONREGULAR_LEDGER');
  const db=new DatabaseSync(target,{readOnly:true});
  try{
    const {source,eventId,intentId,orderId}=receipt;
    const effects=db.prepare('SELECT material FROM labels WHERE source=? AND intentId=? LIMIT 2').all(source,intentId);
    const held=db.prepare('SELECT count(*) AS n FROM holds WHERE source=? AND eventId=?').get(source,eventId).n;
    if(action==='HOLD_REVIEW') return {check:'durable-hold',effectRows:effects.length,holdRows:held,ok:held>=1};
    const stored=effects.length===1?JSON.parse(effects[0].material):null;
    const ok=!!stored && stored.source===source && stored.intentId===intentId && stored.orderId===orderId && held===0;
    return {check:action==='REPLAY_WITNESS'?'one-effect-replay':'one-clean-effect',effectRows:effects.length,holdRows:held,ok};
  }finally{db.close();}
}
export async function investigateObservation({observation,workDir}={}){
  const start=performance.now(); let calls=0, word=null, workflowRunId=null, diagnostic=null;
  const base={schema:1,observationId:typeof observation?.observationId==='string'&&SAFE.test(observation.observationId)?observation.observationId:'invalid',source:'omega-local-model',modelId:localModelIdentity};
  const reply=(action,status,reasonCode)=>({...base,action,status,reasonCode,rawModelLabel:word,workflowRunId,modelCalls:calls,latencyMs:Math.round(performance.now()-start),validated:status==='ACCEPTED',diagnostic});
  try{
    const f=inputFacts(observation);
    if(typeof workDir!=='string' || !workDir) return reply('HOLD_REVIEW','HOLD','NO_LEDGER');
    const fetchLocal=async(url,init)=>{
      if(String(url)!==HOST+'/chat/completions'||init.method!=='POST'||calls!==0) throw Error('LOCAL_REQUEST_BOUNDARY');
      const body=JSON.parse(init.body); if(body.model!==MODEL) throw Error('MODEL_MISMATCH');
      if(body.tools?.length) throw Error('UNEXPECTED_MODEL_TOOL');
      calls++;
      return fetch(url,{...init,redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,max_tokens:8,temperature:0})});
    };
    const provider=new ChatCompletionsCompatibleProvider({id:'local:receipt-triage',model:MODEL,baseUrl:HOST,defaultMaxOutputTokens:8,fetch:fetchLocal,totalTimeoutMs:20000,timeoutMs:15000});
    const registry=new ProviderRegistry().register(provider);
    const role=agent({name:'ReceiptInspector',model:provider.id,instructions:PROMPT,tools:[],skills:[]});
    let result=null;
    const audit=tool({name:'verify_observed_effect',description:'Reads only the local sample effect/hold evidence for one source and intent.',inputSchema:{type:'object'},execute:async value=>{
      const text=typeof value==='string'?value:typeof value?.input==='string'?value.input:'';
      const clean=text.trim().toUpperCase().replace(/[.!]$/u,'');
      if(!Object.hasOwn(WORDS,clean)) {result=reply('HOLD_REVIEW','HOLD','INVALID_MODEL_OUTPUT');return {checked:false};}
      word=clean; const action=WORDS[clean];
      if(action!==f.guard){result=reply('HOLD_REVIEW','HOLD','MODEL_GUARD_DISAGREEMENT');return {checked:false};}
      diagnostic=await readWitness(workDir,observation.receipt,action);
      result=diagnostic.ok?reply(action,'ACCEPTED','INDEPENDENT_EVIDENCE_MATCH'):reply('HOLD_REVIEW','HOLD','LEDGER_GUARD_DISAGREEMENT');
      return {checked:diagnostic.ok};
    }});
    const wf=defineWorkflow({name:'OfflineReceiptInvestigation',steps:[agentStep('Classify',role,{inline:true,inputFrom:'input'}),toolStep('EvidenceCheck',audit,{inputFrom:'nodes.Classify.content'})]});
    const rt=new OmegaRuntime({providers:registry,memory:new InMemoryMemoryStore(),journal:false,autoTracing:false});
    for(const t of wf.tools)rt.tools.register(t);
    const wr=new AgentWorkflowRunner({runtime:rt,journal:false,onEvent:e=>{workflowRunId??=e.workflowRunId;}});
    const run=await wr.run(wf.workflow,{input:f.prompt,signal:AbortSignal.timeout(25000)});
    if(run.status!=='succeeded'||!result)return reply('HOLD_REVIEW','HOLD','INFERENCE_OR_EVIDENCE_UNAVAILABLE');
    return {...result,latencyMs:Math.round(performance.now()-start),workflowRunId:run.id};
  }catch{return reply('HOLD_REVIEW','HOLD','INVALID_OR_UNAVAILABLE');}
}
