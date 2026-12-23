import hashlib,json,os,tempfile,unittest
from pathlib import Path
from pack import pack,LIMIT

def contents(rows):
    return b''.join((json.dumps(row,ensure_ascii=False)+'\n').encode() for row in rows)

class ArchiveTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup)
        self.base=Path(self.tmp.name);self.root=self.base/'snapshot';(self.root/'trace').mkdir(parents=True)
        self.dest=self.base/'out'
        self.events=self.root/'trace/events.jsonl';self.watch=self.root/'triage.jsonl'
        self.ev=[{'kind':'run-start','seq':1,'runId':'private-run','at':'2026-12-23T04:01:10.000Z','elapsedMs':0,'mode':'FAST_NOT_QUALIFYING'},
          {'kind':'candidate','seq':2,'runId':'private-run','at':'2026-12-23T04:01:10.123Z','elapsedMs':123,'minute':375,'private':'DO_NOT_PUBLISH_FAKE '+('q'*42000)},
          {'kind':'outcome','seq':3,'runId':'private-run','at':'2026-12-23T04:01:10.124Z','elapsedMs':124,'private':'秘密'+('w'*38000)},
          {'kind':'run-stop','seq':4,'runId':'private-run','at':'2026-12-23T04:01:11.000Z','elapsedMs':1000,'status':'drained'}]
        self.wa=[{'kind':'watch-start','seq':1,'wall':0,'ms':0,'private':'DO_NOT_PUBLISH_FAKE'},
          {'kind':'watch-stop','seq':2,'wall':1001,'ms':1001,'pinsRechecked':True,'traceRunId':'private-run','traceHashes':{}}]
        self.write()
    def write(self):
        self.events.write_bytes(contents(self.ev));self.wa[-1]['traceHashes']={'events.jsonl':hashlib.sha256(self.events.read_bytes()).hexdigest()};self.watch.write_bytes(contents(self.wa))
    def test_originals_roundtrip_judge_redaction_and_identity(self):
        original=[self.events.read_bytes(),self.watch.read_bytes()]
        m=pack(self.root,self.dest); self.assertEqual(m['qualification'],'NOT_DETERMINED_BY_ARCHIVER');self.assertEqual(m['originalTraceMode'],'FAST_NOT_QUALIFYING');self.assertGreater(len(m['streams'][0]['privateOriginalParts']),1)
        for idx,s in enumerate(m['streams']):
            self.assertEqual(b''.join((self.dest/'private-original'/v['file']).read_bytes() for v in s['privateOriginalParts']),original[idx])
            for v in s['privateOriginalParts']+s['judgeProjectionParts']:self.assertLessEqual(v['bytes'],LIMIT)
            self.assertNotEqual(s['originalSha256'],s['judgeProjectionSha256'])
            blocks=b''.join((self.dest/'judge-projection'/v['file']).read_bytes() for v in s['judgeProjectionParts']);rows=[json.loads(x) for x in blocks.splitlines()]
            self.assertEqual([r['sourceLineSha256'] for r in rows],[hashlib.sha256(v).hexdigest() for v in original[idx].splitlines(keepends=True)])
        public=b''.join(p.read_bytes() for p in (self.dest/'judge-projection').iterdir())
        self.assertNotIn(b'DO_NOT_PUBLISH_FAKE',public);self.assertNotIn(b'private-run',public);self.assertNotIn('秘密'.encode(),public)
        self.assertEqual([self.events.read_bytes(),self.watch.read_bytes()],original)
    def test_incomplete_snapshot_refused(self):
        self.watch.write_bytes(contents(self.wa[:1]));self.assertRaises(ValueError,pack,self.root,self.dest);self.assertFalse(self.dest.exists())
    def test_byte_mismatch_refused(self):
        self.events.write_bytes(self.events.read_bytes().replace(b'private-run',b'other-tests'));self.assertRaises(ValueError,pack,self.root,self.dest)
    def test_sequence_or_newline_refused(self):
        self.ev[1]['seq']=9;self.write();self.assertRaises(ValueError,pack,self.root,self.dest)
        self.ev[1]['seq']=2;self.write();self.watch.write_bytes(self.watch.read_bytes().rstrip(b'\n'));self.assertRaises(ValueError,pack,self.root,self.dest)
    def test_no_overwrite_or_output_inside_input(self):
        self.dest.mkdir();self.assertRaises(ValueError,pack,self.root,self.dest);self.assertRaises(ValueError,pack,self.root,self.root/'out')
    def test_oversized_single_line_refused(self):
        self.ev[1]['private']='x'*LIMIT;self.write();self.assertRaises(ValueError,pack,self.root,self.dest)
    def test_symlink_input_refused(self):
        target=self.base/'outside';self.watch.rename(target);self.watch.symlink_to(target);self.assertRaises(ValueError,pack,self.root,self.dest)
    def test_long_no_autoqualification(self):
        self.ev[0]['mode']='LONG';self.write();m=pack(self.root,self.dest);self.assertEqual(m['originalTraceMode'],'LONG');self.assertEqual(m['qualification'],'NOT_DETERMINED_BY_ARCHIVER')
if __name__=='__main__':unittest.main()
