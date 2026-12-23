import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { lstatSync, mkdtempSync, readdirSync, rmdirSync, symlinkSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { assertCapacity, evidenceParent, probeWrites } from './wall-preflight.mjs';

const cli = fileURLToPath(new URL('./wall-preflight.mjs', import.meta.url));

test('preflight rejects incomplete arguments', () => {
  const result = spawnSync(process.execPath, [cli, 'assets'], { encoding: 'utf8' });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /Usage:/);
});

test('evidence paths must be distinct, outside the checkout and siblings', () => {
  const parent = tmpdir();
  const startup = join(parent, 'startup');
  const watch = join(parent, 'watch');
  assert.throws(() => evidenceParent(startup, startup, parent), /distinct/);
  assert.throws(() => evidenceParent(startup, watch, parent), /outside the checkout/);
  assert.throws(() => evidenceParent(startup, join(parent, 'elsewhere', 'watch'), parent), /share an evidence parent/);
});

test('capacity checks available blocks and inodes independently', () => {
  const enough = { bavail: 262144n, bsize: 4096n, ffree: 1024n };
  assert.doesNotThrow(() => assertCapacity(enough));
  assert.throws(() => assertCapacity({ ...enough, bavail: 262143n }), /1 GiB/);
  assert.throws(() => assertCapacity({ ...enough, ffree: 1023n }), /1024 free inodes/);
});

test('Linux write probe cleans up and a dangling evidence symlink blocks reuse', {
  skip: process.platform !== 'linux' && 'requires Linux directory fsync and POSIX modes'
}, () => {
  const parent = mkdtempSync(join(tmpdir(), 'wall-preflight-test-'));
  const startup = join(parent, 'startup');
  const watch = join(parent, 'watch');
  const checkout = join(parent, 'checkout');
  try {
    assert.equal(evidenceParent(startup, watch, checkout), parent);
    probeWrites(parent);
    assert.deepEqual(readdirSync(parent), []);
    symlinkSync(join(parent, 'missing'), watch);
    assert.throws(() => evidenceParent(startup, watch, checkout), /already exists/);
    assert.ok(lstatSync(watch).isSymbolicLink());
  } finally {
    if (lstatSync(watch, { throwIfNoEntry: false })) unlinkSync(watch);
    rmdirSync(parent);
  }
});
