# Read a watch without touching it

From the checkout root, save the absolute script path before changing directories. Replace the example watch path with the trusted directory you selected. The subshell leaves your checkout directory unchanged.

```sh
status_script="$(pwd -P)/tools/ops/status.mjs"
(cd /absolute/path/to/watch && node "$status_script")
```

The CLI takes no arguments. It reads only from the OS working directory, not from a path argument or environment variable.

Use the **integrated watch output**, not its startup folder or the deterministic trace alone (e.g. `watch-01`, not `watch-01/trace`). It does not need npm packages, network, an API key, model, SQLite access or a running process. It reads a single bounded snapshot, prints a small JSON object and exits. It never starts, resumes, changes or stops a job; it does not inspect processes, read model prompts or send a health check. A fresh read might differ while the original writer appends.

|State|What the files establish|
|---|---|
|NOT_STARTED|Directory absent or no recognized entrance artifacts. Not a claim about a process elsewhere.|
|HELD|`ENTRANCE_REJECTED` means a recorded entrance hold with no watch journal or trace. `UNSUPPORTED_WATCH_SCHEMA` means the reader cannot interpret the numeric schema; it establishes neither upstream rejection nor whether a run started.|
|ACTIVE|A complete linked start, trace and heartbeat are recorded, and the last heartbeat is at most 90 seconds old. This **does not establish that a process is alive now.**|
|STALE|Latest heartbeat (or watch start if none) is over 90 seconds old without a recorded stop. The cause is unknown.|
|INCOMPLETE|Missing start, inconsistent links, unavailable provider, historical gap over 90s, unsupported snapshot or invalid inputs. A recent later heartbeat does not erase a past gap.|
|ENDED_UNVERIFIED|Both journals record a matching close, but this utility did not independently verify effects, full liveness, model calls, all inputs, or Sonar. Use the release’s independent checker on its original host and paths.|

Fields include the pinned source SHA and **recorded** main-source admission, the trace run ID, watch and trace start UTCs, latest heartbeat/time since heartbeat, and the latest recorded drained trace minute (0–375). No data means null. Every state returns `qualification: NOT_VERIFIED`. No state means “go”, “private patch approved”, “safe to deliver again”, or “eligible”. Never add elapsed time from a replacement attempt. The gap rule and heartbeat age refer to persisted observations, not healthy/unhealthy CPU time.

A trusted, owner-controlled Linux directory is required. The reader uses only four fixed names: `watch.json`, `triage.jsonl`, `trace/manifest.json` and `trace/events.jsonl`. Only owned regular single-link files under canonical directories are accepted. Large inputs, malformed complete lines and unsafe filesystem entries produce a bounded reason, not the filename, exception, PID, process data or underlying provider text. Caps: 64 KiB per small JSON or journal line, 16 MiB per journal and 80k rows. A not-yet-newline-terminated last journal record is ignored, even when UTF-8 is incomplete; `partialTail: true` flags that fact. Re-read after the append completes. A malformed **terminated** line fails closed. The four reads are not an atomic filesystem transaction. Inconsistent snapshots may return INCOMPLETE even during an honest active write; do not delete or repair the source.

Extracting the four complete, unmodified files locally, in exactly this relative shape, enables **status inspection only**. It does not turn private host-bound verification into portable qualification. Share the *status projection* instead of raw directories that can contain machine identifiers. It is not signed or tamperproof; a privileged writer can manufacture a self-consistent account. CLI exit: 0 for ACTIVE or ENDED_UNVERIFIED, 1 for all other states, 2 for usage; zero is not acceptance.

Example from an offline copy of the actual interrupted 7dfa942a attempt: source admission recorded PASS, original trace run ID `2e48c6fe-cd04-4df3-bbc7-caa3c255b5c5`, trace started 05:33:55.106 UTC, last heartbeat 06:19:57.250 UTC, last drained minute 43, state STALE. This is evidence of **where the record stopped**, not why the host stopped producing evidence.

Astra-authored operator support. [Full watch semantics](TRIAGE-WATCH.md) · [Independent main-source gate](../../gate/exact-sonar.mjs).

No status from this tool certifies the submission.
