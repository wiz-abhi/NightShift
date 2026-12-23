#!/usr/bin/env node
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { inspectStatus } from '../tools/ops/status.mjs';
import { evaluate } from '../tools/report/evaluate.mjs';

const [cmd, ...args] = process.argv.slice(2);
const usage = `Usage: npm run ledger -- COMMAND [arguments]

  crash                       Kill and resume a disposable worker
  replay NEW_DIR              Accelerated offline replay
  report RUN_DIR FILE.html    Interactive report for a completed run
  evaluate RUN_DIR            Compare model receipts with stored events
  benchmark [--iterations N] [--workers N]
  status WATCH_DIR            Read a running watch without modifying it`;

function run(file, params) {
  const script = fileURLToPath(new URL('../' + file, import.meta.url));
  const result = spawnSync(process.execPath, [script, ...params], { stdio: 'inherit' });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
}

try {
  switch (cmd + '/' + args.length) {
    case 'crash/0': run('demo.js', ['--live']); break;
    case 'replay/1': {
      const { runLong } = await import('../long.js');
      const trace = await runLong(args[0], { fast: true });
      const json = JSON.stringify(trace, null, 2);
      writeFileSync(join(args[0], 'trace.json'), json + '\n', { flag: 'wx' });
      console.log(json);
      break;
    }
    case 'report/2': run('tools/report/dashboard.mjs', args); break;
    case 'evaluate/1': console.log(JSON.stringify(evaluate(args[0]), null, 2)); break;
    case 'status/1': {
      const status = inspectStatus(args[0]);
      console.log(JSON.stringify(status, null, 2));
      if (!['ACTIVE', 'ENDED_UNVERIFIED'].includes(status.state)) process.exitCode = 1;
      break;
    }
    default:
      if (cmd === 'benchmark') run('benchmarks/sqlite-recovery.mjs', args);
      else {
        console.log(usage);
        if (cmd && !['--help', '-h', 'help'].includes(cmd)) process.exitCode = 2;
      }
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
