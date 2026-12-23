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
test('leads with the maintainer decision supported by each evidence set',()=>{
 const clean=invoke();
 assert.match(clean.stdout,/## Maintainer decision\n\n[^\n]+does not establish six-hour unattended runtime[^\n]+decide whether to approve the exact candidate revision[^\n]+\n\n## FAST rehearsal only/);
 const held=invoke(s=>{s.held=2;s.pending=3;});
 assert.match(held.stdout,/decide whether any of the 2 held or 3 pending effects can safely be retried/);
 assert.match(held.stdout,/match the original journal entry to the local effect store/);
 assert.match(held.stdout,/does not establish six-hour runtime/);
 const partialLong=invoke(s=>{s.mode='LONG';});
 assert.match(partialLong.stdout,/## Maintainer decision\n\n[^\n]+375-minute schedule is not established as complete[^\n]+\n\n## LONG, not established as complete/);
 const fullLong=invoke(s=>{s.mode='LONG';s.qualifying=true;s.elapsedMs=375*60000;s.activeMs=10000;s.idleMs=s.elapsedMs-s.activeMs;});
 assert.match(fullLong.stdout,/## Maintainer decision\n\n[^\n]+375-minute schedule complete[^\n]+exact-revision Sonar gate[^\n]+\n\n## LONG wall-clock summary/);
 const crashOnly=invoke(()=>{},['--crash','c']);
 assert.match(crashOnly.stdout,/needs the original LONG or FAST checker export/);
 assert.doesNotMatch(crashOnly.stdout,/decide whether to approve/);
});
test('provides actionable evidence-based next steps for every shift and crash case',()=>{
 const fastAndCrash=invoke();
 assert.match(fastAndCrash.stdout,/## Next steps\n\n- \*\*Reconcile clean shift counts \(run `sample-shift`\):\*\*[^\n]+5 finalized local effects, 1 retry, and 5 acknowledgments across 6 attempts/);
 assert.match(fastAndCrash.stdout,/Do not count FAST as six-hour proof:[^\n]+1\.00s accelerated trace \(last minute 375\)/);
 assert.match(fastAndCrash.stdout,/Audit post-commit crash recovery \(run `sample-crash` -> `sample-resume`, checkpoint `sample-checkpoint`\):[^\n]+PID 3 recorded 1 pre-resume effect in 1 attempt and PID 5 completed 2 attempts across 2 distinct event IDs, yielding 2 labels across 2 envelopes/);
 assert.match(fastAndCrash.stdout,/Keep candidate release unapproved:/);

 const summaryOnly=invoke(()=>{},['--summary','s']);
 assert.match(summaryOnly.stdout,/Verify crash recovery separately if needed:[^\n]+npm run demo:crash/);

 const crashOnly=invoke(()=>{},['--crash','c']);
 assert.match(crashOnly.stdout,/Supply the shift summary:[^\n]+node long-check.js <run-dir>/);

 const heldLong=invoke(s=>{s.mode='LONG';s.held=2;s.pending=3;s.elapsedMs=120000;s.activeMs=1000;s.idleMs=119000;s.lastMinute=2;});
 assert.match(heldLong.stdout,/Resolve held and pending effects \(run `sample-shift`\):[^\n]+2 held and 3 pending items/);
 assert.match(heldLong.stdout,/Verify retry safety before acting:[^\n]+1 retry and 1 simulated acknowledgment loss/);
 assert.match(heldLong.stdout,/Do not treat incomplete LONG as qualifying:[^\n]+2m 00s elapsed at minute 2/);
 assert.match(heldLong.stdout,/Keep candidate release unapproved until holds and gates clear:/);

 const fullLong=invoke(s=>{s.mode='LONG';s.qualifying=true;s.elapsedMs=375*60000;s.activeMs=10000;s.idleMs=s.elapsedMs-s.activeMs;});
 assert.match(fullLong.stdout,/Verify unattended 375-minute execution \(run `sample-shift`\):[^\n]+6h 15m 00s \(10\.00s active; 6h 14m 50s idle\)/);
 assert.match(fullLong.stdout,/Check candidate release gates before approval:/);

 const timeoutCrash=invoke((s,c)=>{c.stop='ack-timeout/unknown';c.effectsBeforeResume=0;});
 assert.match(timeoutCrash.stdout,/verify the CRASH pre-restart commit boundary/);
 assert.match(timeoutCrash.stdout,/Resolve timeout crash boundary \(run `sample-crash`, checkpoint `sample-checkpoint`\):[^\n]+0 pre-resume effects, 3 attempt rows \(1 on PID 3; 2 on PID 5 across 2 distinct event IDs\), and 2 final labels \/ 2 stored envelopes/);

 const mismatchCrash=invoke((s,c)=>{c.outcomes.envelopes=3;});
 assert.match(mismatchCrash.stdout,/inspect the CRASH count discrepancy/);
 assert.match(mismatchCrash.stdout,/Investigate crash count discrepancy:[^\n]+2 final labels and 3 stored envelopes for 2 distinct event IDs across 3 attempts/);
});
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
