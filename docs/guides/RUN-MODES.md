# Operator quickstart: choose the run you actually want

The fastest path is the [short crash test](../../README.md#try-the-crash-test-first); it does not use the sidecar. This page is for operators who specifically want genuine local inference or to attempt a wall-clock run.

## 1. Controlled FAST pilot (real model; never six-hour proof)

This optional path uses **Linux x86-64 CPU**, readable procfs, Bash, Python 3, curl, sha256sum, tar, a free loopback port 18092 and room for a ~491 MB model plus runtime. It does not send prompts to a cloud model. For a short pilot, start at the root of a fresh, clean checkout of the revision you chose and download into a **new** directory outside it. The [tested runtime](https://github.com/ggml-org/llama.cpp/releases/tag/b13642) is MIT; the [pinned publisher model](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/tree/9217f5db79a29953eb74d5343926648285ec7e67) is Apache-2.0. The files are not redistributed here. Before running the block, copy the full 40-character commit SHA from the chosen commit on the [public main history](https://github.com/wiz-abhi/NightShift/commits/main/) or its immutable evidence link, and export it as `EXPECTED_PUBLIC_SHA`. Do not derive that expected value from the local checkout: the comparison is meant to catch testing the wrong branch. Use a fresh clone for a WALL run, and verify a current main-branch Sonar analysis binds the chosen commit; a historical green for another SHA does not qualify.

```bash
set -euo pipefail
CHECKOUT="$(pwd -P)"
SHA="$(git rev-parse --verify HEAD)"
: "${EXPECTED_PUBLIC_SHA:?Set EXPECTED_PUBLIC_SHA to the independently selected public commit}"
[[ "$EXPECTED_PUBLIC_SHA" =~ ^[0-9a-f]{40}$ ]] && [[ "$SHA" == "$EXPECTED_PUBLIC_SHA" ]] || { echo "Wrong checkout or invalid expected SHA" >&2; exit 1; }
[[ -z "$(git status --porcelain)" ]] || { echo "Use a clean checkout" >&2; exit 1; }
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


The first directory given to the wrapper is a verified asset directory; the startup evidence directory and the actual run directory are distinct and must both be new. The wrapper substitutes its generated sidecar configuration for the literal `@CONFIG@` argument. If using an environment proxy, keep the loopback exclusions documented in the [watch contract](TRIAGE-WATCH.md). The first pilot does not query public Sonar by default: use a fresh run with `--source-gate` appended to the FAST command if testing source admission.

## 2. A bounded WALL attempt (Linux on a durable, supervised host)

**Do not start the 375-minute run just to check the demo.** Plain `npm run long` is a deterministic no-model path. For the integrated version, move beyond the temporary pilot: retain the verified assets at their stable canonical paths and choose storage that survives your terminal and will not be cleaned. From the same immutable checkout, in Bash, with `ASSETS`, `SHA`, and `CHECKOUT` as above:

```bash
# Set WALL_PARENT to an EXISTING, private, durable absolute directory outside the repo.
: "${WALL_PARENT:?Set WALL_PARENT to your durable absolute directory first}"
WALL_PARENT="$(cd "$WALL_PARENT" && pwd -P)"
test "$(git rev-parse --verify HEAD)" = "$SHA" && test "$SHA" = "$EXPECTED_PUBLIC_SHA" || exit 1
test -z "$(git status --porcelain)" || exit 1
test ! -e "$WALL_PARENT/startup-01" && test ! -e "$WALL_PARENT/watch-01" || exit 1
bash tools/local/watch-local.sh "$ASSETS" "$CHECKOUT" "$SHA" "$WALL_PARENT/startup-01" -- \
  node triage-watch.mjs "$WALL_PARENT/watch-01" --wall-local @CONFIG@
# Run only after exit. Rechecks the same source SHA; does not retroactively admit the run.
node triage-watch-check.mjs "$WALL_PARENT/watch-01" --source-gate
```

Keep parent, sidecar and network namespace alive for **6h15 plus final drain**, not just until the first six hours elapse. Prefer a supervised host that records independent process exit, machine uptime and disk status. An organizer’s qualifying decision is not made by the local CLI.

|What you see|What to do and what NOT to claim|
|---|---|
|Source gate unknown/red or sidecar identity unavailable|Read entrance hold in `watch.json`; a negative exit is intentional. Correct prerequisites and start a **fresh** directory. Never substitute another SHA or green PR for the required main analysis.|
|Raw watch present, no new heartbeat or later expected work|Leave original untouched. Preserve last UTC, trace ordinal and any actual exit; do **not** invent a cause or sign off the time. Clock-only totals do not verify work.|
|Wall attempt interrupted|Never resume that schedule for a continuous-time claim or add elapsed times together. A new attempt gets a new directory, clock and receipts. The separate CRASH checkpoint proves something narrower.|
|Checker fails after files were moved|Check schema and source first. A **closed schema-3** complete copy is supported at a new canonical path with the exact pinned source; **schema-2 native** attempts require original absolute paths and historical checkout (offline-only attempts have no native path binding). Never substitute a public redacted projection for the complete artifact. See [portable verification](PORTABLE_EVIDENCE.md).|
|Private repair/candidate not approved|Report exactly that. A recognized model response, witnessed effect or green public source gate does not grant approval to change code.|

Publish only reviewed projections; raw runs may contain absolute paths, host/process fields or provider details. The tool neither signs the host nor proves general exactly-once effects in a third-party service. [Local supervisor and troubleshooting](../../tools/local/RUN.md) · [Artifact semantics and honest limitations](TRIAGE-WATCH.md) · [Independent oracle cases](../../tools/qa/README.md).

Supporting runbook assembled by Astra from the frozen implementation and operator records; not a Tirion edit or evidence of a completed overnight run.

For a non-authoritative single-read snapshot, use [operator status](OPS_STATUS.md); an unsupported numeric watch schema is held locally (`UNSUPPORTED_WATCH_SCHEMA`), not a verdict that the original runner refused admission. For a definitive closed-file review use the native checker and [schema-specific portability](PORTABLE_EVIDENCE.md). Understand the [v3 scoped material witness](SAMPLE-MATERIAL.md) before interpreting the ten inspector slots. [Public PR review](PR_QUALITY.md) and [CI](CI.md) check proposed revisions; both are separate from WALL source admission and from six-hour evidence.

The historical filename `node triage/live-smoke.mjs` now runs only a **synthetic negative control**, with no arguments. Its self-authored clean/replay/conflict examples have no independently issued trace material and must return HOLD without any model call. A passing result is evidence of refusal, not inference or six-hour proof. Use the FAST local instructions above to see genuine model work.

## Windows with Ubuntu WSL2

The optional [PowerShell launcher](../../tools/local/watch-wsl.ps1) expects a Linux workspace containing a clean public-main clone named `public-main` with dependencies installed, the verified `assets` directory above and Node in `node-v22.22.2-linux-x64/bin`. Use an absolute Linux path without spaces. The Ubuntu system clock must report synchronization through timedatectl. Keep the machine plugged in, lid open and the dedicated terminal running. The temporary Windows sleep request cannot prevent a reboot, manual sleep or power loss.

```powershell
.\tools\local\watch-wsl.ps1 -Root /home/yourname/retry-review -ExpectedSha $ExpectedPublicSha
```

This defaults to a FAST rehearsal. Only append `-Wall` for an intentional qualifying attempt. Each invocation creates a new private directory, probes disk writes and capacity, checks runtime dependencies and model hashes, verifies Sonar admission and runs the independent checker after completion. An exit receipt describes the wrapper process only. Missing exit evidence remains unknown. See the [recording plan](../submission/JUDGE-WALKTHROUGH.md) for the separate demo.

## Optional cloud second opinions

Add `-Cloud` to the Windows launcher for Groq inspection and Gemini editorial review. The launcher reads `GROQ_API_KEY` and `GEMINI_API_KEY` from Windows user variables or the current process. Supply at least one. Never commit keys. The launcher pipes credentials to WSL through standard input. The default launcher makes no cloud inference requests.

Only verified samples are eligible. Groq receives synthetic disposition words at up to ten observations. At ordinals 10 and 97 Gemini receives those words and a checked classification. No database rows, IDs or free-form order data are included. The fixed models are Groq openai/gpt-oss-20b and Gemini 2.5 Flash Lite. Provider quotas and billing apply. There are no cloud retries. Each request has an eight-second timeout.

The local Omega workflow and independent SQLite check always run. An absent key, malformed answer, disagreement or outage leaves the local result in place. Cloud calls run in a separate advisory queue with no write access to business actions. The private session contains cloud.jsonl beside the watch, with bounded decisions and status codes. The morning report summarizes the observations that match the verified trace. This supplementary log is self-reported, outside the qualifying evidence and does not authenticate provider usage.
