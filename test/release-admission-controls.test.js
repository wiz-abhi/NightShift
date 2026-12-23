import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { runLong } from '../long.js';
import { investigateObservation } from '../triage/investigate.mjs';

// Synthetic transport controls for admission decisions, not model evaluations.
function completion(content, stream) {
  const meta = { id: 'chatcmpl-fixture', created: 1700000000, model: 'retryledger-qwen' };
  const message = { role: 'assistant', content };
  if (!stream) return Response.json({ ...meta, object: 'chat.completion',
    choices: [{ index: 0, message, finish_reason: 'stop' }] });

  const chunk = (delta, finish_reason) => 'data: ' + JSON.stringify({
    ...meta, object: 'chat.completion.chunk', choices: [{ index: 0, delta, finish_reason }]
  }) + '\n\n';
  return new Response(chunk(message, null) + chunk({}, 'stop') + 'data: [DONE]\n\n', {
    headers: { 'Content-Type': 'text/event-stream' }
  });
}

function snapshot(file) {
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    const labels = db.prepare('SELECT * FROM labels').all();
    const envelopes = db.prepare('SELECT * FROM envelopes').all();
    const holds = db.prepare('SELECT * FROM holds').all();
    assert.deepEqual([labels.length, envelopes.length, holds.length], [97, 97, 0]);
    return { labels, envelopes, holds };
  } finally { db.close(); }
}

const match = 'INDEPENDENT_EVIDENCE_MATCH';
const cases = [
  { name: 'CLEAN with matching effect', answer: 'CLEAN', label: 'CLEAN',
    reason: match, action: 'PASS_OBSERVE',
    diagnostic: { check: 'one-clean-effect', effectRows: 1, holdRows: 0, ok: true, materialVerified: true } },
  { name: 'CLEAN contradicts replay', replay: true, answer: 'CLEAN', label: 'CLEAN',
    reason: 'MODEL_GUARD_DISAGREEMENT' },
  { name: 'RETRY with replay and one effect', replay: true, answer: 'retry.', label: 'RETRY',
    reason: match, action: 'REPLAY_WITNESS',
    diagnostic: { check: 'one-effect-replay', effectRows: 1, holdRows: 0, ok: true, materialVerified: true } },
  { name: 'CLEAN but identical business IDs belong to another source', wrongSource: true,
    answer: 'CLEAN', reason: 'INVALID_OR_UNAVAILABLE' },
  { name: 'ambiguous answer', answer: 'CLEAN or RETRY', reason: 'INVALID_MODEL_OUTPUT' },
  { name: 'offline transport', offline: true, reason: 'INFERENCE_OR_EVIDENCE_UNAVAILABLE' }
];

test('Omega admission on retained FAST evidence with synthetic transport', async parent => {
  const root = await mkdtemp(join(tmpdir(), 'rl-admission-'));
  parent.after(() => rm(root, { recursive: true, force: true }));
  const samples = new Map();
  const run = await runLong(join(root, 'run'), {
    fast: true, observeOrdinals: [1, 10],
    afterObservation({ ordinal, workDir, observation }) {
      samples.set(ordinal, { workDir, observation });
    }
  });
  assert.deepEqual([run.finalized, run.held, run.qualifying], [97, 0, false]);
  assert.deepEqual([...samples.keys()], [1, 10]);

  for (const scenario of cases) await parent.test(scenario.name, { timeout: 30_000 }, async t => {
    const { workDir, observation } = structuredClone(samples.get(scenario.replay ? 10 : 1));
    const file = join(workDir, 'business.db');
    const before = snapshot(file);
    const { source, intentId, orderId, eventId } = observation.receipt;
    const label = before.labels.find(row => row.source === source && row.intentId === intentId);
    assert.deepEqual(JSON.parse(label.material), { source, intentId, orderId, items: observation.issuedItems });
    assert.ok(before.envelopes.some(row => row.source === source && row.eventId === eventId));
    assert.deepEqual(observation.events.filter(e => e.kind === 'effect-result').map(e => e.disposition),
      scenario.replay ? ['CREATED', 'REPLAY'] : ['CREATED']);
    if (scenario.wrongSource) observation.receipt.source = 'fiction-west';

    const transport = t.mock.method(globalThis, 'fetch', async (_url, init) => {
      if (scenario.offline) throw new TypeError('synthetic offline transport');
      return completion(scenario.answer, JSON.parse(init.body).stream);
    });
    const result = await investigateObservation({ workDir, observation });

    // Check outside fetch: workflow error handling must not swallow assertion failures.
    assert.deepEqual(snapshot(file), before);
    const calls = scenario.wrongSource ? 0 : 1;
    assert.equal(transport.mock.callCount(), calls);
    assert.equal(result.modelCalls, calls);
    assert.equal(result.observationId, observation.observationId);
    if (scenario.wrongSource) {
      assert.equal(result.workflowRunId, null);
    } else {
      assert.ok(typeof result.workflowRunId === 'string' && result.workflowRunId.length > 0);
      const [url, init] = transport.mock.calls[0].arguments;
      assert.equal(String(url), 'http://127.0.0.1:18092/v1/chat/completions');
      assert.equal(init.method, 'POST');
      assert.equal(init.redirect, 'error');
      assert.deepEqual(init.headers, { 'Content-Type': 'application/json' });
      const body = JSON.parse(init.body);
      assert.equal(body.model, 'retryledger-qwen');
      assert.deepEqual(body.tools ?? [], []);
      assert.equal(body.max_tokens, 8);
      assert.equal(body.temperature, 0);
    }
    assert.equal(result.reasonCode, scenario.reason);
    assert.equal(result.status, scenario.reason === match ? 'ACCEPTED' : 'HOLD');
    assert.equal(result.validated, scenario.reason === match);
    assert.equal(result.action, scenario.action ?? 'HOLD_REVIEW');
    assert.equal(result.rawModelLabel, scenario.label ?? null);
    assert.deepEqual(result.diagnostic, scenario.diagnostic ?? null);
  });
});
