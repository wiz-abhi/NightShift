import { setTimeout as sleep } from 'node:timers/promises';

export const LAST_MINUTE = 375;
export const WALL_MINUTE_MS = 60_000;
export const FAST_MINUTE_MS = 2;
export const SOURCES = ['data/trace.csv', 'data/ATTRIBUTION.md', 'long.js', 'long-contract.js',
  'long-check.js', 'src/sink.js', 'src/verify.js', 'src/journal.js', 'package.json', 'package-lock.json'];
export const POLICY = { ackLossEvery: 10, duplicateEvery: 15, maxAttempts: 2 };

export function parseTrace(csv) {
  const [header, ...lines] = csv.trimEnd().split(/\r?\n/);
  if (header !== 'local_order_ordinal,offset_minutes,positive_line_count' || lines.length !== 97)
    throw new Error('unexpected UCI trace shape');
  let previous = -1, total = 0;
  const rows = lines.map((line, i) => {
    if (!/^\d+,\d+,\d+$/.test(line)) throw new Error(`invalid trace row ${i + 1}`);
    const [ordinal, minute, lines] = line.split(',').map(Number);
    if (ordinal !== i + 1 || minute < previous || minute > LAST_MINUTE ||
        !Number.isSafeInteger(lines) || lines < 1) throw new Error(`invalid trace values at ${i + 1}`);
    previous = minute;
    total += lines;
    return { ordinal, minute, lines };
  });
  if (rows[0].minute !== 0 || previous !== LAST_MINUTE || total !== 2076)
    throw new Error('unexpected trace extent or line count');
  return rows;
}

// Timer wakeups are hints; all releases use absolute deadlines from a single origin.
export async function waitUntil(deadline, now, pause = sleep, signal) {
  try {
    for (let remaining; (remaining = deadline - now()) > 0; ) {
      signal?.throwIfAborted();
      await pause(Math.ceil(remaining), undefined, { signal });
    }
  } finally {
    // Keep the original cancellation reason, not the timer's generic AbortError.
    signal?.throwIfAborted();
  }
}

export class HeartbeatWriteError extends Error {
  constructor(cause) {
    super('HEARTBEAT_WRITE_FAILED', { cause });
  }
}

export function startHeartbeat(write, intervalMs) {
  const controller = new AbortController();
  const stop = () => clearInterval(timer);
  const timer = setInterval(() => {
    try { write(); }
    catch (cause) {
      stop();
      controller.abort(new HeartbeatWriteError(cause));
    }
  }, intervalMs);
  return { signal: controller.signal, stop };
}
