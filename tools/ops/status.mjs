// Astra-authored read-only operator display. Does not replace the native verifier.
import {createHash} from 'node:crypto';
import {closeSync, constants, fstatSync, lstatSync, openSync, readSync, realpathSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const SMALL=65536, JOURNAL=16*1024*1024, LINE=65536, GAP=90000;
const UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i, SHA=/^[0-9a-f]{40}$/i;
const valid=(ok)=>{if(!ok)throw Error('INVALID')};
const hash=(b)=>createHash('sha256').update(b).digest('hex');
const integer=(n)=>Number.isSafeInteger(n)&&n>=0;
const instant=(n)=>integer(n)&&n>0&&n<8.64e15;
const utc=(n)=>new Date(n).toISOString();
const field=(re,s)=>typeof s==='string'&&re.test(s);
const own=(s)=>typeof process.getuid==='function'&&s.uid===process.getuid();
function dir(path) {
 const s=lstatSync(path,{throwIfNoEntry:false}); if(!s)return null;
 valid(s.isDirectory()&&own(s)&&realpathSync(path)===path);return s;
}
function snap(parent,name,limit) {
 const before=dir(parent); if(!before)return null;
 const p=join(parent,name);const s=lstatSync(p,{throwIfNoEntry:false});if(!s)return null;
 valid(s.isFile()&&own(s)&&s.nlink===1&&s.size<=limit);
 const fd=openSync(p,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
 try {
  const opened=fstatSync(fd);valid(opened.dev===s.dev&&opened.ino===s.ino&&opened.size>=s.size&&opened.size<=limit);
  const bytes=Buffer.alloc(s.size);let n=0;
  while(n<s.size){const got=readSync(fd,bytes,n,s.size-n,n);valid(got>0);n+=got;}
  const after=dir(parent);valid(after&&after.dev===before.dev&&after.ino===before.ino);return bytes;
 }finally{closeSync(fd)}
}
function decode(bytes){return new TextDecoder('utf-8',{fatal:true}).decode(bytes)}
function scan(bytes,visit){
 let start=0,num=0;
 while(start<bytes.length){const end=bytes.indexOf(10,start);
  if(end<0){valid(bytes.length-start<=LINE);return {num,partial:true}}
  valid(end>start&&end-start<=LINE&&num<80000);const r=JSON.parse(decode(bytes.subarray(start,end)));
  num++;valid(r?.seq===num);visit(r,num);start=end+1;
 }
 return {num,partial:false};
}
function recordGate(g,sha){return g?.decision==='PASS'&&g.gateStatus==='OK'&&g.sha===sha&&g.branch==='main'&&
 g.projectKey==='wiz-abhi_NightShift'&&g.subject==='public-source'&&field(UUID,g.analysisId)&&g.workflowStatus==='SUCCEEDED'&&
 g.toolCalls===1&&typeof g.workflowRunId==='string'&&g.workflowRunId.startsWith('workflow_run_')&&field(UUID,g.workflowRunId.slice(13));}
const allowedModes=new Set(['FAST_OFFLINE','FAST_LOCAL','WALL_LOCAL']);
const traceKinds=new Set(['run-start','run-stop','release','batch-drained','omega-step','role-work','candidate','retry','attempt-start','attempt-stop','ack','effect-result','outcome','omega-checkpoint']);
const watchKinds=new Set(['watch-start','heartbeat','attempt-start','attempt-end','handover','watch-stop']);
// Programmatic callers must supply a trusted, owner-controlled directory.
export function inspectStatus(input,now=Date.now()){
 const out={state:'INCOMPLETE',reason:'NO_COMPLETE_EVIDENCE',qualification:'NOT_VERIFIED',mode:null,sourceSha:null,
  recordedSourceAdmission:'NOT_ESTABLISHED',runId:null,watchStartUtc:null,startUtc:null,lastHeartbeatUtc:null,heartbeatAgeSeconds:null,
  lastDrainedMinute:null,partialTail:false};
 const finish=(state,reason)=>({...out,state,reason});
 try{
  valid(typeof input==='string'&&input.length>0&&input.length<=4096&&instant(now));
  const root=resolve(input);if(!dir(root))return finish('NOT_STARTED','NO_RUN_DIRECTORY');
  const pb=snap(root,'watch.json',SMALL);
  if(!pb)return (snap(root,'triage.jsonl',JOURNAL)||dir(join(root,'trace')))?
   finish('INCOMPLETE','MISSING_ENTRANCE_PIN'):finish('NOT_STARTED','NO_ENTRANCE_PIN');
  const p=JSON.parse(decode(pb));valid(p && Number.isInteger(p.schema));
  if(p.schema!==2 && p.schema!==3)return finish('HELD','UNSUPPORTED_WATCH_SCHEMA');
  // Versions 2/3 share entrance and heartbeat fields. Full sample/relocation checks belong to the native verifier.
  valid(allowedModes.has(p.mode)&&Array.isArray(p.entranceHolds));out.mode=p.mode;
  if(p.mode!=='FAST_OFFLINE'){valid(field(SHA,p.sha));out.sourceSha=p.sha}
  const gate=recordGate(p.sourceSonarGate,p.sha);
  out.recordedSourceAdmission=gate?'RECORDED_EXACT_PASS':'NOT_ESTABLISHED';
  const dirTrace=join(root,'trace'),w=snap(root,'triage.jsonl',JOURNAL);
  const held=p.entranceHolds.length>0;
  if(held){valid(!w&&!dir(dirTrace));return finish('HELD','ENTRANCE_REJECTED')}
  if(p.mode==='WALL_LOCAL'&&!gate)return finish('INCOMPLETE','SOURCE_ADMISSION_NOT_BOUND');
  const local=p.mode!=='FAST_OFFLINE';const initial=p.entranceSidecar;
  if(local&&(initial?.status!=='verified'||!integer(initial.pid)||initial.pid<2||!integer(initial.startTicks)))return finish('INCOMPLETE','PROVIDER_NOT_VERIFIED');
  if(!w)return finish('INCOMPLETE','MISSING_WATCH_START');
  let origin,originMs,prevWall,prevMs,anchor,hb,gap=false,providerLost=false,stop=null;
  const ws=scan(w,(r,n)=>{
   valid(watchKinds.has(r.kind)&&instant(r.wall)&&Number.isFinite(r.ms)&&r.ms>=0&&
    (n===1||(r.wall>=prevWall&&r.ms>=prevMs))&&!stop);
   if(n===1){valid(r.kind==='watch-start'&&r.pinHash===hash(pb));origin=r.wall;originMs=r.ms;anchor=r.wall;out.watchStartUtc=utc(origin)}
   else valid(r.kind!=='watch-start');
   if(local)providerLost ||= r.sidecar?.status!=='verified'||r.sidecar?.startTicks!==initial.startTicks||r.sidecar?.pid!==initial.pid;
   if(Math.abs((r.wall-origin)-(r.ms-originMs))>5000)gap=true;
   if(r.wall-anchor>GAP)gap=true;
   if(r.kind==='heartbeat'){hb=r.wall;anchor=hb;out.lastHeartbeatUtc=utc(hb)}
   if(r.kind==='watch-stop')stop=r;
   prevMs=r.ms;prevWall=r.wall;
  });
  out.partialTail=ws.partial;
  if(!ws.num)return finish('INCOMPLETE','MISSING_WATCH_START');
  valid(prevWall<=now+5000);if(hb)out.heartbeatAgeSeconds=Math.max(0,Math.floor((now-hb)/1000));
  const manifest=snap(dirTrace,'manifest.json',SMALL),events=snap(dirTrace,'events.jsonl',JOURNAL);
  if(!manifest||!events)return finish('INCOMPLETE','MISSING_TRACE_START');
  const m=JSON.parse(decode(manifest));valid(m.schema===1&&field(UUID,m.runId)&&m.mode===(p.mode==='WALL_LOCAL'?'LONG':'FAST_NOT_QUALIFYING'));
  let lastEventTime=-1,traceStop=false;
  const es=scan(events,(r,n)=>{
   const when=Date.parse(r.at);valid(!traceStop&&traceKinds.has(r.kind)&&r.runId===m.runId&&Number.isFinite(when)&&when>=lastEventTime&&when<=now+5000);
   if(n===1){valid(r.kind==='run-start'&&r.manifestHash===hash(manifest)&&r.mode===m.mode&&Math.abs(when-origin)<=120000);out.runId=m.runId;out.startUtc=utc(when)}
   else valid(r.kind!=='run-start');
   if(r.kind==='batch-drained'){valid(integer(r.minute)&&r.minute<=375&&(out.lastDrainedMinute===null||r.minute>out.lastDrainedMinute));out.lastDrainedMinute=r.minute}
   if(r.kind==='run-stop')traceStop=true;
   lastEventTime=when;
  });
  out.partialTail ||= es.partial;
  if(!es.num)return finish('INCOMPLETE','MISSING_TRACE_START');
  if(providerLost)return finish('INCOMPLETE','PROVIDER_CONTINUITY_LOST');
  if(gap)return finish('INCOMPLETE','CLOCK_OR_HEARTBEAT_GAP');
  if(stop){valid(stop.traceRunId===m.runId&&stop.pinsRechecked===true&&traceStop&&!out.partialTail);return finish('ENDED_UNVERIFIED','USE_NATIVE_CHECKER')}
  if(now-(hb??origin)>GAP)return finish('STALE','NO_RECENT_HEARTBEAT');
  if(!hb)return finish('INCOMPLETE','AWAITING_FIRST_HEARTBEAT');
  return finish('ACTIVE','RECENT_RECORDED_HEARTBEAT');
 }catch{return {...out,state:'INCOMPLETE',reason:'INVALID_OR_UNREADABLE_EVIDENCE'};}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 if(process.argv.length!==2){console.error('Usage: node /absolute/path/to/tools/ops/status.mjs');process.exitCode=2}
 // Resolve the fixed dot against the OS working directory, never an argument or PWD.
 else {const o=inspectStatus('.');console.log(JSON.stringify(o,null,2));if(o.state!=='ACTIVE'&&o.state!=='ENDED_UNVERIFIED')process.exitCode=1}
}
