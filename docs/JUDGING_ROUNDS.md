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
