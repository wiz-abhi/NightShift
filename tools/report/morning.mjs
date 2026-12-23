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
    'The supplied output does not establish a completed wall-clock shift. Do not combine it with FAST or CRASH time.',
  v.held||v.pending?'**Human follow-up:** inspect the recorded holds/pending items in the original journal. The aggregate does not contain their IDs or reasons; no action has been approved.':
   '**Human follow-up:** no held or pending effects were reported in this summary. That alone does not approve a code change.'
 ].join('\n\n');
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
 const sections=['# RetryLedger morning handover',s?shift(s):'## Shift not supplied\n\nNo LONG or FAST counts, duration, or human holds are known from these inputs.'];
 if(c)sections.push(crash(c));
 sections.push('## Release decision\n\n**Not established here.** This view does not establish a runtime Tirion repair, an exact-revision Sonar gate, publication, or hackathon eligibility. Verify those independently before release.');
 console.log(sections.join('\n\n'));
}
try{await run(process.argv.slice(2));}catch(e){console.error('Report not produced: '+e.message);process.exitCode=2;}
