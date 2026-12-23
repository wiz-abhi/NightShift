# RetryLedger morning handover

## FAST rehearsal only

**97 finalized local effects; 0 held; 0 pending.**

Run: `cc49d5a3-5c0a-4707-9e8d-803ea5391ecf`. Source: supplied offline checker export, SHA-256 `c7a896384d98611c441daab780ed53f4ea43516e46abf5b272ae4b8c9b483298`.

**What happened:** 109 delivery attempts, including 12 retries. The replay reports 9 simulated acknowledgment losses and 100 acknowledgments. These are not real customer deliveries.

**Time:** 0.77s measured elapsed (0.46s active; 0.31s idle). Last published trace offset: minute 375.

**Do not use this as six-hour evidence.** Its trace offsets describe the input schedule, not time spent unattended.

**Human follow-up:** no held or pending effects were reported in this summary. That alone does not approve a code change.

## CRASH rehearsal (separate evidence)

**The supervisor recorded SIGKILL after the local effect commit and before acknowledgment.** PID 20 was replaced by PID 32.

Run: `workflow_run_4b449417-2429-4efc-b1e1-85ca3e433532`; checkpoint: `workflow_checkpoint_2aacc5ad-9036-4988-90ed-5db88569898d`. Source: supplied crash export, SHA-256 `230d9ade411f8141a24e57a736469744096cc8cc7a0effe40eb913b67f799ae5`.

1 local effect before resume; 3 attempts in total; 2 final local labels across 2 stored envelopes.

This is an offline label-sink rehearsal. A CRASH run never contributes elapsed time to LONG. Counts here are reported by the supplied artifact; this renderer does not re-query the database.

## Release decision

**Not established here.** This view does not establish a runtime Tirion repair, an exact-revision Sonar gate, publication, or hackathon eligibility. Verify those independently before release.
