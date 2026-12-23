import assert from 'node:assert/strict';
import { writeSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { openSink } from '../src/sink.js';

// Intercept only this child's COMMIT: use the real handler and die with its writes pending.
const exec = DatabaseSync.prototype.exec;
DatabaseSync.prototype.exec = function (sql) {
  if (sql !== 'COMMIT') return exec.call(this, sql);
  assert.equal(this.prepare('SELECT count(*) AS n FROM labels').get().n, 1);
  assert.equal(this.prepare('SELECT count(*) AS n FROM envelopes').get().n, 1);
  writeSync(1, 'pending label and envelope before COMMIT\n');
  process.kill(process.pid, 'SIGKILL');
  // Never reach COMMIT even if signal delivery is delayed.
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0);
};

const sink = openSink('business.db');
sink.receive(JSON.parse(process.argv[2]));
throw new Error('pre-commit fixture unexpectedly returned');
