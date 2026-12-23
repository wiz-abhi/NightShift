import assert from 'node:assert/strict';
import test from 'node:test';
import { formatCloudReport, summarizeCloud } from './cloud.mjs';

test('summarizeCloud aggregates exact matching decisions and flags sorted disagreements', () => {
  const verified = {
    sha: '9cf8b2c7051294d544b0a831ee2fe4a7a4962ed4',
    samples: [
      { ordinal: 10, observationId: 'obs-10', action: 'PASS_OBSERVE' },
      { ordinal: 2, observationId: 'obs-2', action: 'REPLAY_WITNESS' },
      { ordinal: 7, observationId: 'obs-7', action: 'HOLD_REVIEW' }
    ]
  };
  const lines = [
    JSON.stringify({
      sha: verified.sha,
      ordinal: 10,
      observationId: 'obs-10',
      action: 'PASS_OBSERVE',
      rows: [
        { provider: 'groq', model: 'openai/gpt-oss-20b', status: 'ANSWER', accepted: false },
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
      sha: verified.sha,
      ordinal: 7,
      observationId: 'obs-7',
      action: 'PASS_OBSERVE', // wrong action -> ignored
      rows: [{ provider: 'groq', model: 'openai/gpt-oss-20b', status: 'ANSWER', accepted: true }]
    }),
    JSON.stringify({
      sha: '0000000000000000000000000000000000000000',
      ordinal: 2,
      observationId: 'obs-2',
      action: 'REPLAY_WITNESS',
      rows: [{ provider: 'groq', model: 'openai/gpt-oss-20b', status: 'ANSWER', accepted: true }]
    })
  ];

  const summary = summarizeCloud(verified, lines);
  assert.deepEqual(summary.providers, [
    { provider: 'groq', role: 'Receipt Inspector', model: 'openai/gpt-oss-20b', total: 2, agreed: 0, disagreed: 2, unavailable: 0 },
    { provider: 'gemini', role: 'Handover Editor', model: 'gemini-2.5-flash-lite', total: 2, agreed: 1, disagreed: 0, unavailable: 1 }
  ]);
  assert.deepEqual(summary.disagreements, [2, 10]);
  assert.equal(summary.malformedLines, 0);
  assert.equal(summary.duplicateOrdinals, 0);

  const md = formatCloudReport(summary);
  assert.match(md, /\| groq \| Receipt Inspector \| `openai\/gpt-oss-20b` \| 0 \| 2 \| 0 \|/);
  assert.match(md, /\| gemini \| Handover Editor \| `gemini-2\.5-flash-lite` \| 1 \| 0 \| 1 \|/);
  assert.match(md, /local Qwen2\.5-0\.5B baseline/);
  assert.ok(md.indexOf('observation 2') < md.indexOf('observation 10'));
  assert.match(md, /Advisory only/);
});

test('summarizeCloud handles empty input cleanly with zero disagreements', () => {
  const summary = summarizeCloud({ sha: 'a'.repeat(40), samples: [] }, []);
  assert.deepEqual(summary.disagreements, []);
  assert.equal(summary.malformedLines, 0);
  assert.equal(summary.duplicateOrdinals, 0);
  const md = formatCloudReport(summary);
  assert.doesNotMatch(md, /Check observation/);
  assert.match(md, /\| groq \| Receipt Inspector \| `openai\/gpt-oss-20b` \| 0 \| 0 \| 0 \|/);
  assert.match(md, /\| gemini \| Handover Editor \| `gemini-2\.5-flash-lite` \| 0 \| 0 \| 0 \|/);
});

test('summarizeCloud survives malformed lines, missing shapes, and reports duplicate ordinals', () => {
  const sha = '9cf8b2c7051294d544b0a831ee2fe4a7a4962ed4';
  const verified = {
    sha,
    samples: [{ ordinal: 1, observationId: 'obs-1', action: 'PASS_OBSERVE' }]
  };
  const lines = [
    '',
    '{not valid json',
    JSON.stringify({ sha, ordinal: 1, observationId: 'obs-1', action: 'PASS_OBSERVE', rows: 'bad' }),
    JSON.stringify({
      sha, ordinal: 1, observationId: 'obs-1', action: 'PASS_OBSERVE',
      rows: [null, { provider: 'groq', model: 'openai/gpt-oss-20b', status: 'ANSWER', accepted: false }]
    }),
    JSON.stringify({
      sha, ordinal: 1, observationId: 'obs-1', action: 'PASS_OBSERVE',
      rows: [{ provider: 'groq', model: 'openai/gpt-oss-20b', status: 'ANSWER', accepted: true }]
    })
  ];
  const summary = summarizeCloud(verified, lines);
  assert.equal(summary.malformedLines, 2);
  assert.equal(summary.duplicateOrdinals, 1);
  assert.equal(summary.providers[0].agreed, 1);

  const md = formatCloudReport(summary);
  assert.match(md, /Skipped 2 malformed cloud log line/);
  assert.match(md, /Observed 1 duplicate ordinal entry/);
});

test('summarizeCloud safely handles missing verified.samples', () => {
  const summary = summarizeCloud({}, [JSON.stringify({ ordinal: 1, rows: [] })]);
  assert.deepEqual(summary.disagreements, []);
  assert.equal(summary.providers[0].total, 0);
});
