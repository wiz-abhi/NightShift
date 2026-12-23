import { readFileSync } from 'node:fs';

const { samples, sha } = JSON.parse(readFileSync('verified.json', 'utf8'));
const lines = readFileSync('cloud.jsonl', 'utf8').trim().split('\n').filter(Boolean);
const decisions = new Map();
for (const line of lines) {
  const row = JSON.parse(line);
  const sample = samples.find(s => s.ordinal === row.ordinal && s.observationId === row.observationId);
  if (sample && row.sha === sha && row.action === sample.action) decisions.set(row.ordinal, row.rows);
}
console.log('\n## Cloud second opinions\n');
console.log('Advisory only. The local Omega workflow and SQLite checks remain authoritative.\n');
for (const provider of ['groq', 'gemini']) {
  const rows = [...decisions.values()].flat().filter(r => r.provider === provider);
  const answered = rows.filter(r => r.status === 'ANSWER');
  const agreed = answered.filter(r => r.accepted === true);
  console.log(`- ${provider}: ${agreed.length} agreed, ${answered.length - agreed.length} disagreed, ${rows.length - answered.length} unavailable or invalid.`);
}
for (const [ordinal, rows] of decisions) {
  if (rows.some(r => r.status === 'ANSWER' && !r.accepted)) {
    console.log(`- Check observation ${ordinal} against its stored effect before acting on the disagreement.`);
  }
}
