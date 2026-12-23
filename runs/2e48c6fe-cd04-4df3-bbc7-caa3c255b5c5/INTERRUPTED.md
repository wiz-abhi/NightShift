# Interrupted/unqualified: first wall attempt

**This run is not a valid six-hour entry.** The immutable [start receipt](START.md) remains genuine, but the expected 375-minute completion is no longer an active ETA. A separately authorized attempt must start at minute zero, with a fresh run ID. No restart, repair of old logs, or addition of separate attempts is permitted.

| Independent read-only observation | Last retained evidence |
|---|---|
| Canonical source / start | `7dfa942a424d2a481941bbf6defed0779ffd153d` / 2026-12-23 05:33:55.106 UTC (11:03:55.106 IST) |
| Work log | seq 226, `batch-drained`, offset 43 min, 06:16:55.176 UTC (11:46:55.176 IST) |
| Model/heartbeat journal | seq 98, heartbeat, elapsed 46.04 min, 06:19:57.250 UTC (11:49:57.250 IST) |
| Check at 06:42:53 UTC / 12:12:53 IST | No later rows, minute-66 and 68 arrivals missing, final summary empty and no exit marker; ten effects/eleven delivery attempts had been observed earlier. |

The released checker requires no heartbeat gap over 90s. More than twenty minutes had passed without another heartbeat, and the minute-66 batch was beyond its processing window. The exact OS/cloud termination cause was not established from this read-only observation. Caller/task ID loss alone is not proof of where or how a process stopped. No input was sent to the run, no traces were changed and no resume was attempted. The guarded source admission, local model handoff, clean tests and separate reproducible crash test remain valid individually; none substitute for the uninterrupted six-hour rule. Public notebook/VM options are still contingency designs unless separately launched and verified.
