# Monitor a watch locally

From the checkout root, save the absolute script path and substitute the trusted, owner-controlled Linux directory that contains the integrated watch output.

```sh
live_script="$(pwd -P)/tools/ops/live.mjs"
(cd /absolute/path/to/watch && node "$live_script")
```

The terminal redraws every five seconds. Redirected output emits one compact JSON object per line. Each snapshot includes the UTC time of the read and the same status fields as the one-shot reader. Press Ctrl+C to end the monitor.

For a local browser view, run the same command with `--html` and open the printed address on the same machine.

```sh
(cd /absolute/path/to/watch && node "$live_script" --html)
```

The HTML page refreshes every five seconds. It uses a dynamically assigned port on `127.0.0.1` and requires no external services, scripts, or assets. Processes on the same machine can read the page. Stop the monitor with Ctrl+C to close its listener.

Both views read only the fixed status files in the operating system’s working directory. `ACTIVE` indicates a recent recorded heartbeat. Qualification always reads `NOT_VERIFIED`. See the [one-shot status guide](../../docs/guides/OPS_STATUS.md) for supported inputs and the meaning of each state.
