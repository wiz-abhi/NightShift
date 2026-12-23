# SQLite fault and recovery benchmark

Run from the repository root with Node.js 22.18 or later.

```sh
node benchmarks/sqlite-recovery.mjs --iterations 10 --workers 4
node --test test/reliability-sqlite.test.js
```

`--iterations` defaults to 5 and sets the number of fresh databases per scenario. `--workers` defaults to 4 and controls the number of independent processes in the concurrent delivery scenario. The benchmark writes a JSON report to stdout, exits nonzero on any failed check, and removes its temporary files.

| Scenario | Verified outcome |
| --- | --- |
| Concurrent duplicates | Workers open independent connections and wait for a common release. One creates the intent's label and every other worker reports a replay. The two envelope IDs both bind to the same label. |
| Crash before commit | The existing fault fixture terminates the process with both writes pending. The reopened database has zero labels and envelopes. A fresh process retries the first intent and delivers a second intent on the same order, creating two labels. |
| Crash after commit, before acknowledgment | The parent receives an instrumentation marker and terminates the worker before it can acknowledge the receipt. The reopened database has one label and envelope. A fresh process replays that receipt and creates a label for the second intent. |

Every sample checks actual sink dispositions and verifies durable label and envelope identities and material through a separate SQLite connection. On Windows, Node records the pre-commit fixture's self-kill as exit code 1. The report records the observed exit code and signal.

The report includes raw durations and nearest-rank p50 and p95. Concurrent timing runs from dispatch with all workers ready through worker exit. Recovery timing runs from reopening the database through retry and durable verification, including startup of the fresh worker. Fault timing includes initial worker startup and runs through the worker's exit. These are local storage and process-recovery measurements. They exclude Omega workflow resume and any external fulfillment system.

One run with Node 22.22.2 and SQLite 3.51.2 on Windows x64 passed all 30 scenario samples with four workers per concurrent sample. Timings include host scheduling and filesystem latency.

| Measurement | p50 | p95 |
| --- | ---: | ---: |
| Concurrent duplicate delivery | 62.3 ms | 77.1 ms |
| Recovery after pre-commit crash | 136.3 ms | 146.1 ms |
| Recovery after post-commit crash | 125.0 ms | 132.8 ms |
