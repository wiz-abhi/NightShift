import { pathToFileURL } from 'node:url';

export const SONAR_FETCH_TIMEOUT_MS = 35_000;
// Leave headroom for native workflow bookkeeping after the shared fetch budget.
export const SONAR_WORKFLOW_TIMEOUT_MS = SONAR_FETCH_TIMEOUT_MS + 10_000;

const API = 'https://sonarcloud.io/api/';
const PAGE_SIZE = 50;
const MAX_BYTES = 256 * 1024;
const SHA = /^[a-fA-F0-9]{40}$/;
const PROJECT = /^[A-Za-z0-9_.:-]{1,400}$/;
const BRANCH = /^[A-Za-z0-9_./-]{1,255}$/;

function matches(value, pattern) {
  return typeof value === 'string' && pattern.exec(value)?.[0] === value;
}

function record(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function timestamp(value) {
  // Sonar dates use offsets such as +0000; accept ISO offsets and UTC too.
  const pattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:?\d{2})$/;
  if (!matches(value, pattern)) return Number.NaN;
  const day = Date.parse(`${value.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(day) || new Date(day).toISOString().slice(0, 10) !== value.slice(0, 10) ||
      Number(value.slice(11, 13)) > 23) return Number.NaN;
  return Date.parse(value);
}

async function readJson(url, fetchImpl, signal) {
  const response = await fetchImpl(url.href, { redirect: 'error', signal });
  signal.throwIfAborted();
  try {
    if (response.redirected || (response.url && response.url !== url.href)) {
      throw new Error('unexpected response URL or redirect');
    }
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const length = response.headers.get('content-length');
    if (length !== null && (!/^\d+$/.test(length) || Number(length) > MAX_BYTES)) {
      throw new Error('invalid or oversized response length');
    }
    if (!response.body) throw new Error('missing response body');
    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8', { fatal: true });
    let bytes = 0;
    let text = '';
    try {
      for (;;) {
        const { done, value } = await reader.read();
        signal.throwIfAborted();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > MAX_BYTES) throw new Error('oversized response body');
        text += decoder.decode(value, { stream: true });
      }
      text += decoder.decode();
    } finally {
      reader.releaseLock();
    }
    return JSON.parse(text);
  } catch (error) {
    // Don't let cleanup of an untrusted stream delay a HOLD decision.
    void response.body?.cancel().catch(() => {});
    throw error;
  }
}

export async function verifySonarGate(options = {}) {
  let sha, projectKey, branch, fetchImpl, timeoutMs;
  try {
    if (!record(options)) return { decision: 'HOLD', reason: 'invalid options' };
    if (['pullRequest', 'pr', 'pullRequestNumber'].some(key => Object.hasOwn(options, key))) {
      return { decision: 'HOLD', reason: 'PR-scoped evidence for this SHA is not established' };
    }
    if ('scope' in options && options.scope !== 'branch') {
      return { decision: 'HOLD', reason: 'unsupported scope: expected branch' };
    }
    ({ sha, projectKey = 'wiz-abhi_NightShift', branch = 'main',
      fetchImpl = globalThis.fetch, timeoutMs = SONAR_FETCH_TIMEOUT_MS } = options);
  } catch {
    return { decision: 'HOLD', reason: 'invalid options' };
  }
  const subject = { sha, projectKey, branch };
  const hold = (reason, details) => ({ decision: 'HOLD', reason, ...subject, ...details });
  if (!matches(sha, SHA)) return hold('invalid SHA: expected 40 hex characters');
  if (!matches(projectKey, PROJECT) || !/[A-Za-z0-9]/.test(projectKey) || /^\d+$/.test(projectKey)) {
    return hold('invalid project key');
  }
  if (!matches(branch, BRANCH) || branch.split('/').some(part => !part || part === '.' || part === '..')) {
    return hold('invalid branch');
  }
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 2 ** 31 - 1 ||
      typeof fetchImpl !== 'function') return hold('invalid fetch or timeout configuration');

  const controller = new AbortController();
  let timer;
  let stage = 'analysis search';
  let analysisId;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error('timeout'));
    }, timeoutMs);
  });
  try {
    return await Promise.race([timeout, (async () => {
      const get = (path, params) => {
        controller.signal.throwIfAborted();
        const url = new URL(path, API);
        url.search = new URLSearchParams(params);
        return readJson(url, fetchImpl, controller.signal);
      };
      const result = await get('project_analyses/search', { project: projectKey, branch, ps: PAGE_SIZE });
      const rows = result?.analyses;
      const paging = result?.paging;
      if (!Array.isArray(rows) || rows.length > PAGE_SIZE ||
          (paging !== undefined && (!record(paging) || paging.pageIndex !== 1 ||
            !Number.isSafeInteger(paging.pageSize) || paging.pageSize < 1 || paging.pageSize > PAGE_SIZE ||
            !Number.isSafeInteger(paging.total) || rows.length !== Math.min(paging.pageSize, paging.total)))) {
        return hold('malformed or inconsistent analysis search response');
      }
      const seen = new Map();
      const candidates = [];
      for (const row of rows) {
        if (!record(row) || !matches(row.key, /^[A-Za-z0-9_.:-]{1,255}$/) ||
            (row.revision !== undefined && row.revision !== null && !matches(row.revision, SHA))) {
          return hold('malformed analysis record');
        }
        const revision = row.revision?.toLowerCase() ?? null;
        const time = timestamp(row.date);
        if (seen.has(row.key)) {
          const previous = seen.get(row.key);
          if (previous.revision !== revision || !Object.is(previous.time, time)) {
            return hold('inconsistent duplicate analysis id');
          }
          continue;
        }
        seen.set(row.key, { revision, time });
        if (revision === sha.toLowerCase()) candidates.push({ id: row.key, time });
      }
      if (!candidates.length) return hold('no exact SHA analysis in scanned records');
      if (candidates.length > 1) {
        if (candidates.some(candidate => !Number.isFinite(candidate.time))) {
          return hold('ambiguous analyses: missing or invalid timestamp');
        }
        candidates.sort((a, b) => b.time - a.time);
        if (candidates[0].time === candidates[1].time) return hold('ambiguous analyses: tied newest timestamp');
      }
      analysisId = candidates[0].id;
      stage = 'quality gate';
      const gate = await get('qualitygates/project_status', { analysisId });
      const status = gate?.projectStatus?.status;
      if ([gate, gate?.projectStatus].some(value => record(value) &&
          [['analysisId', analysisId], ['projectKey', projectKey], ['branch', branch], ['revision', sha.toLowerCase()]]
            .some(([key, expected]) => Object.hasOwn(value, key) &&
              (key === 'revision' && matches(value[key], SHA) ? value[key].toLowerCase() : value[key]) !== expected))) {
        return hold('inconsistent quality gate binding', { analysisId });
      }
      const details = { analysisId, gateStatus: status };
      switch (status) {
        case 'OK': return { decision: 'PASS', reason: 'quality gate OK for exact SHA', ...subject, ...details };
        case 'ERROR': return hold('quality gate ERROR (red)', details);
        case 'WARN': return hold('quality gate WARN', details);
        case 'NONE': return hold('quality gate NONE (not computed)', details);
        default: return hold('missing or invalid quality gate status', { analysisId });
      }
    })()]);
  } catch (error) {
    return hold(controller.signal.aborted ? `${stage} timeout` :
      `${stage} unavailable${error instanceof Error ? `: ${error.message}` : ''}`,
      analysisId === undefined ? undefined : { analysisId });
  } finally {
    clearTimeout(timer);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await verifySonarGate({ sha: process.argv[2] });
  console.log(JSON.stringify(result));
  process.exitCode = result.decision === 'PASS' ? 0 : 1;
}
