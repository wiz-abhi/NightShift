# Public Sonar issue inventory · December 23, 2026

Read-only observation, approximately 10:22–10:23 IST. [Project PR analysis list](https://sonarcloud.io/api/project_pull_requests/list?project=wiz-abhi_NightShift). Current issue lists are scoped to the branch/PR and mutable: they are not historical snapshots for arbitrary commits. No new-code-only or severity filter was applied. Rechecked explicitly resolved=true for main and both PRs; those returned zero. This does not prove there was never a resolved issue in a closed PR or a particular older SHA.

| Scope at lookup | Gate | Unresolved finding(s) |
|---|---|---|
| main | [substantive pilot pass](../evidence/sonar-0ad22e4.json) | [0 listed](https://sonarcloud.io/api/issues/search?componentKeys=wiz-abhi_NightShift&branch=main). Do not attribute PR issues to the pilot. |
| [PR 1](https://github.com/wiz-abhi/NightShift/pull/1) @ `d58b3aff8394f2f9611bdcabf6a0e7b691121679`, 2026-12-23T04:49:07+0000 | ERROR | [Issue API (unresolved)](https://sonarcloud.io/api/issues/search?componentKeys=wiz-abhi_NightShift&pullRequest=1&resolved=false): 1 |
| ↳ PR 1 | CRITICAL; OPEN | [`tools/qa/independent-acceptance.mjs:63`](https://github.com/wiz-abhi/NightShift/blob/d58b3aff8394f2f9611bdcabf6a0e7b691121679/tools/qa/independent-acceptance.mjs#L63), `javascript:S2871`, issue `AaKhO6VEeAohM_m4ihUd` |
| [PR 2](https://github.com/wiz-abhi/NightShift/pull/2) @ `003800be8409801f1fa75d3384ee64d92d176ac4`, 2026-12-23T04:51:47+0000 | ERROR | [Issue API (unresolved)](https://sonarcloud.io/api/issues/search?componentKeys=wiz-abhi_NightShift&pullRequest=2&resolved=false): 7 |
| ↳ PR 2 | MINOR; OPEN | [`gate/exact-sonar.mjs:21`](https://github.com/wiz-abhi/NightShift/blob/003800be8409801f1fa75d3384ee64d92d176ac4/gate/exact-sonar.mjs#L21), `javascript:S7773`, issue `AaKhPfwZGl5p6JeAlmqn` |
| ↳ PR 2 | MINOR; OPEN | [`gate/exact-sonar.mjs:24`](https://github.com/wiz-abhi/NightShift/blob/003800be8409801f1fa75d3384ee64d92d176ac4/gate/exact-sonar.mjs#L24), `javascript:S7773`, issue `AaKhPfwZGl5p6JeAlmqo` |
| ↳ PR 2 | MAJOR; OPEN | [`long-check.js:11`](https://github.com/wiz-abhi/NightShift/blob/003800be8409801f1fa75d3384ee64d92d176ac4/long-check.js#L11), `jssecurity:S8707`, issue `AaKhPfxDGl5p6JeAlmqs` |
| ↳ PR 2 | CRITICAL; OPEN | [`long-check.js:20`](https://github.com/wiz-abhi/NightShift/blob/003800be8409801f1fa75d3384ee64d92d176ac4/long-check.js#L20), `javascript:S2871`, issue `AaKhPfxDGl5p6JeAlmqp` |
| ↳ PR 2 | CRITICAL; OPEN | [`long-check.js:20`](https://github.com/wiz-abhi/NightShift/blob/003800be8409801f1fa75d3384ee64d92d176ac4/long-check.js#L20), `javascript:S2871`, issue `AaKhPfxDGl5p6JeAlmqq` |
| ↳ PR 2 | MAJOR; OPEN | [`long-check.js:27`](https://github.com/wiz-abhi/NightShift/blob/003800be8409801f1fa75d3384ee64d92d176ac4/long-check.js#L27), `jssecurity:S8707`, issue `AaKhPfxDGl5p6JeAlmqr` |
| ↳ PR 2 | CRITICAL; OPEN | [`long-check.js:154`](https://github.com/wiz-abhi/NightShift/blob/003800be8409801f1fa75d3384ee64d92d176ac4/long-check.js#L154), `jssecurity:S8689`, issue `AaKhPfxDGl5p6JeAlmqt` |

**Near-term genuine remediation:** PR1 S2871 identifies a default sort in a real acceptance-harness comparison. Sort the expected and observed normalized string tuples explicitly with the same stable ordinal comparator. Preserve the independent duplicate-sensitive multiset check; do not change expected suites, ignore the issue, or change thresholds. This is an auxiliary QA file, not proof of a production vulnerability. PR2 S2871 flags implementation code independently. No claim of a repair, successful reanalysis or Omega-directed repair until each is separately evidenced.

Resolved queries: [main](https://sonarcloud.io/api/issues/search?componentKeys=wiz-abhi_NightShift&branch=main&resolved=true), [PR1](https://sonarcloud.io/api/issues/search?componentKeys=wiz-abhi_NightShift&pullRequest=1&resolved=true), [PR2](https://sonarcloud.io/api/issues/search?componentKeys=wiz-abhi_NightShift&pullRequest=2&resolved=true).

## PR1 approved local repair (not post-merge evidence)

**Human-authorized detection → native Tirion repair → independent verification.** The tool that detected S2871 was Sonar on the actual PR. The auxiliary QA harness was written by Astra; the correction to it was implemented by Tirion on the authorized Sol Medium route in a separate isolated lane, 04:53:30–04:53:43 UTC. No Omega-trigger claim. Diff review found just the one implicated comparison: an explicit ordinal comparator now sorts copies of the expected and observed string arrays, preserving duplicates; no fixture, expected result or gate suppression changed.

| Evidence | Observed |
|---|---|
| Original QA file digest (SHA-256) | `92c3cdf06b3b893997d2407f755b1ff69312b63f551f232fe29225d9a36fe3b1` |
| Tirion-corrected QA file digest | `f1deb78eacbd5c370ea333bed229d6e125d78f4764b7a4fcdfdcf897e530f177` |
| Public PR baseline | `d58b3aff8394f2f9611bdcabf6a0e7b691121679`, ERROR at 04:49:07Z, issue `AaKhO6VEeAohM_m4ihUd`. |
| Real CLI check in disposable project layout | `node tools/qa/independent-acceptance.mjs` exited 0 against original Tirion sink SHA-256 `2eb0ee52f0dd409b7936ee267c8a07ff5554acfc96ce2a4a23f01225e39fed99`: 8/8 candidate cases with 22 deliveries, 3/3 bad-world calibrations rejected on expected rule; no H5/H6 claim. |
| Independent comparator probes | The exact edited checkEffects function was isolated for this supplementary test. Three reversed-order input sets (including mixed case, Unicode, numeric-looking strings, repeated values) passed; three missing and three extra values were rejected. 9/9 probes; not additional business cases. |
| Remaining milestone | Capture public PR analysis tied to the corrected head, verify this key is no longer open before describing a cleared issue; report any other blockers and distinguish PR result from main. |

**Post-fix observation, 04:56:47 UTC:** [PR #1 exact-SHA receipt](sonar-pr1-s2871-resolved.json). Sonar bound the corrected SHA `bc95d1f4049f509d2e6c3795f58bdb06fcf9a357` to a fresh analysis at 04:55:17 UTC; the quality gate returned OK, all five listed conditions passed, none ignored. The unresolved query returned zero and the resolved query returned the *same* S2871 issue key, explicitly CLOSED/FIXED at that timestamp. [Sonar app GitHub check](https://api.github.com/repos/wiz-abhi/NightShift/check-runs/158311234223) independently reports completed/success on that SHA. This is a verified substantive PR red→Tirion fix→PR green, not a post-merge main verdict.
