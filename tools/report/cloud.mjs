import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const PROVIDER_META = {
  groq: { role: 'Receipt Inspector', defaultModel: 'openai/gpt-oss-20b' },
  gemini: { role: 'Handover Editor', defaultModel: 'gemini-2.5-flash-lite' }
};

export function summarizeCloud(verified, lines) {
  const { samples, sha } = verified;
  const decisions = new Map();
  for (const line of lines) {
    if (!line.trim()) continue;
    const row = JSON.parse(line);
    const sample = samples.find(s => s.ordinal === row.ordinal && s.observationId === row.observationId);
    if (sample && row.sha === sha && row.action === sample.action) {
      decisions.set(row.ordinal, row.rows);
    }
  }
  const allRows = [...decisions.values()].flat();
  const providers = ['groq', 'gemini'].map(provider => {
    const rows = allRows.filter(r => r.provider === provider);
    const answered = rows.filter(r => r.status === 'ANSWER');
    const agreed = answered.filter(r => r.accepted === true).length;
    const disagreed = answered.length - agreed;
    const unavailable = rows.length - answered.length;
    const models = [...new Set(rows.map(r => r.model).filter(Boolean))];
    return {
      provider,
      role: PROVIDER_META[provider].role,
      model: models.length ? models.join(', ') : PROVIDER_META[provider].defaultModel,
      total: rows.length,
      agreed,
      disagreed,
      unavailable
    };
  });
  const disagreements = [];
  for (const [ordinal, rows] of decisions) {
    if (rows.some(r => r.status === 'ANSWER' && !r.accepted)) {
      disagreements.push(ordinal);
    }
  }
  return { providers, disagreements };
}

export function formatCloudReport(summary) {
  const lines = [
    '',
    '## Cloud second opinions',
    '',
    'Advisory only. The local Omega workflow, Qwen2.5 fallback, and SQLite checks remain authoritative.',
    '',
    '| Provider | Role | Model | Agreed | Disagreed | Unavailable / invalid |',
    '|---|---|---|---:|---:|---:|'
  ];
  for (const p of summary.providers) {
    lines.push(`| ${p.provider} | ${p.role} | \`${p.model}\` | ${p.agreed} | ${p.disagreed} | ${p.unavailable} |`);
  }
  if (summary.disagreements.length) {
    lines.push('');
    for (const ordinal of summary.disagreements) {
      lines.push(`- Check observation ${ordinal} against its stored effect before acting on the disagreement.`);
    }
  }
  return lines.join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const verified = JSON.parse(readFileSync('verified.json', 'utf8'));
  const lines = readFileSync('cloud.jsonl', 'utf8').trim().split('\n').filter(Boolean);
  console.log(formatCloudReport(summarizeCloud(verified, lines)));
}
