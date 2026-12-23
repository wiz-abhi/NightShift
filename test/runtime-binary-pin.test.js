import assert from 'node:assert/strict';
import { mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { assertLocalWatchPin, assertModelPins, checkWatch, ENDPOINT, MODEL_HASH, MODEL_ID, PROVIDER,
  readConfig, RUNTIME_BINARY_SHA256 } from '../triage-watch-check.mjs';

const otherDigest = 'a'.repeat(64);
const declarationMismatch = /declared sidecar binary hash does not match reviewed CPU executable/;

async function temp(t) {
  const dir = await realpath(await mkdtemp(join(tmpdir(), 'retryledger-binary-pin-test-')));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

test('live config requires the reviewed executable declaration before reading assets', async t => {
  const dir = await temp(t);
  const path = join(dir, 'sidecar.json');
  const config = { sha: 'a'.repeat(40), pid: process.pid + 1, binary: join(dir, 'llama-server'),
    model: join(dir, 'model.gguf'), binarySha256: otherDigest };
  await writeFile(path, JSON.stringify(config));
  // The absent asset paths must not be opened on a declaration mismatch.
  await assert.rejects(readConfig(path), declarationMismatch);

  await writeFile(config.binary, 'fixture executable');
  await writeFile(config.model, 'fixture model');
  await writeFile(path, JSON.stringify({ ...config, binarySha256: RUNTIME_BINARY_SHA256 }));
  const loaded = await readConfig(path);
  assert.equal(loaded.binarySha256, RUNTIME_BINARY_SHA256);
  // Isolate the executable measurement check from the separate model pin.
  assert.throws(() => assertModelPins({ ...loaded, modelSha256: MODEL_HASH }), /sidecar binary hash mismatch/);
});

test('measured and declared executable digests must both match the reviewed pin', () => {
  const pins = { modelSha256: MODEL_HASH, binarySha256: RUNTIME_BINARY_SHA256, actualBinarySha256: RUNTIME_BINARY_SHA256 };
  assert.doesNotThrow(() => assertModelPins(pins));
  assert.throws(() => assertModelPins({ ...pins, binarySha256: otherDigest, actualBinarySha256: otherDigest }), declarationMismatch);
});

test('persisted local watch receipts require the reviewed executable declaration', async t => {
  const dir = await temp(t);
  const path = join(dir, 'watch.json');
  for (const mode of ['FAST_LOCAL', 'WALL_LOCAL']) {
    const pin = { schema: 2, mode, sha: 'a'.repeat(40), parentPid: 600, pid: 601, modelId: MODEL_ID, endpoint: ENDPOINT,
      provider: PROVIDER, modelSha256: MODEL_HASH, configSha256: otherDigest, binarySha256: RUNTIME_BINARY_SHA256,
      sidecarBuild: 'CPU_ONLY', entranceSidecar: { status: 'unverified', pid: 601 }, handoverModule: 'unavailable' };
    // Exercise the same local receipt validator as checkWatch without Git or a trace.
    assert.doesNotThrow(() => assertLocalWatchPin(pin));
    await writeFile(path, JSON.stringify({ ...pin, binarySha256: otherDigest }));
    await assert.rejects(checkWatch(dir), declarationMismatch);
  }
});

test('reviewed executable pin agrees with the local launcher', async () => {
  const launcher = await readFile(new URL('../tools/local/watch-local.sh', import.meta.url), 'utf8');
  assert.equal(/^bs=([a-f0-9]{64})$/m.exec(launcher)?.[1], RUNTIME_BINARY_SHA256);
});
