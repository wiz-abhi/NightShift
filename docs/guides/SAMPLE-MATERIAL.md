# What a sampled witness verifies (v3)
This is a local rehearsal with a fixed public aggregate trace, not a general-purpose webhook authenticator. For a fresh v3 watch, a receipt inspector can propose an action but cannot authorize a write. To accept the sample the checker independently:

1. Reconstructs the expected source, envelope, intent, order and SKU/unit multiset for the ordinal from the separately pinned 97-row input (see [attribution](../../data/ATTRIBUTION.md)). It binds that reference to the scoped run manifest, one issued candidate, the matching completed batch and the actual event sequence. Caller-supplied items are not accepted as authority.
2. Opens SQLite read-only. Clean/replay require the one bound effect and the scoped envelope to match exact canonical material, with no holds. A conflict requires the correct scoped original/incoming and supported reason, an existing matching original effect, and the corresponding envelope. Missing or ambiguous evidence withholds acceptance; equal row counts are insufficient.
3. After the run, compares the recorded accepted diagnostics to a fresh SQLite/reference read. Final-state checks are meaningful for this fixed trace: each injected replay addresses the same immutable local intent. The general end-of-run audit separately checks every effect.

Line values remain inside the local verifier, not in the model prompt. A standalone demo that supplies only a hand-written receipt has no independent issued authority and now returns HOLD without dispatching a model. Historical schema-2 runs remain scoped identity/order/count samples even when their separate final oracle checked actual line material. Do not use old demo numbers as v3 proof. Run `node --test test/scoped-material-v3.test.js` for the new controlled evidence, and see the operator guide for true model-backed FAST. None of this establishes six hours.

Independent engineering/QA: Astra. This change is not attributed to Tirion.
