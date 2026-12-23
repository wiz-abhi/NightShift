import { join } from 'node:path';
import { readFile } from 'node:fs/promises';
import { AgentWorkflowRunner, defineWorkflow, OmegaRuntime, toolStep } from '@future-agi/omega-core';
import { tool } from '@future-agi/omega-sdk';
import { InMemoryMemoryStore } from '@future-agi/omega-memory';
import { openSink } from './sink.js';
import { verifyLabels } from './verify.js';
import { load, save } from './journal.js';

const notify = msg => new Promise((ok, fail) => process.send(msg, err => err ? fail(err) : ok()));
async function execute({ mode, input, checkpointDigest }) {
  const dir = process.cwd(), file = join(dir, 'business.db');
  let state, resumed;
  if (mode === 'resume') {
    const saved = await load(dir);
    if (checkpointDigest !== saved.digest) throw new Error('restart journal changed');
    state = saved.state;
    resumed = { digest: saved.digest, checkpointId: state.boundary.checkpoint.id, runId: state.runId };
  } else state = { input, attempts: [], finished: [], runId: null, boundary: null };

  const sink = openSink(file);
  try {
    const role = (name, execute, inputFrom) => toolStep(name, tool({
      name, description: `Offline receipt ${name}`, inputSchema: { type: 'object' }, execute
    }), inputFrom ? { inputFrom } : {});
    const bundle = defineWorkflow({ name: 'RetryLedger', steps: [
      role('Surveyor', async ({ deliveries }) => {
        const fixture = JSON.parse(await readFile(new URL('../fixtures/baseline.json', import.meta.url), 'utf8'));
        const keys = fixture.labels.map(r => JSON.stringify([r.source, r.intentId]));
        return { duplicateFixtureRows: keys.length - new Set(keys).size, deliveries };
      }, 'input'),
      role('Investigator', ({ duplicateFixtureRows, deliveries }) => {
        if (!duplicateFixtureRows) throw new Error('baseline fixture has no repeated intent');
        return { action: 'bind-before-ack', deliveries };
      }, 'nodes.Surveyor.content'),
      role('Remediator', async ({ action, deliveries }) => {
        if (action !== 'bind-before-ack') throw new Error('unexpected handoff');
        for (const event of deliveries) {
          state.attempts.push({ pid: process.pid, source: event.source, eventId: event.eventId });
          await save(dir, state);
          if (mode === 'timeout') await notify({ kind: 'attempting' });
          const disposition = sink.receive(event);
          if (mode !== 'resume') {
            // IPC is a test barrier, never an ACK. The handler cannot return or take another step.
            if (mode === 'crash') await notify({ kind: 'commit-barrier' });
            await new Promise(() => {});
          }
          if (disposition === 'HOLD') throw new Error('receipt needs review');
        }
        return { delivered: deliveries.length };
      }, 'nodes.Investigator.content'),
      role('Verifier', () => verifyLabels(file, state.input.expected), 'nodes.Remediator.content')
    ] });
    const runtime = new OmegaRuntime({ memory: new InMemoryMemoryStore() });
    for (const t of bundle.tools) runtime.tools.register(t);
    const runner = new AgentWorkflowRunner({ runtime, journal: false, async onEvent(e) {
      state.runId ??= e.workflowRunId;
      if (e.kind === 'workflow.checkpointed') {
        if (!e.checkpoint) throw new Error('Omega checkpoint missing');
        state.boundary = { workflowRunId: e.workflowRunId, checkpoint: e.checkpoint };
      } else if (e.kind === 'workflow.step.finished') {
        state.finished.push({ node: e.nodeId, pid: process.pid, executionId: e.workflowRunId });
      } else return;
      await save(dir, state);
    } });
    const args = { input: state.input, sessionId: state.input.session };
    const result = resumed
      ? await runner.resume(bundle.workflow, args, { runId: state.boundary.workflowRunId, checkpoint: state.boundary.checkpoint })
      : await runner.run(bundle.workflow, args);
    if (result.status !== 'succeeded') throw new Error(`Omega ${result.status}: ${JSON.stringify(result.output)}`);
    return { runId: state.runId, executionId: result.id, resumed };
  } finally { sink.close(); }
}

// Parent death must not strand a child at its barrier.
if (!process.send) throw new Error('Launch with the RetryLedger supervisor');
const orphaned = () => process.exit(1);
process.once('disconnect', orphaned);
process.once('message', async request => {
  try { await notify({ kind: 'done', ...await execute(request) }); }
  catch (error) { process.exitCode = 1; await notify({ kind: 'error', error: String(error.stack ?? error) }); }
  finally { process.off('disconnect', orphaned); process.disconnect(); }
});
