// Direct Astra support tooling. Reads local exports only; does not run an agent or qualify an entry.
import {readFile, stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';

const HELP = `Usage: node tools/evidence/validate.mjs MANIFEST --revision <expected 40-hex Git SHA> [--journal FILE] [--receipts FILE] [--gate FILE]
No HTTP, directory scanning or writes. Supply independently obtained local exports, not URLs.
JSON manifest: {schema:"retryledger-evidence/1", revision, runId, kind:"LONG", provenance:"observed"|"fixture", clock:"wall", journalSha256, receiptsSha256}.
JSONL journal: ordered {seq, at:"...Z", monoMs, runId, revision, type:"start"|"work"|"hold"|"heartbeat"|"end"}; work has receiptId. Operator input/restarts/gaps must NOT be hidden.
JSON receipt export: {schema:"retryledger-receipts/1", runId, revision, rows:[{id, outcome:"APPLIED"|"REPLAY"|"HELD"|"VERIFIED"}]}.
Use a frozen, independently obtained scoped SonarQube Cloud JSON export, not an unexamined badge (same fields as research/evidence/sonar-0ad22e4.json).
HOLD=conflict/failed requirement; UNKNOWN=insufficient independent local evidence; PASS=local scoped checks only. PASS is not public availability, authenticity, no-human-input certification, or competition eligibility.
Exit codes (when scoped checks apply): 0 PASS, 1 HOLD, 2 UNKNOWN. Never manufacture elapsed time or receipts to conform to this format.`;

const OUT=(status,reason)=>({status,reason});
const assert=(x,why)=>{if(!x)throw Error(why)};
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const sha=v=>typeof v==='string'&&/^[0-9a-f]{40}$/.test(v)&&!/^0+$/.test(v);
const digest=v=>createHash('sha256').update(v).digest('hex');
const id=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{2,159}$/.test(x)&&!/(placeholder|provisional|unknown|pending|todo|dummy|tbd)/i.test(x);
const utc=s=>{assert(typeof s==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(s),'invalid UTC time');const ms=Date.parse(s);
  assert(Number.isFinite(ms)&&new Date(ms).toISOString()===s.replace(/(\d\d)Z$/,(m,g)=>s.includes('.')?m:g+'.000Z'),'invalid calendar time');return ms;};
const bounded=async p=>{const f=await stat(p);assert(f.isFile()&&f.size<=16*1024*1024,'expected regular local file <=16MiB');const b=await readFile(p);assert(b.length<=16*1024*1024,'file size changed');return b;};
const scope=async fn=>{try{return await fn()}catch(e){return OUT('HOLD',e.code==='ENOENT'?'supplied local file is missing':e instanceof SyntaxError?'malformed JSON':e.code?'local file unreadable':e.message)}};
const unknown=()=>OUT('UNKNOWN','no independent local export supplied');
function providers(g,revision){
  assert(obj(g)&&g.source==='SonarQube Cloud public Web API','unexpected gate schema/source');
  assert(g.projectKey==='wiz-abhi_NightShift'&&g.branch==='main'&&g.revision===revision,'gate project/branch/revision mismatch');
  assert(id(g.analysisId),'absent or provisional gate analysis ID');
  utc(g.statusObservedAtUtc);assert(utc(g.analysisDateUtc)<=utc(g.statusObservedAtUtc),'gate observed before analysis');
  const lookup=new URL(g.revisionLookup),verdict=new URL(g.gateVerdictUrl);
  assert([lookup,verdict].every(u=>u.origin==='https://sonarcloud.io'&&!u.username&&!u.password&&!u.hash),'unexpected gate reference domain');
  assert(lookup.pathname==='/api/project_analyses/search'&&lookup.searchParams.get('project')===g.projectKey&&lookup.searchParams.get('branch')==='main'&&verdict.pathname==='/api/qualitygates/project_status'&&verdict.searchParams.get('analysisId')===g.analysisId,'unbound gate evidence links');
  if(['NONE','NOT_COMPUTED','PENDING'].includes(g.gateStatus))return OUT('UNKNOWN','gate not computed');
  assert(g.gateStatus==='OK','gate not passing');
  assert(g.ignoredConditions===false&&Array.isArray(g.conditions)&&g.conditions.length&&g.conditions.every(c=>obj(c)&&c.status==='OK'&&typeof c.metricKey==='string'),'conditions absent, ignored or not passing');
  return OUT('PASS','local Sonar export binds OK to the requested main revision and analysis ID; URL not fetched');
}
async function duration(m,jpath,rpath) {
  if(m.provenance!=='observed'||m.clock!=='wall')return OUT('HOLD','fixture, accelerated or untrusted run clock');
  assert(m.kind==='LONG','a CRASH or pilot is not LONG evidence');
  if(!jpath||!rpath)return unknown();
  const [j,r]=await Promise.all([bounded(jpath),bounded(rpath)]);
  assert(digest(j)===m.journalSha256&&digest(r)===m.receiptsSha256,'evidence digest mismatch');
  const lines=j.toString().trim().split('\n').map(x=>JSON.parse(x)), receipts=JSON.parse(r);
  const match=x=>obj(x)&&x.runId===m.runId&&x.revision===m.revision;
  assert(match(receipts)&&receipts.schema==='retryledger-receipts/1'&&Array.isArray(receipts.rows)&&receipts.rows.length>0,'receipt export wrong/empty');
  const ids=new Set();
  for(const row of receipts.rows){assert(obj(row)&&id(row.id)&&!ids.has(row.id)&&['APPLIED','REPLAY','HELD','VERIFIED'].includes(row.outcome),'invalid/duplicated receipt');ids.add(row.id);}
  assert(lines.length>=4&&lines[0]?.type==='start'&&lines.at(-1)?.type==='end','incomplete journal interval');
  const first=lines[0],last=lines.at(-1);let prev=-Infinity,prevMono=-1;const thirds=new Set(),seen=new Set();
  const elapsed=utc(last.at)-utc(first.at);
  assert(elapsed>=360*60000&&last.monoMs-first.monoMs>=360*60000,'below 360 continuous minutes');
  assert(utc(first.at)>=Date.UTC(2026,11,16,18,31)&&utc(last.at)<=Date.UTC(2026,11,23,18,29,59,999),'outside Night Shift window');
  assert(Math.abs(elapsed-(last.monoMs-first.monoMs))<=5000,'wall and monotonic clocks disagree');
  for(const [i,e] of lines.entries()){
    assert(match(e)&&e.seq===i+1,'journal revision/run/sequence mismatch');
    assert(['start','work','hold','heartbeat','end'].includes(e.type)&&!(e.type==='start'&&i!==0)&&!(e.type==='end'&&i!==lines.length-1),'unsupported event, restart or operator input');
    const t=utc(e.at);assert(t>=prev&&Number.isSafeInteger(e.monoMs)&&e.monoMs>=0&&e.monoMs>=prevMono,'clock regression');prev=t;prevMono=e.monoMs;
    assert(Math.abs((t-utc(first.at))-(e.monoMs-first.monoMs))<=5000,'clock divergence within run');
    if(e.type==='work'){assert(ids.has(e.receiptId),'work receipt missing');seen.add(e.receiptId);thirds.add(Math.min(2,Math.floor(3*(t-utc(first.at))/elapsed)));}
  }
  assert(thirds.size===3&&seen.size>=3,'insufficient receipt-backed work across early/middle/late intervals');
  return {...OUT('PASS','matching local records span the minimum and contain receipt-backed work throughout; not a certification of autonomy'),elapsedMinutes:elapsed/60000,distinctWorkReceipts:seen.size};
}
const result={schema:'retryledger-local-verdict/1',eligibility:'UNKNOWN',publicAccessibility:'UNKNOWN',checks:{}};
async function main(args){
  if(args.length===1&&args[0]==='--help'){console.log(HELP);return;}
  const [path,...options]=args, flags=new Map();
  result.checks.manifest=await scope(async()=>{
    assert(path&&!path.startsWith('-')&&options.length%2===0,'bad arguments; use --help');
    for(let i=0;i<options.length;i+=2){const k=options[i],v=options[i+1];assert(['--revision','--journal','--receipts','--gate'].includes(k)&&v&&!v.startsWith('--')&&!flags.has(k),'invalid or duplicate flag');flags.set(k,v);}
    assert(sha(flags.get('--revision')),'independently expected full --revision is required');
    const m=JSON.parse(await bounded(path));
    assert(obj(m)&&m.schema==='retryledger-evidence/1'&&['fixture','observed'].includes(m.provenance)&&id(m.runId),'malformed manifest/schema/runId');
    assert(m.revision===flags.get('--revision'),'manifest revision mismatch');
    result.checks.long=await scope(()=>duration(m,flags.get('--journal'),flags.get('--receipts')));
    result.checks.gate=flags.has('--gate')?await scope(async()=>providers(JSON.parse(await bounded(flags.get('--gate'))),m.revision)):unknown();
    return OUT('PASS','manifest matches requested revision; this is only structural');
  });
  const states=Object.values(result.checks).map(c=>c.status);
  result.localStatus=states.includes('HOLD')?'HOLD':states.includes('UNKNOWN')?'UNKNOWN':'PASS';
  console.log(JSON.stringify(result,null,2));process.exitCode={PASS:0,HOLD:1,UNKNOWN:2}[result.localStatus];
}
await main(process.argv.slice(2));
