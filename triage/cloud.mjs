import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';

const models = { groq: 'openai/gpt-oss-20b', gemini: 'gemini-2.5-flash-lite' };
const actions = {
  PASS_OBSERVE: ['CLEAN', 'SUMMARY'],
  REPLAY_WITNESS: ['RETRY', 'CROSSCHECK'],
  HOLD_REVIEW: ['CONFLICT', 'MANUAL']
};

function request(provider, key, prompt) {
  if (provider === 'groq') return {
    url: 'https://api.groq.com/openai/v1/chat/completions',
    headers: { authorization: 'Bearer ' + key },
    body: { model: models.groq, messages: [{ role: 'user', content: prompt }],
      reasoning_effort: 'low', temperature: 0, max_completion_tokens: 512 }
  };
  return {
    url: 'https://generativelanguage.googleapis.com/v1beta/models/' + models.gemini + ':generateContent',
    headers: { 'x-goog-api-key': key },
    body: { contents: [{ parts: [{ text: prompt }] }], generationConfig: {
      temperature: 0, maxOutputTokens: 128, responseMimeType: 'text/x.enum',
      responseSchema: { type: 'STRING', enum: ['MANUAL', 'SUMMARY', 'CROSSCHECK'] } } }
  };
}

export async function ask(provider, key, prompt, choices, send = fetch) {
  const meta = { provider, model: models[provider] };
  if (!key) return { ...meta, status: 'NO_KEY' };
  const { url, headers, body } = request(provider, key, prompt);
  try {
    const response = await send(url, { method: 'POST', redirect: 'error',
      headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000) });
    if (!response.ok) return { ...meta, status: 'HTTP_' + response.status };
    const data = await response.json();
    const text = provider === 'groq' ? data.choices?.[0]?.message?.content :
      data.candidates?.[0]?.content?.parts?.[0]?.text;
    const answer = text?.trim().toUpperCase();
    return choices.includes(answer) ? { ...meta, status: 'ANSWER', answer } : { ...meta, status: 'INVALID' };
  } catch { return { ...meta, status: 'UNAVAILABLE' }; }
}

// Only fixed vocabulary leaves the machine. No identifiers, rows or free text.
export async function review(keys, effects, action, edit, send) {
  const expected = actions[action];
  if (!Object.hasOwn(actions, action) || !effects.length ||
      !effects.every(e => ['CREATED', 'REPLAY', 'HOLD'].includes(e))) return [];
  const facts = 'Label dispositions in order: ' + effects.join(', ') + '. ';
  const inspector = await ask('groq', keys.groq, facts +
    'Answer one word. Any HOLD means CONFLICT. Otherwise any REPLAY means RETRY. Otherwise CLEAN.',
    ['CLEAN', 'RETRY', 'CONFLICT'], send);
  const accepted = inspector.answer === expected[0];
  const rows = [{ ...inspector, role: 'inspector', accepted, source: accepted ? 'groq' : 'local' }];
  if (edit) {
    const editor = await ask('gemini', keys.gemini, facts + 'Verified classification: ' +
      (accepted ? inspector.answer : expected[0]) +
      '. Choose one handover action. For a conflict return MANUAL. For a retry return CROSSCHECK. For clean return SUMMARY.',
      ['SUMMARY', 'CROSSCHECK', 'MANUAL'], send);
    const ok = editor.answer === expected[1];
    rows.push({ ...editor, role: 'editor', accepted: ok, source: ok ? 'gemini' : 'local' });
  }
  return rows;
}

export function cloudJournal(path, sha) {
  let keys;
  try { keys = JSON.parse(readFileSync(0, 'utf8')); }
  catch { throw new Error('Invalid private cloud input'); }
  if (!keys?.groq && !keys?.gemini) throw new Error('No cloud credentials supplied');
  writeFileSync(path, '', { flag: 'wx', mode: 0o600 });
  let pending = Promise.resolve();
  return {
    enqueue(ordinal, observation, action, edit) {
      const effects = observation.events.filter(e => e.kind === 'effect-result').map(e => e.disposition);
      pending = pending.then(async () => {
        const rows = await review(keys, effects, action, edit);
        const entry = { sha, ordinal, observationId: observation.observationId,
          at: new Date().toISOString(), action: action ?? null, rows };
        appendFileSync(path, JSON.stringify(entry) + '\n', { flush: true });
      }).catch(() => console.error('Cloud advisory unavailable. Local evidence retained.'));
    },
    finish: () => pending
  };
}
