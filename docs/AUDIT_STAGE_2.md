# Independent engineering scorecard: candidate 870da72d

Decision at this revision: **HOLD**. This is an engineering review, not a contest score, official security certification, percentage of tests covered, or judgement about future running time.

**Scope.** Public candidate [870da72d](https://github.com/wiz-abhi/NightShift/commit/870da72dd5f18ee08887d6bd3f13b5ec27f47252), tree `c393ab6d9a8ae3377b7cfc7e50358c88120d2f99`. Each of six reviewers considered nine equally weighted dimensions scored from 0 to 10, with attribution/recusal for personally authored subsystems. Reviews are different perspectives from a single orchestration team, not six external auditors. User launch gate: overall mean strictly greater than 9.5/10; 9.5 itself does not pass. It applies to starting a replacement qualifying run, separate from release/test/entry status.

| Review | Correctness | Resilience | Security/privacy | Sponsor integration | Tests | Architecture | UX/docs | Evidence integrity | Operations | Total /90 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Coordination & release |9|7.5|7|8|9|8|8|9|6|71.5|
| Runtime |9|7|9|8|9|8|8|9|6|73|
| Rules/evidence |9|6.5|8|8|8.5|7.5|8.5|8.5|6|70.5|
| Independent QA |9|8|7|8|8.5|8|8|9|7|72.5|
| Product |8.5|8|8.5|8|8.5|8|8.5|9|7|74|
| Operator/docs |9|8|8|7|9|8|7|9|7|72|
| **Mean** |**8.92**|**7.50**|**7.92**|**7.83**|**8.75**|**7.92**|**8.00**|**8.92**|**6.50**|**72.25**|

Overall **8.03/10** (433.5/540), up from 6.76 then 7.60 on earlier revisions. No score transfer to a new revision without checking what actually changed. Do not round up to the launch gate.

### What changed and what was actually observed

- Completeness and material correctness: every sampled native investigator receipt is checked against expected pinned source records **and** local SQLite item data, not just an effect count or accept flag. At assigned sample positions the downstream editor receives only bounded observations, no SKU/quantity/customer identity. This is an audited local simulation, not proof about an arbitrary commerce system.
- An actual public-source FAST took 7.010 seconds, with 97 finalized intents from 109 attempts, ten material-checked investigator calls, and two linked advisory calls. One recommended cross-check; the other withheld a conclusion. The separate physically interrupted worker yielded two effects for two distinct intents after three attempts.
- An independent checker recomputed the same report after an intact fifteen-file closed bundle moved to an unrelated root. Five incomplete/invalid copies were rejected. This does not prove authenticity against an attacker with write access to all underlying records, or external clock truth.
- [GitHub Actions CI](https://github.com/wiz-abhi/NightShift/actions/runs/51282332711) passed on the same exact source, 204/204 locally with zero skips. Native Node coverage of *loaded non-test code* was 84.77% lines, 86.03% branches, 90.00% functions. These are not full functional coverage.
- [Independent Sonar PR analysis](https://github.com/wiz-abhi/NightShift/runs/158413009301) failed on three input/path findings in the optional status reader. A real native Omega review of this open candidate returned `HOLD / CHECK_RED`. Merged earlier PR6 separately returned `HOLD / PR_MISMATCH`. Green unit checks cannot override a red or stale project analysis.
- No successful autonomous runtime Tirion patch or autonomous merge is claimed. Tirion genuinely authored the technical core and several corrective releases; the different claim that a live job generated and safely promoted its own patch was not proved. No qualifying replacement clock was started.

### Next decision and non-circular gaps

Prioritize exact closure of the scanner findings and one real green native PR review before merge. Separate an externally observed provider batch state from a local process exit, and both from the watch's semantic evidence. Test closure/unknown failure modes and clearly distinguish the current publication decision from historical admission. Publish the next vote independently after the fixes. Neither a finished contest video nor qualifying hours are required merely to grade source code. Host/visibility capabilities and cold operator setup still matter: a healthy unit suite cannot establish behavior when its entire host disappears or when private batch provisioning fails. Avoid promising 9.5 on a timeline; keep the real event deadline visible.
