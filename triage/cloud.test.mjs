import test from 'node:test';
import assert from 'node:assert/strict';
import { review } from './cloud.mjs';

const keys = { groq: 'first-fixture', gemini: 'second-fixture' };
const reply = data => ({ ok: true, json: async () => data });
const groq = content => reply({ choices: [{ message: { content } }] });
const gemini = text => reply({ candidates: [{ content: { parts: [{ text }] } }] });

test('real endpoints are fixed, keys are isolated, verified replay passes to editor', async () => {
  const requests = [];
  const rows = await review(keys, ['CREATED', 'REPLAY'], 'REPLAY_WITNESS', true, async (url, init) => {
    requests.push({ url, ...init });
    return requests.length === 1 ? groq('RETRY') : gemini('CROSSCHECK');
  });
  assert.deepEqual(rows.map(r => r.accepted), [true, true]);
  assert.equal(new URL(requests[0].url).hostname, 'api.groq.com');
  assert.equal(new URL(requests[1].url).hostname, 'generativelanguage.googleapis.com');
  assert.match(requests[1].body, /Verified classification: RETRY/);
  for (const r of requests) {
    assert.equal(r.redirect, 'error');
    assert.doesNotMatch(r.url + r.body, /fixture/);
  }
  assert.equal(requests[0].headers.authorization, 'Bearer ' + keys.groq);
  assert.equal(requests[1].headers['x-goog-api-key'], keys.gemini);
  assert.doesNotMatch(JSON.stringify(rows), /fixture/);
});

test('disagreement cannot override evidence or steer the editor', async () => {
  const requests = [];
  const rows = await review(keys, ['HOLD'], 'HOLD_REVIEW', true, async (_, init) => {
    requests.push(init.body);
    return requests.length === 1 ? groq('CLEAN') : gemini('MANUAL');
  });
  assert.match(requests[1], /Verified classification: CONFLICT/);
  assert.deepEqual(rows.map(r => r.source), ['local', 'gemini']);
});

test('missing, throttled, malformed and failing providers retain local decisions', async () => {
  for (const [config, send, expected] of [
    [{}, null, 'NO_KEY'], [keys, () => ({ ok: false, status: 429 }), 'HTTP_429'],
    [keys, () => groq('unexpected text'), 'INVALID'],
    [keys, () => { throw Error(keys.groq); }, 'UNAVAILABLE']
  ]) {
    const rows = await review(config, ['CREATED'], 'PASS_OBSERVE', false, send);
    assert.equal(rows[0].status, expected);
    assert.equal(rows[0].source, 'local');
    assert.doesNotMatch(JSON.stringify(rows), /fixture/);
  }
});

test('no outbound call for unverified or non-vocabulary material', async () => {
  let calls = 0;
  for (const [facts, action] of [[['CREATED'], null], [['private'], 'PASS_OBSERVE']]) {
    assert.deepEqual(await review(keys, facts, action, true, () => calls++), []);
  }
  assert.equal(calls, 0);
});
