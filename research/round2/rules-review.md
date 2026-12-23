# Rules lane R2 — reproducibility and evidence, not a judge verdict

Target: local immutable Git commit `948eb72e2354728769c7ddf95ad906c0d37e298b`. Built a clean disposable tree via `git archive`, then copied the available installed dependency directory; **not** an independent registry reinstall. Node v24.24.0, npm 11.21.3. No network credentials, external changes, independent auxiliary acceptance runner, live Sonar query or wall-clock LONG used for this review. Four command executions below were independent of the auxiliary Astra QA lane. Raw command output follows; only disposable machine path abbreviations were normalized.

- **Not eligible yet on this evidence.** Prior public main substantive SHA 0ad22e4 has an [OK gate](https://sonarcloud.io/api/qualitygates/project_status?analysisId=9716b912-31b1-4624-b51e-64d8b0d7d34e). It is not an OK gate for this local R2 tree. A real LONG, accessible qualifying video and sponsor feedback/submission are not documented by this run. The 375 trace-minute final offset is not elapsed wall-clock time in FAST.
- **Development feedback:** official-rubric vector **[16/25,18/25,5/20,11/20,0/10] = 50/100**, up from R1's [11,14,2,9,0] = 36. Earned: genuinely Tirion-built core and earlier gate, four deterministic Omega tool steps, real post-commit crash/recovery, nontrivial compressed workload and independent effect reading. The learned or provider-backed repair is still unproved here; a standalone exact-gate helper and a synthetic repair are not an operational Omega→Tirion→Sonar closed loop. A typed CLI isn't a video.
- **Concrete blockers:** (1) package the required precommit helper or rework the test to use a committed entrypoint, then verify a real SIGKILL before independent effect and stable recovery; (2) absent/ambiguous identity currently throws, contrary to the test's HOLD contract; make a real fail-closed disposition with no effect. Re-run from a fresh archive. Never quietly remove failing tests. In parallel prepare authentic long-run evidence without claiming it early. The run is unaffected by whether a stale source page still displays historical results.

## Commands / observed process exits

1. `npm test` → **1**, 25 passed/27 discovered, 2 failed, none skipped. Gate-helper unit tests were offline fixtures, not new live Sonar analyses.
2. `npm run demo:crash` → **0**, real post-commit/pre-ACK SIGKILL; independent child PID changed 30→42, repeated first attempt; one effect before, two after.
3. `npm run long -- .retryledger-smoke --fast` → **0**, compressed smoke only. No actual wall-clock LONG started.
4. `npm run check:long -- .retryledger-smoke` → **0**, mode FAST_NOT_QUALIFYING / qualifying=false. 97 finalized, 109 attempts, 12 retries, nine synthetic ACK losses; real elapsed 1000.885839 ms.


### tests stdout/stderr

```text
npm warn Unknown env config "http-proxy". This will stop working in the next major version of npm. See `npm help npmrc` for supported config options.

> retryledger@0.1.0 test
> node --test

✔ binds a nonfirst full-SHA match to its analysis gate on the requested branch (9.855337ms)
✔ does not query a stale green gate or page beyond the scanned records (1.275037ms)
✔ holds for exact analysis with status ERROR (1.072631ms)
✔ holds for exact analysis with status WARN (0.813599ms)
✔ holds for exact analysis with status NONE (0.751896ms)
✔ holds for exact analysis with status undefined (0.834982ms)
✔ holds for exact analysis with status ok (0.518634ms)
✔ rejects invalid inputs before any request (0.877506ms)
✔ times out and aborts a fetch that ignores cancellation (9.981818ms)
✔ holds on HTTP failures, thrown fetch errors and redirected responses (1.83963ms)
✔ selects the newest matching timestamp regardless of row order or timezone offset (1.293615ms)
✔ holds on tied or invalid timestamps and on conflicting use of one id (1.15752ms)
✔ holds on malformed JSON, invalid analysis records, bad paging and oversized bodies (3.07635ms)
✔ holds if an OK response explicitly names a different analysis (0.607619ms)
✔ absolute monotonic deadlines recheck early wakeups and do not accumulate work delay (1.908736ms)
✔ FAST drains all real Omega batches with synthetic retries, never qualifying as LONG (1000.696868ms)
✔ duplicate delivery, including changed attempt metadata, has one effect (31.325017ms)
✔ distinct intents on the same order each create a label (5.269745ms)
✔ alternate envelope and reordered items replay the same intent (5.824434ms)
✔ a consistently renamed envelope replays the same intent without replacing its sink row (6.23936ms)
✖ absent or ambiguous identity enters HOLD without creating or binding an effect (2.709826ms)
✔ same event id with conflicting material enters HOLD without altering the label (4.466381ms)
✔ changed units under the same intent enter HOLD even with a fresh envelope (3.593472ms)
✔ both event and intent ids are scoped by source (3.390776ms)
node:internal/modules/cjs/loader:1580
  throw err;
  ^

Error: Cannot find module '<DISPOSABLE_REVIEW_ROOT>/fixtures/precommit-child.js'
    at Module._resolveFilename (node:internal/modules/cjs/loader:1576:15)
    at wrapResolveFilename (node:internal/modules/cjs/loader:1118:27)
    at defaultResolveImplForCJSLoading (node:internal/modules/cjs/loader:1142:10)
    at resolveForCJSWithHooks (node:internal/modules/cjs/loader:1169:12)
    at Module._load (node:internal/modules/cjs/loader:1343:5)
    at wrapModuleLoad (node:internal/modules/cjs/loader:261:19)
    at Module.executeUserEntryPoint [as runMain] (node:internal/modules/run_main:154:5)
    at node:internal/main/run_main_module:33:47 {
  code: 'MODULE_NOT_FOUND',
  requireStack: []
}

Node.js v24.24.0
✖ SIGKILL before COMMIT rolls back pending effect and envelope; retry creates the effect (65.353356ms)
✔ crash: SIGKILL, Omega checkpoint resume, three attempts and two effects (5025.11022ms)
✔ timeout: SIGKILL, Omega checkpoint resume, three attempts and two effects (5401.293362ms)
ℹ tests 27
ℹ suites 0
ℹ pass 25
ℹ fail 2
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 10740.374103

✖ failing tests:

test at test/retryledger.test.js:74:1
✖ absent or ambiguous identity enters HOLD without creating or binding an effect (2.709826ms)
  Error: invalid receipt
      at canonical (file://<DISPOSABLE_REVIEW_ROOT>/sink.js:14:65)
      at Object.receive (file://<DISPOSABLE_REVIEW_ROOT>/sink.js:38:24)
      at file://<DISPOSABLE_REVIEW_ROOT>/test/retryledger.test.js:25:51
      at Array.map (<anonymous>)
      at scenario (file://<DISPOSABLE_REVIEW_ROOT>/test/retryledger.test.js:25:37)
      at async TestContext.<anonymous> (file://<DISPOSABLE_REVIEW_ROOT>/test/retryledger.test.js:79:16)
      at async Test.run (node:internal/test_runner/test:1439:7)
      at async Test.processPendingSubtests (node:internal/test_runner/test:1004:7)

test at test/retryledger.test.js:111:1
✖ SIGKILL before COMMIT rolls back pending effect and envelope; retry creates the effect (65.353356ms)
  AssertionError [ERR_ASSERTION]: Expected values to be strictly deep-equal:
  + actual - expected
  
    {
  +   code: 1,
  +   signal: null
  -   code: null,
  -   signal: 'SIGKILL'
    }
  
      at file://<DISPOSABLE_REVIEW_ROOT>/test/retryledger.test.js:122:26
      at process.processTicksAndRejections (node:internal/process/task_queues:104:5)
      at async TestContext.<anonymous> (file://<DISPOSABLE_REVIEW_ROOT>/test/retryledger.test.js:119:3)
      at async Test.run (node:internal/test_runner/test:1439:7)
      at async Test.processPendingSubtests (node:internal/test_runner/test:1004:7) {
    generatedMessage: true,
    code: 'ERR_ASSERTION',
    actual: { code: 1, signal: null },
    expected: { code: null, signal: 'SIGKILL' },
    operator: 'deepStrictEqual',
    diff: 'simple'
  }
npm notice
npm notice New major version of npm available! 11.21.3 -> 12.2.3
npm notice Changelog: https://github.com/npm/cli/releases/tag/v12.2.3
npm notice To update run: npm install -g npm@12.2.3
npm notice

```

### crash stdout/stderr

```text
npm warn Unknown env config "http-proxy". This will stop working in the next major version of npm. See `npm help npmrc` for supported config options.

> retryledger@0.1.0 demo:crash
> node demo.js

{
  "runId": "workflow_run_e859afb9-a2fc-4e6a-ab3a-6439be0f3b63",
  "checkpoint": "workflow_checkpoint_b489db75-57d0-4038-8ed6-06242e166837",
  "checkpointFileHash": "e2f8b89e8641c0d7ee904720f575e591a5363861132139a1f5e6c39efb5921a9",
  "firstPid": 30,
  "resumedPid": 42,
  "firstExecution": "workflow_run_e859afb9-a2fc-4e6a-ab3a-6439be0f3b63",
  "resumedExecution": "workflow_run_0c96d00b-2fd3-4813-b1e6-767aee635196",
  "stop": "commit-before-ack",
  "signal": "SIGKILL",
  "effectsBeforeResume": 1,
  "attempts": [
    {
      "pid": 30,
      "source": "offline",
      "eventId": "02ac2d74-12ee-4008-ba6b-48697e039d91"
    },
    {
      "pid": 42,
      "source": "offline",
      "eventId": "02ac2d74-12ee-4008-ba6b-48697e039d91"
    },
    {
      "pid": 42,
      "source": "offline",
      "eventId": "acd08109-0ed1-496d-a2c6-ccee8fc010b6"
    }
  ],
  "completedActions": [
    {
      "node": "input",
      "pid": 30,
      "executionId": "workflow_run_e859afb9-a2fc-4e6a-ab3a-6439be0f3b63"
    },
    {
      "node": "Surveyor",
      "pid": 30,
      "executionId": "workflow_run_e859afb9-a2fc-4e6a-ab3a-6439be0f3b63"
    },
    {
      "node": "Investigator",
      "pid": 30,
      "executionId": "workflow_run_e859afb9-a2fc-4e6a-ab3a-6439be0f3b63"
    },
    {
      "node": "Remediator",
      "pid": 42,
      "executionId": "workflow_run_0c96d00b-2fd3-4813-b1e6-767aee635196"
    },
    {
      "node": "Verifier",
      "pid": 42,
      "executionId": "workflow_run_0c96d00b-2fd3-4813-b1e6-767aee635196"
    },
    {
      "node": "final",
      "pid": 42,
      "executionId": "workflow_run_0c96d00b-2fd3-4813-b1e6-767aee635196"
    }
  ],
  "outcomes": {
    "labels": 2,
    "envelopes": 2
  }
}
npm notice
npm notice New major version of npm available! 11.21.3 -> 12.2.3
npm notice Changelog: https://github.com/npm/cli/releases/tag/v12.2.3
npm notice To update run: npm install -g npm@12.2.3
npm notice

```

### fast stdout/stderr

```text
npm warn Unknown env config "http-proxy". This will stop working in the next major version of npm. See `npm help npmrc` for supported config options.

> retryledger@0.1.0 long
> node long.js .retryledger-smoke --fast

{
  "runId": "4d7c3046-b295-4030-b685-1387e2a8c789",
  "mode": "FAST_NOT_QUALIFYING",
  "qualifying": false,
  "elapsedMs": 1000.885839,
  "activeMs": 659.4899929999992,
  "idleMs": 341.3958460000008,
  "finalized": 97,
  "held": 0,
  "pending": 0,
  "attempts": 109,
  "retries": 12,
  "ackLosses": 9,
  "acks": 100,
  "lastMinute": 375
}

```

### check stdout/stderr

```text
npm warn Unknown env config "http-proxy". This will stop working in the next major version of npm. See `npm help npmrc` for supported config options.

> retryledger@0.1.0 check:long
> node long-check.js .retryledger-smoke

{
  "runId": "4d7c3046-b295-4030-b685-1387e2a8c789",
  "mode": "FAST_NOT_QUALIFYING",
  "qualifying": false,
  "elapsedMs": 1000.885839,
  "activeMs": 659.4899929999992,
  "idleMs": 341.3958460000008,
  "finalized": 97,
  "held": 0,
  "pending": 0,
  "attempts": 109,
  "retries": 12,
  "ackLosses": 9,
  "acks": 100,
  "lastMinute": 375
}

```
