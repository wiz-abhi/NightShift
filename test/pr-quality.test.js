import assert from 'node:assert/strict';
import test from 'node:test';
import { reviewPr } from '../tools/review/pr-quality.mjs';

const sha = '52f10d4fea04d82c77bf78488faa80763ff6e470';
const other = 'a'.repeat(40);
const repo = 'wiz-abhi/NightShift';
const dashboard = 'https://sonarcloud.io/dashboard?id=wiz-abhi_NightShift&pullRequest=6';
const api = `https://api.github.com/repos/${repo}`;
const pull = `${api}/pulls/6`;
const urls = [pull, `${api}/commits/${sha}/check-runs?filter=latest&per_page=100`,
  'https://sonarcloud.io/api/project_pull_requests/list?project=wiz-abhi_NightShift',
  'https://sonarcloud.io/api/qualitygates/project_status?projectKey=wiz-abhi_NightShift&pullRequest=6', pull];

function fixture() {
  const pr = { number: 6, state: 'open', head: { sha, repo: { full_name: repo } },
    base: { ref: 'main', repo: { full_name: repo } }, body: 'secret-marker' };
  const check = { id: 37, head_sha: sha, details_url: dashboard, status: 'completed', conclusion: 'success',
    app: { id: 12526, slug: 'sonarqubecloud', owner: { id: 545988 } } };
  const checks = { total_count: 2, check_runs: [check, { ...check, id: 38, app: { ...check.app, id: 42 } }] };
  const row = { key: '6', commit: { sha }, url: `https://github.com/${repo}/pull/6`, base: 'main',
    status: { qualityGateStatus: 'OK' } };
  const list = { pullRequests: [row] };
  const gate = { status: 'OK', ignoredConditions: false, conditions: [{ status: 'OK' }] };
  const last = structuredClone(pr);
  const pages = [pr, checks, list, { projectStatus: gate }, last];
  const calls = [];
  const headers = {};
  async function fetchImpl(url, options) {
    const i = calls.length;
    calls.push({ url, options });
    return Response.json(pages[i], { headers: i === 1 ? headers : {} });
  }
  return { pr, check, checks, row, list, gate, last, calls, headers, fetchImpl };
}

test('real Omega workflow makes exactly one tool call and five anonymous reads', async () => {
  const f = fixture();
  const result = await reviewPr('6', sha, f);
  assert.equal(result.workflowStatus, 'SUCCEEDED');
  assert.ok(result.workflowRunId);
  assert.equal(result.toolCalls, 1);
  assert.equal(result.decision, 'PASS');
  assert.equal(result.checkId, 37);
  assert.equal(result.sonarUrl, dashboard);
  assert.equal(result.head, sha);
  assert.doesNotMatch(JSON.stringify(result), /secret-marker/);
  assert.deepEqual(f.calls.map(c => c.url), urls);
  for (const { options } of f.calls) {
    assert.ok(options.signal instanceof AbortSignal);
    assert.deepEqual(options, { method: 'GET', credentials: 'omit', redirect: 'error', signal: options.signal });
  }
});

for (const [name, change, reason] of [
  ['closed', f => f.pr.state = 'closed', 'PR_MISMATCH'],
  ['fork', f => f.pr.head.repo.full_name = 'elsewhere', 'PR_MISMATCH'],
  ['last read changed', f => f.last.head.sha = other, 'FINAL_PR_MISMATCH'],
  ['lookalikes only', f => f.check.app.owner.id++, 'CHECK_NOT_UNIQUE'],
  ['missing', f => Object.assign(f.checks, { total_count: 0, check_runs: [] }), 'CHECK_NOT_UNIQUE'],
  ['duplicate', f => f.checks.check_runs[1] = f.check, 'CHECK_NOT_UNIQUE'],
  ['truncated', f => f.checks.total_count++, 'CHECK_LIST_INCOMPLETE'],
  ['pagination', f => f.headers.link = `<${pull}>; rel="next"`, 'READ_FAILED'],
  ['stale', f => f.check.head_sha = other, 'CHECK_MISMATCH'],
  ['pending', f => f.check.status = 'queued', 'CHECK_PENDING'],
  ['failed', f => f.check.conclusion = 'failure', 'CHECK_RED'],
  ['wrong project', f => f.check.details_url = dashboard.replace('NightShift', 'Other'), 'CHECK_MISMATCH'],
  ['extra parameter', f => f.check.details_url += '&pullRequest=6', 'CHECK_MISMATCH'],
  ['fragment', f => f.check.details_url += '#', 'CHECK_MISMATCH'],
  ['duplicate row', f => f.list.pullRequests.push(f.row), 'SONAR_NOT_UNIQUE'],
  ['numeric key', f => f.row.key = 6, 'SONAR_NOT_UNIQUE'],
  ['wrong source', f => f.row.url += '/', 'SONAR_SOURCE_MISMATCH'],
  ['old analysis', f => f.row.commit.sha = other, 'SONAR_SOURCE_MISMATCH'],
  ['wrong target', f => f.row.target = 'dev', 'SONAR_SOURCE_MISMATCH'],
  ['red row', f => f.row.status.qualityGateStatus = 'ERROR', 'SONAR_RED'],
  ['red gate', f => f.gate.status = 'ERROR', 'GATE_RED'],
  ['ignored', f => f.gate.ignoredConditions = true, 'CONDITIONS_NOT_GREEN'],
  ['empty', f => f.gate.conditions = [], 'CONDITIONS_NOT_GREEN'],
  ['bad condition', f => f.gate.conditions.push(null), 'CONDITIONS_NOT_GREEN'],
  ['outage', f => f.fetchImpl = async () => { throw Error('secret-marker'); }, 'READ_FAILED'],
  ['invalid JSON', f => f.fetchImpl = async () => new Response('{'), 'READ_FAILED'],
  ['stream cap', f => f.fetchImpl = async () => new Response(new ReadableStream({ start(c) {
    c.enqueue(new Uint8Array(400000)); c.enqueue(new Uint8Array(200000)); c.close();
  } })), 'READ_FAILED']
]) {
  test(`HOLD: ${name}`, async () => {
    const f = fixture();
    change(f);
    const result = await reviewPr(6, sha, f);
    assert.equal(result.decision, 'HOLD');
    assert.equal(result.reason, reason);
    assert.equal(result.toolCalls, 1);
    assert.doesNotMatch(JSON.stringify(result), /secret-marker/);
  });
}

test('invalid subjects never reach the transport', async () => {
  const f = fixture();
  for (const args of [['0', sha], ['6&', sha], [6, sha.toUpperCase()], [6, other.slice(1)]]) {
    assert.equal((await reviewPr(...args, f)).reason, 'INVALID_INPUT');
  }
  assert.equal(f.calls.length, 0);
});
