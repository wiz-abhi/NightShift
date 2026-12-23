// Astra-authored offline material oracle. Receipts/SQLite stay local; do not pass values to the model.
// Scope: the published 97-row aggregate, not arbitrary producer data or a signed host attestation.
import { open } from 'node:fs/promises';
import { constants } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { isDeepStrictEqual as same } from 'node:util';
import { DatabaseSync } from 'node:sqlite';
import { parseTrace } from '../long-contract.js';

const TRACE_SHA='6d480e9ae6886cac8351a0fc29fb97ef1e6de25a74039edd8083d8d90c67327d';
const ID=/^[0-9A-Za-z_-]{1,100}$/u;
const UUID=/^([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}):([1-9][0-9]?)$/u;
const relevant=['effect-result','attempt-stop','ack','outcome'];
const hash = body => createHash('sha256').update(body).digest('hex');
function required(v){if(!v) throw Error('UNVERIFIED_SAMPLE_MATERIAL');}
async function bounded(file,limit){
  const fh=await open(file,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  try {
    const st=await fh.stat(); required(st.isFile()&&st.size>0&&st.size<=limit);
    const bytes=Buffer.alloc(st.size); let at=0;
    while(at<bytes.length){const {bytesRead}=await fh.read(bytes,at,bytes.length-at,at);required(bytesRead>0);at+=bytesRead;}
    return bytes;
  }finally{await fh.close();}
}
function orderedItems(items){
  required(Array.isArray(items)&&items.length>0&&items.length<=1000);
  const seen=new Set();
  return items.map(row=>{
    required(row&&Object.keys(row).length===2&&typeof row.sku==='string'&&ID.test(row.sku)&&!seen.has(row.sku)&&
      Number.isSafeInteger(row.units)&&row.units>0);seen.add(row.sku);return [row.sku,row.units];
  }).sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0);
}
function tuple(r){
  required(r&&['source','intentId','orderId'].every(k=>typeof r[k]==='string'&&ID.test(r[k])));
  return [r.source,r.intentId,r.orderId,orderedItems(r.items)];
}
function stored(raw){const v=JSON.parse(raw); required(Object.keys(v).length===4);return tuple(v);}
function propertyHash(row){return !!row && hash(row.material)===row.hash;}

// Both candidate and the supplied observation must match a separate reference derived from
// the pinned public input, never inferred from the DB we are checking or the caller's items.
export async function referenceMaterial(workDir,obs){
  const m=UUID.exec(obs?.observationId??'');required(m);
  const [,runId,n]=m, ordinal=Number(n);
  const [input,bytes,manifestBytes]=await Promise.all([
    bounded(new URL('../data/trace.csv',import.meta.url),65536),
    bounded(join(workDir,'events.jsonl'),16*1024*1024),bounded(join(workDir,'manifest.json'),65536)
  ]);
  const manifest=JSON.parse(manifestBytes);
  required(hash(input)===TRACE_SHA&&manifest.runId===runId&&manifest.sources?.['data/trace.csv']===TRACE_SHA);
  const row=parseTrace(input.toString('utf8'))[ordinal-1]; required(row?.ordinal===ordinal);
  const wanted={source:'uci-trace',eventId:'delivery-'+ordinal,intentId:'intent-'+ordinal,orderId:'order-'+ordinal,
    items:[{sku:'trace-line-count',units:row.lines}]};
  const text=bytes.toString('utf8'); required(text.endsWith('\n'));
  const journal=text.trimEnd().split('\n').map(s=>JSON.parse(s));
  const match=(e)=>e.runId===runId&&e.minute===row.minute;
  const issued=journal.filter(e=>match(e)&&e.ordinal===ordinal&&e.kind==='candidate');
  const drained=journal.filter(e=>match(e)&&e.kind==='batch-drained');
  required(issued.length===1&&drained.length===1&&Number.isSafeInteger(issued[0].seq)&&
    Number.isSafeInteger(drained[0].seq)&&issued[0].seq<drained[0].seq);
  const equalReceipt=r=>r?.eventId===wanted.eventId&&same(tuple(r),tuple(wanted));
  required(equalReceipt(issued[0].event)&&equalReceipt({...obs.receipt,items:obs.issuedItems}));
  const events=journal.filter(e=>match(e)&&e.ordinal===ordinal&&e.eventId===wanted.eventId&&relevant.includes(e.kind)&&
    e.seq>issued[0].seq&&e.seq<drained[0].seq);
  required(events.length>0&&same(events,obs.events));
  return wanted;
}
function holdMatches(db,hold,env,wanted){
  if(!hold||!propertyHash(env))return false;
  const original=stored(hold.original),incoming=stored(hold.incoming);
  if(!same(incoming,tuple(wanted))||same(original,incoming)||original[0]!==wanted.source)return false;
  const originalEffect=db.prepare('SELECT material,hash FROM labels WHERE source=? AND intentId=?').get(original[0],original[1]);
  if(!propertyHash(originalEffect)||!same(stored(originalEffect.material),original))return false;
  if(hold.reason==='intent conflict')return original[1]===wanted.intentId&&env.held===1&&same(stored(env.material),incoming);
  if(hold.reason==='envelope conflict')return env.held===0&&same(stored(env.material),original);
  return false;
}
// Production caller obtains wanted exclusively via referenceMaterial(), never from caller-supplied authority.
export function checkScopedDatabase(file,wanted,action){
  const db=new DatabaseSync(file,{readOnly:true});
  try{
    const effects=db.prepare('SELECT material, hash FROM labels WHERE source=? AND intentId=? LIMIT 2').all(wanted.source,wanted.intentId);
    const env=db.prepare('SELECT material,hash,held FROM envelopes WHERE source=? AND eventId=?').get(wanted.source,wanted.eventId);
    const holdRows=Number(db.prepare('SELECT count(*) AS n FROM holds WHERE source=? AND eventId=?').get(wanted.source,wanted.eventId).n);
    const conflict=action==='HOLD_REVIEW'; let ok=false;
    try{
      if(conflict && holdRows===1){
        const hold=db.prepare('SELECT reason,original,incoming FROM holds WHERE source=? AND eventId=?').get(wanted.source,wanted.eventId);
        ok=holdMatches(db,hold,env,wanted);
      } else if(!conflict && ['REPLAY_WITNESS','PASS_OBSERVE'].includes(action)&&holdRows===0&&effects.length===1){
        ok=propertyHash(effects[0])&&propertyHash(env)&&env.held===0&&same(stored(effects[0].material),tuple(wanted))&&same(stored(env.material),tuple(wanted));
      }
    }catch{ok=false;}
    return {check:conflict?'durable-hold':action==='REPLAY_WITNESS'?'one-effect-replay':'one-clean-effect',
      effectRows:effects.length,holdRows,ok,materialVerified:ok};
  }finally{db.close();}
}
