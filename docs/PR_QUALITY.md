# Public PR quality review

With the repository's pinned Omega packages installed on Node 22.18 or later, run externally:

```sh
node tools/review/pr-quality.mjs 6 52f10d4fea04d82c77bf78488faa80763ff6e470
```

PR 6 is an example, not a live result. An actual run must be performed externally. Historic green checks or merged PRs do not prove that a candidate is current and open. Supply a positive decimal PR number and its exact 40-character lowercase hexadecimal head SHA.

The CLI prints one JSON receipt. `PASS` (exit 0) means the observations agreed during this run only. `HOLD` (nonzero) means evidence was negative, incomplete, inconsistent or unavailable. A successful workflow can still report HOLD. Recheck after changes or transient disagreement. This tool never merges, grants permanent authorization or approves private repairs.

One native Omega tool checks the open same-repository PR against `wiz-abhi/NightShift` main, the complete latest check list and the unique trusted SonarCloud app check for that SHA and dashboard. It compares the `wiz-abhi_NightShift` PR row and separate project gate, requiring nonempty passing conditions with none ignored. A PR record UUID is not an analysis ID. The final GitHub read revalidates the PR before PASS; these independent reads are not an atomic snapshot. Only a successful runner result matching the event run ID and exactly one tool invocation releases the observation.

Only public anonymous HTTPS GETs to `api.github.com` and `sonarcloud.io` are used. No tokens, redirects, raw pages, exception details or sponsor content belong in receipts. Responses are limited to 512 KiB each, including streamed bytes, with a shared 75-second deadline. Keep private material out of inputs. Offline fixtures in `test/pr-quality.test.js` substitute only the HTTP transport, not Omega; they cannot establish live provider status.
