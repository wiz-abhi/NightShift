# Run dashboard

Generate a self-contained HTML report from a completed NightShift run.

```sh
node tools/report/dashboard.mjs RUN_DIR OUTPUT.html
```

Open the resulting file in a browser. The CLI requires a new output filename ending in `.html` and fails if the file already exists.

Place `trace.json` at the root of the run directory. The CLI looks for the event log in `events.jsonl`, `watch/trace/events.jsonl`, then `trace/events.jsonl`. A matching root-level `verified.json` adds the recorded wall-local, sampled model work, and public source gate verdicts.

The timeline groups releases and incidents by scheduled trace minute. Select an incident bar to filter by its time window. Search and filter the incident log, then expand a delivery to inspect the recorded attempts. The table groups events by delivery ordinal, so multiple retries for one delivery still produce one incident row. The summary counts come from `trace.json`.

The report opens offline and reads saved artifacts without rerunning any checker. It flags skipped log records, missing terminal records, and unusable verifier evidence. Measured elapsed duration comes from the trace summary. FAST traces remain nonqualifying. The source gate covers the revision shown in its record. Candidate approval and submission eligibility require independent checks.
