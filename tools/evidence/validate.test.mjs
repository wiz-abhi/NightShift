// All data below are generated test fixtures. No real 6-hour activity, Sonar result, or eligible entry.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const cli=fileURLToPath(new URL('./validate.mjs',import.meta.url));
const rev='1234567890abcdef1234567890abcdef12345678', other='fedcba9876543210fedcba9876543210fedcba98', run='fixture-run-001';
const start=Date.parse('2026-12-22T00:00:00Z'),ms=60000;
const hash=b=>createHash('sha256').update(b).digest('hex');
function data(){
  const m={schema:'retryledger-evidence/1',revision:rev,runId:run,kind:'LONG',provenance:'observed',clock:'wall'};
  const r={schema:'retryledger-receipts/1',revision:rev,runId:run,rows:['a','b','c'].map(s=>({id:'label-'+s,outcome:'APPLIED'}))};
  const minutes=[0,3,190,370,375],j=minutes.map((n,i)=>({seq:i+1,at:new Date(start+n*ms).toISOString(),monoMs:n*ms,runId:run,revision:rev,type:['start','work','work','work','end'][i],...(i>0&&i<4?{receiptId:r.rows[i-1].id}:{})}));
  const g={source:'SonarQube Cloud public Web API',projectKey:'wiz-abhi_NightShift',branch:'main',revision:rev,analysisId:'analysis-sample-42',
    statusObservedAtUtc:'2026-12-22T09:00:00Z',analysisDateUtc:'2026-12-22T08:59:00Z',
    revisionLookup:'https://sonarcloud.io/api/project_analyses/search?project=wiz-abhi_NightShift&branch=main',
    gateVerdictUrl:'https://sonarcloud.io/api/qualitygates/project_status?analysisId=analysis-sample-42',gateStatus:'OK',ignoredConditions:false,conditions:[{metricKey:'sample-metric',status:'OK'}]};
  return {m,r,j,g,omit:[],args:[],revision:rev};
}
function go(edit=()=>{}){
  const d=data();edit(d);const temp=mkdtempSync(join(tmpdir(),'evidence-fixture-'));
  try{
    const jb=d.j.map(x=>JSON.stringify(x)).join('\n')+'\n',rb=JSON.stringify(d.r);d.m.journalSha256??=hash(jb);d.m.receiptsSha256??=hash(rb);
    for(const [name,body] of Object.entries({manifest:d.manifestRaw??JSON.stringify(d.m),journal:jb,receipts:rb,gate:JSON.stringify(d.g)})){writeFileSync(join(temp,name),body);}
    const args=['manifest','--revision',d.revision,...['journal','receipts','gate'].filter(k=>!d.omit.includes(k)).flatMap(k=>['--'+k,k]),...d.args];
    const cp=spawnSync(process.execPath,[cli,...args],{cwd:temp,encoding:'utf8',timeout:4000});
    assert.ifError(cp.error);assert.equal(cp.stderr,'');return {code:cp.status,...JSON.parse(cp.stdout)};
  }finally{rmSync(temp,{recursive:true,force:true});}
}
test('entry point documents scoped checks',()=>assert.match(spawnSync(process.execPath,[cli,'--help'],{encoding:'utf8'}).stdout,/Never manufacture elapsed/));
test('positive structural fixture passes only local claims; never certifies eligibility or public accessibility',()=>{let v=go();assert.equal(v.code,0);assert.equal(v.checks.long.elapsedMinutes,375);assert.equal(v.eligibility,'UNKNOWN');assert.equal(v.publicAccessibility,'UNKNOWN');});
for(const [name,edit,key,expected] of [
 ['explicitly marked synthetic',d=>d.m.provenance='fixture','long','HOLD'],
 ['manifest missing schema',d=>delete d.m.schema,'manifest','HOLD'],
 ['malformed JSON',d=>d.manifestRaw='{','manifest','HOLD'],
 ['different requested revision',d=>d.revision=other,'manifest','HOLD'],
 ['abbreviated SHA',d=>d.revision=rev.slice(0,7),'manifest','HOLD'],
 ['provisional run ID',d=>d.m.runId='provisional-123','manifest','HOLD'],
 ['accelerated run',d=>d.m.clock='accelerated','long','HOLD'],
 ['truncated below 360 minutes',d=>{d.j=d.j.slice(0,3);d.j.at(-1).type='end'},'long','HOLD'],
 ['edited wall clock but not monotonic',d=>d.j.at(-1).monoMs=360*ms,'long','HOLD'],
 ['intermediate clock divergence',d=>d.j[2].monoMs+=9000,'long','HOLD'],
 ['operator input',d=>d.j[2].type='operator-input','long','HOLD'],
 ['sequence gap',d=>d.j[3].seq=7,'long','HOLD'],
 ['receipt missing',d=>d.r.rows.pop(),'long','HOLD'],
 ['receipt from another revision',d=>d.r.revision=other,'long','HOLD'],
 ['work absent in middle',d=>d.j[2].type='heartbeat','long','HOLD'],
 ['overwritten journal digest',d=>d.m.journalSha256='0'.repeat(64),'long','HOLD'],
 ['journal is from different run',d=>d.j[1].runId='another-run','long','HOLD'],
 ['CRASH not LONG',d=>d.m.kind='CRASH','long','HOLD'],
 ['metadata only, no work or gates observed',d=>d.omit=['gate','journal','receipts'],'long','UNKNOWN'],
 ['gate pointer absent',d=>d.omit=['gate'],'gate','UNKNOWN'],
 ['URL in manifest is not a gate observation',d=>{d.omit=['gate'];d.m.gate='https://sonarcloud.io'},'gate','UNKNOWN'],
 ['analysis not computed',d=>d.g.gateStatus='NOT_COMPUTED','gate','UNKNOWN'],
 ['red gate',d=>d.g.gateStatus='ERROR','gate','HOLD'],
 ['ignored gate conditions',d=>d.g.ignoredConditions=true,'gate','HOLD'],
 ['other project gate',d=>d.g.projectKey='different','gate','HOLD'],
 ['other branch gate',d=>d.g.branch='not-main','gate','HOLD'],
 ['stale gate SHA',d=>d.g.revision=other,'gate','HOLD'],
 ['mismatched analysis endpoint',d=>d.g.gateVerdictUrl+='1','gate','HOLD'],
 ['untrusted gate host',d=>d.g.revisionLookup=d.g.revisionLookup.replace('sonarcloud.io','example.org'),'gate','HOLD'],
 ['unknown flags',d=>d.args=['--wat','no'],'manifest','HOLD'],
])test(name,()=>{const v=go(edit);assert.equal(v.checks[key].status,expected);assert.notEqual(v.code,0);assert.equal(v.eligibility,'UNKNOWN');});
