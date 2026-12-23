# Mock judging rounds | internal build management
This is a working record, not a submission, official score, or prediction. Do not replace observed numbers with design forecasts. [Entry requirements](HACKATHON_REQUIREMENTS.md) · [Implementation](IMPLEMENTATION_PLAN.md) · [Task board](TASKS.md) · [Evidence register](EVIDENCE_REGISTER.md) · [Original idea comparison](../research/selection.md).

**Current state: no implementation has yet been independently scored.** Five reviewers' six-idea study was the selection round only; its 90.8/100 RetryLedger forecast is never carried forward as a project score. Research, OAuth and a clock-recording preflight cannot earn code/runtime/demo points on their own.

## Round triggers and reviewers
| Round | Immutable object under review | Independent lanes (return separately) | Specific question | Result |
|---|---|---|---|---|
| R1 / thin slice | First authentic Tirion-authored source + first runnable pilot snapshot (source can be reviewed provisionally while pilot waits) | Judging, Product, Demo; Co consolidates | Can a reviewer reproduce same vs distinct intents, see real Omega run and separate effect sink? What is not yet observable? | PENDING |
| R2 / integrated system | Candidate SHA after R1 repairs and exact test receipts; verified Sonar or explicit HOLD | Judging, Rules, Tech reviewer not author of the artifact where possible, Demo | Is recovery native to Omega? Does each proposed source change actually go through Tirion and stop when exact gate unresolved? Is demo credible? | PENDING |
| R3 / release candidate | Public substantive main SHA, real CRASH evidence, immutable provisional or complete LONG and candidate video | Rules, Judging, Demo, Product | Can a new reviewer rerun CRASH? Are qualifying gates actually met, and does reported effect count match independent store? | PENDING |
| R4 if warranted | Resolved regression/revised artifact after R3 | At least 3 distinct lanes, plus Lina's final review | Are previous findings fixed, closed with retained limitations, or still blocking? | Not triggered |

Every meaningful intermediate milestone gets a short independent review even between R1–R3; add subround IDs (R1b, etc.). At least three separately returned reviews for a full round, whenever feasible. Tech's self-assessment is explicitly labeled and cannot substitute for independent reproduction. Each reviewer gets the same immutable source, data, run conditions, and URLs/IDs, not each other's numbers. Public cases are preregistered but not blind.

## Scoring and closure
1. For each of Tirion/Sonar (25), Omega (25), integration (20, tie-break), trust (20), and actual demo (10), record points earned **now** and direct evidence/limitations. Use **0 evidenced to date** where the positively required artifact is known to be absent; label **NE (not evaluated)** when unavailable for inspection. Don't calculate a deceptively complete total with NE. A green mock score cannot bypass missing qualification.
2. Each reviewer returns “strongest ten seconds,” up to three priority findings, expected failure if unaddressed, smallest measurable fix, and the positive/negative control to rerun. Store round timestamp, observed source commit (local if not public yet), evidence IDs, gates OPEN/HOLD/PASS, vectors per reviewer and a consensus summary with dissent/range. Don't manufacture agreement or “spend” points on polish to hide a blocker.
3. Co ranks P0 qualification/harmful false pass > P1 proof/integration > P2 presentation. Route P0/P1 edits through real Tirion; one writer per file. Run QA and evidence lanes concurrently. Allow distinct official Tirion sessions **only** if isolation, capacity, tool policy and subscription limits permit; otherwise serialize source ownership. No generic assistant becomes the primary builder.
4. After edits, compare before vs after using the same frozen cases plus a freshly relevant negative control. Link the fix and proof, **record score change only if supported**, update tasks/evidence/PLAN. Preserve old outcomes; changing expectations makes a new version. Never change the active LONG run; run fixes in another checkout and do not retroactively ascribe them to the frozen run.
5. Freeze optional features before endangering the six-hour window. No repeated evaluations just to increase numbers; P0/P1 contradiction or meaningful progress is a reason to run again.

### Entry template
Round / time (IST + UTC if timing matters) / source SHA or artifact digest / evidence IDs / reviewers / actual observed: …  
Tirion-Sonar • Omega • integration • trust • demo: each score + source → sum/100 only if all evaluated.  
Eligibility: real Tirion, nonempty main gate, Omega, ≥6h untouched, real restart, video/feedback: …  
Consensus & dissent / P0-P2 weakness → proposed Tirion intervention → owner + due / verdict after independent retest / unresolved limitations: …

## R1 — first genuine recovery pilot, December 23, ~10:10 IST
**Verdict: narrow recovery pilot reproduced; entry not yet qualified.** [Public immutable source](https://github.com/wiz-abhi/NightShift/commit/0ad22e4b3e24ea4403fce5abda9b4dd3e02fdd57) mirrors ten files in the genuine local Tirion snapshot b5662db01abd608381ff03102fd1b17473e0bb93. Receipt-checked independent review snapshot manifest 6563dc2f4758. No dedicated suite existed at this commit: test discovery found **0 tests**, not a passing test suite. No valid six-hour run, verified substantive main gate, final video, feedback or submission at review time.

| Independent reviewer | Tirion/Sonar /25 | Omega /25 | Integration /20 | Trust /20 | Video /10 | Total |
|---|---:|---:|---:|---:|---:|---:|
| Demo/evidence; reran from clean temp copy | 8 | 12 | 1 | 6 | 0 | 27 |
| Product; checked all 10 manifest entries and inspected sources, not a second execution | 8 | 13 | 2 | 7 | 0 | 30 |
| Rules; checked source and qualification against operator evidence | 11 | 14 | 2 | 9 | 0 | 36 |
| **Mean** | **9** | **13** | **1.7** | **7.3** | **0** | **31** |

Source built with authentic Tirion. Operator pilot workflow_run_67f8d8f4-51ff-45b2-9960-27e25ac1a77b; independent workflow_run_65f1bc0d-454b-4053-a391-25e3d116d263 (PIDs 28 → 40). The real program stopped after one effect was durably committed, restarted natively with the same logical run ID (new execution ID), and three attempts produced two label rows. Completed-stage receipts show old Surveyor/Investigator, new Verifier. This proves a specific death boundary in the authored sample, not all preregistered cases or universal exactly-once. Reviewers differ in how much standalone credit to assign for the genuine tool chain; all identified **runtime integration** as the weakest engineering criterion.
- **P0 integration and qualification → Product + Gate + Core:** replace the fixed remediation decision with a real bounded runtime Omega → Tirion code-and-test repair of an explicitly controlled executable sample, log independent before/after, bind to exact-revision Sonar. Stale/unknown/red never approves. Preserve prerequisite for real untouched 375m workload; start as early as reliable.
- **P1 trust → Core + reviewers:** discoverable K/H behavioral tests with independent read-only sink checks and stable earlier receipt IDs, including separate intents on same order, before/after death, conflicts, and negative controls drop-all/accept-all/order-only. Surface repeat vs completed work and preserve actual evidence instead of cleaning every trace. CLI success cannot fill the missing checks.
- **P2 presentation → Demo:** draft the first authentic clip, keep real **separate** CRASH evidence; record the needed human action rather than simulating it. Film + LONG cannot score until they exist.

**Response:** Core, Gate and Repair are parallel, isolated, official Tirion lanes on Sol medium (new work) with a single integration owner. Their operators must recuse from independent scoring on their own components; use unaffected reviewers and Lina. Next R2 compares those P0/P1 outcomes against this frozen baseline. R1 is never retroactively rescored.

**Evidence added after scoring (R1 unchanged):** [independently rerun pilot with new IDs](../research/round1/r1-independent-review.md), [unaltered observed stdout](../research/round1/r1-demo-stdout.json), [0-test discovery output](../research/round1/r1-node-test.txt), [immutable Sonar result for pilot SHA](../research/evidence/sonar-0ad22e4.json). The later green code gate and interim 6/8 tests do not alter this snapshot's pre-verification scores.

## R2 — independently frozen 948eb72e, reviewed 10:19–10:22 IST
All three reviewers used a clean Git archive of the same prior local source. Original trial counts varied between a maintained checkout and an archive; **the archive wins**: node --test found 27 tests, 25 passed, 2 failed. Missing pre-commit child fixture and failure to hold missing/ambiguous identity were material defects. No merge. Internal score vectors below are evaluations, not organizer results.

| Independent reviewer | Tirion/Sonar /25 | Omega /25 | Joint /20 | Trust /20 | Demo /10 | Total |
|---|---:|---:|---:|---:|---:|---:|
| Rules |16|18|5|11|0|50|
| Product |14|16|4|12|0|46|
| Demo |12|16|4|10|3|45|

Mean 47 vs R1 mean 31. Demo credited actual short crash footage; other reviewers scored no publicly completed video. Cohort agreed credible functional progress is not eligibility: tests distinguish duplicate vs legitimate second effects, native graph has real role operations and cold recovery, a reusable exact-branch gate safely holds unknown, but live repair→actual verified candidate, uninterrupted 375 minutes, released video and feedback were missing. Previous green Sonar on pilot is not current certification.

**Fix and retest, R2b (not retroactive):** Genuine Tirion fixed missing/ambiguous identity handling and committed the previously missing pre-COMMIT child fixture. Four lanes each ran 31/31 with 0 skipped against a clean archive of 9a6ee607. [Candidate #2](https://github.com/wiz-abhi/NightShift/pull/2) carries those corrected sources and real independent evidence; [FAST result for this source](https://github.com/wiz-abhi/NightShift/blob/003800be8409801f1fa75d3384ee64d92d176ac4/research/round2/cadence-check-9a6ee607.json) verified 97 effects/109 attempts/12 retries; 0.77 seconds, **not six hours**. Public Sonar PR listing then reported #2 ERROR, so no merge despite tests. This new outcome does not alter R2's recorded scores. R3 compares repair+new gate and run proof; no speculative score until evidence.

## Pre-run Round 3: the two-role release candidate (23 December, 10:50 IST)
Scoring is pre-run evidence, not an official result. No reviewer awarded six hours or an uploaded film. Frozen development candidate `dbb2e09791cff0ed2836c74abce1f9571acd485c`:

| Reviewer | Tirion/Sonar /25 | Omega /25 | Integration /20 | Trust /20 | Demo /10 | Total |
|---|---:|---:|---:|---:|---:|---:|
| Demo |16|19|5|10|3|53|
| Product |19|17|6|16|2|60|
| Rules |20|18|12|16|4|70|
| Juries / clean installation |17|19|7|14|3|60|

Mean 60.75/100, range 53–70. Evidence: 97 intended fulfillment effects from 109 delivery attempts, 12 retries, nine suppressed acknowledgements; a native investigator made ten real bounded predictions and a separately called advisory editor made two. The replay advisory was accepted and the closeout advisory abstained. These 12 local model calls do not independently discover the fault; authoritative SQLite checks control outcomes. Original auditable FAST took 8.154 seconds, not six hours. Four reviewers acknowledged no successful private runtime repair, no submitted video, and separate genuine physical crash evidence.

**Hold/fix:** Independent clean tests found 80/81 on dbb2: one outdated unknown-gate assertion. Another interim development commit had one syntax error in a test, despite its separately recorded successful 7.874-second rehearsal. Tirion fixed both under normal policies. Independent clean archive on `91ef8a04a0e65027b98f46e2ecf97e70ecf67fec` found **109/109, no failures or skips**. Its immediately preceding actual 7.874-second rehearsal has the same 15 runtime blobs; it is NOT relabeled as an exact-head run. Independent updated scores for this candidate: Demo 53 (16,19,5,10,3), Product 61 (19,18,7,15,2), Rules 72 (20,18,13,17,4). The reviewers agreed that the evidence checker should explicitly bind its accepted advice to the real parent receipt and disallow non-native status labels; effect storage does not change. This bounded change, an on-head rehearsal and an exact green public main analysis are the only remaining critical runtime gates. Source scan/feedback, not scoring, governs admission: an older PR head is never a pass for a newer one.

### Update: 11:04 IST
**Verified unattended WALL start, 23 December 2026.** Runtime [7dfa942a](https://github.com/wiz-abhi/NightShift/commit/7dfa942a424d2a481941bbf6defed0779ffd153d); public main [exact green analysis](https://sonarcloud.io/api/qualitygates/project_status?analysisId=d3c45f07-0684-47e9-96c9-839387efd018); run `2e48c6fe-cd04-4df3-bbc7-caa3c255b5c5`. First fsynced `run-start`: 05:33:55.106 UTC / **11:03:55.106 IST**, sequence 1. Independent branch check, production compressed doctor, and the WALL instance’s own one-call real Omega source check all separately passed. WALL check was stamped 05:33:55.043Z, before counted time. [Start record](https://github.com/wiz-abhi/NightShift/blob/evidence/overnight-watch/runs/2e48c6fe-cd04-4df3-bbc7-caa3c255b5c5/START.md). Minimum six hours at 17:03:55 IST; full 375-minute arrival at 17:18:55 IST, plus drain. **IN PROGRESS, not yet qualifying or submitted.**

Prior frozen R4 independent group: Demo 54, Product 64, Rules 73. Admission bug found by actual doctor and narrowly corrected; an independent operational reviewer verified the three-file change, 19/19 targeted cases, and cleared it conditional on exact public main/native admission, both since observed. These scores are not final judge or hackathon results. No additional points assigned for future duration.
