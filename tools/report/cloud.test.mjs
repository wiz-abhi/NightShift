import assert from 'node:assert/strict';
import test from 'node:test';
import { formatCloudReport, summarizeCloud } from './cloud.mjs';

test('summarizeCloud aggregates exact matching decisions and flags disagreements', () => {
  const verified = {
    sha: '9cf8b2c7051294d544b0a831ee2fe4a7a4962ed4',
    samples: [
      { ordinal: 1, observationId: 'obs-1', action: 'PASS_OBSERVE' },
      { ordinal: 2, observationId: 'obs-2', action: 'REPLAY_WITNESS' }
    ]
  };
  const lines = [
    JSON.stringify({
      sha: verified.sha,
      ordinal: 1,
      observationId: 'obs-1',
      action: 'PASS_OBSERVE',
      rows: [
        { provider: 'groq', model: 'openai/gpt-oss-20b', status: 'ANSWER', accepted: true },
        { provider: 'gemini', model: 'gemini-2.5-flash-lite', status: 'ANSWER', accepted: true }
      ]
    }),
    JSON.stringify({
      sha: verified.sha,
      ordinal: 2,
      observationId: 'obs-2',
      action: 'REPLAY_WITNESS',
      rows: [
        { provider: 'groq', model: 'openai/gpt-oss-20b', status: 'ANSWER', accepted: false },
        { provider: 'gemini', model: 'gemini-2.5-flash-lite', status: 'HTTP_429', accepted: false }
      ]
    }),
    JSON.stringify({
      sha: '0000000000000000000000000000000000000000',
      ordinal: 2,
      observationId: 'obs-2',
      action: 'REPLAY_WITNESS',
      rows: [
        { provider: 'groq', model: 'openai/gpt-oss-20b', status: 'ANSWER', accepted: true }
      ]
    })
  ];

  const summary = summarizeCloud(verified, lines);
  assert.deepEqual(summary.providers, [
    { provider: 'groq', role: 'Receipt Inspector', model: 'openai/gpt-oss-20b', total: 2, agreed: 1, disagreed: 1, unavailable: 0 },
    { provider: 'gemini', role: 'Handover Editor', model: 'gemini-2.5-flash-lite', total: 2, agreed: 1, disagreed: 0, unavailable: 1 }
  ]);
  assert.deepEqual(summary.disagreements, [2]);

  const md = formatCloudReport(summary);
  assert.match(md, /\| groq \| Receipt Inspector \| `openai\/gpt-oss-20b` \| 1 \| 1 \| 0 \|/);
  assert.match(md, /\| gemini \| Handover Editor \| `gemini-2\.5-flash-lite` \| 1 \| 0 \| 1 \|/);
  assert.match(md, /Check observation 2 against its stored effect/);
  assert.match(md, /Advisory only/);
});

test('summarizeCloud ignores empty lines and handles zero disagreements cleanly', () => {
  const verified = {
    sha: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    samples: [{ ordinal: 1, observationId: 'obs-1', action: 'PASS_OBSERVE' }]
  };
  const lines = [
    '',
    JSON.stringify({
      sha: verified.sha,
      ordinal: 1,
      observationId: 'obs-1',
      action: 'PASS_OBSERVE',
      rows: [{ provider: 'groq', model: 'openai/gpt-oss-20b', status: 'ANSWER', accepted: true }]
    })
  ];
  const md = formatCloudReport(summarizeCloud(verified, lines));
  assert.doesNotMatch(md, /Check observation/);
  assert.match(md, /\| gemini \| Handover Editor \| `gemini-2\.5-flash-lite` \| 0 \| 0 \| 0 \|/);
});
