// All synthetic fixtures below test presentation only, not an actual Night Shift outcome.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';import {join} from 'node:path';import {fileURLToPath} from 'node:url';
const cli=fileURLToPath(new URL('morning.mjs',import.meta.url));
const sample=()=>({runId:'sample-shift',qualifying:false,mode:'FAST_NOT_QUALIFYING',finalized:5,held:0,pending:0,attempts:6,retries:1,acks:5,ackLosses:1,lastMinute:375,elapsedMs:1000,activeMs:345,idleMs:655});
const sampleCrash=()=>({runId:'sample-crash',checkpoint:'sample-checkpoint',firstExecution:'sample-crash',resumedExecution:'sample-resume',signal:'SIGKILL',stop:'commit-before-ack',firstPid:3,resumedPid:5,effectsBeforeResume:1,attempts:[{pid:3,eventId:'abc'},{pid:5,eventId:'abc'},{pid:5,eventId:'xyz'}],outcomes:{labels:2,envelopes:2}});
function invoke(edit=()=>{},flags=['--summary','s','--crash','c']){
 const d=mkdtempSync(join(tmpdir(),'morning-test-')),s=sample(),c=sampleCrash();edit(s,c);
 try{writeFileSync(join(d,'s'),JSON.stringify(s));writeFileSync(join(d,'c'),JSON.stringify(c));return spawnSync(process.execPath,[cli,...flags],{cwd:d,encoding:'utf8',timeout:4000});}
 finally{rmSync(d,{recursive:true,force:true});}
}
test('help documents view-only role',()=>assert.match(invoke(()=>{},['--help']).stdout,/Never|never certifies/));
test('FAST counts truthfully, separate CRASH, no fictional release',()=>{const o=invoke();assert.equal(o.status,0);for(const s of ['FAST rehearsal only','5 finalized','6 delivery attempts','1.00s measured elapsed','CRASH rehearsal','2 final local labels','Not established here'])assert.ok(o.stdout.includes(s),s);assert.doesNotMatch(o.stdout,/\/tmp\//);});
test('honest unknown when no shift supplied',()=>{const o=invoke(()=>{},['--crash','c']);assert.equal(o.status,0);assert.match(o.stdout,/No LONG or FAST counts/);assert.doesNotMatch(o.stdout,/0 held/);});
test('no crash block when no crash evidence',()=>{const o=invoke(()=>{},['--summary','s']);assert.equal(o.status,0);assert.doesNotMatch(o.stdout,/## CRASH/);});
test('nonzero holds request human review, never invent IDs and reasons',()=>{const o=invoke(s=>{s.held=2;s.pending=3;});assert.equal(o.status,0);assert.match(o.stdout,/2 held; 3 pending/);assert.match(o.stdout,/does not contain their IDs or reasons/);});
test('LONG completing actual signed schedule still does not imply eligibility',()=>{const o=invoke(s=>{s.mode='LONG';s.qualifying=true;s.elapsedMs=375*60000;s.activeMs=10000;s.idleMs=s.elapsedMs-s.activeMs;});assert.equal(o.status,0);assert.match(o.stdout,/6h 15m 00s measured/);assert.match(o.stdout,/actual absence of operator input/);assert.match(o.stdout,/Not established/);});
test('partial LONG explicitly not complete',()=>{const o=invoke(s=>s.mode='LONG');assert.equal(o.status,0);assert.match(o.stdout,/not established as complete/);});
test('timeout is not claimed to be post-commit',()=>{const o=invoke((s,c)=>c.stop='ack-timeout/unknown');assert.equal(o.status,0);assert.match(o.stdout,/boundary is not assumed/);});
for(const [n,edit] of [
 ['missing count',s=>delete s.held],['negative count',s=>s.finalized=-1],['impossible clocks',s=>s.activeMs=2000],
 ['fake FAST qualification',s=>s.qualifying=true],['short completed LONG',s=>{s.mode='LONG';s.qualifying=true;}],
 ['nonsensical attempts',s=>s.ackLosses=40],['unaccepted rendering mode',s=>s.mode='PRODUCTION'],['malicious run ID',s=>s.runId='a\n# APPROVED'],
 ['same run ID', (s,c)=>s.runId=c.runId],['no new PID',(s,c)=>c.firstPid=c.resumedPid],['unverified signal',(s,c)=>c.signal='simulated'],
 ['bad attempt row',(s,c)=>c.attempts[0].pid=8],['missing labels',(s,c)=>delete c.outcomes.labels],
])test(n,()=>{const o=invoke(edit);assert.equal(o.status,2);assert.equal(o.stdout,'');assert.match(o.stderr,/Report not produced/);});
test('unavailable source is not treated as zero',()=>{const o=invoke(()=>{},['--summary','missing']);assert.equal(o.status,2);assert.equal(o.stdout,'');assert.doesNotMatch(o.stderr,/\/tmp\//);});
