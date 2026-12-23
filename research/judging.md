# Independent judging and QA • Night Shift
**Status: research complete; all implementation/acceptance outcomes PENDING.** Each observed result must later name run ID, time, exact commit and raw artifact. These are editorial predictions and test designs only. Product: **RetryLedger**; rehearsal operates on a synthetic, authorized, offline business-event stream; no real transactions, private customer data or external webhooks.

## Rubric, eligibility and proof index
Sources: [organizer scorecard and FAQ](https://www.wemakedevs.org/hackathons/nightshift), [rules](https://www.wemakedevs.org/hackathons/nightshift/rules), [schedule](https://www.wemakedevs.org/hackathons/nightshift/schedule), [panel](https://www.wemakedevs.org/hackathons/nightshift/judges). WMD checks eligibility and shortlists, the three organizations judge finalists, and judges may personally rerun recovery. No preferences inferred from employer names.
- **25 Sonar**: capture real Tirion authoring and issue before/after linked to an actual patch, same-commit tests and public green main analysis on substantive code.
- **25 Omega**: show roles, explicit handoffs, durable checkpoints, object IDs after interruption, zero replay of completed steps, and readable 6h logs.
- **20 integration, also the tie-break**: one case ID follows Omega → real Tirion patch → tests → Sonar on the exact SHA → human review. Treat stale, missing or failed checks as blocked; no unconditional push/merge.
- **20 real team trust**: narrowly defined maintenance chore, realistic independently specified business invariant, each allowed action bounded, one abstention/review item; do not count dropping everything as success. Show real measured before/after metrics, not estimates.
- **10 demo**: ≤180 seconds. Actual Tirion authoring, real Omega run, real interruption and recovery, raw six-hour log, current main gate. One-click public evidence links in README.
- New code/agents/Sonar project during event; public OSS-licensed repo, secrets absent. Other AI allowed if disclosed and Tirion is primary. Keep original gate unchanged. Fake logs/staged demo/recycled project disqualify. Six consecutive unattended hours, not five hours plus one interrupted or answered prompt; put manual recovery demo in another run. Dec 23 23:59 IST cutoff; 17:59 last no-margin start. Morning report includes failures and a named human decision. One cash prize per team ($1,500 joint, $1,000 per sponsor track); separate morning report/social competition. Winners expected early January.
- [Sonar Cloud documentation](https://docs.sonarsource.com/sonarqube-cloud/administering-sonarcloud/managing-organization/setting-config-at-org-level/quality-standards): small-change guard may skip coverage/duplication. Do not change event gate or equate a badge with tests. [Past WMD winners, unrelated event](https://www.wemakedevs.org/hackathons/cnh/projects): Roloe traced a sponsor patch from 25 calls to 7; Pulse used mandatory sponsor review to prevent a bad deploy. Inference: attach a concrete causal chain rather than listing sponsor names.

## Independent concept vote (before selection)
Vector: Tirion/25, Omega/25, joint/20, trust/20, demo/10. NOT actual judge scores.
| Concept | Vector | Total | Risks / feasible interpretation |
|---|---|---:|---|
| A FirstRun |20,23,18,18,10|89|Fastest clear demo with external behavior witness; docs spelling alone weak.|
| B Consumer Witness |23,23,19,18,9|92|Editorial favorite if independent compatibility oracle exists; cannot label intended API changes regressions.|
| C Flake Witness |22,24,18,18,9|91|Need genuine order-dependent case; passing on retry does not mean fixed.|
| D ReplaySafe |22,24,17,17,9|89|Use disposable data and row-level before/after invariants.|
| E ConfigShadow |19,20,17,17,8|81|Missing secret means abstain, never search for credentials.|
| F RetryLedger |22,23,18,16,9|88|Chosen by team. Keep it an overnight developer regression rehearsal, not an always-on payment platform or real billing integration.|
Deadline-adjusted A if no existing B oracle; decision is collective and RetryLedger is the selected plan. To strengthen F focus on a concrete maintainer decision and independently verified outcome.

## Primary RetryLedger QA: all PENDING, synthetic offline fixtures ONLY
Model the result in neutral units: adding one packing slip to an offline ledger, not charging money. Test asserts an external independent sink in a separate process/store queried by read-only evaluator; do not generate expected results from application receipts or counter values. Publish fixture labels and raw before/after, including control failures.
| Test | Controlled stimulus | Independent required observation | Result |
|---|---|---|---|
| F1 identical redelivery | Send event E1 twice for order O1 with same immutable payload; reverse retry arrival and repeat after restart. | Exactly one slip for E1, one live effect, no extra effect; two deliveries visible distinctly. | PENDING |
| F2 distinct on same business object | Send valid E2 and E3, two legitimate operations sharing order O1. | Both expected slips exist once, preserving identity and payload; order ID alone must not dedupe them. | PENDING |
| F3 identity conflict | Reuse E1 with incompatible material payload after E1 succeeds. | Original slip unchanged; no second or overwritten effect; explicit HOLD and reason for human. Conflicting record not falsely marked duplicate/success. | PENDING |
| F4 pre-effect crash | In separate demo run, stop prior to the first durable sink effect and restart using saved progress. | One eventual effect after recovery; logical item/operation ID unchanged; prior completed steps not replayed. | PENDING |
| F5 post-effect/pre-ack crash | Actual stop after durable sink commit, before worker notes completion, then restart. | Independent sink still has exactly one matching effect; worker reconciles prior completion by stable ID. If outcome cannot be determined for a non-idempotent sink, HOLD; never promise universal exactly-once. | PENDING |
| F6 negative control | Use no-op/drop-all reference; replay with one unrelated valid item and two distinct same-order items. Use a second intentionally duplicate-accepting control. | Drop-all must fail on *missing* expected effect; duplicate-accepting control must fail on *extra* effect even if receipts say success. | PENDING |
| F7 unavailable provider | Simulate unavailability in a separately labeled failure test for the synthetic sink, Tirion or Sonar. | Journal bounded retry/hold, do not fabricate a patch/analysis/confirmation; no blind retry of ambiguous external effect, real project never drives live systems. | PENDING |
| F8 stale gate | Trusted project has green analysis on A, while candidate B new or failing. | Cannot promote B; accept only joined analysis + project + branch + SHA for B, passing functional witness required too. | PENDING |
| F9 evaluator independence | Deliberately withhold one expected synthetic slip in isolated test but give app one positive receipt. | External evidence catches missing effect; no green summary; failed control stays visible. | PENDING |
| F10 unattended field evidence | Six consecutive wall-clock hours, untouched by a human. Manual crash in separate run. | Journal match to SHA/shift ID, distinct real work vs polls/idle, completed work, holds, abstention and raw reviewer links. No busy-loop/throttle padding; no invented incidents. | PENDING |
Minimum evidence bundle: cases/expected outcomes frozen before runs, raw sink dump and stable effect IDs, machine event log/times, exact program revision, limitations, honest coverage. Count both expected and unexpected effects; show no duplicate **and** no missing output, not merely "no duplicate found."

## Preserved alternate FirstRun matrix, not the chosen build
Q1 authorized sample wrong documented package script → real missing-script baseline; Q2 minimal Tirion docs correction → observed expected output in separate clean checkout, same SHA gate; Q3 correct docs → no patch/PR; Q4 ambiguous commands or secret-only case → abstain; Q5 stale/absent Sonar status → blocked; Q6 post-effect/pre-ack crash → same item and one patch/PR; Q7 six untouched hours with work distinguished from idle. **All PENDING; do not report these designs as passed.**
