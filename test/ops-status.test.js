// Synthetic fixtures for a read-only status view, not evidence of actual model calls.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtempSync as temp,mkdirSync,writeFileSync as write,readFileSync as read,rmSync,symlinkSync,linkSync,appendFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {inspectStatus} from '../tools/ops/status.mjs';
const cli=fileURLToPath(new URL('../tools/ops/status.mjs',import.meta.url));
const time=1700000000000, sha='a'.repeat(40),id='9a940a88-e1e0-42c5-b216-f82d1eb43a6c',sid='29cd0738-0026-4d41-ad50-99eeb339df87';
const H=(s)=>createHash('sha256').update(s).digest('hex');
const side={status:'verified',pid:903,startTicks:13};
const j=(x)=>JSON.stringify(x)+'\n';
function fixture(t,options={}){
 const d=temp(join(tmpdir(),'opsfixture-'));t.after(()=>rmSync(d,{recursive:true,force:true}));
 const gate={decision:'PASS',gateStatus:'OK',sha,branch:'main',projectKey:'wiz-abhi_NightShift',subject:'public-source',analysisId:sid,
 workflowStatus:'SUCCEEDED',workflowRunId:'workflow_run_'+sid,toolCalls:1,...options.gate};
 const pin=j({schema:2,mode:'WALL_LOCAL',sha,entranceSidecar:side,entranceHolds:[],sourceSonarGate:gate,...options.pin});write(join(d,'watch.json'),pin);
 const m=j({schema:1,mode:'LONG',runId:id});mkdirSync(join(d,'trace'));write(join(d,'trace/manifest.json'),m);
 let watch=[{kind:'watch-start',pinHash:H(pin),wall:time,ms:0,seq:1,sidecar:side}];
 for(const offset of (options.hb??[30000]))watch.push({kind:'heartbeat',wall:time+offset,ms:offset,seq:watch.length+1,sidecar:side});
 const ev=[{kind:'run-start',at:new Date(time+20).toISOString(),manifestHash:H(m),runId:id,mode:'LONG',seq:1},
 {kind:'batch-drained',at:new Date(time+800).toISOString(),minute:0,runId:id,seq:2}];
 if(options.stop){watch.push({kind:'watch-stop',wall:time+35000,ms:35000,seq:watch.length+1,sidecar:side,traceRunId:id,pinsRechecked:true});
 ev.push({kind:'run-stop',at:new Date(time+34000).toISOString(),runId:id,seq:3})}
 options.mutate?.(watch,ev);
 write(join(d,'triage.jsonl'),watch.map(j).join(''));write(join(d,'trace/events.jsonl'),ev.map(j).join(''));return d;
}
const run=(d,delta=40000)=>inspectStatus(d,time+delta);
test('recent linked receipts expose only an allowlisted projection, not qualification',t=>{let x=run(fixture(t));assert.equal(x.state,'ACTIVE');assert.equal(x.startUtc,new Date(time+20).toISOString());assert.equal(x.heartbeatAgeSeconds,10);assert.equal(x.runId,id);assert.equal(x.lastDrainedMinute,0);assert.equal(x.qualification,'NOT_VERIFIED');assert.doesNotMatch(JSON.stringify(x),/903|startTicks|workDir|parentPid/)});
test('recently resumed heartbeat cannot erase a historical gap',t=>{assert.equal(run(fixture(t,{hb:[30000,150001]}),151000).reason,'CLOCK_OR_HEARTBEAT_GAP')});
test('90s threshold is strict; first heartbeat never faked',t=>{let d=fixture(t);assert.equal(run(d,120000).state,'ACTIVE');assert.equal(run(d,120001).state,'STALE');d=fixture(t,{hb:[]});assert.equal(run(d).reason,'AWAITING_FIRST_HEARTBEAT');assert.equal(run(d,90001).state,'STALE')});
test('complete closure never claims verification',t=>assert.equal(run(fixture(t,{stop:true})).state,'ENDED_UNVERIFIED'));
test('future wall, counter discontinuity or sidecar loss cannot appear active',t=>{
 for(const mutate of [(w)=>w[1].wall+=500000,(w)=>w[1].seq++,(w)=>w[1].sidecar={...side,status:'missing'},(w)=>w[1].sidecar={...side,pid:7},(w,e)=>e[1].runId=sid,(w)=>w[0].pinHash='bogus']){
  assert.equal(run(fixture(t,{mutate})).state,'INCOMPLETE');
 }});
test('pin admission must identify actual project/main/revision and verdict',t=>{for(const gate of [{decision:'HOLD'},{sha:'b'.repeat(40)},{branch:'other'},{projectKey:'other'},{analysisId:'private path input'},{workflowStatus:'FAILED'}])
 assert.equal(run(fixture(t,{gate})).reason,'SOURCE_ADMISSION_NOT_BOUND')});
test('no provider and no trace/start => no activity',t=>{assert.equal(run(fixture(t,{pin:{entranceSidecar:{status:'unknown'}}})).reason,'PROVIDER_NOT_VERIFIED');
 const d=fixture(t);write(join(d,'triage.jsonl'),'');assert.equal(run(d).reason,'MISSING_WATCH_START');
 rmSync(join(d,'watch.json'));assert.equal(run(d).reason,'MISSING_ENTRANCE_PIN')});
test('no artifacts versus actual entrance rejection',t=>{const d=fixture(t,{pin:{entranceHolds:['arbitrary private text']}});rmSync(join(d,'triage.jsonl'));rmSync(join(d,'trace'),{recursive:true});assert.equal(run(d).state,'HELD');rmSync(join(d,'watch.json'));assert.equal(run(d).state,'NOT_STARTED');assert.equal(run(join(d,'absent')).state,'NOT_STARTED')});
test('partial last line ignored even at split UTF-8; closed invalid row rejected without echo',t=>{const d=fixture(t);appendFileSync(join(d,'triage.jsonl'),Buffer.from([123,34,240,159]));assert.equal(run(d).partialTail,true);assert.equal(run(d).state,'ACTIVE');appendFileSync(join(d,'triage.jsonl'),'secret-private\n');const x=run(d);assert.equal(x.state,'INCOMPLETE');assert.doesNotMatch(JSON.stringify(x),/secret|private/i)});
test('links and oversize/long line refused',t=>{for(const type of ['sym','hard','size','line']){const d=fixture(t);const p=join(d,'triage.jsonl');
 if(type==='size')write(join(d,'watch.json'),Buffer.alloc(65537));else if(type==='line')appendFileSync(p,'x'.repeat(65537));else{const origin=join(d,'other');write(origin,read(p));rmSync(p);(type==='hard'?linkSync:symlinkSync)(origin,p)}
 assert.equal(run(d).state,'INCOMPLETE')}});
test('zero-argument CLI reads only the child cwd and prints the public projection',t=>{
 const cwd=fixture(t,{stop:true,pin:{workDir:'private-marker'}});
 const other=fixture(t,{pin:{schema:99}});
 const r=spawnSync(process.execPath,[cli],{cwd,encoding:'utf8',env:{PWD:other}});
 assert.equal(r.status,0);assert.equal(r.stderr,'');
 const result=JSON.parse(r.stdout);
 assert.equal(result.state,'ENDED_UNVERIFIED');assert.equal(result.runId,id);
 assert.equal(result.qualification,'NOT_VERIFIED');assert.equal(result.lastDrainedMinute,0);
 assert.ok(!r.stdout.includes(cwd));assert.ok(!r.stdout.includes(other));
 assert.doesNotMatch(r.stdout,/private-marker|workDir|startTicks|"pid"/);
});
test('CLI rejects all extra arguments without echoing them or emitting status',t=>{
 const cwd=fixture(t,{stop:true});
 for(const args of [[cwd],['--help'],[''],['private-marker','extra']]){
  const r=spawnSync(process.execPath,[cli,...args],{cwd,encoding:'utf8'});
  assert.equal(r.status,2);assert.equal(r.stdout,'');
  assert.equal(r.stderr,'Usage: node /absolute/path/to/tools/ops/status.mjs\n');
 }
});

test('schema 3 uses the same pinned admission and liveness view, never sample qualification',t=>{
 assert.equal(run(fixture(t,{pin:{schema:3}})).state,'ACTIVE');
 const no=run(fixture(t,{pin:{schema:3},gate:{sha:'b'.repeat(40)}}));
 assert.equal(no.reason,'SOURCE_ADMISSION_NOT_BOUND'); assert.equal(no.qualification,'NOT_VERIFIED');
 const ended=run(fixture(t,{pin:{schema:3},stop:true})); assert.equal(ended.state,'ENDED_UNVERIFIED');
});
test('unsupported numeric versions HOLD before reading or publishing any untrusted fields',t=>{
 for(const schema of [1,4,99]){const x=run(fixture(t,{pin:{schema}}));
 assert.equal(x.state,'HELD');assert.equal(x.reason,'UNSUPPORTED_WATCH_SCHEMA');assert.equal(x.runId,null);assert.equal(x.sourceSha,null);assert.equal(x.qualification,'NOT_VERIFIED')}
});
