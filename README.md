<div align="center">

<img src="docs/retryledger.svg" width="76" height="76" alt="RetryLedger logo">

# RetryLedger

**Crash a worker after it creates a shipping label. Prove the retry ships only once.**

[![Release checks](https://github.com/wiz-abhi/NightShift/actions/workflows/release-checks.yml/badge.svg?branch=main)](https://github.com/wiz-abhi/NightShift/actions/workflows/release-checks.yml)
[![Quality gate](https://sonarcloud.io/api/project_badges/measure?project=wiz-abhi_NightShift&metric=alert_status)](https://sonarcloud.io/project/overview?id=wiz-abhi_NightShift)
[![Node.js](https://img.shields.io/badge/Node.js-22.18%2B-287A49?logo=nodedotjs&logoColor=white)](package.json)
[![MIT](https://img.shields.io/badge/license-MIT-101b30)](LICENSE)

[Download dashboard](https://raw.githubusercontent.com/wiz-abhi/NightShift/main/docs/dashboard.html) | [Watch the demo](https://youtu.be/HiDSv4dwsAI) · [Morning report](runs/dac85a18-0021-470a-8a94-4e61b8451920/morning.md) · [Run log](runs/dac85a18-0021-470a-8a94-4e61b8451920/events.jsonl) · [Documentation](docs/README.md)

</div>

A queue can deliver the same job twice if a worker dies before acknowledging it. Rejecting every repeat order creates a second bug. A customer who genuinely needs another shipment loses it.

RetryLedger lets developers rehearse both cases locally. Omega restores the workflow from a checkpoint, and an independent verifier counts the labels in SQLite. The orders and labels are fixtures. No carrier receives a request.

## Explore the run

The submitted build is preserved at [the submitted commit](https://github.com/wiz-abhi/NightShift/tree/bf86baae3e86de1e48dbd0de9d8ef936d641f903). Save the [interactive HTML report](docs/dashboard.html?raw=true) and open it locally to explore all 12 retry incidents without installing anything. The features below were added after the overnight run. Use Node.js 22.18+ and run `npm ci` in this checkout.

```bash
run=runs/dac85a18-0021-470a-8a94-4e61b8451920
npm run ledger -- report "$run" dashboard.html
npm run ledger -- evaluate "$run"
npm run ledger -- benchmark --iterations 3 --workers 4
```

Open the [standalone dashboard](tools/report/DASHBOARD.md) locally. To inspect a fresh offline run, use `npm run ledger -- replay my-replay` followed by `npm run ledger -- report my-replay replay.html`. Choose new output names for each run. The [SQLite adapter](src/adapters/README.md) shows how to apply the same retry policy to an inventory job.

[CLI and evidence guide](docs/guides/V2.md) · [Recovery benchmark](benchmarks/README.md)

## Try the crash test first

Use Linux or Ubuntu on WSL2 with Git, npm and Node.js 22.18 or newer. The demo needs no API keys or model downloads.

```bash
git clone https://github.com/wiz-abhi/NightShift.git
cd NightShift
npm ci
node demo.js --live > crash.json
```

Watch for a `SIGKILL` after the first label commits. A new worker resumes at `Remediator`. Open `crash.json` and compare the three attempt IDs. The first two match, the third is new, and **two labels** survive. Run `npm test` for the regression suite.

## Overnight results

The [Night Shift](https://www.wemakedevs.org/hackathons/nightshift) watch passed its [independent checks](runs/dac85a18-0021-470a-8a94-4e61b8451920/verified.json). The demo was recorded while the watch was running. The final results below supersede its progress screen.

| Measure | Observed |
|---|---|
| Elapsed time | 6h 15m, including 9.95 seconds of active batch processing |
| Order outcomes | 97 finalized, 0 held, 0 pending |
| Deliveries | 109 attempts, 12 retries, 9 simulated lost acknowledgements |
| Hourly heartbeats | 6 of 6 verified |
| Cloud reviews | 10 Groq classifications and 2 Gemini decisions passed validation |

The watch replayed historical arrival intervals with synthetic failures. Most elapsed time was spent waiting for scheduled orders. The crash test ran separately. An [earlier attempt](https://github.com/wiz-abhi/NightShift/blob/781965adf2851d7048d9945dc62fd93704c68753/runs/2e48c6fe-cd04-4df3-bbc7-caa3c255b5c5/INTERRUPTED.md) stopped reporting after 46m 02s.

[Executed source](https://github.com/wiz-abhi/NightShift/tree/9cf8b2c7051294d544b0a831ee2fe4a7a4962ed4) · [Published evidence](https://github.com/wiz-abhi/NightShift/tree/deda08b1a7705b17051fe0a66299a753bd172d4b/runs/dac85a18-0021-470a-8a94-4e61b8451920) · [Sonar analysis for the executed source](https://sonarcloud.io/api/qualitygates/project_status?analysisId=781dd408-2fd0-4645-a14a-3caa3303c4ea)

## How it works

```mermaid
flowchart LR
  Gate[SonarQube gate for the Git revision] -->|Pass| Omega[Omega workflow]
  Omega --> Store[(SQLite labels)]
  Omega --> Journal[Checkpoint and event log]
  Store --> Verify[Independent verifier]
  Journal --> Verify
  Verify --> Report[Morning report]
  Verify --> Review[Sampled AI reviews]
  Review --> Report
```

- **Recovery** uses Omega checkpoints to skip completed steps. The label store protects each shipment intent if a delivery repeats.
- **Review** uses local Qwen for receipt inspection and handover advice. Optional Groq and Gemini calls offer second opinions. A valid cloud answer can coexist with a local abstention. Models cannot issue labels. See [model limitations](research/local-model-limitations.md).
- **Source quality** uses an Omega tool to check SonarQube for the exact commit before admission. Developers initiated the Tirion fixes in [PR #1](https://github.com/wiz-abhi/NightShift/commit/bc95d1f) and [PR #7](https://github.com/wiz-abhi/NightShift/commit/80da59f). The watch cannot patch or merge code. See [contribution history](docs/guides/PROVENANCE.md).

## Run another scenario

For an accelerated offline replay, choose an unused directory name directly under the repository root.

```bash
npm run long -- replay-fast --fast
npm run check:long -- replay-fast
```

For real inference or the 375-minute integrated watch, follow the [operator guide](docs/guides/RUN-MODES.md). The plain `long` command runs only the deterministic trace.

## Repository map

| Location | Contents |
|---|---|
| [Crash demo](demo.js) · [Supervisor](src/supervisor.js) · [Worker](src/worker.js) | Process termination, restart and workflow execution |
| [Trace](long.js) · [Watch](triage-watch.mjs) · [Checker](triage-watch-check.mjs) | Scheduling, observation and evidence verification |
| [triage](triage/) · [handover](handover/) · [gate](gate/) | Model roles and source admission |
| [tools](tools/) · [test](test/) | Launchers, reports, independent controls and tests |
| [data](data/) · [fixtures](fixtures/) · [research](research/) | Arrival trace, test inputs and design studies |
| [runs](runs/) · [docs](docs/) | Published evidence, guides, submission and planning history |

## License

[MIT](LICENSE) for the software. The adapted UCI Online Retail arrival trace is CC BY 4.0. See [data attribution](data/ATTRIBUTION.md).
