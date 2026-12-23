# Final submission worksheet • ready to submit before 11:59 PM IST

The registered participant's [official Night Shift form](https://www.wemakedevs.org/hackathons/nightshift/submit) must be completed before **December 23, 2026, 11:59 PM IST**. Every entry below is backed by verified public evidence.

| # | Required field | Ready entry |
|---|---|---|
| 1 | Project title | **RetryLedger** |
| 2 | Demo URL | `https://youtu.be/HiDSv4dwsAI` (`169.8s`, ≤3 minutes, 1080p with synced captions & local TTS narration) |
| 3 | Public repository | `https://github.com/wiz-abhi/NightShift` |
| 4 | SonarQube Cloud project | `https://sonarcloud.io/project/overview?id=wiz-abhi_NightShift` (admitted run SHA: `9cf8b2c7051294d544b0a831ee2fe4a7a4962ed4`, `analysisId`: `781dd408-2fd0-4645-a14a-3caa3303c4ea`, gateStatus: `OK`) |
| 5 | Timestamped run log | `https://github.com/wiz-abhi/NightShift/blob/deda08b1a7705b17051fe0a66299a753bd172d4b/runs/dac85a18-0021-470a-8a94-4e61b8451920/events.jsonl` |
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
> - **Unattended 6h+ evidence:** Run `dac85a18-0021-470a-8a94-4e61b8451920` executed on `9cf8b2c` from `2026-12-23T10:39:23Z` to `2026-12-23T16:54:29Z` (`exit=0`, `wallLocalQualified: true`, `traceClockComplete: true`, `6/6` hourly heartbeats verified): **6h 15m 00s** elapsed (`9.95s` active; `6h 14m 50s` idle), **97 finalized, 0 held, 0 pending, 109 attempts, 12 retries, 9 simulated ackLosses, 100 acks, lastMinute: 375**. Cloud advisory second opinions (validator-accepted answers): **Groq (`openai/gpt-oss-20b`) 10/10 accepted, 0 disagreed, 0 unavailable**; **Gemini (`gemini-2.5-flash-lite`) 2/2 accepted, 0 disagreed, 0 unavailable** (note: on ordinal 97 Gemini returned `SUMMARY` while the local Qwen2.5 editor returned `ABSTAIN`). Exact-SHA SonarQube admission (`workflow_run_1646c2c5-b8af-4459-a956-d783207841ad`) & post-run recheck both returned `PASS` (`analysisId: 781dd408-2fd0-4645-a14a-3caa3303c4ea`, `SAME_ANALYSIS_AND_STATUS`). The separate process-kill test and earlier accelerated rehearsals are kept strictly separate from the 6h+ wall-clock run.

**Publication checkpoints (completed):**
1. ✅ `WALL_LOCAL` run `dac85a18-0021-470a-8a94-4e61b8451920` drained and exited `0` (`wallLocalQualified: true`).
2. ✅ Verified with `triage-watch-check.mjs --source-gate` and secret-scanned (`0` matches).
3. ✅ Generated final `morning.md` (with hardened `cloud.mjs` table) and published under `runs/dac85a18-0021-470a-8a94-4e61b8451920/` at `deda08b`.
4. ✅ GitHub CI and SonarQube Cloud green on `deda08b` (`analysisId: de8463ca-b468-4b7f-b71c-41c71e0cad7c`).
5. ✅ Demo video uploaded to YouTube (`https://youtu.be/HiDSv4dwsAI`, `169.8s`).
6. ⏳ Paste fields above into the official form, verify playback signed out, submit, and retain the organizer receipt before 11:59 PM IST.
