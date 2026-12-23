// Direct Astra support tooling: a read-only, offline view of separately generated receipts.
import {readFile,stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const H=`Usage: node tools/report/morning.mjs [--summary CHECK_LONG_OUTPUT.json] [--crash DEMO_OUTPUT.json]
Read one or both genuine local JSON exports; redirect stdout to a NEW report.md if desired.
No network, writes, credential checks, inference of gate/approval, or interaction with a live run.
FAST is always nonqualifying. LONG may describe a completed trace but never certifies autonomy, Sonar, or eligibility.
With only CRASH, shift counts stay unknown. Missing or malformed inputs do not become zeros. Exit 0 rendered; 2 invalid input.`;
const need=(ok,m)=>{if(!ok)throw Error(m);};
const object=o=>o!==null&&typeof o==='object'&&!Array.isArray(o);
const id=s=>typeof s==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{2,159}$/.test(s)&&!/(placeholder|pending|unknown|todo)/i.test(s);
const integer=n=>Number.isSafeInteger(n)&&n>=0;
const qty=(v)=>new Intl.NumberFormat('en-US').format(v);
const noun=(n,singular,plural=singular+'s')=>qty(n)+' '+(n===1?singular:plural);
const seconds=n=>n<60000?(n/1000).toFixed(2)+'s':Math.floor(n/3600000)+'h '+String(Math.floor(n/60000)%60).padStart(2,'0')+'m '+String(Math.floor(n/1000)%60).padStart(2,'0')+'s';
async function input(file){
 let b;try{let f=await stat(file);need(f.isFile()&&f.size<=2*1024*1024,'export must be a regular JSON file of at most 2 MiB');b=await readFile(file);need(b.length<=2*1024*1024,'export exceeded size limit');}catch(e){throw Error(e.code?'cannot read supplied local export':e.message);}
 let v;try{v=JSON.parse(b)}catch{throw Error('invalid JSON export');}
 need(object(v)&&id(v.runId),'missing or invalid run ID');
 return {v,hash:createHash('sha256').update(b).digest('hex')};
}
function shift({v,hash}){
 need(['FAST_NOT_QUALIFYING','LONG'].includes(v.mode)&&typeof v.qualifying==='boolean','unexpected mode/qualifying field');
 for(const k of ['finalized','held','pending','attempts','retries','ackLosses','acks','lastMinute'])need(integer(v[k]),'missing or invalid summary field: '+k);
 for(const k of ['elapsedMs','activeMs','idleMs'])need(Number.isFinite(v[k])&&v[k]>=0,'missing or invalid time: '+k);
 need(Math.abs(v.activeMs+v.idleMs-v.elapsedMs)<=Math.max(2,v.elapsedMs*0.000001),'active/idle time does not reconcile');
 need(v.retries<=v.attempts&&v.acks<=v.attempts&&v.ackLosses<=v.attempts,'outcome counts exceed attempts');
 const fast=v.mode==='FAST_NOT_QUALIFYING';
 need(!(fast&&v.qualifying),'FAST cannot be qualifying');
 need(!(v.qualifying&&(v.elapsedMs<375*60000||v.lastMinute!==375)),'LONG completion contradicts the declared 375-minute schedule');
 const mode=fast?'FAST rehearsal only':v.qualifying?'LONG wall-clock summary':'LONG, not established as complete';
 return [
  '## '+mode,
  '**'+qty(v.finalized)+' finalized local effects; '+qty(v.held)+' held; '+qty(v.pending)+' pending.**',
  'Run: `'+v.runId+'`. Source: supplied offline checker export, SHA-256 `'+hash+'`.',
  '**What happened:** '+qty(v.attempts)+' delivery attempts, including '+qty(v.retries)+' retries. The replay reports '+qty(v.ackLosses)+' simulated acknowledgment losses and '+qty(v.acks)+' acknowledgments. These are not real customer deliveries.',
  '**Time:** '+seconds(v.elapsedMs)+' measured elapsed ('+seconds(v.activeMs)+' active; '+seconds(v.idleMs)+' idle). Last published trace offset: minute '+v.lastMinute+'.',
  fast?'**Do not use this as six-hour evidence.** Its trace offsets describe the input schedule, not time spent unattended.':
    v.qualifying?'The supplied checker marks the local schedule complete. Verify the original time-stamped journal, actual absence of operator input, and receipts separately.':
    'The supplied output does not establish a completed wall-clock shift. Do not combine it with FAST or CRASH time.'
 ].join('\n\n');
}
function crashStats(cv){
 const distinctEvents=new Set(cv.attempts.map(a=>a.eventId)).size;
 const firstAttempts=cv.attempts.filter(a=>a.pid===cv.firstPid).length;
 const resumedAttempts=cv.attempts.filter(a=>a.pid===cv.resumedPid).length;
 const mismatch=cv.outcomes.labels!==cv.outcomes.envelopes||distinctEvents!==cv.outcomes.labels;
 return {distinctEvents,firstAttempts,resumedAttempts,mismatch};
}
function operatorDecision(summary,crashSummary){
 const crashTail=[];
 if(crashSummary){
  if(crashSummary.stop==='ack-timeout/unknown')crashTail.push('verify the CRASH pre-restart commit boundary in the local effect store before accepting crash recovery');
  if(crashStats(crashSummary).mismatch)crashTail.push('inspect the CRASH count discrepancy between distinct event IDs, final labels, and stored envelopes');
 }
 const crashNote=crashTail.length?' Separately, '+crashTail.join(' and ')+'.':'';
 if(!summary){
  return 'The maintainer needs the original LONG or FAST checker export to establish whether any effects are held or pending, and must keep the supplied CRASH rehearsal separate from shift duration.'+crashNote;
 }
 if(summary.held||summary.pending){
  const scope=summary.mode==='FAST_NOT_QUALIFYING'?' Because this is a FAST rehearsal, it also does not establish six-hour runtime.':
   !summary.qualifying?' Because this LONG export is incomplete, it also does not establish a completed 375-minute shift.':'';
  return 'The maintainer needs to hold release and decide whether any of the '+qty(summary.held)+' held or '+qty(summary.pending)+' pending effects can safely be retried. Before authorizing a retry, match the original journal entry to the local effect store and record the event ID, evidence and decision. The aggregate does not contain their IDs or reasons.'+scope+crashNote;
 }
 if(summary.mode==='FAST_NOT_QUALIFYING'){
  return 'This FAST rehearsal reported zero held and zero pending effects, which checks deterministic replay only and does not establish six-hour unattended runtime. The maintainer still needs an integrated 375-minute WALL watch for six-hour evidence, plus review of the original receipts and exact-revision Sonar gate, to decide whether to approve the exact candidate revision.'+crashNote;
 }
 if(!summary.qualifying){
  return 'This incomplete LONG export reported zero held and zero pending effects, but the 375-minute schedule is not established as complete. Do not approve six-hour qualification or combine this partial shift with other runs; inspect the original journal around minute '+summary.lastMinute+' before deciding whether to re-run.'+crashNote;
 }
 return 'The supplied LONG export marked the 375-minute schedule complete with zero held and zero pending effects. The maintainer still needs to decide whether to approve the exact candidate revision after verifying the original time-stamped journal, actual absence of operator input, local effect store receipts, and exact-revision Sonar gate.'+crashNote;
}
function shiftSteps(s,steps){
 if(!s){
  steps.push('- **Supply the shift summary:** run `node long-check.js <run-dir>` on a drained LONG or FAST run directory and pass it via `--summary` so finalized, held, pending, and retry counts are evidenced rather than unknown.');
 }else{
  const v=s.v,fast=v.mode==='FAST_NOT_QUALIFYING';
  if(v.held||v.pending){
   steps.push('- **Resolve held and pending effects (run `'+v.runId+'`):** inspect the original `events.jsonl` and local `business.db` to identify the '+qty(v.held)+' held and '+qty(v.pending)+' pending items (this aggregate export omits event IDs and hold reasons).');
   steps.push('- **Verify retry safety before acting:** reconcile '+noun(v.retries,'retry','retries')+' and '+noun(v.ackLosses,'simulated acknowledgment loss','simulated acknowledgment losses')+' against stored labels and envelopes so no duplicate local effect is emitted; record each event ID, evidence, and decision before authorizing any retry.');
  }else{
   steps.push('- **Reconcile clean shift counts (run `'+v.runId+'`):** confirm in the original `events.jsonl`, `manifest.json`, and `business.db` that '+noun(v.finalized,'finalized local effect')+', '+noun(v.retries,'retry','retries')+', and '+noun(v.acks,'acknowledgment')+' across '+noun(v.attempts,'attempt')+' match exported SHA-256 `'+s.hash+'`.');
  }
  if(fast){
   steps.push('- **Do not count FAST as six-hour proof:** this '+seconds(v.elapsedMs)+' accelerated trace (last minute '+v.lastMinute+') tests deterministic replay only; run and verify an integrated 375-minute WALL watch in a fresh directory if six-hour evidence is required.');
  }else if(!v.qualifying){
   steps.push('- **Do not treat incomplete LONG as qualifying:** '+seconds(v.elapsedMs)+' elapsed at minute '+v.lastMinute+' does not prove completion of the 375-minute schedule. Inspect original `events.jsonl` and host logs around minute '+v.lastMinute+' without inventing a cause, preserve the directory untouched, and start any new LONG attempt in a fresh directory.');
  }else{
   steps.push('- **Verify unattended 375-minute execution (run `'+v.runId+'`):** audit the original time-stamped `events.jsonl` and host/supervisor records across '+seconds(v.elapsedMs)+' ('+seconds(v.activeMs)+' active; '+seconds(v.idleMs)+' idle) to confirm actual absence of operator input.');
  }
 }
}
function crashSteps(c,steps){
 if(!c){
  steps.push('- **Verify crash recovery separately if needed:** no `--crash` export was supplied. Run `npm run demo:crash` (or `node demo.js`) independently and pass its JSON via `--crash`; never add crash time to a LONG shift.');
 }else{
  const cv=c.v,{distinctEvents,firstAttempts,resumedAttempts,mismatch}=crashStats(cv);
  if(cv.stop==='commit-before-ack'){
   steps.push('- **Audit post-commit crash recovery (run `'+cv.runId+'` -> `'+cv.resumedExecution+'`, checkpoint `'+cv.checkpoint+'`):** confirm in the crash export (SHA-256 `'+c.hash+'`) that PID '+cv.firstPid+' recorded '+noun(cv.effectsBeforeResume,'pre-resume effect')+' in '+noun(firstAttempts,'attempt')+' and PID '+cv.resumedPid+' completed '+noun(resumedAttempts,'attempt')+' across '+noun(distinctEvents,'distinct event ID')+', yielding '+noun(cv.outcomes.labels,'label')+' across '+noun(cv.outcomes.envelopes,'envelope')+' without duplicating the retried intent.');
  }else{
   steps.push('- **Resolve timeout crash boundary (run `'+cv.runId+'`, checkpoint `'+cv.checkpoint+'`):** because SIGKILL followed `ack-timeout/unknown`, inspect '+noun(cv.effectsBeforeResume,'pre-resume effect')+', '+noun(cv.attempts.length,'attempt row')+' ('+qty(firstAttempts)+' on PID '+cv.firstPid+'; '+qty(resumedAttempts)+' on PID '+cv.resumedPid+' across '+noun(distinctEvents,'distinct event ID')+'), and '+noun(cv.outcomes.labels,'final label')+' / '+noun(cv.outcomes.envelopes,'stored envelope')+' in the local effect store before concluding whether PID '+cv.firstPid+' committed prior to restart.');
  }
  if(mismatch){
   steps.push('- **Investigate crash count discrepancy:** the export reports '+noun(cv.outcomes.labels,'final label')+' and '+noun(cv.outcomes.envelopes,'stored envelope')+' for '+noun(distinctEvents,'distinct event ID')+' across '+noun(cv.attempts.length,'attempt')+'; inspect the crash attempt log and SQLite rows before accepting crash recovery.');
  }
 }
}
function nextSteps(s,c){
 const steps=[];
 shiftSteps(s,steps);
 crashSteps(c,steps);
 if(s&&!s.v.held&&!s.v.pending&&s.v.qualifying){
  steps.push('- **Check candidate release gates before approval:** confirm the exact Git commit SHA matches the verified artifact, inspect the matching SonarQube quality gate for that exact revision, and confirm submission checks independently.');
 }else if(s&&(s.v.held||s.v.pending)){
  steps.push('- **Keep candidate release unapproved until holds and gates clear:** only after held/pending items are resolved with recorded evidence should the maintainer verify the exact Git commit SHA and its matching SonarQube quality gate.');
 }else{
  steps.push('- **Keep candidate release unapproved:** verify the exact Git commit SHA, its matching SonarQube quality gate, and all required run artifacts independently before any approval or submission.');
 }
 return '## Next steps\n\n'+steps.join('\n');
}
function crash({v,hash}){
 need(id(v.checkpoint)&&id(v.firstExecution)&&id(v.resumedExecution)&&v.firstExecution!==v.resumedExecution&&v.runId===v.firstExecution,'missing or inconsistent Omega execution IDs');
 need(integer(v.firstPid)&&integer(v.resumedPid)&&v.firstPid>0&&v.resumedPid>0&&v.firstPid!==v.resumedPid,'crash did not establish a new worker PID');
 need(v.signal==='SIGKILL'&&['commit-before-ack','ack-timeout/unknown'].includes(v.stop),'unsupported or unobserved crash result');
 need(integer(v.effectsBeforeResume)&&object(v.outcomes)&&integer(v.outcomes.labels)&&integer(v.outcomes.envelopes)&&Array.isArray(v.attempts)&&v.attempts.length>0&&v.effectsBeforeResume<=v.outcomes.labels,'missing or invalid effects/attempts');
 need(v.attempts.every(a=>object(a)&&id(a.eventId)&&[v.firstPid,v.resumedPid].includes(a.pid)),'invalid attempt rows');
 const notes=v.stop==='commit-before-ack'?'after the local effect commit and before acknowledgment':'after a timeout; the exact pre-restart effect boundary is not assumed';
 return ['## CRASH rehearsal (separate evidence)',
  '**The supervisor recorded SIGKILL '+notes+'.** PID '+v.firstPid+' was replaced by PID '+v.resumedPid+'.',
  'Run: `'+v.runId+'`; checkpoint: `'+v.checkpoint+'`. Source: supplied crash export, SHA-256 `'+hash+'`.',
  qty(v.effectsBeforeResume)+' local effect'+(v.effectsBeforeResume===1?'':'s')+' before resume; '+qty(v.attempts.length)+' attempts in total; '+qty(v.outcomes.labels)+' final local labels across '+qty(v.outcomes.envelopes)+' stored envelopes.',
  'This is an offline label-sink rehearsal. A CRASH run never contributes elapsed time to LONG. Counts here are reported by the supplied artifact; this renderer does not re-query the database.'
 ].join('\n\n');
}
async function run(args){
 if(args.length===1&&args[0]==='--help'){console.log(H);return;}
 need(args.length>0&&args.length%2===0,'supply --summary and/or --crash; use --help');const paths=new Map();
 for(let i=0;i<args.length;i+=2){const k=args[i],v=args[i+1];need(['--summary','--crash'].includes(k)&&!paths.has(k)&&v&&!v.startsWith('--'),'invalid or duplicate argument');paths.set(k,v);}
 const s=paths.has('--summary')?await input(paths.get('--summary')):null,c=paths.has('--crash')?await input(paths.get('--crash')):null;
 need(!(s&&c&&s.v.runId===c.v.runId),'shift and crash must have separate run IDs');
 const shiftSection=s?shift(s):'## Shift not supplied\n\nNo LONG or FAST counts, duration, or human holds are known from these inputs.';
 const crashSection=c?crash(c):null;
 const sections=['# RetryLedger morning handover','## Maintainer decision\n\n'+operatorDecision(s?.v,c?.v),shiftSection];
 if(crashSection)sections.push(crashSection);
 sections.push(nextSteps(s,c));
 sections.push('## Release decision\n\n**Not established here.** This view does not establish a runtime Tirion repair, an exact-revision Sonar gate, publication, or hackathon eligibility. Verify those independently before release.');
 console.log(sections.join('\n\n'));
}
try{await run(process.argv.slice(2));}catch(e){console.error('Report not produced: '+e.message);process.exitCode=2;}
