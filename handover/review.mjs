import { agent, agentStep, defineWorkflow, AgentWorkflowRunner, OmegaRuntime, ProviderRegistry, ChatCompletionsCompatibleProvider, toolStep } from '@future-agi/omega-core';
import { InMemoryMemoryStore } from '@future-agi/omega-memory';
import { tool } from '@future-agi/omega-sdk';

const MODEL = 'retryledger-qwen';
const MODEL_ID = 'Qwen2.5-0.5B-Instruct-Q4_K_M@74a4da8c9fdbcd15bd1f6d01d621410d31c6fc00986f5eb687824e7b93d7a9db';
const SOURCE = 'omega-local-model';
const OBS_ID = /^[A-Za-z0-9_.:-]{1,100}(?![\s\S])/u;
const RUN_ID = /^workflow_run_[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}(?![\s\S])/iu;
const isId = (value, pattern) => typeof value === 'string' && pattern.test(value);
const isCount = value => Number.isSafeInteger(value) && value >= 0;
const CHOICES = ['SUMMARY', 'CROSSCHECK', 'MANUAL', 'ABSTAIN'];
const GRAMMAR = 'root ::= "SUMMARY" | "CROSSCHECK" | "MANUAL" | "ABSTAIN"';
const INSTRUCTIONS = 'Choose the form of an editorial advisory for an already verified disposition. Do not diagnose or infer evidence. Output exactly one choice with no punctuation or prose. Examples: PASS_OBSERVE, one-clean-effect, 1 effect, 0 holds -> SUMMARY. REPLAY_WITNESS, one-effect-replay, 1 effect, 0 holds -> CROSSCHECK (compare the acknowledgment with the existing verified effect). HOLD_REVIEW, durable-hold, 1 effect, 1 hold -> MANUAL. Otherwise -> ABSTAIN.';
const PLANS = {
  PASS_OBSERVE: {
    check: 'one-clean-effect', holds: 0, choice: 'SUMMARY',
    caption: 'One effect and no holds were verified. Advisory: summarize the verified disposition.',
  },
  REPLAY_WITNESS: {
    check: 'one-effect-replay', holds: 0, choice: 'CROSSCHECK',
    caption: 'One existing effect and no holds were verified for the replay. Advisory: compare the acknowledgment with the existing verified effect.',
  },
  HOLD_REVIEW: {
    check: 'durable-hold', holds: 1, choice: 'MANUAL',
    caption: 'The durable-hold check verified one hold and counted one effect row. Advisory: refer the verified disposition for manual review.',
  },
};

function verifiedPlan(upstream, observationId) {
  if (!isId(observationId, OBS_ID) || upstream?.observationId !== observationId ||
      upstream.schema !== 1 || upstream.source !== SOURCE || upstream.modelId !== MODEL_ID ||
      upstream.validated !== true || upstream.status !== 'ACCEPTED' ||
      upstream.reasonCode !== 'INDEPENDENT_EVIDENCE_MATCH' || !isId(upstream.workflowRunId, RUN_ID) ||
      upstream.modelCalls !== 1 || !isCount(upstream.latencyMs)) return null;
  const { action, diagnostic } = upstream;
  if (typeof action !== 'string' || !Object.hasOwn(PLANS, action)) return null;
  const plan = PLANS[action];
  if (diagnostic?.ok !== true || diagnostic.check !== plan.check ||
      diagnostic.effectRows !== 1 || diagnostic.holdRows !== plan.holds) return null;
  return { ...plan, facts: `Status: ACCEPTED; reason: INDEPENDENT_EVIDENCE_MATCH; disposition: ${action}; check: ${plan.check}; effects: 1; holds: ${plan.holds}.` };
}

function editorialDecision(plan, candidate) {
  if (plan && candidate === plan.choice) {
    return { decision: plan.choice, guardStatus: 'ACCEPTED', caption: plan.caption };
  }
  return { decision: 'ABSTAIN', guardStatus: 'WITHHELD', caption: 'No editorial advisory was accepted.' };
}

export function validateEditorialCandidate({ upstream, observationId, candidate } = {}) {
  return editorialDecision(verifiedPlan(upstream, observationId), candidate);
}

export async function reviewVerifiedHandover({ upstream, observationId, port = 18092 } = {}) {
  const start = performance.now();
  const upstreamWorkflowRunId = isId(upstream?.workflowRunId, RUN_ID) ? upstream.workflowRunId : null;
  let workflowRunId = null, modelCalls = 0, candidate = null;
  const reply = (result = editorialDecision(null)) => ({
    schema: 1, observationId: isId(observationId, OBS_ID) ? observationId : 'invalid',
    upstreamWorkflowRunId, workflowRunId, role: 'handover-editor', candidate,
    ...result, modelCalls, latencyMs: Math.round(performance.now() - start), source: SOURCE,
  });
  const plan = verifiedPlan(upstream, observationId);
  if (!plan || (port !== 18092 && port !== 18093)) return reply();

  try {
    const baseUrl = `http://127.0.0.1:${port}/v1`;
    const fetchLocal = async (url, init) => {
      if (String(url) !== `${baseUrl}/chat/completions` || init?.method !== 'POST' || modelCalls !== 0) {
        throw Error('LOCAL_REQUEST_BOUNDARY');
      }
      const { model, messages, stream, tools } = JSON.parse(init.body);
      if (model !== MODEL || tools?.length || !Array.isArray(messages) || messages.length === 0 ||
          messages.some(m => !['system', 'user'].includes(m?.role) || typeof m.content !== 'string')) {
        throw Error('INVALID_EDITOR_REQUEST');
      }
      const body = JSON.stringify({
        model, messages: messages.map(({ role, content }) => ({ role, content })),
        ...(stream === true ? { stream: true } : {}),
        grammar: GRAMMAR, max_tokens: 8, temperature: 0, seed: 42,
      });
      const timeout = AbortSignal.timeout(5000);
      const signal = init.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
      if (signal.aborted) throw Error('EDITOR_REQUEST_ABORTED');
      modelCalls++;
      return fetch(url, {
        method: 'POST', redirect: 'error', credentials: 'omit',
        headers: { 'Content-Type': 'application/json' }, body, signal,
      });
    };
    const provider = new ChatCompletionsCompatibleProvider({
      id: 'local:handover-editor', model: MODEL, baseUrl, defaultMaxOutputTokens: 8,
      fetch: fetchLocal, totalTimeoutMs: 6000, timeoutMs: 5000,
    });
    const providers = new ProviderRegistry().register(provider);
    const editor = agent({ name: 'HandoverEditor', model: provider.id, instructions: INSTRUCTIONS, tools: [], skills: [] });
    let result;
    const guard = tool({
      name: 'validate_editorial_candidate', description: 'Checks a bounded advisory choice against the verified disposition.',
      inputSchema: { type: 'object' }, execute: async value => {
        const text = typeof value === 'string' ? value : value?.input;
        candidate = modelCalls === 1 && CHOICES.includes(text) ? text : null;
        result = editorialDecision(plan, candidate);
        return { accepted: result.guardStatus === 'ACCEPTED' };
      },
    });
    const wf = defineWorkflow({ name: 'VerifiedHandoverReview', steps: [
      agentStep('Edit', editor, { inline: true, inputFrom: 'input' }),
      toolStep('Guard', guard, { inputFrom: 'nodes.Edit.content' }),
    ] });
    const runtime = new OmegaRuntime({ providers, memory: new InMemoryMemoryStore(), journal: false, autoTracing: false });
    for (const registered of wf.tools) runtime.tools.register(registered);
    const runner = new AgentWorkflowRunner({ runtime, journal: false, onEvent: event => {
      if (isId(event.workflowRunId, RUN_ID) && event.workflowRunId !== upstreamWorkflowRunId) {
        workflowRunId ??= event.workflowRunId;
      }
    } });
    const run = await runner.run(wf.workflow, { input: plan.facts, signal: AbortSignal.timeout(7000) });
    if (!isId(run.id, RUN_ID) || run.id === upstreamWorkflowRunId) return reply();
    workflowRunId = run.id;
    return run.status === 'succeeded' && modelCalls === 1 && result ? reply(result) : reply();
  } catch {
    return reply();
  }
}
