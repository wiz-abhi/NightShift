# Organizer technical-feedback worksheet (draft, not sent)

This is a draft for the participant to review before submitting. Record form submission only after an actual receipt. Limit claims to this project and the versions under test. Never attach OAuth output, API keys, private developer logs or account identifiers.

## Tirion — feedback based on actual use
**What worked.** Tirion produced the original local SQLite consumer, native Omega workflow, independent verification code and cadence/checkpoint tests. When SonarQube flagged default JavaScript sorting in the acceptance oracle, we asked Tirion to make a minimal comparison change without changing fixtures or expectations. The focused test still passed, and the same SonarQube issue moved from open/critical to fixed in [PR #1](https://github.com/wiz-abhi/NightShift/pull/1) (and later [PR #7](https://github.com/wiz-abhi/NightShift/pull/7) passed after a Tirion-authored fix). These were genuine recorded changes, not synthetic quality warnings.

**What broke.** When an Omega-controlled parent launched the real headless CLI in our deliberately limited environment, one invocation exited 75 without a file change. We could verify the offline faulty baseline and preserve the failure, but could not claim that request generated a repair. A subsequent wrapper check refused locally before a second dispatch. These are separate failures: neither proves that a provider quota was exhausted.

**What would help.** A first-party capability check that reports supported headless provider routing, required permissions, supported networking modes and whether a scoped invocation can be run unattended, without exposing credential values. A small public-safe session receipt that links a source-edit operation to the reviewed patch would also make submission evidence easier.

## Omega — feedback based on actual use
**What worked.** In an independent real process-stop demonstration, Omega resumed from durable checkpoints in a new OS process. The logical run survived a new execution ID, earlier completed roles were not repeated, and the separately observed SQLite effect stayed singular when the unacknowledged delivery was retried. That distinction between a workflow checkpoint and a committed business effect mattered. Omega also successfully executed the exact-SHA SonarQube admission gate workflow before launching the unattended 375-minute watch (`workflow_run_88ea1c9f-01b0-4cbe-8e0e-4c4c71fcea12` on `9cf8b2c`).

**What broke or surprised us.** Our first expectation for a checkpointed workflow omitted native input/final entries; the test failed until we checked the framework's actual trace. An optional one-shot subscription-backed model path also rejected a requested output budget before generation: the fail-closed behavior was correct, but the distinction between a supported login and a bounded usable model was easy to miss. The custody of an external side effect still needs application-level idempotency; workflow checkpointing by itself is insufficient.

**What would help.** A runnable reference showing an external idempotent effect committed, an OS kill before acknowledgement, durable resumption, and a report that separates logical-run ID, execution ID, counted attempts, completed steps and externally observed effect IDs. Provider capability discovery should explicitly identify output-budget support and relay a typed reason when a bound cannot be satisfied.

## Still to append before submission
- Final verified 6h+ run directory/ID, start/end UTC, observed effects, cloud second-opinion counts, and limitations.
- Final demo video link (YouTube or Loom, ≤3 min) and confirmation that both sponsor tools, recovery, and true timing are clearly identified.
- Do not erase earlier failures (such as the 46m02s interrupted pilot or blocked autonomous Tirion dispatch) or generalize an environmental restriction as a defect in the sponsor product.
