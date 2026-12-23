# RetryLedger

A worker records a shipping label, then dies before acknowledging the order. The queue delivers it again. **Should the worker issue another label?** No for a retry of the same intent; yes for a genuinely new intent. RetryLedger makes you check the actual effects, not just a worker’s “success” response. All orders and labels are disposable local fixtures; no carrier, payment or customer is involved.

**Status: crash recovery reproduced; the six-hour unattended test has not passed.** The public-source gate admitted revision [7dfa942a](https://github.com/wiz-abhi/NightShift/commit/7dfa942a424d2a481941bbf6defed0779ffd153d), but the [documented wall attempt](https://github.com/wiz-abhi/NightShift/blob/781965adf2851d7048d9945dc62fd93704c68753/runs/2e48c6fe-cd04-4df3-bbc7-caa3c255b5c5/INTERRUPTED.md) left its last heartbeat at **46m02s**, not six hours. It has no observed final drain or exit; the cause is unconfirmed. The separate short process-kill test passed. Neither elapsed time on a dead handle nor a fast rehearsal fills the gap. No successful automated private source repair, final submission video or organizer receipt is claimed here.

## Try the crash test first

Linux, Git, npm and Node **22.18+**. Network is needed to clone and install the locked packages; the crash test needs no model, cloud account or API key. These commands use the current public main branch; the SHA printed is the version you are testing.

```sh
git clone --branch main https://github.com/wiz-abhi/NightShift.git
cd NightShift
git rev-parse --verify HEAD
npm ci
npm run demo:crash
```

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
- **On the admitted revision**, a separate accelerated rehearsal completed in 5.622 seconds: 97 fixture effects, 109 attempts, ten investigator calls, two editor calls and one abstention. The [exact public Sonar analysis](https://sonarcloud.io/api/qualitygates/project_status?analysisId=d3c45f07-0684-47e9-96c9-839387efd018) was green for that revision. Neither the rehearsal nor that analysis proves uptime, later-main approval or general model accuracy. [Model limits](research/local-model-limitations.md) include a separate six-case challenger that always returned the same answer (2/6 correct).
- **Data:** 97 historical invoice-group arrivals over 375 trace minutes provide cadence, **not shipping or failure history**. Drops, retries and labels are synthetic. Daqing Chen’s [UCI Online Retail](https://doi.org/10.24432/C5BW33) data and the adapted trace are CC BY 4.0; [attribution and transformation](data/ATTRIBUTION.md). Original project software: [MIT](LICENSE).

[Operator quickstart and failure interpretation](docs/RUN-MODES.md) · [Full watch contract](TRIAGE-WATCH.md) · [Deterministic trace](LONG.md) · [Evidence register](docs/EVIDENCE_REGISTER.md) · [Contribution provenance](docs/PROVENANCE.md). Supporting Astra assistants contributed this documentation and independent verification; their work is not attributed to Tirion.
