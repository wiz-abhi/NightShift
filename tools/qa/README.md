# Independent acceptance check (auxiliary Astra QA)

Requires Node 22.18+ with its built-in SQLite module. From the RetryLedger project root:

```sh
node tools/qa/independent-acceptance.mjs
```

No network, dependencies, cloud account, real shipments or production database required. To evaluate a separate trusted local copy, pass `--sink /path/to/sink.js`. This command imports that module as executable code. It prints one JSON report to stdout (redirect to a new file for durable evidence); exits **0 only when all eight candidate checks pass and all three incorrect writers are caught**. A missing subject, schema mismatch or other exception cannot count as a successful negative control. The report identifies the actual sink file by SHA-256. An experimental SQLite warning from Node on stderr is not a test result.

**What it proves.** Tests drive the subject exclusively through its public `openSink → receive → close` interface and, after every delivery, open a new read-only connection to observe committed SQLite effects and HOLDs. The verifier compares independent literal expectations for exact source, intent, order and item quantity, unchanged IDs of surviving rows, return dispositions, and durable HOLD reason, original material and incoming material. Eight [published, preregistered](../../research/holdouts.md) cases are covered: K1–K3, H1–H4 and H7 (22 deliveries). These cases are not secret or blind. Three explicitly synthetic broken writers (drop everything / accept everything / deduplicate by order) are tested on separate H7 states; each must fail on the expected step with a business-effect mismatch. They calibrate the verifier, not the sponsor runtime.

**Limits.** The single-SKU, local SQLite sample is intentionally bounded. A stable SQLite row ID and preserved material are observable evidence, not a guarantee of exactly-once physical delivery to an external service. This harness does not test production traffic, concurrent workers, the Sonar gate, Omega recovery, or the six-hour run. H5 and H6 are kept pending here; use separate real process-stop evidence for each. Temporary DBs are freshly created per case and removed upon completion. Save stdout before reporting.

**Provenance.** This ancillary test harness was written directly by an Astra High assistant. It was not implemented by Tirion; the tested pilot sink was. No producer verifier, expected-state builder, raw production traces or private material are imported.
