# Build provenance
This log distinguishes implementation from testing. RetryLedger is a new, local-only sample; no live commerce data or actions. Tool operators are not claimed as additional human entrants.

| Scope | Builder and method | Evidence and boundaries |
|---|---|---|
| Core pilot, SQLite consumer, external effect reader, Omega workflow | Official Tirion v0.6.0.998 with GPT-6.2 Astra high, then subsequent builds with GPT-6.2 Sol medium | [First public source](https://github.com/wiz-abhi/NightShift/commit/0ad22e4b3e24ea4403fce5abda9b4dd3e02fdd57), [independently reproduced crash](../../research/round1/r1-independent-review.md). The first pilot was not built with Sol; new lanes were. |
| Cadence/checkpoint runtime, revision-bound gate, and runtime repair | Three isolated official Tirion sessions using GPT-6.2 Sol medium | In progress; local unit tests for the branch gate do not certify PRs, final main or an end-to-end repair. |
| Independent black-box QA | Direct Astra High supporting code, not Tirion | [Harness and limits](https://github.com/wiz-abhi/NightShift/pull/1), [raw independent output](https://github.com/wiz-abhi/NightShift/blob/d58b3aff8394f2f9611bdcabf6a0e7b691121679/research/round2/independent-acceptance.json). |
| Offline evidence checker | Direct Astra High supporting code, not Tirion | Two files under tools/evidence; [32 synthetic validator tests](https://github.com/wiz-abhi/NightShift/blob/d58b3aff8394f2f9611bdcabf6a0e7b691121679/research/round2/evidence-validator-tests.txt), not 32 production or qualifying run tests. |
| Research, plan, review, filming and packaging | Lina, a coordinating Astra assistant, and specialist Astra assistants | [Living log](../history/PLAN.md), [mock judging](../history/JUDGING_ROUNDS.md), [original data and changes](../../research/corpus/ATTRIBUTION.md). No scores are organizer awards. |

The independent programs do not generate the sponsor runtime, draft its repairs or override its quality gate. Evidence about a specific revision, feature or test must not be generalized to the whole product. Public evidence links will be added as the corresponding work actually completes.

The independent QA harness was initially direct Astra, then a real Sonar ordering warning on PR 1 was corrected through official Tirion Sol medium. The optional offline morning report renderer is a separate direct Astra contribution; its 22 synthetic CLI tests are not six-hour evidence.

The first two reviewed PRs passed exact revision Sonar checks only after genuine issues were fixed through Tirion. [PR2 fixed seven initial issues](../../research/round2/pr2-81726d6-reanalysis.json). This supports the source-quality claim; it does not establish an autonomous runtime repair approval.

## Pre-restart audit follow-up (baseline 7dfa942a)
- **Tirion Sol medium (official CLI, verified privacy opt-outs):** heartbeat-error propagation/cancellation and scoped regression; per-event UTC/monotonic consistency and all-cohort deadline checks with boundary tests; native executable digest enforcement and four tests. Changes were reviewed in three disjoint worktrees.
- **Direct Astra supporting work:** an independent, read-only-scored business QA suite for six input permutations, malformed inputs and wrong-material negatives; audit writing and operator documentation. The attempted Tirion test-only lane reported no writes, so these material tests are not attributed to it.
- The frozen public baseline and old unsuccessful WALL were not modified. Code audit scores are not evidence of a full run. Local model work is advisory; autonomous private repair and candidate approval remained unproved.

## Portable audit and operations release

- **Official Tirion, GPT-6.3 Astra low:** versioned logical trace-reference receipts and native closed-copy checks, the offline/read-only exact PR quality-review command built on a real Omega workflow, and guarded investigator tests using a real local synthetic trace with clearly simulated provider output. Earlier Sol or 6.2 sessions are not relabeled 6.3.
- **Direct Astra supporting and authorized feature engineering:** canonical sample-material authority (pinned original corpus/journal → separately observed local DB and scoped hold), runtime integration of that barrier, operator state reader, scoped negative smoke, tests, documents, and the least-privilege public CI configuration. This additional verifier is not credited to Tirion.
- **Proof scope:** simulation-based test counts are not actual inference, and a native PR quality reader never edits or merges code. The CI job runs only the short test suite; it deliberately cannot create six-hour evidence. Any later recorded real-model FAST, crash, relocation, PR or WALL proof belongs to the revision under which it actually ran.
