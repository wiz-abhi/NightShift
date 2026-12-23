# RetryLedger

A worker records a shipping label, then dies before acknowledging the order. The queue delivers it again. **Should the worker issue another label?** No for a retry of the same intent; yes for a genuinely new intent. RetryLedger makes you check the actual effects, not just a worker’s “success” response. All orders and labels are disposable local fixtures; no carrier, payment or customer is involved.

**Status: 6h 15m unattended `WALL_LOCAL` run PASSED (`exit=0`) · [Watch demo video (2m 50s)](https://youtu.be/HiDSv4dwsAI).** Executed on revision `9cf8b2c` ([CI](https://github.com/wiz-abhi/NightShift/actions/runs/51310339274/job/158507571630) · [SonarCloud](https://github.com/wiz-abhi/NightShift/runs/158507893613), `analysisId`: `781dd408-2fd0-4645-a14a-3caa3303c4ea`, gate `OK`); evidence and docs were merged afterward on `deda08b` with no runtime changes. Run [`dac85a18-0021-470a-8a94-4e61b8451920`](runs/dac85a18-0021-470a-8a94-4e61b8451920/events.jsonl) completed **6h 15m 00s** (`9.95s` active; `6h 14m 50s` idle), **97 finalized, 0 held, 0 pending, 109 attempts, 12 retries, 9 ackLosses, 100 acks**, **6/6 hourly heartbeats verified**, `wallLocalQualified: true`, **Groq 10/10 validator-accepted**, **Gemini 2/2 validator-accepted** ([morning report](runs/dac85a18-0021-470a-8a94-4e61b8451920/morning.md) · [verifier output](runs/dac85a18-0021-470a-8a94-4e61b8451920/verified.json)). The separate process-kill crash test is kept strictly separate from shift time. Earlier, the [historical pilot on `7dfa942a`](https://github.com/wiz-abhi/NightShift/blob/781965adf2851d7048d9945dc62fd93704c68753/runs/2e48c6fe-cd04-4df3-bbc7-caa3c255b5c5/INTERRUPTED.md) stopped heartbeats at **46m02s** and is preserved transparently as non-qualifying. No autonomous runtime private source repair is claimed here.

```mermaid
flowchart LR
  T["Tirion (PR #1, #7)\nhuman-initiated fixes"] --> S["SonarQube Cloud\nexact-SHA gate"]
  S --> O["Omega workflow\nadmission + checkpoints"]
  O --> Q["Local Qwen2.5-0.5B\nauthoritative baseline"]
  O -. "advisory fixed enum" .-> G["Groq gpt-oss-20b\nReceipt Inspector"]
  O -. "advisory fixed enum" .-> M["Gemini 2.5 Flash Lite\nHandover Editor"]
  Q --> D["Read-only SQLite\nmaterial verifier"]
  G -. "checked against" .-> D
  M -. "checked against" .-> D
  D --> R["Morning handover\ndecision first"]
```

## What a reviewer can verify

| Question | Evidence | Limit |
|---|---|---|
| Did a failed check change the code? | [Initial red check](https://github.com/wiz-abhi/NightShift/runs/158413009301) → [Tirion PR #1 sorting fix (`bc95d1f`)](https://github.com/wiz-abhi/NightShift/commit/bc95d1f) → [passing PR check](https://github.com/wiz-abhi/NightShift/runs/158416429781) (plus [PR #7 ops-status fix (`80da59f`)](https://github.com/wiz-abhi/NightShift/commit/80da59f)) | The Omega review blocked its own approval. A human initiated both repairs. |
| Did the current candidate pass? | [Main CI](https://github.com/wiz-abhi/NightShift/actions/runs/51310339274/job/158507571630) and [SonarQube analysis](https://sonarcloud.io/api/qualitygates/project_status?analysisId=781dd408-2fd0-4645-a14a-3caa3303c4ea) for `9cf8b2c` (prior merge: `be7b0a9` / [CI](https://github.com/wiz-abhi/NightShift/actions/runs/51283801713)) | Later edits require fresh checks. |
| Did both model roles run? | [Recorded FAST results](https://github.com/wiz-abhi/NightShift/blob/e7dced9d9b27904ea45f888306a541e7770d3bfc/PLAN.md) for that merge include 10 inspector calls and 2 editor calls across 97 orders. | Accelerated rehearsal only. |

## Try the crash test first

Linux, Git, npm and Node **22.18+**. Network is needed to clone and install the locked packages; the crash test needs no model, cloud account or API key. These commands use the current public main branch; the SHA printed is the version you are testing.

```sh
git clone --branch main https://github.com/wiz-abhi/NightShift.git
cd NightShift
git rev-parse --verify HEAD
npm ci
npm run demo:crash
```

For a live walkthrough, run `node demo.js --live > crash.json` in a disposable checkout with an unused output name. The terminal shows the killed worker, the durable label count **before** restart, the checkpoint and the replacement worker. The JSON retains the full receipt. Compare the first two attempt IDs with the third. A system that simply rejects every repeated order would lose the second legitimate label.

No environment file is needed here. [.env.example](.env.example) documents the optional public revision setting for the local model quickstart.

To reproduce **the historical interrupted attempt’s source** rather than work from current main, use a separate checkout of [its immutable commit](https://github.com/wiz-abhi/NightShift/tree/7dfa942a424d2a481941bbf6defed0779ffd153d). Historical results belong to that commit, never automatically to current main.

Look for `signal: SIGKILL`, two different worker PIDs, `effectsBeforeResume: 1`, three delivery attempts, and two final envelopes and labels. The retransmission did not duplicate the first intent; the genuine second intent was not dropped. `npm test` runs regression tests. [Independent acceptance controls](tools/qa/README.md) show why simply dropping duplicates by order number is insufficient.

|What you want|Choose|What it proves|
|---|---|---|
|Reproduce a real worker death|**CRASH**, command above|Stops after the effect and before its ACK; starts a fresh process from its checkpoint.|
|Replay all 97 local orders quickly, no model|**FAST offline**, two commands below|Verifies the deterministic trace against SQLite; no model or wall time.|
|See two real local model roles|**FAST local**, [operator quickstart](docs/RUN-MODES.md)|Ten sampled inspector slots; two advisory editor slots; real calls count only when evidenced.|
|Attempt the six-hour test|**Integrated WALL local**, [operator quickstart](docs/RUN-MODES.md)|Requires exact public source gate, stable local model and at least 375 real minutes plus drain. **Do not use plain `npm run long` for this goal:** it runs the deterministic trace without the model watch.|

From the checkout root, choose a fresh unused direct-child name each time:

```sh
npm run long -- replay-fast --fast
npm run check:long -- replay-fast
```

## Who decides what

- **Omega** runs four deterministic trace roles. They are not four model calls. On selected observations, its local **Receipt Inspector** proposes a disposition; a separate read-only SQLite check binds it to actual stored effects. The **Handover Editor** can cross-check or abstain. Its advice cannot create labels, change code or approve releases.
- **Tirion** was the primary coding tool for the runtime. **SonarQube Cloud** checked public code changes. The integrated watcher checks a specific public Git SHA through an Omega tool. A public source PASS does **not** approve a new private patch. The watcher does not run a runtime Tirion code repair, merge or deploy.
- **On the historical admitted revision**, a separate accelerated rehearsal completed in 5.622 seconds: 97 fixture effects, 109 attempts, ten investigator calls, two editor calls and one abstention. The [exact public Sonar analysis](https://sonarcloud.io/api/qualitygates/project_status?analysisId=d3c45f07-0684-47e9-96c9-839387efd018) was green for that revision. Neither the rehearsal nor that analysis proves uptime, later-main approval or general model accuracy. [Model limits](research/local-model-limitations.md) include a separate six-case challenger that always returned the same answer (2/6 correct).
- **Data:** 97 historical invoice-group arrivals over 375 trace minutes provide cadence, **not shipping or failure history**. Drops, retries and labels are synthetic. Daqing Chen’s [UCI Online Retail](https://doi.org/10.24432/C5BW33) data and the adapted trace are CC BY 4.0; [attribution and transformation](data/ATTRIBUTION.md). Original project software: [MIT](LICENSE).

[Operator quickstart and failure interpretation](docs/RUN-MODES.md) · [Full watch contract](TRIAGE-WATCH.md) · [Deterministic trace](LONG.md) · [Evidence register](docs/EVIDENCE_REGISTER.md) · [Contribution provenance](docs/PROVENANCE.md). Supporting Astra assistants contributed this documentation and independent verification; their work is not attributed to Tirion.

### Review a new run without confusing it with the historical pilot

- [Read-only operator status](docs/OPS_STATUS.md) reads a small fixed set of local files. ACTIVE means recently recorded heartbeats, not qualification or evidence that the OS process is alive now.
- [Closed-run portability](docs/PORTABLE_EVIDENCE.md): schema 3 can be checked from an unchanged complete copy and a checkout of the exact pinned source. Legacy schema-2 native logs keep their original absolute-path bindings. Never edit old receipts to make them portable.
- [V3 sample evidence](docs/SAMPLE-MATERIAL.md): the inspector's proposal is checked against independently reconstructed order/intent/items and committed local SQLite material. Historic schema-2 sample counts are not proof of that newer check.
- [Public PR quality review](docs/PR_QUALITY.md) checks a particular open pull request and exact head; it cannot merge or approve a private repair. [CI](docs/CI.md) runs fast tests on the identified head. Neither a PR result nor CI supplies a current main gate or six-hour history.
