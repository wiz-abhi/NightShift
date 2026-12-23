# R2 — independent demonstration review

**Frozen candidate:** `948eb72e2354728769c7ddf95ad906c0d37e298b`. Independent reviewer used a clean git archive, verified installed Omega core/SDK/memory 1.9.0 from the separate tool cache, Node v24.24.0, and a fresh temp directory. No running qualification instance or sponsor worktree was altered. Run began 2026-12-23T04:49:30Z. This is a provisional, evidence-based mock score, not the organizer's grade.

|Official dimension|Score|What is genuinely evidenced; what is missing|
|---|---:|---|
|Tirion + Sonar|12/25|Substantive sponsor-built pilot and prior-revision scoped Sonar result are stronger than a badge. No independently verified passing result for this exact submitted main revision in the reviewed packet, and two current tests fail. Do not transfer the earlier gate.|
|Omega|16/25|Real durable checkpoint and OS kill/restart still reproduce. Historical UCI arrival cadence, deterministic multi-role handoff and independent resumed-effect check are credible; only FAST has been observed, not a full untouched six-hour run.|
|Integration|4/20|Exact-Sonar checker and its fixtures exist. A working repair caused by a real finding, passed to Tirion by Omega and bound to the resulting candidate SHA with real Sonar, was not demonstrated by these runs.|
|Real-team trust|10/20|97 authorized synthetic intents on real historical timing, safe local effects, 2-intent crash control, numeric independent check, transparent idle vs active and explicit FAST label. Missing HOLD behavior, a tracked fixture and demonstrated runtime remediation/release decision.|
|Demo|3/10|Prior authentic 17.6s crash clip exists with separate DB-reader proof; precise reproduction succeeded here. No complete ≤180s film showing Tirion, real long-run evidence and real reviewed gate.|
|Total|**45/100**|No final qualification claim. Independent evidence validator is not included in these points.|

**Raw outcomes (not future estimates):**
- `node --test`: 27 discovered, **25 passed / 2 failed**. Missing/ambiguous intent throws “invalid receipt” rather than recording HOLD. Pre-COMMIT SIGKILL test child exits code 1 without signal: `fixtures/precommit-child.js` is absent from this pinned commit. Fix those separately and rerun a clean-archive suite.
- `node long.js smoke-fast --fast`, then `node long-check.js smoke-fast`: run `45dc7698-4810-40b6-9a91-881918ea4115`; `FAST_NOT_QUALIFYING`, qualifying false. 97 finalized, 109 attempts, 12 retries, 9 simulated ACK losses, 100 acknowledgments, 0 held/pending. 866.382 ms real elapsed including 538.331 ms active. Its calendar coverage of 375 trace minutes is **not** proof of any unattended hours. Fixture inputs are synthetic orders from attributed historical cadence, not received webhooks.
- `node demo.js`: logical `workflow_run_8bb77b1e-5f2f-41fe-b8d0-d6faf44468e6`, checkpoint `workflow_checkpoint_007792a0-48d3-4fb4-a8c3-05d0f0a57989`. Worker PIDs 35→98, actual SIGKILL after one local label committed; 3 attempts and 2 total labels from two intents; prior Surveyor/Investigator not finished again. New Omega execution on resume. The pilot prints the supervisor's observations after completion; never claim its summary intercepted the kill live.

**Ten-second proof:** show one committed label; have the honest supervisor result say **process killed before acknowledgment** and display the new PID, then independently query two distinct authorized intents: one row each despite redelivery. Keep the actual crash recording and separate FAST/LONG identity on screen.

**Smallest next gates:** P0: preserve viable tagged LONG on the real monotonic clock; keep exact source and artifacts; freeze 27/27 after the two corrections. P1: film actual runtime Tirion fix→exact-revision Sonar→human decision, record a genuine main gate and non-empty fixes/holds only when observable. P2: keep a single owner decision and raw evidence links in the final report; do not sensationalize a shipping/payment service or universal exactly-once guarantee. Never publish or claim final entry on this review alone.

**Follow-on, not retroactive:** Tech reports candidate corrections in `9a6ee607395ce098d2895cd96e0dbe212fdec89e`. The 25/27 result and scoring above refer only to the original R2 snapshot. A fresh independent check against the corrected commit is required before changing its own status.

**Follow-on verified:** an additional independent fresh `git archive` of `9a6ee607395ce098d2895cd96e0dbe212fdec89e`, using the same dependency-cache and Node version, ran `node --test`: **31 discovered, 31 passed, 0 failed/skip/cancelled** (9.302s). This repairs the identified test-suite gaps on the newer candidate only; it neither establishes its Sonar gate nor qualifies LONG.
