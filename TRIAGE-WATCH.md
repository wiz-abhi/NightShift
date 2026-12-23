# NIGHT watch: deterministic trace + local Omega triage

The deterministic NIGHT trace still runs all 97 synthetic receipts in 82 cohorts in its four Omega tool roles. Its independent verifier reads committed effects; the sink closes before the final read-only check. The watch adds a **separate** read-only observation role, not a repair or a fifth trace authority. GPT-6.2 Sol medium in Tirion authored software here; it is not the local model. Neither the failed prior official nested repair nor the subsequent rejecting preflight is retried. This runner does not invoke Tirion, evaluate a private patch, merge, push, or publish.

## Operator commands

Run on Linux with Node ≥22.18, Git, and the locked dependencies installed in a trusted checkout. Use a canonical **absolute** new run directory outside the checkout, with an existing canonical parent. Run and check with the same checkout; local modes require `HEAD` at the exact full 40-character Git commit in the config, with the checked-in watch, qualifier/checker, gate adapter, native triage, corpus, lockfile, and trace source files byte-identical to their Git blobs. Commit/integration and dependency installation are operator preparation, not runner behavior.

```sh
# Offline and nonqualifying. No local model, credential, or network use.
node triage-watch.mjs /absolute/runs/night-offline
node triage-watch-check.mjs /absolute/runs/night-offline

# Optional real pilot. At most ten real local requests; never qualifies as wall time.
node triage-watch.mjs /absolute/runs/night-pilot --fast-local /absolute/local/sidecar.json
node triage-watch-check.mjs /absolute/runs/night-pilot

# Real wall watch: at least 6 h 15 min, plus final drain and checking.
node triage-watch.mjs /absolute/runs/night-wall --wall-local /absolute/local/sidecar.json
node triage-watch-check.mjs /absolute/runs/night-wall
# Separately opt in to the unauthenticated public exact-SHA/main source gate:
node triage-watch-check.mjs /absolute/runs/night-wall --source-gate
```

Keep the approved CPU sidecar and parent in the same supervised foreground session and network namespace throughout a local run. The operator boots the sidecar independently before running the watch. The watch never starts, downloads, restarts, probes by inference, or repoints a provider. Use the approved llama-server binary and pinned GGUF, with this **exact** argument order (paths are canonical, outside this checkout); the server must have loaded/mapped the model and be listening before the parent starts:

```sh
/absolute/local/llama-server --model /absolute/local/model.gguf --host 127.0.0.1 --port 18092 --alias retryledger-qwen --n-gpu-layers 0
```

Keep `sidecar.json` outside the repo. Use exactly these keys, replacing the placeholders with the operator-approved values and real integer PID. No credentials or prompts belong in this file:

```json
{
  "sha": "full-lowercase-commit-sha",
  "pid": 12345,
  "binary": "/absolute/local/llama-server",
  "binarySha256": "approved-lowercase-binary-sha256",
  "model": "/absolute/local/model.gguf"
}
```

The fixed native endpoint is `http://127.0.0.1:18092/v1` and model identity is `Qwen2.5-0.5B-Instruct-Q4_K_M@74a4da8c9fdbcd15bd1f6d01d621410d31c6fc00986f5eb687824e7b93d7a9db`. The operator must allow same-user read access to the relevant Linux `/proc` process metadata. The parent checks listener ownership, loopback-only binding, PID/start ticks, executable, CPU launch settings and mapped model; it records sidecar user+system CPU ticks and parent CPU microseconds. CPU counters are cumulative process measurements, not per-token attribution. A missing/unverified/replaced provider gets no retry or substitute; the deterministic trace can still finish. These checks and hashes are consistency/provenance evidence in a trusted operator session, not an attestation against a privileged host. They do not attest to installed dependency bytes or detect every change reverted between snapshots.

## What the artifacts prove

The preregistered ordinals/minutes are `1@0, 10@43, 11@66, 15@75, 25@123, 36@181, 56@241, 75@305, 85@366, 97@375`. After the independent stage verifier and batch drain, the parent reads the synced issued candidate and ordered `effect-result`, `attempt-stop`, `ack`, and `outcome` records. It passes the actual observation and absolute trace directory to `triage/investigate.mjs`. That module sends only condensed nonidentifying facts to the fixed local model, then checks an independent read-only SQLite witness. No raw prompt, raw free-text output, private auth, or host tool is retained. Ordinal 10 really has a synthetic missing first ACK; ordinals 15 and 75 have acknowledged duplicates. These are trace-induced deliveries, not claims about real historical delivery or actual business customers.

Paths inside the absolute run directory:

- `watch.json`: mode, Git SHA (local modes), provider/model identity, PIDs, SHA-256 of the config/model/binary and runtime inputs including the corpus. The config and model files themselves are not copied.
- `triage.jsonl`: separately synced ordered start, heartbeat, attempt-start and attempt-end records, and final close proof. Each attempted observation stores the four-field synthetic receipt, copied evidence, and absolute verified `trace` path. Each actual call stores the native result (`rawModelLabel`, action, reason, diagnostic, workflow ID, calls and latency); skipped slots carry a null result, not a fake answer. An interrupted or incomplete journal does not qualify.
- `trace/`: canonical `manifest.json`, `inputs/`, `events.jsonl`, and `business.db`; final hashes bind the drained trace to the watch. Leave the directory at its recorded absolute path for recheck. The checker writes nothing; redirect its JSON output to a new report outside the run directory if a report file is wanted.

The checker reconstructs the ten inputs from the separately verified trace, checks attempt order and timing, native result schema, workflow IDs and independent witness diagnostics. For wall runs the drain must occur within two minutes of the scheduled release, start within five seconds of drain, and the attempt must fit within 35 seconds (the native workflow enforces its own 25-second ceiling and one request). Heartbeats are 30 seconds apart under normal operation; gaps over 90 seconds, wall-vs-monotonic divergence over five seconds, or missing hourly observations invalidate continuous wall-clock evidence. Final work is checked at minute 375 and the preceding sample at minute 366; no conversion of FAST time constitutes wall proof.

Read the report fields independently:

- `traceClockComplete`: the real wall clock and liveness completed, with a verified deterministic trace. It is false for both FAST modes. The trace's `held`/effect counts come from the independent deterministic checker, not model decisions.
- `sampledModelWorkEvidenced`: all ten slots have native responded-work evidence and CPU/process continuity. `MODEL_HOLD` (wrong recognized proposal or invalid output) is still real model work but no authorization. `PROVIDER_ABSENT`, `PROVIDER_UNVERIFIED`, and `INFERENCE_UNAVAILABLE_OR_UNVERIFIED` do not evidence a model response. The module cannot distinguish every transport error from a workflow/evidence error. Compare `proposal`/`guard`, `rawModelLabel`, and reasons across the ten held-out selections; do not turn agreement counts into a general accuracy claim. A `MODEL_AGREED` action is a witnessed observation, never a mutation.
- `privateRepairStatus`: `NOT_ATTEMPTED`. `sourceSonarGate`: `NOT_CHECKED` unless the morning checker explicitly queries the trusted adapter for the same immutable SHA on public `wiz-abhi_NightShift/main`. Its decision belongs to the pinned source, not a private candidate or model proposal. `candidateApproval`: always `NOT_APPROVED` here.

Malformed, contradictory, or misbound artifacts cause the checker to exit nonzero rather than manufacture evidence. A valid report with missing provider evidence or a gate HOLD is not a passing model/gate result. The fixture-based checks in `test/triage-watch.test.js` test evidence validation and offline trace behavior only. Run `node --test test/triage-watch.test.js` offline; before release, separately perform the optional real FAST-LOCAL pilot and inspect its outcomes. Neither that pilot nor the wall watch was run in this coding session.
