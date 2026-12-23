# RetryLedger implementation plan
**Engineering handoff, not a release note.** As of the 23 Dec 2026 09:58 IST progress entry, entry registration, public [GitHub repo](https://github.com/wiz-abhi/NightShift), [SonarQube Cloud import](https://sonarcloud.io/project/overview?id=wiz-abhi_NightShift), tool installation and owner subscription sign-ins had been reported. The docs-only Sonar gate was NONE. One bounded Omega model probe stopped before dispatch. Verified sponsor-authored source edits, runnable product, passing source analysis, completed cases, six-hour run and submission are **not established by that entry**. Later evidence goes in [PLAN.md](PLAN.md), not into the frozen expected data. At specification freeze: **0 of 10 cases run**.

## 1. What the developer gets
For one controlled local sample worker that processes fulfillment events, an overnight team identifies double/missing synthetic packing entries, proposes a narrow repair, and leaves independently verifiable proof or a reason to withhold the patch. This is not a payment service, live store, generalized exactly-once library, or deployment agent. No external transactions, customer data, or production writes.

Every valid event has source, envelope ID, explicit business intent ID, order ID, quantity and delivery-attempt metadata. The transport key is (source, envelope); the business key is (source, intent). Separate intents for the same order both count, even if quantities match. Consistent redeliveries must add no effect. Different envelopes can map to the same **explicit** business intent under this sample's rules, not as a universal inference. Different sources stay independent. If a transport or business key collides with changed material fields, keep the original immutable and HOLD the conflicting delivery for review. Attempt metadata alone is not a conflict. Never infer success from absence of exceptions.

## 2. Bounded first slice and components
Build in a new in-window repo with **Tirion as primary implementer**; disclose other agents as planners/reviewers. Use pinned dependencies, local Node runtime, persistent state and disposable synthetic sample. Prefer a TypeScript/Node CLI with stable scripts over a web dashboard.
1. **Input:** frozen development examples K1–K3, then preregistered H1–H7; immutable expected effects owned by independent QA. Distinguish synthetic redeliveries from public historical scheduling inputs.
2. **Synthetic sink:** separate process/store from consumer checkpoint. Expose only a local write and read-only inspection path. Record stable effect IDs, source/intent, order, units and time. Test comparator reads actual state; handler return values and Omega receipts do not substitute. Explicitly state if the real boundary ends at a local SQLite transaction.
3. **Scout on Omega:** consume due scenarios, group repeated failures, checkpoint before/after real work and hand one reproducible finding to repair. Mark skipped, idle, blocked, exhausted or waiting honestly.
4. **Repair on Omega:** execute actual bounded Tirion worker only for a permitted novel finding; retain honest reference to tool interaction and candidate revision. Only sample-consumer implementation and a new candidate regression test are editable. Frozen oracle, gate, reviewer logic, and initial evidence stay unchanged. Do not create source bugs to manufacture an incident; clearly distinguish any labeled defective reference control from a naturally found defect.
5. **Verifier on Omega:** compare known-good expectation with exact sink multisets across controls and candidate; join actual Sonar analysis to project, branch and exact commit. Candidate can be marked ready for human review only after both independent functional checks and matching green analysis. No automatic production merge.
6. **Handover:** one-page morning report links missed effects, duplicates, holds, recovered items, remaining ambiguity and reviewer decision to raw artifacts. Never equate a redelivery count with prevented customer incidents.

First 45 min after usable real Tirion: prioritize one applied effect, one duplicate, a second valid intent on the same order, one real Omega handoff, and one separately inspectable sink. A larger UI, social content and extra integrations are cuts, never prerequisites. Dependencies: durable files on non-sleeping host, real authorized no-API-billing model path, native Omega workflow/agent runtime, actual Tirion CLI, public repo and unchanged Sonar gate. If a setting prevents a bounded worker, preserve the blocker rather than weaken caps or silently use a different coding tool.

## 3. Command-level acceptance contract
**These are intended interfaces, not commands that have been implemented or verified.** Tirion may choose different names; replace this column with observed package scripts and exit codes after execution and link the commit. Running a control must never mutate another run's store.

| Intended command/workflow | Release invariant | Required artifact | State |
|---|---|---|---|
| clean checkout → npm ci → npm test | Reproducible declared toolchain; baseline and zero-effect/allow-all bad controls each have expected *failing* behavior, candidate retains legitimate effects. | Installation and test logs with versions, revision, genuine failures and absence of unexpected skips. | PENDING |
| npm run pilot (fresh PILOT store) | Omega Scout → supervised real Tirion → independent verification; K1–K3 gold outputs, no duplicate/missing effects, not merely exit 0. | Work IDs, actual tool session/build commit, expected vs observed sink multiset. | PENDING |
| npm run accept (fresh QA store) | All K/H scenarios reported; same-source conflict holds and distinct-source actions survive. Frozen public examples are not blind. | Case-by-case actual observation, immutable expected version, revision and raw sink evidence, 10-row report. | PENDING |
| npm run crash-demo (fresh CRASH store) | Actually stop and restart a process before effect, then separately after sink commit/before worker ack. Same logical run/work and effect IDs survive. Do not replay completed effects. | Real interrupt/resume timestamps and distinct process IDs, sink snapshot before/after, stable IDs, independent comparator. | PENDING |
| npm run shift (fresh LONG store) | 97 real scheduled ordinals span 375 min at 1:1 cadence; distinct work, poll/idle/hold counts, no human input for ≥21,600s; no sleep-padding. | Frozen source/corpus/config/tool versions, UTC start/end, monotonic duration, event journal with work and distinctions, final report. | PENDING |
| verify gates/report | Exact candidate SHA + public quality result + tests, separate exact current-main green result. A missing/red/stale/not-computed result is not promoted. | Sonar project URL, analysis ID, SHA, status and observation time; README evidence index. | PENDING |

On connection/model outage, missing output or too many failures: bounded retries, then HOLD with reason. If a sink commit is ambiguous, reconcile by stable operation ID through independent readback; if unknown, HOLD, do not blindly repeat. If no worthwhile new work is eligible, mark idle and wait for next genuinely scheduled arrival instead of invoking the model again. Test recovery in isolation; never prove recovery by interrupting LONG. If semantic oracle is wrong or an input violates scope, halt that case; do not silently change its expected answer.

## 4. Clock and independent evidence
All dates below **23 Dec 2026**, planned rather than observed:
| LONG start IST (UTC) | 6h rule minimum IST | Full 375-min workload IST (UTC) | Interpretation |
|---|---|---|---|
| 13:00 (07:30) | 19:00 | 19:15 (13:45) | Preferred; leaves 4h44 before cutoff for evidence and submission. |
| 15:00 (09:30) | 21:00 | 21:15 (15:45) | Drop polish, assemble README and video separately during LONG. |
| 16:30 (11:00) | 22:30 | 22:45 (17:15) | Only 74 min before cutoff; prep all other artifacts independently. |
| 17:44 (12:14) | 23:44 | 23:59 (18:29) | Mathematical edge only; no drain/upload margin. Not a viable planned start. |

Submission closes 23:59 IST (18:29 UTC). 17:59 is only the edge for *exactly six hours*, not the full corpus or time for upload. Base every claim on actual wall start/end and observed work; a 375-min trace file is not six hours of execution. If time cannot accommodate genuine evidence, say so rather than accelerate logs. Treat the implementation recording, fast regression suite (QA), actual stopped/recovered run (CRASH), uninterrupted native workflow run (LONG), candidate Sonar and final-main Sonar as **distinct** artifacts with own IDs, revisions and provenance. Never re-label replay footage or controls as field data.

## References and release packet
- [Frozen exact cases and independent evaluator](../../research/holdouts.md), [QA rubric and failure controls](../../research/judging.md), [product boundaries](../../research/retryledger-product.md), [technical references](TECH_READINESS.md).
- [97-row relative-time input](../../research/corpus/trace.csv), [attribution and source transformations](../../research/corpus/ATTRIBUTION.md), [submission/demo plan](../../research/demo.md).
- [Organizer rules](https://www.wemakedevs.org/hackathons/nightshift/rules) and [judging/FAQ](https://www.wemakedevs.org/hackathons/nightshift). For final review: public OSS license and install instructions; current main gate; ≥6h log; ≤3 minute authentic demonstration showing Tirion, Omega and interruption; actual sponsor feedback; no fabricated or staged evidence.
