import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const PROVIDER_META = {
  groq: { role: 'Receipt Inspector', defaultModel: 'openai/gpt-oss-20b' },
  gemini: { role: 'Handover Editor', defaultModel: 'gemini-2.5-flash-lite' }
};

function parseLine(line) {
  try {
    const parsed = JSON.parse(line);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function summarizeCloud(verified, lines) {
  const sha = typeof verified?.sha === 'string' ? verified.sha : '';
  const samples = Array.isArray(verified?.samples) ? verified.samples : [];
  const sampleIndex = new Map();
  for (const s of samples) {
    if (s && Number.isInteger(s.ordinal) && typeof s.observationId === 'string') {
      sampleIndex.set(`${s.ordinal}:${s.observationId}`, s);
    }
  }

  const decisions = new Map();
  let malformedLines = 0;
  let duplicateOrdinals = 0;

  for (const line of Array.isArray(lines) ? lines : []) {
    if (typeof line !== 'string' || !line.trim()) continue;
    const row = parseLine(line);
    if (!row || !Array.isArray(row.rows)) {
      malformedLines += 1;
      continue;
    }
    const sample = sampleIndex.get(`${row.ordinal}:${row.observationId}`);
    if (sample && row.sha === sha && row.action === sample.action) {
      const cleanRows = row.rows.filter(r => r && typeof r === 'object' && !Array.isArray(r));
      if (decisions.has(row.ordinal)) duplicateOrdinals += 1;
      decisions.set(row.ordinal, cleanRows);
    }
  }

  const allRows = [...decisions.values()].flat();
  const providers = ['groq', 'gemini'].map(provider => {
    const rows = allRows.filter(r => r.provider === provider);
    const answered = rows.filter(r => r.status === 'ANSWER');
    const agreed = answered.filter(r => r.accepted === true).length;
    const disagreed = answered.length - agreed;
    const unavailable = rows.length - answered.length;
    const models = [...new Set(rows.map(r => r.model).filter(m => typeof m === 'string' && m.trim()))];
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
    if (rows.some(r => r.status === 'ANSWER' && r.accepted !== true)) {
      disagreements.push(ordinal);
    }
  }
  disagreements.sort((a, b) => a - b);

  return { providers, disagreements, malformedLines, duplicateOrdinals };
}

export function formatCloudReport(summary) {
  const lines = [
    '',
    '## Cloud second opinions',
    '',
    'Advisory only. The local Omega workflow, local Qwen2.5-0.5B baseline, and SQLite checks remain authoritative.',
    '',
    '| Provider | Role | Model | Agreed | Disagreed | Unavailable / invalid |',
    '|---|---|---|---:|---:|---:|'
  ];
  for (const p of summary.providers) {
    const safeModel = String(p.model).replace(/`/g, '');
    lines.push(`| ${p.provider} | ${p.role} | \`${safeModel}\` | ${p.agreed} | ${p.disagreed} | ${p.unavailable} |`);
  }
  if (summary.malformedLines > 0) {
    lines.push('');
    lines.push(`- Skipped ${summary.malformedLines} malformed cloud log line(s); local evidence remains intact.`);
  }
  if (summary.duplicateOrdinals > 0) {
    lines.push('');
    lines.push(`- Observed ${summary.duplicateOrdinals} duplicate ordinal entry(ies) in \`cloud.jsonl\`; latest matching entry retained.`);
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
