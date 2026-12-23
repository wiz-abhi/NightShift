# RetryLedger historical trace replay

Run the existing regression and crash coverage with `npm test`. The new replay is separate from `npm run demo:crash`.

```sh
npm run long -- .retryledger-smoke --fast
npm run check:long -- .retryledger-smoke
# Schedule separately: the following requires at least 6 h 15 min plus final drain.
npm run long -- .retryledger-wall
npm run check:long -- .retryledger-wall
```

The run directory must not exist; nothing is overwritten or silently resumed. `--fast` uses 2 ms per trace minute and always reports `FAST_NOT_QUALIFYING`, even if all checks succeed. LONG uses one monotonic origin and 60,000 ms per trace minute, with absolute release deadlines. Late work releases as soon as the prior batch drains; it does not shift later deadlines. The runner sleeps between releases, processes one batch at a time, and waits for the minute-375 batch to drain before stopping. `activeMs` is time from release to drain summed across batches; `idleMs` is the rest of the measured run (including bookkeeping). `at` is an actual UTC observation; `elapsedMs` is the scheduling and duration clock.

The [attributed UCI trace](../../data/ATTRIBUTION.md) supplies the arrival offsets and line counts, not delivery history. The 97 local ordinals become synthetic order, intent, and envelope IDs. Line count is encoded as synthetic receipt units. Every tenth ordinal drops its first ACK **after** the SQLite effect, records a synthetic attempt stop, and delivers the same envelope once more. Every fifteenth ordinal not already in that group delivers an acknowledged envelope a second time. All other orders get one attempt. Each affected ordinal gets at most two total attempts. These conditions do not send signals or model transport timing in LONG; the short regression cases separately exercise real SIGKILL and a real timer-based stop.

Each release runs four deterministic Omega tool roles: Surveyor derives candidates; Investigator applies the injection policy; Remediator delivers; Verifier reads committed effects through a separate SQLite connection. No model calls, remote tools, or automatic Omega tracing are configured. No operator decision is required. Artifacts:

- `manifest.json` and `inputs/`: byte-for-byte snapshots of the trace and relevant source, plus SHA-256 hashes and the run policy. Snapshots are created exclusively and read-only; the runner also checks for source drift before recording a drained run. Hashes are reproducibility evidence, not signed attestation or a hash of installed dependencies.
- `events.jsonl`: timestamped and synced role outputs, Omega step/checkpoint data, releases, candidates, attempts, retries, ACKs, stops, effect results, and outcomes. The final stop records completion only after the entire schedule and drain.
- `business.db`: authoritative SQLite effect ledger. The separate read-only checker derives expected material from the trace, validates event order/timing and retry evidence, and reopens SQLite to reconcile labels, envelopes, and holds. Missing stop, missing effects or inconsistent evidence are failures; a partial record is not a pass.

LONG persists role work and checkpoints as evidence; it does not restart an interrupted six-hour schedule or replay an existing output directory. Actual checkpoint recovery remains covered by the short crash/timeout cases. A live wall-clock run has not been performed here. Live Tirion remediation and the actual Sonar gate are deferred to their owning lanes.
