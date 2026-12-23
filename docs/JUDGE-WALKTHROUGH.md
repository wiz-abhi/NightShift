# RetryLedger recording plan (2m 50s)

Film from a disposable clean Linux clone after npm ci. Put exports outside the checkout. Use genuine footage, label cuts and hide credentials. Record the independent crash test without disturbing the unattended watch.

| Time | What to show | What to explain |
|---|---|---|
| 0:00–0:15 | A label, a lost acknowledgement, a redelivery | Would you ship twice? Deduplicating by order alone also drops a legitimate second shipment. All effects here are local fixtures. |
| 0:15–0:38 | Actual Tirion editing footage, the [red check](https://github.com/wiz-abhi/NightShift/runs/158413009301), its [correction](https://github.com/wiz-abhi/NightShift/runs/158416429781) and the submitted SHA's green Sonar gate | Omega can refuse admission. The demonstrated Tirion fix was human initiated. A Git diff alone does not show Tirion in use. |
| 0:38–1:15 | Run the live crash command below without cuts. Open the receipt. | SIGKILL after commit, one label before restart, the next Omega step, a different PID, three attempts and two labels. Compare event IDs. |
| 1:15–1:40 | Open the watch journal and SQLite verification for one retry and one new intent | Which action was repeated? Which effect was preserved? Explain why worker success alone is insufficient. |
| 1:40–2:08 | Show a linked inspector and editor observation from the verified model run | Follow one proposal through the independent material check. Show any abstention. The editor cannot issue a label. |
| 2:08–2:28 | Show the actual WALL start, heartbeats, minute-375 drain, exit and final checker verdict | State measured duration, active and idle time separately. If absent, show the interruption and mark this as a rehearsal. |
| 2:28–2:50 | Morning handover and direct public evidence links | State the action required, counts and remaining uncertainty. Close on the repository URL. |

Use a fresh terminal and preserve raw JSON without npm's banner.

```bash
out=$(mktemp -d)
node demo.js --live > "$out/crash.json"
cat "$out/crash.json"
node gate/exact-sonar.mjs "$(git rev-parse HEAD)"
```

For a completed watch set WATCH to its absolute directory. Keep the full watch verdict alongside the narrower trace report.

```bash
node triage-watch-check.mjs "$WATCH" --source-gate > "$out/verified.json" || exit 1
node -e 'console.log(JSON.stringify(require(process.argv[1]).trace))' "$out/verified.json" > "$out/trace.json"
node tools/report/morning.mjs --summary "$out/trace.json" --crash "$out/crash.json"
```

Check the final cut is at most 180 seconds and plays signed out. Never combine FAST, CRASH or interrupted time to claim a qualifying run.
