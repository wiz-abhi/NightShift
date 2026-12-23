import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildDashboard } from './dashboard.mjs';

const trace = {
  runId: 'dashboard-fixture', mode: 'FAST_NOT_QUALIFYING', qualifying: false,
  finalized: 1, held: 0, pending: 0, attempts: 2, retries: 1, ackLosses: 1, acks: 1,
  elapsedMs: 1500, activeMs: 1000, idleMs: 500, lastMinute: 45
};
const hostile = '</script><script>alert(1)</script>';
const cli = fileURLToPath(new URL('dashboard.mjs', import.meta.url));

async function fixture(t, relativeTraceDir) {
  const root = await mkdtemp(join(tmpdir(), 'nightshift-dashboard-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const eventDirectory = join(root, relativeTraceDir);
  await mkdir(eventDirectory, { recursive: true });
  const event = (kind, values = {}) => JSON.stringify({ kind, runId: trace.runId, ...values });
  const delivery = { ordinal: 1, minute: 43, eventId: hostile };
  const log = [
    event('run-start', { mode: trace.mode }),
    event('release', { minute: 43, ordinals: [1] }),
    event('attempt-start', { ...delivery, attempt: 1 }),
    event('attempt-stop', { ...delivery, attempt: 1, reason: 'post-commit-ack-loss', synthetic: true }),
    event('retry', { ...delivery, attempt: 2, reason: 'post-commit-ack-loss' }),
    '{broken',
    event('attempt-start', { ...delivery, attempt: 2 }),
    event('outcome', { ...delivery, status: 'finalized', disposition: 'REPLAY' }),
    event('run-stop', { status: 'drained' })
  ];
  await writeFile(join(root, 'trace.json'), JSON.stringify(trace));
  await writeFile(join(eventDirectory, 'events.jsonl'), log.join('\n'));
  return root;
}

test('renders nested session evidence and escapes log data', async t => {
  const root = await fixture(t, 'watch/trace');
  await writeFile(join(root, 'verified.json'), JSON.stringify({
    trace, wallLocalQualified: false, sourceSonarGate: { decision: 'PASS', sha: 'abc123' }
  }));
  const html = await buildDashboard(root);
  assert.match(html, /FAST · nonqualifying/);
  assert.match(html, /watch\/trace\/events\.jsonl/);
  assert.match(html, /1 malformed log record/);
  assert.match(html, /1 incident recorded/);
  assert.match(html, /data-window="30"/);
  assert.match(html, /Synthetic stop/);
  assert.match(html, /<strong>Unqualified<\/strong>/);
  assert.match(html, /<strong>PASS<\/strong>/);
  assert.ok(html.includes('&lt;/script&gt;&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(!html.includes(hostile));
});

test('omits mismatched verifier evidence and preserves existing output', async t => {
  const root = await fixture(t, '.');
  await writeFile(join(root, 'verified.json'), JSON.stringify({
    trace: { ...trace, runId: 'different-run' }, wallLocalQualified: true
  }));
  const output = join(root, 'dashboard.html');
  const first = spawnSync(process.execPath, [cli, root, output], { encoding: 'utf8' });
  assert.equal(first.status, 0, first.stderr);
  const html = await readFile(output, 'utf8');
  assert.match(html, /Verifier evidence was omitted/);
  assert.doesNotMatch(html, /<strong>Qualified<\/strong>/);
  const second = spawnSync(process.execPath, [cli, root, output], { encoding: 'utf8' });
  assert.equal(second.status, 1);
  assert.match(second.stderr, /EEXIST/);
  assert.equal(await readFile(output, 'utf8'), html);
});
