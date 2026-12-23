#!/usr/bin/env python3
"""Package only the two named, completed evidence streams. No network or disk discovery."""
import argparse
import datetime as dt
import hashlib
import json
import math
import os
from pathlib import Path
import re
import stat
import sys

LIMIT = 60 * 1024 - 1
MAX_BYTES = 128 * 1024 * 1024
STREAMS = ('trace/events.jsonl', 'triage.jsonl')
TRACE_KINDS = set('run-start run-stop release omega-step omega-checkpoint role-work candidate attempt-start effect-result ack outcome batch-drained attempt-stop retry'.split())
WATCH_KINDS = set('watch-start watch-stop heartbeat attempt-start attempt-end handover'.split())
CHOICES = set('SUMMARY CROSSCHECK MANUAL ABSTAIN'.split())
GUARDS = {'ACCEPTED', 'WITHHELD'}
ACTIONS = set('REPLAY_WITNESS HOLD_REVIEW PASS_OBSERVE'.split())

def sha(data):
    return hashlib.sha256(data).hexdigest()

def require(value, why):
    if not value:
        raise ValueError(why)

def numeric(x):
    return type(x) in (int, float) and math.isfinite(x) and x >= 0

def safe_read(file):
    before = file.lstat()
    require(stat.S_ISREG(before.st_mode) and before.st_size <= MAX_BYTES, 'invalid source file or file limit')
    with os.fdopen(os.open(file, os.O_RDONLY | os.O_NOFOLLOW), 'rb') as fd:
        data = fd.read(MAX_BYTES + 1)
        after = os.fstat(fd.fileno())
        require((before.st_dev, before.st_ino, before.st_size, before.st_mtime_ns) == (after.st_dev, after.st_ino, after.st_size, after.st_mtime_ns) and len(data) == after.st_size, 'source changed while reading')
    return data

def load(file, kinds, edges):
    data = safe_read(file)
    require(data and data.endswith(b'\n'), 'snapshot has a missing final newline')
    lines = [line + b'\n' for line in data[:-1].split(b'\n')]
    records = []
    for i, line in enumerate(lines, 1):
        require(len(line) <= LIMIT, 'original record exceeds chunk cap; retain privately, do not split a record')
        obj = json.loads(line)
        require(type(obj) is dict and type(obj.get('seq')) is int and obj['seq'] == i and obj.get('kind') in kinds, 'non-contiguous sequence or unexpected record kind')
        records.append(obj)
    require(records[0]['kind'] == edges[0] and records[-1]['kind'] == edges[1] and
            sum(r['kind'] == edges[0] for r in records) == 1 and sum(r['kind'] == edges[1] for r in records) == 1, 'closed snapshot boundaries required')
    return data, lines, records

def stamp(r, stream):
    if stream == 0:
        t = str(r['at'])
        require(re.fullmatch(r'\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z', t), 'noncanonical trace time')
        dt.datetime.fromisoformat(t.replace('Z', '+00:00'))
        return t
    require(numeric(r['wall']), 'invalid wall timestamp')
    return dt.datetime.fromtimestamp(r['wall']/1000, dt.timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')

def project(stream, r, line, mode):
    seq, kind = r['seq'], r['kind']
    elapsed = r['elapsedMs' if stream == 0 else 'ms']
    require(numeric(elapsed), 'invalid elapsed time')
    fields={'mode':mode,'stream':['events','triage'][stream],'seq':seq,'kind':kind,'observedUTC':stamp(r,stream),'elapsedMs':round(elapsed,3),'sourceLineSha256':sha(line)}
    for k in ('minute','ordinal'):
        if k in r:
            require(type(r[k]) is int and r[k]>=0,'invalid public index')
            fields[k]=r[k]
    # Only finite enumerations can enter the public copy; never copy captions, arbitrary IDs, paths, or nested free text.
    result=r.get('result')
    if kind in ('attempt-end','handover') and isinstance(result,dict):
        for k, permitted in [('decision',CHOICES),('guardStatus',GUARDS),('action',ACTIONS)]:
            if result.get(k) in permitted: fields[k]=result[k]
        if type(result.get('modelCalls')) is int and result['modelCalls'] in (0,1): fields['modelCalls']=result['modelCalls']
    return fields

def write_json(p,v):
    p.write_text(json.dumps(v,indent=2)+'\n',encoding='utf-8')

def chunks(folder,base,lines):
    parts=[]; piece=[]; size=0; start=1
    def finish():
        nonlocal size,start,piece
        name=base+'.part-'+str(len(parts)+1).zfill(4)+'.jsonl'
        blob=b''.join(piece); (folder/name).write_bytes(blob)
        parts.append({'file':name,'firstSeq':start,'lastSeq':start+len(piece)-1,'bytes':len(blob),'sha256':sha(blob)})
        start+=len(piece);size=0;piece=[]
    for l in lines:
        require(len(l)<=LIMIT,'single projected row too large')
        if size+len(l)>LIMIT:finish()
        piece.append(l);size+=len(l)
    if piece:finish()
    return parts

def pack(snapshot, dest):
    root=Path(snapshot).resolve(strict=True); dst=Path(dest).absolute()
    require(not (root/'trace').is_symlink(),'trace directory may not be a symlink')
    require(dst.parent.is_dir() and not dst.exists() and not dst.is_symlink() and dst.parent.resolve()!=root and root not in dst.parent.resolve().parents,'fresh destination outside snapshot required')
    trace=load(root/STREAMS[0],TRACE_KINDS,('run-start','run-stop')); watch=load(root/STREAMS[1],WATCH_KINDS,('watch-start','watch-stop'))
    tr=trace[2];wr=watch[2]; mode=tr[0].get('mode')
    require(mode in ('FAST_NOT_QUALIFYING','LONG'), 'unrecognized original mode')
    run=tr[0]['runId'];require(isinstance(run,str) and run and all(x.get('runId')==run for x in tr),'mixed run identities')
    require(tr[-1].get('status')=='drained' and wr[-1].get('pinsRechecked') is True and wr[-1].get('traceRunId')==run and wr[-1].get('traceHashes',{}).get('events.jsonl')==sha(trace[0]),'no closed hash-bound trace or source mismatch')
    projected=[]; selected=[]; seen_hours=set()
    for j, data in enumerate((trace,watch)):
        rows=[];last=-1
        for r,l in zip(data[2],data[1]):
            v=project(j,r,l,mode)
            require(v['elapsedMs']>=last,'nonmonotonic elapsed within stream');last=v['elapsedMs']
            rows.append((json.dumps(v,separators=(',',':'))+'\n').encode())
            # Original trace-minute and actual elapsed time are always labelled separately.
            hour=int(v['elapsedMs']//3600000)
            heartbeat = v['kind']=='heartbeat' and hour not in seen_hours
            if heartbeat: seen_hours.add(hour)
            if v['kind'] in ('run-start','run-stop','watch-start','watch-stop','attempt-end','handover') or heartbeat: selected.append(v)
        projected.append(rows)
    dst.mkdir(mode=0o700);priv=dst/'private-original';pub=dst/'judge-projection';priv.mkdir(mode=0o700);pub.mkdir(mode=0o700)
    meta={'schema':1,'originalTraceMode':mode,'qualification':'NOT_DETERMINED_BY_ARCHIVER','chunkSizeMax':LIMIT,'streams':[]}
    for j, data in enumerate((trace,watch)):
        base=STREAMS[j].split('/')[-1][:-6]
        orig=chunks(priv,base,data[1]);deriv=chunks(pub,base,projected[j]);h=sha(data[0]); new=sha(b''.join(projected[j]))
        if sha(b''.join((priv/x['file']).read_bytes() for x in orig))!=h:raise RuntimeError('original byte reconstruction failed')
        meta['streams'].append({'inputName':STREAMS[j],'rows':len(data[2]),'originalBytes':len(data[0]),'originalSha256':h,'privateOriginalParts':orig,'judgeProjectionSha256':new,'judgeProjectionParts':deriv})
    write_json(dst/'manifest.json',meta)
    publicMeta={'schema':1,'originalTraceMode':mode,'qualification':meta['qualification'],'streams':[{k:v for k,v in s.items() if k!='privateOriginalParts'} for s in meta['streams']]}
    write_json(pub/'manifest.json',publicMeta)
    header=['observedUTC','stream','seq','kind','elapsedMs','minute','ordinal','action','decision','guardStatus','modelCalls','sourceLineSha256']
    selected.sort(key=lambda r:(r['observedUTC'],r['stream'],r['seq']))
    (pub/'timeline.tsv').write_text('\t'.join(header)+'\n'+''.join('\t'.join(str(r.get(k,'')) for k in header)+'\n' for r in selected),encoding='utf-8')
    (pub/'READ-ME.txt').write_text('Source trace mode: '+mode+'. This is a restricted projection, NOT verbatim raw evidence and NOT a qualification decision. elapsedMs is measured time in its respective stream; minute is the workload schedule. Source hashes cover the original bytes, not this projection. Consult an independently verified final checker and public source gate separately.\n')
    return meta

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('completed_snapshot');p.add_argument('new_output')
    try:
        a=p.parse_args(); result=pack(a.completed_snapshot,a.new_output)
        print(json.dumps({'mode':result['originalTraceMode'],'qualification':result['qualification'],'rows':[s['rows'] for s in result['streams']]}))
    except (ValueError,OSError,KeyError,TypeError) as e:
        print('archive refused: '+str(e),file=sys.stderr);sys.exit(2)
