# Public pull request and main checks

The Release checks workflow checks out the **exact proposed head** (or exact pushed main SHA), prints test results and Node loaded-source coverage, and fails on any failing test. A GitHub merge-result SHA is not silently substituted. GitHub's official checkout and Node setup actions are pinned to release commit hashes. It uses a standard Ubuntu runner, an eight-minute cap, read-only repository access, no stored Git credentials, no cache and no uploaded artifacts. Dependency installation skips package scripts. The suite runs only short synthetic or local operations; this is **not** a full unattended wall test and writes no status to Sonar.

To reproduce locally on Node 24.24.0 with a clean checkout:

```sh
npm ci --ignore-scripts --no-audit --no-fund
node --test --experimental-test-coverage \
  --test-coverage-exclude='**/*.test.*' \
  --test-coverage-exclude='**/node_modules/**' \
  --test-reporter=tap
```

Inspect the coverage denominator: tests and dependency files are excluded; never report this as coverage of unreached files or a security audit. An absent, queued or skipped hosted check is not success. The source Sonar quality gate and independent candidate review are distinct checks. The repository does not change GitHub branch-protection settings or claim this workflow prevents merges on its own.
