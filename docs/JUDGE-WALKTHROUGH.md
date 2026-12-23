# RetryLedger recording plan (2m 50s)

**Core hook:** *A worker creates a shipping label, then dies before acknowledging the order. The queue redelivers it. Would you ship twice?*

Film from a disposable clean Linux clone after `npm ci`. Put exports outside the checkout. Use genuine footage, label cuts and hide credentials. Record the independent crash test without disturbing the unattended watch.

| Time | What to show | Voiceover / what to explain |
|---|---|---|
| 0:00–0:15 | Title slide or terminal banner with one order, one label, a dropped ACK, and a retry | "A worker creates a shipping label, then dies before acknowledging the order. The queue delivers it again. Should we ship twice? Deduplicating by order ID alone would drop a legitimate second order. RetryLedger checks the actual stored effects—not just the worker's success message. All orders and labels are local fixtures." |
| 0:15–0:38 | [Red Sonar check](https://github.com/wiz-abhi/NightShift/runs/158413009301) → [Tirion fix](https://github.com/wiz-abhi/NightShift/commit/80da59f) → [green PR check](https://github.com/wiz-abhi/NightShift/runs/158416429781) → exact `main` Sonar gate (`9cf8b2c`) | "SonarQube caught a critical sorting issue. Tirion fixed it in PR #1, turning the check green. Before any unattended watch starts, Omega calls the exact-SHA SonarQube gate and refuses admission if the revision isn't green. That Tirion fix was human-initiated—we don't claim autonomous runtime repair yet." |
| 0:38–1:15 | Run `node demo.js --live` uncut in a clean terminal, then inspect the JSON receipt | "Now watch a real process kill. PID 1 creates one shipping label and dies with SIGKILL before acknowledging. When a new worker PID resumes from the durable Omega checkpoint, it handles the retry without duplicating the first label—and still creates the genuine second label. Three delivery attempts, two labels, zero repeated completed steps." |
| 1:15–1:42 | Hybrid AI architecture diagram / log showing Groq (`openai/gpt-oss-20b`), Gemini (`gemini-2.5-flash-lite`), and local Qwen2.5-0.5B fallback | "For sampled observations, we combine local Qwen2.5 with cloud second opinions: Groq GPT-OSS 20B as the Receipt Inspector and Gemini 2.5 Flash Lite as the Handover Editor. Every answer is constrained to a fixed vocabulary and checked against SQLite—no model can create a label or override stored evidence." |
| 1:42–2:08 | Show one linked inspector + editor observation from the verified watch (`triage.jsonl` + `cloud.jsonl`) | "Here's an actual sampled event going through the independent material check, plus its cloud second opinion. If a cloud provider is unavailable or disagrees, RetryLedger records the disagreement and keeps the local Omega workflow and SQLite check authoritative." |
| 2:08–2:30 | Show the real 6h+ `WALL_LOCAL` run start, heartbeats, minute-375 drain, exit code, and `triage-watch-check.mjs` verdict | "Our unattended wall-clock watch ran on commit `9cf8b2c` for 375 real minutes plus drain, with zero held and zero pending effects. We report measured elapsed, active, and idle time separately—and never mix FAST or CRASH time into the six-hour run." |
| 2:30–2:50 | Morning handover (`morning.md`) with the maintainer's decision first + cloud opinions table + repo/Sonar links | "By morning, the maintainer sees the decision first, backed by reconciled counts, cloud second opinions, and direct links to GitHub, SonarQube Cloud, and the timestamped run log. Check out RetryLedger at `github.com/wiz-abhi/NightShift`." |

## Commands for recording

Use a fresh terminal and preserve raw JSON without npm's banner.

```bash
out=$(mktemp -d)
node demo.js --live > "$out/crash.json"
cat "$out/crash.json"
node gate/exact-sonar.mjs "$(git rev-parse HEAD)"
```

For the completed unattended watch, set `WATCH` to its absolute directory (e.g. `/home/abhi/retry-review/wall-SOSfo5mJ`). Keep the full watch verdict alongside the narrower trace report.

```bash
node triage-watch-check.mjs "$WATCH/watch" --source-gate > "$out/verified.json" || exit 1
node -e 'console.log(JSON.stringify(require(process.argv[1]).trace))' "$out/verified.json" > "$out/trace.json"
node tools/report/morning.mjs --summary "$out/trace.json" --crash "$out/crash.json"
```

Check that the final cut is **at most 180 seconds** and plays when **signed out** on YouTube or Loom. Never combine FAST, CRASH, or interrupted time to claim a qualifying run.
