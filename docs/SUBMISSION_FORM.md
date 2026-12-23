# Final submission worksheet • do not submit until 6h run & video are verified

The registered participant's [official Night Shift form](https://www.wemakedevs.org/hackathons/nightshift/submit) must be completed before **December 23, 2026, 11:59 PM IST**. Fill only from the final publicly accessible evidence.

| # | Required field | Ready entry / placeholder |
|---|---|---|
| 1 | Project title | **RetryLedger** |
| 2 | Demo URL | `<YOUTUBE_OR_LOOM_URL>` — public or unlisted, **≤3 minutes**. Check playback signed out and final duration. |
| 3 | Public repository | `https://github.com/wiz-abhi/NightShift` |
| 4 | SonarQube Cloud project | `https://sonarcloud.io/project/overview?id=wiz-abhi_NightShift` (admitted run SHA: `9cf8b2c7051294d544b0a831ee2fe4a7a4962ed4`, analysisId: `781dd408-2fd0-4645-a14a-3caa3303c4ea`, gateStatus: `OK`) |
| 5 | Timestamped run log | `https://github.com/wiz-abhi/NightShift/blob/main/runs/dac85a18-0021-470a-8a94-4e61b8451920/events.jsonl` (after pushing; pin to final commit SHA if desired) |
| 6 | What the chore is / how it works | See ready draft below. |
| 7 | Integration tier | **Better** — Tirion authored core code and Sonar fixes; runtime Omega consumes the exact-SHA SonarQube Cloud quality gate and refuses admission if red. Autonomous runtime Tirion repair is **not** claimed as Best. |
| 8 | Tirion technical feedback | See [SPONSOR_FEEDBACK_DRAFT.md](SPONSOR_FEEDBACK_DRAFT.md). |
| 9 | Omega technical feedback | See [SPONSOR_FEEDBACK_DRAFT.md](SPONSOR_FEEDBACK_DRAFT.md). |

## Ready draft for Field #6 — What the chore is / how it works

> **RetryLedger** solves a classic distributed-systems failure mode: a worker creates a shipping label, dies before acknowledging the order, and the queue redelivers it. Simply deduplicating by order ID would drop a legitimate second order; trusting a worker's "success" log risks shipping twice.
>
> **How it works:**
> - **Omega orchestration & admission gate:** Before starting the unattended watch, Omega queries SonarQube Cloud for the exact Git commit SHA (`9cf8b2c`) and refuses to start unless the quality gate is `OK`. During the run, Omega drives deterministic trace roles and checkpoints state durably.
> - **Real crash recovery (separate demo):** `node demo.js --live` commits a label in SQLite, kills the worker with `SIGKILL` before acknowledgement, and resumes in a new OS PID from the durable checkpoint—producing 2 labels across 3 delivery attempts with 0 repeated completed steps.
> - **Hybrid AI verification (local + cloud second opinions):** On sampled observations across 97 local orders (adapted from UCI Online Retail arrival cadence, CC BY 4.0; all labels/drops/retries are synthetic fixtures), a local `Qwen2.5-0.5B-Instruct` model (via `llama.cpp`) runs as Receipt Inspector and Handover Editor with independent read-only SQLite material checks. In parallel, **Groq (`openai/gpt-oss-20b`)** provides an advisory Receipt Inspector second opinion and **Gemini (`gemini-2.5-flash-lite`)** provides an advisory Handover Editor second opinion using a fixed vocabulary—no model can issue labels or override stored evidence. If a cloud API fails or disagrees, the disagreement is recorded and local evidence remains authoritative.
> - **Tirion & SonarQube:** Tirion authored the core SQLite consumer, Omega workflow, independent verifier, and human-initiated fixes for real SonarQube issues ([PR #1](https://github.com/wiz-abhi/NightShift/pull/1), commit `bc95d1f`; [PR #7](https://github.com/wiz-abhi/NightShift/pull/7), commit `80da59f`).
> - **Unattended 6h+ evidence:** Run `dac85a18-0021-470a-8a94-4e61b8451920` executed on `9cf8b2c` from `2026-12-23T10:39:23Z` to `2026-12-23T16:54:29Z` (`exit=0`, `wallLocalQualified: true`, `traceClockComplete: true`, `6/6` hourly heartbeats verified): **6h 15m 00s** elapsed (`9.95s` active; `6h 14m 50s` idle), **97 finalized, 0 held, 0 pending, 109 attempts, 12 retries, 9 simulated ackLosses, 100 acks, lastMinute: 375**. Cloud advisory second opinions: **Groq (`openai/gpt-oss-20b`) 10/10 agreed, 0 disagreed, 0 unavailable**; **Gemini (`gemini-2.5-flash-lite`) 2/2 agreed, 0 disagreed, 0 unavailable**. Exact-SHA SonarQube admission & post-run recheck both returned `PASS` (`analysisId: 781dd408-2fd0-4645-a14a-3caa3303c4ea`, `SAME_ANALYSIS_AND_STATUS`). The separate process-kill test and earlier accelerated rehearsals are kept strictly separate from the 6h+ wall-clock run.

**Publication checkpoints:**
1. Wait for `wall-wHqAiVzI` (~10:24 PM IST) to drain and exit 0.
2. Run `node triage-watch-check.mjs /home/abhi/retry-review/wall-wHqAiVzI/watch --source-gate > /home/abhi/retry-review/wall-wHqAiVzI/verified.json`.
3. Generate the final `morning.md` (with the hardened `cloud.mjs` table).
4. Commit timestamped run evidence under `runs/` on `main` (preserving `9cf8b2c` as the executed SHA) and record the direct GitHub URL.
5. Record and upload the ≤180s demo video (YouTube or Loom, public/unlisted) and verify playback signed out.
6. Submit on the official form and retain the receipt before 11:59 PM IST.
