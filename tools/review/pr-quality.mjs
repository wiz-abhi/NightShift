import { pathToFileURL } from 'node:url';

const repo = 'wiz-abhi/NightShift';
const project = 'wiz-abhi_NightShift';
const github = `https://api.github.com/repos/${repo}`;
const sonar = 'https://sonarcloud.io/api';
const maxBytes = 512 * 1024;

async function read(url, fetchImpl, signal) {
  signal.throwIfAborted();
  const response = await fetchImpl(url, { method: 'GET', credentials: 'omit', redirect: 'error', signal });
  const reader = response.body.getReader();
  try {
    const length = response.headers.get('content-length');
    if (response.status !== 200 || response.redirected || (response.url && response.url !== url) ||
        response.headers.has('link') || (length !== null && (!/^\d+$/.test(length) || Number(length) > maxBytes))) {
      throw new Error();
    }
    const bytes = new Uint8Array(maxBytes);
    let size = 0;
    for (;;) {
      signal.throwIfAborted();
      const { done, value } = await reader.read();
      if (done) break;
      if (!(value instanceof Uint8Array) || !value.length || size + value.length > maxBytes) throw new Error();
      bytes.set(value, size);
      size += value.length;
    }
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, size)));
  } finally {
    void reader.cancel().catch(() => {});
  }
}

async function observe(subject, fetchImpl, signal) {
  const { pr, sha } = subject;
  const receipt = { ...subject };
  const hold = reason => ({ ...receipt, decision: 'HOLD', reason });
  const get = url => read(url, fetchImpl, signal);
  const pull = async () => {
    const p = await get(`${github}/pulls/${pr}`);
    return p?.number === pr && p.state === 'open' && p.head?.sha === sha &&
      p.head.repo?.full_name === repo && p.base?.repo?.full_name === repo && p.base.ref === 'main';
  };
  try {
    if (!await pull()) return hold('PR_MISMATCH');
    receipt.head = sha;
    const page = await get(`${github}/commits/${sha}/check-runs?filter=latest&per_page=100`);
    const runs = page?.check_runs;
    if (!Array.isArray(runs) || runs.length > 100 || page.total_count !== runs.length) return hold('CHECK_LIST_INCOMPLETE');
    const trusted = runs.filter(r => r?.app?.id === 12526 && r.app.slug === 'sonarqubecloud' && r.app.owner?.id === 545988);
    if (trusted.length !== 1) return hold('CHECK_NOT_UNIQUE');
    const [run] = trusted;
    const dashboard = `https://sonarcloud.io/dashboard?id=${project}&pullRequest=${pr}`;
    if (!Number.isSafeInteger(run.id) || run.id <= 0 || run.head_sha !== sha || run.details_url !== dashboard) return hold('CHECK_MISMATCH');
    receipt.checkId = run.id;
    receipt.sonarUrl = dashboard;
    if (run.status !== 'completed') return hold('CHECK_PENDING');
    if (run.conclusion !== 'success') return hold(run.conclusion === 'failure' ? 'CHECK_RED' : 'CHECK_NOT_GREEN');
    receipt.check = 'success';

    const list = await get(`${sonar}/project_pull_requests/list?project=${project}`);
    if (!Array.isArray(list?.pullRequests)) return hold('SONAR_LIST_INVALID');
    const rows = list.pullRequests.filter(row => row?.key === String(pr));
    if (rows.length !== 1) return hold('SONAR_NOT_UNIQUE');
    const [row] = rows;
    const targets = [row.base, row.target].filter(v => v !== undefined);
    if (row.commit?.sha !== sha || row.url !== `https://github.com/${repo}/pull/${pr}` ||
        !targets.length || targets.some(v => v !== 'main')) return hold('SONAR_SOURCE_MISMATCH');
    if (row.status?.qualityGateStatus !== 'OK') return hold(row.status?.qualityGateStatus === 'ERROR' ? 'SONAR_RED' : 'SONAR_NOT_GREEN');
    receipt.sonarPr = 'OK';
    const gate = (await get(`${sonar}/qualitygates/project_status?projectKey=${project}&pullRequest=${pr}`))?.projectStatus;
    if (gate?.status !== 'OK') return hold(gate?.status === 'ERROR' ? 'GATE_RED' : 'GATE_NOT_GREEN');
    if (gate.ignoredConditions !== false || !Array.isArray(gate.conditions) || !gate.conditions.length ||
        !gate.conditions.every(c => c?.status === 'OK')) return hold('CONDITIONS_NOT_GREEN');
    receipt.projectStatus = 'OK';
    receipt.conditions = gate.conditions.length;
    if (!await pull()) return hold('FINAL_PR_MISMATCH');
    return { ...receipt, decision: 'PASS', reason: 'PUBLIC_CHECKS_AGREE' };
  } catch {
    return hold('READ_FAILED');
  }
}

export async function reviewPr(pr, sha, { fetchImpl = globalThis.fetch, timeoutMs = 75000 } = {}) {
  let toolCalls = 0;
  const failure = reason => ({ repo, decision: 'HOLD', reason, workflowRunId: null, workflowStatus: 'FAILED', toolCalls });
  if (typeof pr === 'string' && /^[1-9]\d*$/.test(pr)) pr = Number(pr);
  if (!Number.isSafeInteger(pr) || pr <= 0 || typeof sha !== 'string' || !/^[0-9a-f]{40}$/.test(sha) ||
      !Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 75000) return failure('INVALID_INPUT');
  const subject = Object.freeze({ repo, pr, sha });
  const controller = new AbortController();
  const { signal } = controller;
  let timer;
  const deadline = new Promise((_, reject) => {
    timer = setTimeout(() => { controller.abort(); reject(new Error()); }, timeoutMs);
  });
  async function run() {
    const { AgentWorkflowRunner, defineWorkflow, OmegaRuntime, toolStep } = await import('@future-agi/omega-core');
    const { InMemoryMemoryStore } = await import('@future-agi/omega-memory');
    const { tool } = await import('@future-agi/omega-sdk');
    signal.throwIfAborted();
    let observed, id, inconsistent = false;
    const verify = tool({ name: 'review_public_pr_quality', description: 'Observe public PR quality for one revision.',
      inputSchema: { type: 'object' }, async execute() {
        if (++toolCalls !== 1) throw new Error();
        observed = await observe(subject, fetchImpl, signal);
        return observed;
      } });
    const workflow = defineWorkflow({ name: 'PublicPrQuality', steps: [toolStep('Review', verify, { inputFrom: 'input' })] });
    const runtime = new OmegaRuntime({ memory: new InMemoryMemoryStore(), journal: false, autoTracing: false });
    for (const t of workflow.tools) runtime.tools.register(t);
    const runner = new AgentWorkflowRunner({ runtime, journal: false, onEvent(event) {
      if (event.workflowRunId != null) {
        id ??= event.workflowRunId;
        if (id !== event.workflowRunId) inconsistent = true;
      }
    } });
    const result = await runner.run(workflow.workflow, { input: subject, signal });
    signal.throwIfAborted();
    if (inconsistent || typeof id !== 'string' || !/^[\w.:-]{1,160}$/.test(id) || result.id !== id ||
        result.status !== 'succeeded' || toolCalls !== 1 || !observed) return failure('OMEGA_UNVERIFIED');
    return { ...observed, workflowRunId: id, workflowStatus: 'SUCCEEDED', toolCalls };
  }
  try {
    return await Promise.race([run(), deadline]);
  } catch {
    return failure('OMEGA_UNVERIFIED');
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await reviewPr(process.argv.length === 4 ? process.argv[2] : null, process.argv[3]);
  console.log(JSON.stringify(result));
  if (result.decision !== 'PASS') process.exitCode = 1;
}
