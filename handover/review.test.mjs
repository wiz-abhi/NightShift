import assert from 'node:assert/strict';
import test from 'node:test';
import { validateEditorialCandidate } from './review.mjs';

const observationId = 'receipt:verified.1';
const base = {
  schema: 1, observationId, source: 'omega-local-model',
  modelId: 'Qwen2.5-0.5B-Instruct-Q4_K_M@74a4da8c9fdbcd15bd1f6d01d621410d31c6fc00986f5eb687824e7b93d7a9db',
  workflowRunId: 'workflow_run_9c6da289-9151-4323-af37-cf04e6c22e02',
  validated: true, status: 'ACCEPTED', reasonCode: 'INDEPENDENT_EVIDENCE_MATCH',
  modelCalls: 1, latencyMs: 42,
};
const matrix = [
  ['PASS_OBSERVE', 'one-clean-effect', 0, 'SUMMARY',
    'One effect and no holds were verified. Advisory: summarize the verified disposition.'],
  ['REPLAY_WITNESS', 'one-effect-replay', 0, 'CROSSCHECK',
    'One existing effect and no holds were verified for the replay. Advisory: compare the acknowledgment with the existing verified effect.'],
  ['HOLD_REVIEW', 'durable-hold', 1, 'MANUAL',
    'The durable-hold check verified one hold and counted one effect row. Advisory: refer the verified disposition for manual review.'],
];
const makeUpstream = ([action, check, holdRows] = matrix[0]) => ({
  ...base, action, diagnostic: { ok: true, check, effectRows: 1, holdRows },
});
const guard = (upstream, candidate = 'SUMMARY', id = observationId) =>
  validateEditorialCandidate({ upstream, candidate, observationId: id });
const withheld = {
  decision: 'ABSTAIN', guardStatus: 'WITHHELD', caption: 'No editorial advisory was accepted.',
};

for (const row of matrix) {
  const [action, , , choice, caption] = row;
  test(`${action} accepts only ${choice} with a deterministic factual caption`, () => {
    const upstream = makeUpstream(row);
    const expected = { decision: choice, guardStatus: 'ACCEPTED', caption };
    assert.deepEqual(guard(upstream, choice), expected);
    assert.deepEqual(guard({ ...upstream, note: 'arbitrary upstream prose' }, choice), expected);
    for (const candidate of ['SUMMARY', 'CROSSCHECK', 'MANUAL', 'ABSTAIN']) {
      if (candidate !== choice) assert.deepEqual(guard(upstream, candidate), withheld);
    }
  });
}

test('unsafe or malformed model output is not reflected', () => {
  for (const candidate of [null, {}, ['SUMMARY'], 'summary', 'SUMMARY\n', 'SUMMARY.', 'SUMMARY: witness missing']) {
    assert.deepEqual(guard(makeUpstream(), candidate), withheld);
  }
});

test('rejects observation and model identity mismatches', () => {
  assert.deepEqual(guard(makeUpstream(), 'SUMMARY', 'receipt:other'), withheld);
  const invalidId = `${observationId}\n`;
  assert.deepEqual(guard({ ...makeUpstream(), observationId: invalidId }, 'SUMMARY', invalidId), withheld);
  assert.deepEqual(guard({ ...makeUpstream(), modelId: 'retryledger-qwen' }), withheld);
});

test('rejects zero actual upstream model calls and invalid usage', () => {
  for (const modelCalls of [0, 2, -1, 1.5, '1', undefined]) {
    assert.deepEqual(guard({ ...makeUpstream(), modelCalls }), withheld);
  }
  for (const latencyMs of [-1, 0.5, Infinity, '42', undefined]) {
    assert.deepEqual(guard({ ...makeUpstream(), latencyMs }), withheld);
  }
});

test('rejects malformed or ineligible upstream results', () => {
  for (const upstream of [null, {}, 7]) assert.deepEqual(guard(upstream), withheld);
  for (const overrides of [
    { schema: '1' }, { source: 'other' }, { validated: 1 }, { status: 'HOLD' },
    { reasonCode: 'MODEL_GUARD_DISAGREEMENT' }, { workflowRunId: 'workflow_run_invalid' },
    { action: 'UNKNOWN' }, { action: 'constructor' }, { diagnostic: null },
  ]) {
    assert.deepEqual(guard({ ...makeUpstream(), ...overrides }), withheld);
  }
});

test('rejects conflicting check codes, failed diagnostics, and non-matching counts', () => {
  for (const row of matrix) {
    const upstream = makeUpstream(row);
    const [, check, holds, choice] = row;
    for (const overrides of [
      { ok: false }, { ok: 1 }, { check: matrix.find(other => other[1] !== check)[1] },
      { effectRows: 0 }, { effectRows: 2 }, { effectRows: '1' }, { holdRows: 1 - holds },
      { holdRows: 2 }, { holdRows: -1 }, { holdRows: 0.5 },
    ]) {
      assert.deepEqual(guard({ ...upstream, diagnostic: { ...upstream.diagnostic, ...overrides } }, choice), withheld);
    }
  }
});
