# Six-reviewer pre-restart code audit

**Reviewed baseline:** `7dfa942a424d2a481941bbf6defed0779ffd153d`. Six independent perspectives reviewed the public release. This is an engineering scorecard, not the organizer's grading rubric. The clean baseline had 110 passing tests and zero skips; no line/branch coverage percentage is asserted. Ordinary command tests, independent physical crash tests and a synthetic controlled workload do not establish six uninterrupted hours. A failed historical WALL attempt is never combined with a replacement.

| Perspective | Correctness | Resilience | Security & privacy | Sponsor integration | Tests | Architecture | Usability & docs | Evidence integrity | Operations |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Independent integration lead | 8 | 5 | 8 | 7 | 8 | 7 | 4 | 7 | 4 |
| Runtime | 8 | 5 | 8 | 8 | 8 | 7 | 7 | 8 | 4 |
| Rules and forensics | 8 | 5 | 8 | 7 | 7 | 7 | 5 | 7 | 4 |
| Independent release testing | 8 | 6 | 8 | 7 | 8 | 7 | 5 | 8 | 5 |
| Product and effect oracle | 8 | 7 | 8 | 7 | 8 | 7 | 5 | 8 | 5 |
| First-time operator | 8 | 7 | 7 | 6 | 8 | 7 | 4 | 8 | 6 |
| **Mean** | **8.0** | **5.8** | **7.8** | **7.0** | **7.8** | **7.0** | **5.0** | **7.7** | **4.7** |

Mean across all rubric cells: **6.76/10**. Underlying core: independent SQLite sink and a scoped event/intent contract; frozen known-case plus durable external effect checks are stronger evidence than a model answer. Native Omega and local model roles exist; autonomous Tirion patch production and promotion were not demonstrated. The product does not provide production delivery guarantees. Site registration, unlisted video and completed WALL cannot be inferred from source or a source-quality gate.

| Priority | Evidence at baseline | Disposition |
|---|---|---|
| P1: stopped heartbeat can remain silent for hours | `triage-watch.mjs` stored a heartbeat I/O exception and disabled its interval, but surfaced it only after `runLong` had returned. | Timebox a fail-fast cancellation, independent stderr code, and controlled write-failure test. Not established as cause of the interrupted run. |
| P1: incomplete per-cohort time validation | Ten sampled native role observations checked tighter deadlines; `long-check.js` required no early releases but did not bound every UTC/monotonic delta and late drain across all 82 cohorts. | Apply existing clock and lateness tolerances without introducing simulated elapsed time; test ordinary drift and late unsampled batches. |
| P1: verifier trusted the supplied binary pin | Official launch wrapper hard-coded the approved binary digest; `triage-watch-check.mjs` accepted a well-formed caller-supplied digest in some paths. | Enforce same pinned digest in native verifier; test against mismatch. |
| P1: stale README steered users to a deterministic mode | Root README referred to first pilot and zero tests and implied next-step repair; `npm run long` is not the model-backed qualifying entrypoint. | Replace with correct commands, actual capabilities/status, evidence links and failure instructions. |
| P2: sample role's independent witness has narrower scope than end-of-run oracle | Native sample checks row identity/cardinality; the final independent effect oracle checks full material (including SKU and units). | Do not infer sample-level material validation. Preserve source/intent/envelope permutations as permanent tests. |
| P2: independent recheck is filesystem-location-bound | `triage-watch-check.mjs` compares recorded absolute source workDir to the directory being read. | Document why a normal relocated raw download is not an identical native recheck; do not weaken provenance or publicly release raw absolute host paths. Use native original-host check + reviewed projections/receipts. |
| P1: outside-job observability | The previous foreground session yielded no exit reason; passing two-minute host tests did not guarantee 375 minutes. | Use authorized native private saved-batch job with separate admission/termination log, full fresh doctor, no stretching or splicing clocks. No six-hour or availability claim before evidence. |
