import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  accessSync, closeSync, constants, fsyncSync, lstatSync, mkdtempSync, openSync,
  readFileSync, realpathSync, rmdirSync, statfsSync, unlinkSync, writeFileSync
} from 'node:fs';
import { basename, dirname, isAbsolute, join, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const MIN_FREE_BYTES = 1024n ** 3n;
const MIN_FREE_INODES = 1024n;
const LOCAL_FILESYSTEMS = new Set(['ext2', 'ext3', 'ext4', 'xfs', 'btrfs', 'zfs', 'f2fs', 'bcachefs']);
const archiveHash = '2facaca94bc20f10f734bfdc1d27b031cb1f9b1f7d07b996392d109edcd4e36a';
const command = (name, args) => execFileSync(name, args, {
  encoding: 'utf8', timeout: 10_000, env: { ...process.env, LC_ALL: 'C', GIT_OPTIONAL_LOCKS: '0' }
}).trim();
const within = (path, parent) => path === parent || path.startsWith(parent.endsWith(sep) ? parent : parent + sep);

export function evidenceParent(startup, watch, checkout, uid = process.getuid?.()) {
  assert.notEqual(startup, watch, 'startup and watch paths must be distinct');
  const parent = dirname(startup);
  assert.equal(dirname(watch), parent, 'startup and watch must share an evidence parent');
  for (const path of [startup, watch]) {
    assert.ok(isAbsolute(path) && resolve(path) === path && path !== parent,
      'evidence paths must be normalized absolute child paths');
    assert.ok(!within(path, checkout), 'evidence must be outside the checkout');
  }
  const info = lstatSync(parent);
  assert.ok(info.isDirectory() && realpathSync(parent) === parent, 'evidence parent must be a canonical directory');
  assert.ok(info.uid === uid && (info.mode & 0o077) === 0, 'evidence parent must be private and owned by the operator');
  for (const path of [startup, watch]) {
    assert.ok(!lstatSync(path, { throwIfNoEntry: false }), `evidence path already exists: ${basename(path)}`);
  }
  return parent;
}

function syncDirectory(path) {
  const fd = openSync(path, constants.O_RDONLY | constants.O_DIRECTORY);
  try { fsyncSync(fd); } finally { closeSync(fd); }
}

export function probeWrites(parent) {
  const dir = mkdtempSync(join(parent, '.wall-preflight-'));
  const file = join(dir, 'probe');
  try {
    const fd = openSync(file, 'wx', 0o600);
    try {
      writeFileSync(fd, 'wall-preflight\n');
      fsyncSync(fd);
    } finally { closeSync(fd); }
    syncDirectory(dir);
    syncDirectory(parent);
    assert.equal(readFileSync(file, 'utf8'), 'wall-preflight\n', 'probe read-back failed');
  } finally {
    try {
      if (lstatSync(file, { throwIfNoEntry: false })) unlinkSync(file);
    } finally { rmdirSync(dir); }
    syncDirectory(parent);
  }
}

export function assertCapacity({ bavail, bsize, ffree }) {
  assert.ok(bavail * bsize >= MIN_FREE_BYTES, 'evidence filesystem needs at least 1 GiB available');
  assert.ok(ffree >= MIN_FREE_INODES, 'evidence filesystem needs at least 1024 free inodes');
}

async function preflight(assets, expected, startup, watch) {
  const checks = [];
  async function check(name, fn) {
    try {
      await fn();
      checks.push({ name, ok: true });
    } catch (error) {
      checks.push({ name, ok: false, detail: error.message });
    }
  }

  await check('platform', () => {
    assert.ok(process.platform === 'linux' && process.arch === 'x64', 'requires Linux x86-64');
    const [major, minor] = process.versions.node.split('.').map(Number);
    assert.ok(major > 22 || (major === 22 && minor >= 18), 'requires Node >=22.18.0');
  });
  if (!checks[0].ok) return checks;

  const checkout = realpathSync(new URL('../..', import.meta.url));
  await check('checkout', () => {
    assert.match(expected, /^[a-f0-9]{40}$/, 'supply the independently selected full public SHA');
    assert.equal(command('git', ['-C', checkout, 'rev-parse', 'HEAD']), expected, 'unexpected checkout revision');
    assert.equal(command('git', ['-C', checkout, 'status', '--porcelain']), '', 'checkout has local changes');
  });
  await check('evidence', () => {
    const parent = evidenceParent(startup, watch, checkout);
    assert.ok(!['/tmp', '/var/tmp', '/run', '/dev/shm'].some(path => within(parent, path)),
      'choose an evidence parent outside temporary system directories');
    const type = command('findmnt', ['-n', '-o', 'FSTYPE', '-T', parent]);
    assert.ok(LOCAL_FILESYSTEMS.has(type), `filesystem is outside the supported local list: ${type}`);
    assertCapacity(statfsSync(parent, { bigint: true }));
    probeWrites(parent);
  });
  await check('clock', async () => {
    assert.equal(command('timedatectl', ['show', '-p', 'NTPSynchronized', '--value']), 'yes',
      'host clock synchronization is unconfirmed');
    const wall = Date.now();
    const mono = performance.now();
    await delay(1000);
    assert.ok(Math.abs(Date.now() - wall - (performance.now() - mono)) <= 250,
      'wall clock stepped during the sample');
  });
  await check('runtime', async () => {
    command('bash', ['-n', join(checkout, 'tools/local/watch-local.sh')]);
    command('python3', ['-c', 'import socket, pathlib, json, time']);
    command('curl', ['--disable', '--version']);
    command('sha256sum', ['--version']);
    command('realpath', ['--version']);
    await import('../../long.js');
    await import('../../triage/investigate.mjs');
    await import('../../handover/review.mjs');
    for (const name of ['stat', 'maps']) readFileSync(`/proc/self/${name}`);
    realpathSync('/proc/self/exe');
    readFileSync('/proc/self/status');
    accessSync('/proc/self/fd', constants.R_OK | constants.X_OK);
    for (const table of ['tcp', 'tcp6']) {
      const listeners = readFileSync(`/proc/net/${table}`, 'utf8').trim().split('\n').slice(1);
      assert.ok(!listeners.some(row => {
        const [, local, , state] = row.trim().split(/\s+/);
        return state === '0A' && /:46AC$/i.test(local);
      }),
        'TCP port 18092 is already present in procfs');
    }
  });
  await check('assets', async () => {
    const { MODEL_HASH, RUNTIME_BINARY_SHA256, hashFile } = await import('../../triage-watch-check.mjs');
    const binary = join(assets, 'runtime/llama-b13642/llama-server');
    for (const [path, digest] of [
      [join(assets, 'llama-cpu.tar.gz'), archiveHash],
      [join(assets, 'model-q4.gguf'), MODEL_HASH],
      [binary, RUNTIME_BINARY_SHA256]
    ]) {
      assert.equal(await hashFile(realpathSync(path)), digest, `asset digest mismatch: ${basename(path)}`);
    }
    accessSync(binary, constants.X_OK);
    const libs = command('ldd', [realpathSync(binary)]);
    assert.ok(!/not found/.test(libs), 'llama-server has missing shared libraries');
  });
  return checks;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const args = process.argv.slice(2);
  if (args.length !== 4 || args.some(arg => !arg || arg.startsWith('-'))) {
    console.error('Usage: node tools/ops/wall-preflight.mjs ASSETS EXPECTED_SHA NEW_STARTUP_DIR NEW_WATCH_DIR');
    process.exitCode = 2;
  } else {
    const checks = await preflight(...args);
    const ready = checks.every(check => check.ok);
    console.log(JSON.stringify({ result: ready ? 'LOCAL_CHECKS_PASSED' : 'HOLD', checks }, null, 2));
    process.exitCode = ready ? 0 : 1;
  }
}
