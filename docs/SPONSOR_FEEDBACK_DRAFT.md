# Organizer technical-feedback worksheet (draft, not sent)

This is a draft for the participant to review. Record form submission only after an actual receipt. Limit claims to this project and the versions under test. Never attach OAuth output, API keys, private developer logs or account identifiers.

## Tirion — feedback based on actual use
**What worked.** Tirion produced the original local SQLite consumer, native Omega workflow, independent verification code and cadence/checkpoint tests. When Sonar flagged default JavaScript sorting in the acceptance oracle, we asked Tirion to make a minimal comparison change without changing fixtures or expectations. The focused test still passed, and the same Sonar issue moved from open/critical to fixed in [PR #1](https://github.com/wiz-abhi/NightShift/pull/1). This was a genuine recorded change, not a synthetic quality warning.

**What broke.** When an Omega-controlled parent launched the real headless CLI in our deliberately limited environment, one invocation exited 75 without a file change. We could verify the offline faulty baseline and preserve the failure, but could not claim that request generated a repair. A subsequent wrapper check refused locally before a second dispatch. These are separate failures: neither proves that a provider quota was exhausted.

**What would help.** A first-party capability check that reports supported headless provider routing, required permissions, supported networking modes and whether a scoped invocation can be run unattended, without exposing credential values. A small public-safe session receipt that links a source-edit operation to the reviewed patch would also make submission evidence easier.

## Omega — feedback based on actual use
**What worked.** In an independent real process-stop demonstration, Omega resumed from durable checkpoints in a new OS process. The logical run survived a new execution ID, earlier completed roles were not repeated, and the separately observed SQLite effect stayed singular when the unacknowledged delivery was retried. That distinction between a workflow checkpoint and a committed business effect mattered.

**What broke or surprised us.** Our first expectation for a checkpointed workflow omitted native input/final entries; the test failed until we checked the framework's actual trace. An optional one-shot subscription-backed model path also rejected a requested output budget before generation: the fail-closed behavior was correct, but the distinction between a supported login and a bounded usable model was easy to miss. The custody of an external side effect still needs application-level idempotency; workflow checkpointing by itself is insufficient.

**What would help.** A runnable reference showing an external idempotent effect committed, an OS kill before acknowledgement, durable resumption, and a report that separates logical-run ID, execution ID, counted attempts, completed steps and externally observed effect IDs. Provider capability discovery should explicitly identify output-budget support and relay a typed reason when a bound cannot be satisfied.

## Still to append before submission
- Actual final main SHA and its quality-gate analysis.
- Actual uninterrupted 6h+ run ID, source, start/end, observed effects and limitations.
- Final video link and confirmation both sponsor tools, recovery, and true timing are clearly identified.
- If a genuine new failure or model-backed path materially changes the story, add it separately. Do not erase earlier failures or generalize an environmental restriction as a defect in the sponsor product.
