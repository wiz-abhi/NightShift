# NightShift — shared execution plan
Status: RESEARCH / qualification gates. 2026-12-23 IST.

## Non-negotiable qualification gates
- Deadline: 23 Dec 2026 23:59 IST (18:29 UTC); start genuine 6h untouched Omega run as soon as feasible, target 13:00 IST, absolute latest 17:59 (no packaging time).
- New public GitHub repo created during event; README, license, no secrets.
- Tirion as primary builder, actual SonarQube Cloud gate passing on substantive main branch code. Disclose Astra researchers/reviewers.
- Actual Omega workflow, persistent progress, true standalone six-hour uninterrupted run and real crash/restart recorded independently; never fake, backdate, or simulate required six-hours.
- Demonstrate complete end-to-end: distinct agents, Tirion changes, exact SHA checks and gate, safe hold on failure.
- 3-minute demo, timestamped real run logs, provider feedback, submission by deadline.
Source: https://www.wemakedevs.org/hackathons/nightshift

## Team and ownership
Root (Lina): review, approvals, account access, delivery.
Co-orchestrator: GPT-6.2 Astra Ultra, coordinate five GPT-6.2 Astra High specialists and own this file.
Workers: rules, judges, market, tech, demo. Separate research files under research/; co merges decisions here. No concurrent edits to this plan other than co; root appends decisions after coordination.

## Work phases
1. Verify eligibility and access (in progress)
2. Choose single scoped real developer chore and acceptance tests
3. Launch genuine Tirion build; connect Sonar and set up Omega persistence
4. Smoke test, real crash test, start 6h untouched run
5. Report and demo packaging; verify every qualifying item before submit
6. User approval for publication/submission (no fabricated evidence).

## Decision brief • 23 Dec, 09:38 IST
**Build FirstRun, an overnight maintainer for developer quickstarts.** A green check that only means “the command exited 0” is not much help when the file the README promised is missing. FirstRun makes the promise executable, proposes one narrow repair, then independently proves whether the result is right. A maintainer wakes to a small, reviewable change or an honest reason not to change anything.

**Status:** all six requested collaborators received assignments. Research and project selection complete. Sponsor tool/provider preflight underway, registration/account status being checked by Lina. No verified code, passing analysis, qualifying run, or submission yet. All targets below are forecasts, not measured results. This document is the single source of current decisions; detailed lane notes live in research/. An exported copy is only a snapshot.

### Why this project, not the obvious alternatives
| Choice | Judge-visible proof | Why in/out today |
|---|---|---|
| **FirstRun** | A command succeeds but the promised artifact is absent/incorrect. Show actual bytes/schema before, correct output in a fresh workspace after, and one case left alone. | Small TypeScript implementation fits Abhishek and the remaining hours. Generic docs drift is a sponsor example; semantic proof, permanent regression witness, and refusal boundary are the differentiator. |
| Consumer Witness | Replay a real client's assumptions across API versions; show a missed behavior change despite a clean spec diff. | Strong option, but two real implementations and an honest consumer corpus cost precious prep time. |
| Flake Witness | Isolate a pair of tests whose order matters; the fix also passes unseen orders. | A useful chore but the organizer already suggests flaky-test hunting; under deadline, unreliable nondeterminism is harder to prove. |

A [study of >3,000 repositories](https://research.monash.edu/en/publications/detecting-outdated-code-element-references-in-software-repository/) supports the premise that documentation references go stale; it does **not** measure FirstRun. [Runme](https://docs.runme.dev/) already executes documentation, so do not present that alone as novel. A [real Docker agent docs audit](https://github.com/docker/docker-agent/issues/2464) illustrates maintenance cost; don't claim we've found or repaired upstream problems.

### Build contract: what exists at the end
- One small TypeScript/Node CLI, three named Omega roles: Scout finds a bounded documented promise; Repair routes discrepancies to headless Tirion; Verifier tests the original and proposed result from independent pristine directories and renders the handoff. Judge command should require no personal secrets for an explicitly labelled local verification/replay. Genuine live mode must not silently switch to replay.
- v1 understands two externally observable promises: a file at a stated relative path with parseable expected structure, or expected records/content on stdout. It checks results, not just exit status. Insufficiently specified promises, absent credentials, or unsafe commands are **held**, never guessed or run.
- Narrow, authorized sample app / trusted local CLI only. Use preapproved argv arrays, typed scenario inputs, isolated temp workspace, time/output limits and a clean env. No arbitrary shell commands from README, write to production, auto-merge, upstream PR spam, or installation of random packages at replay time.
- One concrete external corpus option: license-attributed [tldr jq examples](https://github.com/tldr-pages/tldr/blob/main/pages/common/jq.md) ([CC BY 4.0](https://github.com/tldr-pages/tldr/blob/main/LICENSE.md)). Model explicitly versioned, labelled cases based on [jq 1.7 release notes](https://github.com/jqlang/jq/releases/tag/jq-1.7): successful line output can lose record boundaries for embedded newlines; NUL-delimited output has a version-specific contract. Pin actual tested versions; don't imply the current tldr page or upstream product has a bug. If binaries/corpus slow initial implementation, start with an original working sample CLI and disclosed test fixtures, then add one licensed real documentation source before judging.
- **Every change through Tirion.** For a verified discrepancy, Tirion proposes a bounded documentation fix plus one permanent executable regression witness; it may not rewrite the grader or success criterion. Verifier checks correct output in a fresh workspace and the prior baseline failing for the same reason. Omega retrieves Sonar status for the candidate revision separately from required public main gate. Red, unavailable, uncoupled SHA, or “not computed” means hold. No automatic merge is required: human review preserves control. Save actual engine findings+repairs if observed; never add a bad rule violation to manufacture a story.
- Native durable Omega handoffs, persisted checkpoints, plus resource-keyed side-effect receipts (repo SHA, contract ID, tool version, action). On recovery, completed operations stay complete, pending effects are reconciled rather than blindly retried. Reexecuting an *unfinished* calculation is distinct from repeating a committed side effect.

### What counts as winning evidence
| Official score | Evidence a skeptical judge can inspect |
|---|---|
| Tirion & Sonar /25 | Real Tirion plan and edited source commit(s); a substantive current main analysis; actual before/after issue if observed. First analysis may say not computed. Don't weaken the gate. |
| Omega /25 | Distinct roles and real handoffs, durable run and operation IDs, six actual unattended hours, and a portable, reproducible crash test with before/after receipt counts. |
| Integration /20 (tie-break) | Follow **one** issue through Omega → actual Tirion repair → independent test → Sonar on matching revision → report or hold. Include a regression witness changed through Tirion. |
| Team trust /20 | One green-but-wrong example, one healthy example and one hold; test targets are allowed and reproducible. Measured records, narrowly scoped diffs and human approval, no inflated claims. |
| Demo /10 | A visible outcome in the first 15s, a real crash and recovery in an unbroken take, a morning handover. Target 2:50, absolute maximum 3:00. |

Best combined use ($1,500) is the primary target; Tirion or Omega ($1,000 each) are alternatives, not additive cash prizes. Morning report is a natural bonus: clear short answer, evidence links, one real uncertainty and action. Optional social prize needs posts on both X and LinkedIn tagging all three organizations before submission; optional Omega star enters a random draw. No public posts, star or outreach merely to maximize the prize.

### Critical path, all times IST • Wednesday December 23
Use the timing to drop scope, not to speed up a clock. Team can work in parallel except on the frozen run.
| Target | Owner | Exit gate and contingency |
|---|---|---|
| 09:35–10:15 | Lina + Tech | Verify signed-in registration (login ≠ registration), new project path, approved public repo, unchanged event gate, authorized model access for **both** tools, persistent runner, recorded first Tirion plan. If credentials/consents missing, ask; never paste secrets in chat. |
| 10:15–11:45 | Tech through Tirion; Judge review | Small vertical slice: interpret one promise, real Omega handoff → actual Tirion patch → clean before/after proof. Capture first real analysis early. Keep CLI only; no frontend. |
| 11:45–12:40 | Tech + Judge + Market | Add precise durable receipts and replay, third HOLD case and healthy controls; real approved workload and six-hour schedule, local output caps, external access controls; real screen recording works. Register evidence index and freeze SHA. |
| 12:40–13:00 | Lina + Co | Preflight startup, disk, persistent session, model-budget limits, Sonar, workload inventory and time. Start LONG when ready; record ID, start UTC and scheduled earliest completion. **13:00 is a target, not an observed start.** |
| 13:00–19:00 nominal | Autonomous Omega; human workers in separate dirs | Run independent fresh-doc checks/compatibility observations at a justified service cadence plus deduplicated real source polling. Log work/wait/no-change honestly; six hours of sleep/heartbeats do not prove meaningful work. No responses to the agent, new inputs, code changes or corrective restart in LONG. Record any failure and start a fresh six-hour window only if time remains. Parallelize actual crash demo in separate state and engineer notes. |
| 19:00–21:30 nominal | Demo + Judge + Rules | Validate first/last timestamps ≥21,600s, authentic mid-run events, green main with link, segment from real report and crash. Package video, README, feedback for both tools. Clean-clone repro and check public links as reviewer. |
| 21:30–22:30 | Abhishek + Lina | Review artifacts, permission for upload/submission, verify platform receipt. Remaining 89min is a buffer before 23:59 IST (18:29 UTC). |
**Slippage:** 15:00 start → 21:00 earliest finish: cut optional media/UI. 16:30 start → 22:30 finish: have all packaging ready minus final log. 17:59 is the mathematical last start, with zero margin; past it, an entry with no already-valid earlier run cannot qualify. Never substitute a short pilot, fabricated timestamps, accelerated playback labelled real-time, or multiple sessions joined together.

### Acceptance tests and reporting
1. Fail-red despite exit 0 when promised semantic output absent. Corrected output passes in a pristine workspace. Prove by path/content/schema/bytes independently of proposed repair.
2. Healthy case remains untouched; ambiguous 1.6/1.7 behavior, unknown command or required private configuration yields HOLD/no write; a weak patch that only hides an error must fail.
3. A green check on the previous SHA and missing/red current gate, or a provider timeout, cannot approve a patch. Save real current-main project URL and analysis identifier.
4. Kill and restart a separate real CRASH instance after one completed action but during subsequent work; show old/new process IDs, same state and run ID, one action receipt before and after, final semantic output. Judge can rerun procedure from clean clone. Keep this separate from LONG.
5. Target evaluation inventory: 12 declared scenarios incl. 4 held out if feasible; report actual denominator, local tests vs real observations, correct fixes, unchanged correct examples, false fixes, abstentions and reasons. Do not call synthetic fixtures user results. If only 3 cases pass, report exactly 3.
6. Submit public repo + OSS license + evidence index, green main Sonar project, actual six-hour logs, ≤3-minute accessible demo and honest feedback form. Record exact dependency versions and tested tool auth route without secrets. Sonar's default handling for small new-code patches makes visible tests important.
7. Morning report: “Would a first-time user get the promised result now?” Show counts derived from logs; link each fix/hold, expected vs observed, one next action plus owner. Split six-hour elapsed time from active processing and idle; report unknown cost as unknown.

### Demo, durable handoff & scope control
Demo target 170s: 0–15s reproduce symptom; 15–39s authentic Tirion plan/build and code diff; 39–58s Omega handoffs; 58–92s real separate uncut stop/restart; 92–117s before/after artifact + commit-matched gate; 117–143s actual six-hour evidence from early, middle and late; 143–170s honest morning report and human review. Label time cuts and fixtures. No screen of keys or personal data.
Run directory convention: runs/<run-id>/manifest.json (actual UTC start/end, commit, versions, mode), events.jsonl (sequence, roles, job/step/attempt, action, result, receipt), checkpoints/, evidence/ and report.md. Sanitize at creation; no tokens or model connection headers. Include sourced inputs, licenses, versions, freshness and output receipts. Keep raw run evidence intact rather than patching it manually.
Out of scope: generic README shell executor; broad arbitrary repos; security testing; multi-tenant service; voice agent; automatic merges/social posts. Cut visual dashboard and prize extras before any qualification gate.

### Source map and progress protocol
[Official overview/scorecard/FAQ](https://www.wemakedevs.org/hackathons/nightshift), [rules incl. no staged demos/recycling](https://www.wemakedevs.org/hackathons/nightshift/rules), [schedule](https://www.wemakedevs.org/hackathons/nightshift/schedule), [judges](https://www.wemakedevs.org/hackathons/nightshift/judges), [resources](https://www.wemakedevs.org/hackathons/nightshift/resources), [terms](https://www.wemakedevs.org/terms). Open worldwide, solo or ≤4 people; each person registers and belongs to one team. Astra helpers are supporting tools, not entrants or deployed Omega agents. The project, code/agents and Sonar project must originate within the window; owned or licensed test targets can preexist and should be credited. Disclose all supplemental build tools and their roles. Registration/publishing, provider authentication, optional social posts and submission are distinct owner actions.
Primary technical sources: [Tirion scripts/CI](https://www.tirioncode.com/docs/automation/), [Omega crash-safe example](https://github.com/future-agi/omega/tree/main/examples/cookbook/39-crash-safe-workflow), [nightly scheduler](https://github.com/future-agi/omega/tree/main/examples/cookbook/41-nightly-scheduled-agent), [CLI supervisor](https://github.com/future-agi/omega/tree/main/examples/cookbook/52-supervise-cli-subagents), [SonarCloud GitHub setup](https://docs.sonarsource.com/sonarqube-cloud/getting-started/github), [quality gates](https://docs.sonarsource.com/sonarqube-cloud/standards/quality-gates).
- Co is plan editor; each worker owns one research/<lane>.md and sends a dated delta to co and Lina. Lina is final reviewer; no agent changes another lane's evidence.
- Every meaningful milestone/blocker appends IST timestamp, owner, observed result, evidence path or URL, next deadline/action; no unqualified “done.” Fresh sessions start here; never let a chat-only decision replace the ledger.
- 09:34–09:38 IST — Official rules, dates, FAQs and scorecard verified; FirstRun selected, core architecture and checks designed. Five workers allocated: Rules→qualification/feedback, Judges→independent verification, Market→corpus/competition, Tech→Tirion-native implementation & preflight, Demo→report/evidence/video; Co→coordination and this file; Lina→review/access/user. Sponsor CLI/provider access and cloud run are currently **unverified**. Publication, registration and submission remain unconfirmed until explicitly evidenced.
- 09:40 IST — Project publication authorized; verified fresh public repository [wiz-abhi/NightShift](https://github.com/wiz-abhi/NightShift) (initially empty). Pushing this plan is the first project artifact, not evidence of a working entrant. Participant registration still unverified; development credentials/approved model, Sonar Cloud linkage and a real start time are pending. The engineering lead is installing official tools, not substituting a different coding agent.
