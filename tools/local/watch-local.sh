#!/usr/bin/env bash
# CPU Linux only; no downloads, credentials, installs or public calls. Supply local files.
set -euo pipefail; umask 077
if [[ $# -lt 6 || $5 != -- ]]; then echo "usage: watch-local.sh ASSETS CHECKOUT EXPECTED_HEAD NEW_PROOF_DIR -- COMMAND [args ... @CONFIG@]" >&2; exit 64; fi
assets=$(realpath -e -- "$1"); checkout=$(realpath -e -- "$2"); expected=$3; parent=$(realpath -e -- "$(dirname -- "$4")"); leaf=$(basename -- "$4"); shift 5
[[ "$leaf" != . && "$leaf" != .. && -n "$leaf" ]] || exit 64
proof="$parent/$leaf"; [[ "$proof" != "$checkout" && "$proof" != "$checkout/"* ]] || { echo "proof must be outside checkout" >&2; exit 64; }
head=$(git -C "$checkout" rev-parse --verify HEAD); [[ "$head" =~ ^[0-9a-f]{40}$ && "$head" == "$expected" ]] || { echo "unexpected source revision" >&2; exit 65; }
model=$(realpath -e -- "$assets/model-q4.gguf"); bin=$(realpath -e -- "$assets/runtime/llama-b13642/llama-server")
bs=cb7033cf8c2a236a31f333666e0d86d31f4abea8df2c74c1792152c455eb56a5
ms=74a4da8c9fdbcd15bd1f6d01d621410d31c6fc00986f5eb687824e7b93d7a9db
rs=2facaca94bc20f10f734bfdc1d27b031cb1f9b1f7d07b996392d109edcd4e36a
for pair in "$rs  $assets/llama-cpu.tar.gz" "$bs  $bin" "$ms  $model"; do printf '%s\n' "$pair" | sha256sum --check --status || { echo "asset digest mismatch" >&2; exit 65; }; done
python3 - <<'PY'
import socket
with socket.socket() as s:
    s.bind(('127.0.0.1',18092))   # fail on port in use; later verify actual ownership
PY
mkdir -m 700 -- "$proof"; config="$proof/sidecar.json"
"$bin" --offline -m "$model" --alias retryledger-qwen --host 127.0.0.1 --port 18092 --threads 3 --threads-batch 3 --ctx-size 2048 --parallel 1 --n-predict 8 >"$proof/server.log" 2>&1 &
pid=$!; cleanup(){ kill -- "$pid" 2>/dev/null || :; wait "$pid" 2>/dev/null || :; }; trap cleanup EXIT; trap 'exit 130' INT; trap 'exit 143' TERM
ok=0; for n in {1..60}; do kill -0 "$pid" || exit 70; if curl -fs --noproxy '*' --max-time 2 http://127.0.0.1:18092/health >/dev/null; then ok=1; break; fi; sleep 1; done
((ok)) || { echo "local model never became ready" >&2; exit 70; }
python3 - "$proof" "$bin" "$bs" "$model" "$ms" "$rs" "$pid" "$head" <<'PY'
import sys,time,json,pathlib,os
proof,binary,bs,model,ms,rs,p,head=sys.argv[1:]
proc=pathlib.Path('/proc')/p
if os.readlink(proc/'exe')!=binary: raise RuntimeError('process image mismatch')
fds={os.readlink(f) for f in (proc/'fd').iterdir() if f.exists() or f.is_symlink()}
matches=[s.split() for s in (proc/'net/tcp').read_text().splitlines()[1:] if s.split()[1]=='0100007F:46AC' and s.split()[3]=='0A']
if len(matches)!=1 or 'socket:['+matches[0][9]+']' not in fds: raise RuntimeError('local listener ownership mismatch')
if not any(line.lstrip().split(maxsplit=5)[-1]==model for line in (proc/'maps').read_text().splitlines()): raise RuntimeError('mapped model mismatch')
def save(name,value):
    with (pathlib.Path(proof)/name).open('x') as fd: fd.write(json.dumps(value,sort_keys=True)+'\n')
save('sidecar.json',{'binary':binary,'binarySha256':bs,'model':model,'pid':int(p),'sha':head})
save('startup-public.json',{'schema':1,'utc':time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime()),'pid':int(p),'sourceRevision':head,'runtimeArchiveSha256':rs,'binarySha256':bs,'modelSha256':ms,'host':'127.0.0.1','port':18092,'modelMapped':True,'listenSocketOwned':True,'offline':True,'threads':3,'maxOutputTokens':8,'observed':'startup only; not long-run proof'})
PY
export RETRYLEDGER_MODEL_CONFIG="$config"
cmd=(); for a in "$@"; do [[ "$a" != @CONFIG@ ]] || a=$config; cmd+=("$a"); done
cd -- "$checkout"; "${cmd[@]}"
