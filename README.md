# RetryLedger

> **12:13 IST, Dec 23: first wall attempt interrupted/unqualified.** [Timestamped read-only incident record](https://github.com/wiz-abhi/NightShift/blob/evidence/overnight-watch/runs/2e48c6fe-cd04-4df3-bbc7-caa3c255b5c5/INTERRUPTED.md). Last observed heartbeat 11:49:57 IST (46.04 minutes); no completed run, no 375-minute/6-hour evidence and no submission. Earlier 17:18:55 expected finish applied only to that attempt. Original source and journals preserved; no minutes can carry forward. Any replacement host requires authorization, native preflight and fresh original run ID.

A fulfillment worker commits a shipping label, then dies before acknowledging the message. When the queue delivers it again, does the customer get two labels? If they genuinely request a second label, does that one still get through?

RetryLedger lets you watch both cases against a disposable SQLite app. It uses real worker processes, a real Omega checkpoint and an independent reader of committed effects. No real orders, payments or shipments are created.

## Start here: no model or API key needed

Use a Linux host with Git, npm and Node **22.18+**. From a fresh checkout:

```sh
git clone https://github.com/wiz-abhi/NightShift.git
cd NightShift
git checkout --detach 7dfa942a424d2a481941bbf6defed0779ffd153d
npm ci
npm run demo:crash
```

**What to look for:** SIGKILL after commit, before ACK; one durable effect before restart; a new PID resuming the checkpoint; then three attempts but only two labels. One is the original intent, the other is distinct work. [First-round capture and exact outputs](https://github.com/wiz-abhi/NightShift/blob/7c7b68eb01d3d56570d97770df1c735a3dc175d3/research/round1/r1-demo-stdout.json).

[Final public launch revision: separate cold SIGKILL output](research/final-crash/crash.json) · [pre-commit rollback test](research/final-crash/before-commit.tap). A new process, not an in-process mock, retries the unacknowledged delivery.

For a larger offline check, from that same repo root:

```sh
npm test
node tools/qa/independent-acceptance.mjs
npm run long -- replay-fast --fast
npm run check:long -- replay-fast
```

Use a fresh run name; the offline checker accepts the **name of a direct child** of the repo, not an arbitrary absolute path. The ledger checker reconciles 97 orders against independently read SQLite rows; negative controls reject consumers that drop everything, accept everything, or deduplicate only by order. [Behavioral cases and limitations](tools/qa/README.md). The offline replay does not query a model, need cloud credentials or earn six-hour credit.

## What the two model roles do

The core processes 97 arrivals in 82 cohorts through four deterministic Omega steps: survey, investigate, deliver, verify. **Those are not four model calls.** The R4 watch additionally samples ten observations for a local **Receipt Inspector**. It proposes a disposition; a read-only evidence tool compares that proposal against the recorded observations and committed SQLite rows. A missing or contradictory witness cannot become a success.

At two specified samples, the separately running **Handover Editor** receives only the verified upstream receipt. It proposes an advisory; a deterministic checker validates the choice and links its new Omega workflow ID to its parent. In the exact candidate rehearsal it accepted a crosscheck on the lost-ACK observation and **withheld** the closing recommendation. Both were real model calls, but only one was an accepted advisory. Neither role may change business effects, source code or release status.

Input is a [375-minute trace](data/trace.csv) adapted from Daqing Chen’s [UCI Online Retail dataset](https://doi.org/10.24432/C5BW33), CC BY 4.0. It contains just a local ordinal, minute offset and positive line count. The dataset supplies the *cadence*, not the failures: retries, lost ACKs and labels are synthetic. [Attribution and exact transformation](data/ATTRIBUTION.md).

## Run the genuine two-role pilot

This optional path uses **Linux x86-64 CPU**, readable procfs, Bash, Python 3, curl, sha256sum, tar, a free loopback port 18092 and room for a ~491 MB model plus runtime. It does not send prompts to a cloud model. Download once into a **new** directory outside the checkout. The [tested runtime](https://github.com/ggml-org/llama.cpp/releases/tag/b13642) is MIT; the [pinned publisher model](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/tree/9217f5db79a29953eb74d5343926648285ec7e67) is Apache-2.0. The files are not redistributed here.

```bash
set -euo pipefail
CHECKOUT="$(pwd -P)"
SHA=7dfa942a424d2a481941bbf6defed0779ffd153d
test "$(git rev-parse HEAD)" = "$SHA"
RUNS="$(mktemp -d)"
ASSETS="$RUNS/assets"
mkdir -p "$ASSETS/runtime"
curl -fL 'https://github.com/ggml-org/llama.cpp/releases/download/b13642/llama-b13642-bin-ubuntu-x64.tar.gz' -o "$ASSETS/llama-cpu.tar.gz"
curl -fL 'https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/9217f5db79a29953eb74d5343926648285ec7e67/qwen2.5-0.5b-instruct-q4_k_m.gguf' -o "$ASSETS/model-q4.gguf"
(
  cd "$ASSETS"
  printf '%s\n' '2facaca94bc20f10f734bfdc1d27b031cb1f9b1f7d07b996392d109edcd4e36a  llama-cpu.tar.gz' \
    '74a4da8c9fdbcd15bd1f6d01d621410d31c6fc00986f5eb687824e7b93d7a9db  model-q4.gguf' | sha256sum -c -
  tar -xzf llama-cpu.tar.gz -C runtime
  printf '%s\n' 'cb7033cf8c2a236a31f333666e0d86d31f4abea8df2c74c1792152c455eb56a5  runtime/llama-b13642/llama-server' | sha256sum -c -
)
bash tools/local/watch-local.sh "$ASSETS" "$CHECKOUT" "$SHA" "$RUNS/pilot-startup" -- \
  node triage-watch.mjs "$RUNS/pilot" --fast-local @CONFIG@
node triage-watch-check.mjs "$RUNS/pilot"
```

Unlike the lightweight checker, the **integrated watch** takes an absolute fresh directory outside the checkout. The launcher checks the real listener, exact binary, mapped weights and source identity. Four deterministic roles and ten plus two sampled inference calls are separate counts. Read `watch.json`, `triage.jsonl` and `trace/` locally. Inspect data before sharing: these files can include local absolute paths. Publish curated receipts, **not** raw machine configs.

For an overnight run, choose durable storage (not an automatically cleaned temporary directory), supply two **new** absolute directories for startup evidence and run output, and replace `--fast-local` with `--wall-local`. The runner requires the native local model and **a green public main Sonar analysis for that exact source revision at entrance**. A HOLD exits without pretending the watch has started. Leave the same supervised foreground session and host uninterrupted for 6h15 **plus drain**. Re-run the independent checker with `--source-gate`. [Full commands and artifact meanings](TRIAGE-WATCH.md) · [CPU runtime troubleshooting](tools/local/RUN.md).

## Evidence and honest limits

| Scope | Evidence |
|---|---|
| Shipped source | [PR #4](https://github.com/wiz-abhi/NightShift/pull/4) merged to [main 7c7b68eb](https://github.com/wiz-abhi/NightShift/commit/7c7b68eb01d3d56570d97770df1c735a3dc175d3). [PR #5](https://github.com/wiz-abhi/NightShift/pull/5) then fixed the time budget for the public source-gate query. The admitted [wall-run revision 7dfa942a](https://github.com/wiz-abhi/NightShift/commit/7dfa942a424d2a481941bbf6defed0779ffd153d) passed 110/110 clean tests. The [tested candidate 46d56ce6](https://github.com/wiz-abhi/NightShift/commit/46d56ce6ca93ac5c20933732e23338225c69db55) is a separate revision. |
| Candidate rehearsal, not overnight | 109/109 tests on that candidate. FAST run `692ca646-f53f-4cd3-a8f0-16f6a3ca848f`: 8.843 seconds, 97 finalized from 109 attempts, 12 retries, 9 injected ACK losses, 0 holds/pending. Raw summary SHA-256: `03131cd0e61cb14b4736c2165f05a71ae8b0e66ae1659b1ef66251254bd9089b`. The nine trace injections are **not** nine real process kills. |
| Actual quality findings | [PR #1 before/after](https://github.com/wiz-abhi/NightShift/blob/7c7b68eb01d3d56570d97770df1c735a3dc175d3/research/round2/sonar-pr1-s2871-resolved.json), [PR #2 reanalysis](https://github.com/wiz-abhi/NightShift/blob/7c7b68eb01d3d56570d97770df1c735a3dc175d3/research/round2/pr2-81726d6-reanalysis.json). A green source analysis does **not** also approve a private patch. |
| Raw model challenge | An earlier six-case raw-input trial yielded **0/6 valid exact decisions**. A separate preregistered challenger produced six valid codes but got only **2/6** right, always answering NONE and missing all four cases requiring investigation. Verified disposition routing is not evidence of autonomous diagnosis. |
| Automatic repair | A supervised runtime Tirion attempt exited without a candidate; a later preflight stopped before dispatch. R4 does **not** auto-patch, promote or deploy. |
| Actual wall run: admission and start only | On **23 December 2026 at 11:03:55.106 IST (05:33:55.106 UTC)**, native Omega admitted main `7dfa942a` against its green Sonar analysis and started run `2e48c6fe-cd04-4df3-bbc7-caa3c255b5c5`. Start manifest SHA-256: `742b9ad0ba171f14e7b2cbe7a4737c8d89db8c409d5fdf324ff59501775082e9`. [Public evidence branch](https://github.com/wiz-abhi/NightShift/tree/evidence/overnight-watch) · [Sonar project](https://sonarcloud.io/project/overview?id=wiz-abhi_NightShift). |
| Final wall result / signed-out public video | **Not yet verified in this snapshot.** The six-hour mark is 17:03:55 IST; the last scheduled arrival is 17:18:55 IST, before final drain. A clock reaching those times does not prove completion. A final result requires matching source/run IDs, monotonic duration, active/idle time, complete journal, meaningful hourly work, observed role handoffs and independent SQLite reconciliation. Final direct journal and video URLs: pending. |

The independent reader observes one local SQLite sink, not an external carrier. Results are not a general guarantee of exactly-once delivery or faultless model judgment. The wall watcher does not resume an interrupted six-hour qualification; the separate crash demo demonstrates checkpoint recovery.

## Provenance

Official Tirion was the primary runtime coding tool. Omega 1.9.0 executes the workflow and local agents. Supporting Astra assistants contributed research, independent QA, evidence tooling and the auxiliary local inference path; those contributions are [identified separately](docs/PROVENANCE.md). [Organizer brief](https://www.wemakedevs.org/hackathons/nightshift) · [sponsor feedback worksheet, not a submission receipt](docs/SPONSOR_FEEDBACK_DRAFT.md). Original project code: [MIT](LICENSE). Trace, model and runtime retain their own licenses.
