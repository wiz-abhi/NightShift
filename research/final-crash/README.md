# Final-source crash and recovery evidence

**Separate fault-injection run; not a WALL/6-hour run.** Public source: [wiz-abhi/NightShift at 7dfa942](https://github.com/wiz-abhi/NightShift/tree/7dfa942a424d2a481941bbf6defed0779ffd153d). The reviewer cloned the public repo over HTTPS, checked out this exact SHA detached, and installed its four locked dependencies from a cold cache. No production data, model provider, wall-clock qualifier checkout, or sidecar was used. Node v24.24.0. The disposable checkout remained clean afterwards.

| Check | Direct observation |
|---|---|
| Time (UTC) | 2026-12-23T05:37:00.804Z to 05:37:05.014Z (4.210 seconds) |
| Kill boundary | Actual child PID 45 terminated with SIGKILL after the business commit and before the acknowledgment; replacement PID 57 |
| Work identity | Logical run e8a8f917-e072-457e-9d75-cc76925a0950 continued; new native execution 5ebd07f9-6915-4648-a769-87bdd97e7e91. Raw file retains full workflow prefixes. The supervisor checks checkpoint ID, logical ID and digest on resume. |
| Finalized vs. in-flight work | input, Surveyor, Investigator finished in PID 45; only Remediator, Verifier, final finished in PID 57. The first envelope was legitimately retried once (A,A,B). |
| Independent business effects | The verifier opens the SQLite sink via a new read-only connection; it verified one matching label before recovery and exactly two expected labels/two envelopes afterwards, with no holds. Not just a count from the workflow log. The demo disposes of this synthetic DB; we retained stdout, not the database. |
| Opposite boundary | A separate, newly executed regression actually killed a transaction before COMMIT; it verified that the pending label/envelope rolled back and retry created the effect. 1/1 passed, no skips. |

[Raw unchanged demo JSON](crash.json) · [Before-COMMIT TAP](before-commit.tap) · [SHA-256 manifest](SHA256SUMS). All IDs are generated synthetic workflow, checkpoint, or event IDs. No source/net changes or manual 'resume' injections. The observer executed the demo once; the supervisor performed recovery itself. This demonstrates controlled local crash recovery, not production delivery guarantees or uninterrupted endurance.

## Judge replay

Use Node ≥22.18 with npm, in a fresh directory:
```sh
git clone https://github.com/wiz-abhi/NightShift.git
cd NightShift
git checkout --detach 7dfa942a424d2a481941bbf6defed0779ffd153d
npm ci --no-audit --no-fund --ignore-scripts
node demo.js
node --test --test-reporter=tap --test-name-pattern='SIGKILL before COMMIT' test/retryledger.test.js
```

Expect different generated UUIDs/process IDs/checkpoint digest, but the same kill boundary, different worker PIDs, a new native execution, three attempts for two intents, and final labels=2/envelopes=2. The command runs entirely on local synthetic state after dependency installation.
