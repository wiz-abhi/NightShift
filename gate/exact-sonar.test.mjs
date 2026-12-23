import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { SONAR_FETCH_TIMEOUT_MS, SONAR_WORKFLOW_TIMEOUT_MS, verifySonarGate } from './exact-sonar.mjs';

const sha = '0123456789abcdef0123456789abcdef01234567';
const stale = '0123456789abcdef0123456789abcdef01234568';
const analysis = (key, revision = sha, date = '2025-04-02T10:00:00+0000') => ({ key, revision, date });
const gate = status => ({ projectStatus: { status } });

function fixture(...replies) {
  const calls = [];
  const fetchImpl = async (url, options) => {
    const reply = replies[calls.length];
    calls.push({ url: new URL(url), options });
    if (typeof reply === 'function') return reply(url, options);
    if (reply instanceof Response) return reply;
    if (reply === undefined) throw new Error('unexpected request');
    return Response.json(reply);
  };
  return { calls, verify: options => verifySonarGate({ sha, fetchImpl, ...options }) };
}

function assertHold(result, reason) {
  assert.equal(result.decision, 'HOLD');
  assert.match(result.reason, reason);
}

test('binds a nonfirst full-SHA match to its analysis gate on the requested branch', async () => {
  const { calls, verify } = fixture({ analyses: [analysis('stale', stale), analysis('exact', sha.toUpperCase())] }, gate('OK'));
  assert.deepEqual(await verify({ projectKey: 'org:RetryLedger', branch: 'release/one', scope: 'branch' }), {
    decision: 'PASS', reason: 'quality gate OK for exact SHA', sha,
    projectKey: 'org:RetryLedger', branch: 'release/one', analysisId: 'exact', gateStatus: 'OK',
  });
  assert.equal(calls.length, 2);
  for (const { url, options } of calls) {
    assert.equal(url.origin, 'https://sonarcloud.io');
    assert.equal(options.redirect, 'error');
    assert.equal(options.headers, undefined);
    assert.ok(options.signal instanceof AbortSignal);
  }
  assert.equal(calls[0].url.pathname, '/api/project_analyses/search');
  const ps = Number(calls[0].url.searchParams.get('ps'));
  assert.ok(Number.isInteger(ps) && ps > 0 && ps <= 50);
  assert.deepEqual(Object.fromEntries(calls[0].url.searchParams), {
    project: 'org:RetryLedger', branch: 'release/one', ps: String(ps),
  });
  assert.equal(calls[1].url.pathname, '/api/qualitygates/project_status');
  assert.deepEqual([...calls[1].url.searchParams], [['analysisId', 'exact']]);
});

test('does not query a stale green gate or page beyond the scanned records', async () => {
  const { calls, verify } = fixture({
    analyses: [analysis('stale', stale)], paging: { pageIndex: 1, pageSize: 1, total: 100 },
  }, gate('OK'));
  const result = await verify();
  assertHold(result, /no exact SHA/);
  assert.equal(result.projectKey, 'wiz-abhi_NightShift');
  assert.equal(result.branch, 'main');
  assert.equal(calls.length, 1);
});

for (const [status, reason] of [['ERROR', /red/], ['WARN', /WARN/], ['NONE', /not computed/],
  [undefined, /missing.*status/], ['ok', /invalid.*status/]]) {
  test(`holds for exact analysis with status ${status}`, async () => {
    const { verify } = fixture({ analyses: [analysis('exact')] }, gate(status));
    const result = await verify();
    assertHold(result, reason);
    assert.equal(result.analysisId, 'exact');
    if (['ERROR', 'WARN', 'NONE'].includes(status)) assert.equal(result.gateStatus, status);
  });
}

test('rejects invalid inputs before any request', async () => {
  const { calls, verify } = fixture();
  for (const options of [{ sha: sha.slice(0, 39) }, { sha: `${sha}\n` }, { sha: [sha] },
    { sha: null }, { sha: undefined }, { sha: 'g'.repeat(40) }, { projectKey: '' },
    { projectKey: 'x&branch=other' }, { branch: '../main' }, { branch: 'main\n' },
    { branch: 123 }, { timeoutMs: Infinity }]) {
    assertHold(await verify(options), /invalid/);
  }
  assert.equal(calls.length, 0);
});

test('holds PR requests without consulting branch evidence', async () => {
  const secondHead = 'fedcba9876543210fedcba9876543210fedcba98';
  const { verify, calls } = fixture({ analyses: [analysis('first'), analysis('second', secondHead)] }, gate('OK'));
  for (const options of [
    { pullRequest: 1 }, { pullRequest: 2, sha: secondHead, branch: 'feature/two', scope: 'branch' },
    { pullRequest: '' }, { pullRequest: null }, { pullRequest: undefined },
    { pr: 1 }, { pr: undefined }, { pullRequestNumber: 2 }, { pullRequestNumber: null },
  ]) {
    assert.deepEqual(await verify(options), {
      decision: 'HOLD', reason: 'PR-scoped evidence for this SHA is not established',
    });
  }
  assert.equal(calls.length, 0);
});

test('holds on unsupported explicit scopes before fetching', async () => {
  const { verify, calls } = fixture({ analyses: [analysis('exact')] }, gate('OK'));
  for (const scope of ['pr', 'pullRequest', 'tag', '', null, undefined, 1]) {
    assertHold(await verify({ scope }), /unsupported scope/);
  }
  assert.equal(calls.length, 0);
});

test('holds on invalid options passed directly to the exported API', async () => {
  for (const options of [null, [], 1, 'branch', true, () => ({ sha })]) {
    assertHold(await verifySonarGate(options), /invalid options/);
  }
  let fetchCalls = 0;
  assertHold(await verifySonarGate({
    sha,
    fetchImpl: async () => {
      fetchCalls++;
      throw new Error('unexpected request');
    },
    get scope() { throw new Error('unreadable'); },
  }), /invalid options/);
  assert.equal(fetchCalls, 0);
});

test('times out and aborts a fetch that ignores cancellation', async () => {
  const { verify, calls } = fixture(() => new Promise(() => {}));
  assertHold(await verify({ timeoutMs: 10 }), /analysis search timeout/);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].options.signal.aborted, true);
});

test('native source-gate runner uses a bounded deadline longer than the Sonar fetch budget', async () => {
  assert.ok(Number.isInteger(SONAR_WORKFLOW_TIMEOUT_MS));
  assert.ok(SONAR_WORKFLOW_TIMEOUT_MS >= 45_000 && SONAR_WORKFLOW_TIMEOUT_MS <= 50_000);
  assert.ok(SONAR_WORKFLOW_TIMEOUT_MS > SONAR_FETCH_TIMEOUT_MS);

  // Check the executable wiring without running Omega or contacting Sonar.
  const watch = await readFile(new URL('../triage-watch.mjs', import.meta.url), 'utf8');
  assert.match(watch, /const\s*\{\s*SONAR_WORKFLOW_TIMEOUT_MS,\s*verifySonarGate\s*\}\s*=\s*await import\('\.\/gate\/exact-sonar\.mjs'\)/);
  assert.match(watch, /runner\.run\(workflow\.workflow,\s*\{\s*input:\s*expected,\s*signal:\s*AbortSignal\.timeout\(SONAR_WORKFLOW_TIMEOUT_MS\)\s*\}\)/);
});

test('shares the 35-second default timeout across analysis search and quality gate', async t => {
  const timers = t.mock?.timers;
  if (!timers) return t.skip('Node mock timers are unavailable');
  try {
    timers.enable({ apis: ['setTimeout'] });
  } catch (error) {
    if (error.code !== 'ERR_INVALID_ARG_TYPE') throw error;
    timers.enable(['setTimeout']); // Older Node releases take an array.
  }

  const delayedAnalysis = () => new Promise(resolve => {
    setTimeout(() => resolve(Response.json({ analyses: [analysis('exact')] })), 6000);
  });

  const slow = fixture(delayedAnalysis, gate('OK'));
  const pass = slow.verify();
  timers.tick(6000);
  assert.equal((await pass).decision, 'PASS');
  assert.equal(slow.calls.length, 2);

  const stalled = fixture(delayedAnalysis, () => new Promise(() => {}));
  const hold = stalled.verify();
  timers.tick(6000);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(stalled.calls.length, 2);
  const { signal } = stalled.calls[1].options;
  assert.equal(signal, stalled.calls[0].options.signal);
  timers.tick(28999);
  assert.equal(signal.aborted, false);
  timers.tick(1);
  assert.equal(signal.aborted, true);
  assertHold(await hold, /quality gate timeout/);
});

test('holds on HTTP failures, thrown fetch errors and redirected responses', async () => {
  for (const [reply, reason] of [[new Response(null, { status: 503 }), /HTTP 503/],
    [() => { throw new Error('offline'); }, /offline/],
    [() => Promise.reject(null), /unavailable/],
    [Response.redirect('https://sonarcloud.io/api/other'), /HTTP 302/]]) {
    assertHold(await fixture(reply).verify(), reason);
  }
  assertHold(await fixture({ analyses: [analysis('exact')] }, new Response(null, { status: 404 })).verify(), /quality gate.*HTTP 404/);
});

test('selects the newest matching timestamp regardless of row order or timezone offset', async () => {
  const older = analysis('older', sha, '2025-04-02T11:00:00+0200');
  const newer = analysis('newer', sha, '2025-04-02T10:00:00Z');
  for (const analyses of [[older, newer], [newer, older]]) {
    const { verify, calls } = fixture({ analyses }, gate('OK'));
    const result = await verify();
    assert.equal(result.decision, 'PASS');
    assert.equal(result.analysisId, 'newer');
    assert.equal(calls[1].url.searchParams.get('analysisId'), 'newer');
  }
});

test('holds on tied or invalid timestamps and on conflicting use of one id', async () => {
  for (const [analyses, reason] of [
    [[analysis('a'), analysis('b', sha, '2025-04-02T12:00:00+0200')], /ambiguous.*tied/],
    [[analysis('a'), analysis('b', sha, '2025-02-30T10:00:00Z')], /ambiguous.*timestamp/],
    [[analysis('a', sha, 'not-a-timestamp'), analysis('b')], /ambiguous.*timestamp/],
    [[analysis('a'), analysis('a', stale)], /inconsistent.*id/],
  ]) {
    const { verify, calls } = fixture({ analyses }, gate('OK'));
    assertHold(await verify(), reason);
    assert.equal(calls.length, 1);
  }
});

test('holds on malformed JSON, invalid analysis records, bad paging and oversized bodies', async () => {
  for (const [reply, reason] of [
    [new Response('{'), /unavailable/],
    [{ analyses: [analysis('')] }, /malformed analysis record/],
    [{ analyses: [analysis('partial', sha.slice(0, 39))] }, /malformed analysis record/],
    [{ analyses: [analysis('exact')], paging: { pageIndex: 2, pageSize: 50, total: 1 } }, /inconsistent/],
    [{ analyses: Array.from({ length: 51 }, (_, n) => analysis(`id-${n}`)) }, /malformed/],
    [new Response(' '.repeat(300_000)), /oversized response body/],
    [new Response('{}', { headers: { 'Content-Length': '300000' } }), /oversized response length/],
  ]) {
    const { verify, calls } = fixture(reply);
    assertHold(await verify(), reason);
    assert.equal(calls.length, 1);
  }
});

test('holds if an OK response explicitly names a different analysis', async () => {
  const { verify } = fixture({ analyses: [analysis('exact')] }, {
    projectStatus: { status: 'OK', analysisId: 'stale' },
  });
  assertHold(await verify(), /inconsistent quality gate binding/);
});
