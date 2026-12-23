# NIGHT watch: deterministic trace + local Omega triage

The deterministic NIGHT trace still runs all 97 synthetic receipts in 82 cohorts in its four Omega tool roles when admitted. Its independent verifier reads committed effects; the sink closes before the final read-only check. The watch adds separate read-only Omega source-gate, receipt-inspection and advisory work, not a repair or a new trace authority. GPT-6.2 Sol medium in Tirion authored software here; it is not the local model. Neither the failed prior official nested repair nor the subsequent rejecting preflight is retried. This runner does not invoke Tirion, evaluate a private patch, merge, push, or publish.

## Operator commands

Run on Linux with Node ≥22.18, Git, and the locked dependencies installed in a trusted checkout. Use a canonical **absolute** new run directory outside the checkout, with an existing canonical parent. Run and check with the same checkout; local modes require `HEAD` at the exact full 40-character Git commit in the config, with the checked-in watch, qualifier/checker, gate adapter, native triage, corpus, lockfile, and trace source files byte-identical to their Git blobs. Commit/integration and dependency installation are operator preparation, not runner behavior.

```sh
# Offline and nonqualifying. No local model, credential, or network use.
node triage-watch.mjs /absolute/runs/night-offline
node triage-watch-check.mjs /absolute/runs/night-offline

# Real local pilot on a tracked snapshot. No public query by default; never qualifies as wall time.
node triage-watch.mjs /absolute/runs/night-pilot --fast-local /absolute/local/sidecar.json
node triage-watch-check.mjs /absolute/runs/night-pilot
# Optional real public query inside a FAST pilot's Omega workflow (use a new run dir):
node triage-watch.mjs /absolute/runs/night-pilot-gate --fast-local /absolute/local/sidecar.json --source-gate

# Real wall watch: requires public exact-SHA green BEFORE the 6 h 15 min schedule.
node triage-watch.mjs /absolute/runs/night-wall --wall-local /absolute/local/sidecar.json
node triage-watch-check.mjs /absolute/runs/night-wall
# Independent later query of the same pinned SHA, including on an entrance hold:
node triage-watch-check.mjs /absolute/runs/night-wall --source-gate
```

Keep the approved CPU sidecar and parent in the same supervised foreground session and network namespace throughout a local run. The operator boots the sidecar independently before running the watch. The watch never starts, downloads, restarts, probes by inference, or repoints a provider. Use the approved llama-server binary and pinned GGUF, with this **exact** argument order (paths are canonical, outside this checkout); the server must have loaded/mapped the model and be listening before the parent starts:

```sh
/absolute/local/llama-server --offline -m /absolute/local/model.gguf --alias retryledger-qwen --host 127.0.0.1 --port 18092 --threads 3 --threads-batch 3 --ctx-size 2048 --parallel 1 --n-predict 8
```

Use the specific operator-approved official **CPU-only** binary and the pinned public weights; this is not evidence of GPU capability. Keep `sidecar.json` outside the repo. Use exactly these keys, replacing the placeholders with the operator-approved values and real integer PID. `sha` is the immutable expected public `main` revision for a wall run, or the immutable local snapshot for a pilot. No credentials or prompts belong in this file:

```json
{
  "sha": "full-lowercase-commit-sha",
  "pid": 12345,
  "binary": "/absolute/local/llama-server",
  "binarySha256": "approved-lowercase-binary-sha256",
  "model": "/absolute/local/model.gguf"
}
```

The fixed native endpoint is `http://127.0.0.1:18092/v1` and model identity is `Qwen2.5-0.5B-Instruct-Q4_K_M@74a4da8c9fdbcd15bd1f6d01d621410d31c6fc00986f5eb687824e7b93d7a9db`. The operator must allow same-user read access to the relevant Linux `/proc` process metadata. The parent checks PID/start ticks and binds `/proc/PID/exe` to the canonical executable whose bytes match the approved hash **before** reading that PID's exact argv. It checks owned loopback-only listener and the pinned mapped model, retaining neither argv nor process environment. Sidecar user+system CPU ticks and parent CPU microseconds are cumulative, not per-token attribution. A missing, unreadable, misconfigured or replaced provider gets no substitute or retry. An unverified sidecar blocks wall admission; FAST can still test the deterministic trace. If using `NODE_USE_ENV_PROXY=1` for public Sonar, include `127.0.0.1` in `NO_PROXY` and in `no_proxy` if set. The watch does not change proxy settings or allow local inference without the loopback exclusion when Node's environment proxy is enabled. These checks and hashes are consistency/provenance evidence in a trusted operator session, not an attestation against a privileged host. They do not attest to installed dependency bytes or detect every change reverted between snapshots.

## What the artifacts prove

The preregistered ordinals/minutes are `1@0, 10@43, 11@66, 15@75, 25@123, 36@181, 56@241, 75@305, 85@366, 97@375`. After the independent stage verifier and batch drain, the parent reads the synced issued candidate and ordered `effect-result`, `attempt-stop`, `ack`, and `outcome` records. It passes the actual observation and absolute trace directory to `triage/investigate.mjs`. That module sends only condensed nonidentifying facts to the fixed local model, then checks an independent read-only SQLite witness. No raw prompt, raw free-text output, private auth, or host tool is retained. Ordinal 10 really has a synthetic missing first ACK; ordinals 15 and 75 have acknowledged duplicates. These are trace-induced deliveries, not claims about real historical delivery or actual business customers.

For wall admission, one native Omega tool step calls the public, unauthenticated exact-SHA adapter for `wiz-abhi_NightShift/main`. Only a successful Omega execution with an exact bound `OK` for a named analysis admits LONG. Red (`ERROR`), unknown, unavailable or unbound results hold; the pin preserves the source verdict, workflow ID if created, analysis ID if known and UTC even on HOLD. A green source gate does not evaluate the private candidate. `--fast-local` records `NOT_REQUESTED` unless `--source-gate` is explicit; a non-green optional result does not prevent a FAST test. A later independent query is reported separately and cannot retroactively admit a run.

Only samples **10 and 97** are eligible for `handover/review.mjs`, and only after a validated native first-role receipt. Local modes use the canonical module byte-identical to a regular Git blob at the pinned commit. If it is absent, untracked or unloadable, FAST records `unavailable`; WALL holds before LONG. Offline does not load it. The editor gets the unchanged receipt and its observation ID. Its bounded receipt retains binding, IDs, decision, guard code, call count and latency (including abstentions); no raw provider data or caption is persisted. This human-facing second role is **advisory only**, subject to rejection, with no write, action, or promotion authority. The cooperative target is two distinct, verified one-call receipts; at most ten first-role requests and two second-role requests are eligible. An abstention with a valid one-call receipt can evidence actual work, not agreement or authorization.

Paths inside the absolute run directory:

- `watch.json`: mode, Git SHA (local modes), source-gate receipt and entrance disposition, provider/model identity, PIDs, SHA-256 of the config/model/binary and pinned runtime inputs including the corpus. The config and model files themselves are not copied. An entrance hold leaves this file only: no watch journal or trace is started.
- `triage.jsonl`: separately synced ordered start, heartbeat, attempt-start and attempt-end records, two advisory slots in local modes, and final close proof. Each sampled observation records its synthetic receipt and supporting evidence. Schema 3 uses a fixed `workRef: "trace"` rather than an absolute host path. Historic schema-2 native attempts use their original absolute `workDir`. Each actual call stores the native result (`rawModelLabel`, action, reason, diagnostic, workflow ID, calls and latency); skipped slots carry a null result, not a fake answer. An interrupted or incomplete journal does not qualify.
- `trace/`: canonical `manifest.json`, `inputs/`, `events.jsonl`, and `business.db`; final hashes bind the drained trace to the watch. For a closed schema-3 run, a complete unchanged copy can be rechecked at a different canonical path using the pinned source. Historical schema-2 native attempts still require their original path; do not rewrite them. The checker writes nothing; redirect its JSON output to a new report outside the run directory if a report file is wanted.

The checker reconstructs the ten inputs from the separately verified trace, checks attempt order and timing, native result schema, workflow IDs and independent witness diagnostics. For wall runs the drain must occur within two minutes of the scheduled release, start within five seconds of drain, and the first attempt must fit within 35 seconds (the native workflow enforces its own 25-second ceiling and one request). Each selected advisory has its own 35-second evidence limit, still before the next release or trace close. Heartbeats are 30 seconds apart under normal operation; gaps over 90 seconds, wall-vs-monotonic divergence over five seconds, or missing hourly observations invalidate continuous wall-clock evidence. Final work is checked at minute 375 and the preceding sample at minute 366; no conversion of FAST time constitutes wall proof.

Read the report fields independently:

- `traceClockComplete`: the real wall clock and liveness completed, with a verified deterministic trace. It is false for both FAST modes. The trace's `held`/effect counts come from the independent deterministic checker, not model decisions.
- `sampledModelWorkEvidenced`: all ten slots have native responded-work evidence and CPU/process continuity. `MODEL_HOLD` (wrong recognized proposal or invalid output) is still real model work but no authorization. `PROVIDER_ABSENT`, `PROVIDER_UNVERIFIED`, and `INFERENCE_UNAVAILABLE_OR_UNVERIFIED` do not evidence a model response. The module cannot distinguish every transport error from a workflow/evidence error. Compare `proposal`/`guard`, `rawModelLabel`, and reasons across the ten held-out selections; do not turn agreement counts into a general accuracy claim. A `MODEL_AGREED` action is a witnessed observation, never a mutation.
- `cooperativeTwoRoleEvidence`: attempted, valid, actual (valid receipt with a model call and verified sidecar) and abstained counts, with separate per-slot dispositions. Reused workflow IDs are rejected. A valid abstention, an unavailable module and an invalid result are not interchangeable.
- `sourceSonarGate`: integrated Omega result for pinned public source. `sourceSonarRecheck`: optional independent later result with analysis/status comparison, not an upgrade of the original result. `privatePatch` and `privateRepairStatus` remain `NOT_ATTEMPTED`; `candidateApproval` remains `NOT_APPROVED`.
- `wallLocalQualified`: requires admitted exact green, continuous wall clock, verified sampled model work and both actual advisory receipts. The deterministic trace's own mode/qualification flag alone is not integrated qualification.

The checker rejects oversized JSON/JSONL (64 KiB for the small JSON release files, 16 MiB for journals) and malformed, contradictory or misbound evidence. A wall-local entrance hold or nonqualified wall report is printed and exits nonzero. The offline `node --test test/triage-watch.test.js` suite uses labelled validator fixtures and a deterministic offline trace; it does not provide model, advisory or Sonar integration evidence. A genuine pilot and wall watch remain operator runs.

## Operator and reviewer shortcuts
[Status](docs/OPS_STATUS.md) is a read-only liveness view, not independent qualification. [Portable closed evidence](docs/PORTABLE_EVIDENCE.md) defines 2/3 path semantics. [Schema-3 sampled-material witnesses](docs/SAMPLE-MATERIAL.md) bind accepted model proposals to expected order/intent, scoped journal evidence and canonical SQLite material; a later fresh read checks the saved accepted diagnostics. A complete legacy final oracle does not retroactively prove the schema-3 per-sample witness. [PR assessment](docs/PR_QUALITY.md) and [CI coverage](docs/CI.md) are distinct from the pinned main source gate.
