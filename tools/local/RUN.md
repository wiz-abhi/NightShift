# Reproduce the real, local Omega model sidecar

This is a **Linux x86_64 CPU** procedure for RetryLedger's bounded local workflow. The startup receipt proves that a specific process owns port 18092 and maps a specific model, **not** that the watch completed, and not that a six-hour qualifier succeeded. Archive acquisition is a separate, explicit online preparation; no runtime model downloads or cloud keys are needed.

## Prepare once, before the run

1. Use a clean checkout at the claimed **40-character** Git SHA. Install the project's pinned Node dependencies per the source README (Omega packages v1.9.0). The checkout needs its ordinary Node runtime; the sidecar additionally requires Bash, Python 3, procfs, curl, Git, sha256sum and realpath. Put downloaded files outside the repo.
2. Download [llama.cpp b13642 Ubuntu x64 release archive](https://github.com/ggml-org/llama.cpp/releases/download/b13642/llama-b13642-bin-ubuntu-x64.tar.gz) (MIT, 24,813,951 bytes) as `$ASSETS/llama-cpu.tar.gz`. Verify SHA-256 `2facaca94bc20f10f734bfdc1d27b031cb1f9b1f7d07b996392d109edcd4e36a` matching the official GitHub release, then extract into `$ASSETS/runtime`, retaining its bundled shared libraries. The resulting `runtime/llama-b13642/llama-server` must hash to `cb7033cf8c2a236a31f333666e0d86d31f4abea8df2c74c1792152c455eb56a5`.
3. Download [Qwen2.5-0.5B-Instruct Q4_K_M at pinned publisher revision](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/9217f5db79a29953eb74d5343926648285ec7e67/qwen2.5-0.5b-instruct-q4_k_m.gguf), Apache-2.0, 491,400,032 bytes, as `$ASSETS/model-q4.gguf`. Verify SHA-256 `74a4da8c9fdbcd15bd1f6d01d621410d31c6fc00986f5eb687824e7b93d7a9db` matching the publisher's LFS OID. Keep all assets under their actual paths; do not retain unsafe modified libraries.

## Run

Use an existing parent directory outside the checkout for **two new child directories** (proof and watch); the script deliberately refuses to overwrite any previous proof. Do not start a different model server beforehand. Supply the reviewed commit rather than silently selecting the working branch:

```sh
bash "$LAUNCHER" "$ASSETS" "$CHECKOUT" "$EXPECTED_SHA40" "$ABS_NEW_PROOF_DIR" -- \
  node triage-watch.mjs "$ABS_NEW_WATCH_DIR" --fast-local @CONFIG@
```

For the real >6h attempt, use the same command with `--wall-local` **instead** of `--fast-local`, on an available, uninterrupted Linux host. Keep a single foreground process. All model HTTP uses 127.0.0.1 inside the same shell/process namespace. After a run, independently use the checkout's `node triage-watch-check.mjs "$ABS_NEW_WATCH_DIR" --source-gate`; that separate checker may require approved outbound connectivity to the public Sonar service. Preserve its actual output. Do not conflate the source quality gate, local model startup, FAST evidence and wall-time success.

The supervisor requires a free port, verifies original archive/actual binary/model checksums, starts CPU inference with 3 threads and 8 output tokens, then verifies using Linux procfs that the exact spawned PID is the listener and the GGUF is mapped. It writes private `sidecar.json` (for the CLI) and sanitized `startup-public.json` (for display). It replaces literal `@CONFIG@` in a command argument without shell evaluation; alternatively the same absolute file is exported via `RETRYLEDGER_MODEL_CONFIG`. A system with restricted procfs or unexpected CPU binaries is a fail-closed environment. On shutdown, preserve the run outputs and discard the **private** log/config from public publishing. No process is left running intentionally after the requested command.

**Actual supervisor smoke (not a watch).** Startup smoke against source `ec394341fc8fb716d98e8b15b8a96075f867f218` observed the expected mapped file/listener/owned PID on 2026-12-23 05:09:27 UTC; a local child read the five-field config and returned zero. Three negative checks rejected a wrong revision (65), proof under the source checkout (64), and an already-used evidence directory (1). This does not replace a fresh qualifying source-gate check or wall run.
