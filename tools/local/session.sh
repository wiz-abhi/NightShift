#!/usr/bin/env bash
# A single foreground session. Never resume or overwrite an interrupted watch.
set -euo pipefail
umask 077
unset RETRYLEDGER_CLOUD
if [[ ${4:-} == cloud ]]; then
  IFS= read -r credentials
  export RETRYLEDGER_CLOUD=1
fi
root=$(realpath -e -- "${1:?missing Linux workspace}")
sha=${2:?missing expected public SHA}
case ${3:-} in
  fast) flags=(--fast-local @CONFIG@ --source-gate) ;;
  wall) flags=(--wall-local @CONFIG@) ;;
  *) echo 'Expected fast or wall' >&2; exit 64 ;;
esac
export PATH="$root/node-v22.22.2-linux-x64/bin:/usr/bin:/bin"
cd "$root/public-main"
[[ $sha =~ ^[a-f0-9]{40}$ && $(git rev-parse HEAD) == "$sha" ]] || exit 65
status=$(git status --porcelain)
[[ -z $status ]] || { echo 'Dirty checkout' >&2; exit 65; }
session=$(mktemp -d "$root/$3-XXXXXXXX")
echo "Evidence directory: $session"
trap 'result=$?; printf "%s exit=%s\n" "$(date -u +%FT%TZ)" "$result" > "$session/exit.txt"' EXIT
node tools/ops/wall-preflight.mjs "$root/assets" "$sha" "$session/startup" "$session/watch" | tee "$session/preflight.json"
node gate/exact-sonar.mjs "$sha" | tee "$session/admission.json"
bash tools/local/watch-local.sh "$root/assets" "$PWD" "$sha" "$session/startup" -- \
  node triage-watch.mjs "$session/watch" "${flags[@]}" <<< "${credentials:-}" 2>&1 | tee "$session/watch.log"
unset credentials
node triage-watch-check.mjs "$session/watch" --source-gate | tee "$session/verified.json"
(
  cd "$session"
  node -e 'console.log(JSON.stringify(require("./verified.json").trace))' > trace.json
  node "$root/public-main/tools/report/morning.mjs" --summary trace.json > morning.md
  if [[ -f cloud.jsonl ]]; then
    node "$root/public-main/tools/report/cloud.mjs" >> morning.md
  fi
  # Derived views must never replace the verifier verdict or the raw journal.
  node "$root/public-main/tools/report/dashboard.mjs" . dashboard.html ||
    echo 'Dashboard unavailable. Keep verified.json and regenerate the report separately.' >&2
  if evaluation=$(node "$root/public-main/bin/retryledger.mjs" evaluate .); then
    printf '%s\n' "$evaluation" > evaluation.json
  else
    echo 'Evaluation unavailable. Inspect the watch and cloud receipts.' >&2
  fi
)
