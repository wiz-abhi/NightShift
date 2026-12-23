import { disposable, demonstrate } from './src/supervisor.js';
const live = process.argv.includes('--live');
function showCheckpoint({ pid, signal, stop, checkpoint, next, labels }) {
  console.error(`1  Worker ${pid} exited via ${signal} (${stop}). SQLite labels before restart: ${labels}`);
  console.error(`2  Restarting at ${next} from ${checkpoint}`);
}
const result = await disposable(dir => demonstrate(dir, 'crash', live ? showCheckpoint : undefined));
if (live) {
  console.error(`3  Worker ${result.resumedPid} resumed. No completed step repeated.`);
  console.error(`4  Verified ${result.attempts.length} attempts, ${result.outcomes.envelopes} envelopes, ${result.outcomes.labels} labels. Retry deduplicated, new intent preserved.`);
}
console.log(JSON.stringify(result, null, 2));
