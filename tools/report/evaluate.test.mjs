import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, copyFileSync, appendFileSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluate } from './evaluate.mjs';

const source = fileURLToPath(new URL('../../runs/dac85a18-0021-470a-8a94-4e61b8451920/', import.meta.url));
function copy(t) {
  const dir = mkdtempSync(join(tmpdir(), 'ledger-score-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const file of ['events.jsonl','triage.jsonl','verified.json']) copyFileSync(join(source,file), join(dir,file));
  return dir;
}

test('a withheld local opinion is distinct from a validator-accepted cloud opinion', () => {
  const { classes, reviewers } = evaluate(source);
  assert.deepEqual(classes, { CLEAN: 7, RETRY: 3, CONFLICT: 0 });
  assert.equal(reviewers.localEditor.abstentions, 1);
  assert.equal(reviewers.localEditor.exceptions[0].ordinal, 97);
  assert.equal(reviewers.gemini.matches, 2);
  assert.equal(reviewers.groq.matches, 10);
});

test('recompute scores without trusting accepted flags and reject duplicate receipts', t => {
  const dir = copy(t);
  assert.equal(evaluate(dir).reviewers.groq.unavailable, 10);
  const row = JSON.parse(readFileSync(join(source,'cloud.jsonl'),'utf8').split('\n')[0]);
  row.rows[0].answer = 'RETRY';
  const line = JSON.stringify(row) + '\n';
  writeFileSync(join(dir,'cloud.jsonl'), line);
  assert.equal(evaluate(dir).reviewers.groq.disagreements, 1);
  appendFileSync(join(dir,'cloud.jsonl'), line);
  assert.throws(() => evaluate(dir), /duplicate observation/);
});

test('a modified journal fails before scoring', t => {
  const dir = copy(t);
  appendFileSync(join(dir,'events.jsonl'), '\n');
  assert.throws(() => evaluate(dir), /hash/);
});
