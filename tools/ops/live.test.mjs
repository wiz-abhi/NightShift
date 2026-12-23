import assert from 'node:assert/strict';
import {spawn, spawnSync} from 'node:child_process';
import {once} from 'node:events';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {request} from 'node:http';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createInterface} from 'node:readline';
import {test} from 'node:test';
import {setTimeout as delay} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';
import {inspectStatus} from './status.mjs';

const script = fileURLToPath(new URL('./live.mjs', import.meta.url));
const marker = '<script>private-watch-marker</script>';

const closersByTest = new WeakMap();

function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'nightshift-live-'));
  const closers = [];
  closersByTest.set(t, closers);
  t.after(async () => {
    for (const close of closers.reverse()) await close();
    rmSync(cwd, {recursive: true, force: true, maxRetries: 5, retryDelay: 50});
  });
  return cwd;
}

async function start(t, cwd, ...args) {
  const child = spawn(process.execPath, [script, ...args], {cwd, stdio: ['ignore', 'pipe', 'pipe']});
  const closed = once(child, 'close');
  const lines = createInterface({input: child.stdout})[Symbol.asyncIterator]();
  const stop = async () => {
    child.kill();
    await closed;
  };
  const closers = closersByTest.get(t);
  if (closers) closers.push(stop);
  else t.after(stop);
  return async () => {
    const next = await lines.next();
    assert.equal(next.done, false, 'Monitor exited before printing a line');
    return next.value;
  };
}

function get(url, options = {}) {
  return new Promise((resolve, reject) => {
    const req = request(url, options, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => resolve({status: res.statusCode, headers: res.headers, body}));
      res.on('error', reject);
    });
    req.on('error', reject);
    req.end();
  });
}

function writePin(cwd) {
  const pin = JSON.stringify({schema: 99, private: marker});
  writeFileSync(join(cwd, 'watch.json'), pin);
  return pin;
}

test('terminal refreshes the status projection from its working directory', {timeout: 10000}, async (t) => {
  const cwd = fixture(t);
  const nextLine = await start(t, cwd);
  const {checkedUtc: before, ...initial} = JSON.parse(await nextLine());
  assert.deepEqual(initial, inspectStatus(cwd, Date.parse(before)));
  const pin = writePin(cwd);
  const next = await nextLine();
  const {checkedUtc: after, ...refreshed} = JSON.parse(next);
  assert.ok(Date.parse(after) > Date.parse(before));
  assert.deepEqual(refreshed, inspectStatus(cwd, Date.parse(after)));
  assert.doesNotMatch(next, /private-watch-marker|\x1b/);
  assert.equal(readFileSync(join(cwd, 'watch.json'), 'utf8'), pin);
});

test('loopback HTML refreshes and serves only the status page', {timeout: 10000}, async (t) => {
  const cwd = fixture(t);
  const nextLine = await start(t, cwd, '--html');
  const url = await nextLine();
  assert.match(url, /^http:\/\/127\.0\.0\.1:\d+\/$/);
  const initial = await get(url);
  assert.equal(initial.status, 200);
  assert.equal(initial.headers['cache-control'], 'no-store');
  assert.match(initial.headers['content-security-policy'], /frame-ancestors 'none'/);
  assert.match(initial.body, /http-equiv="refresh" content="5"/);
  assert.ok(initial.body.includes(inspectStatus(cwd).state));
  const [head, otherHost, rawFile, query, post] = await Promise.all([
    get(url, {method: 'HEAD'}),
    get(url, {headers: {Host: 'example.test'}}),
    get(new URL('watch.json', url)),
    get(new URL('?path=watch.json', url)),
    get(url, {method: 'POST'}),
  ]);
  assert.equal(head.status, 200);
  assert.equal(head.body, '');
  assert.equal(otherHost.status, 400);
  assert.equal(rawFile.status, 404);
  assert.equal(query.status, 404);
  assert.equal(post.status, 405);

  const pin = writePin(cwd);
  let refreshed = initial;
  for (let attempt = 0; attempt < 30 && refreshed.body === initial.body; attempt++) {
    await delay(250);
    refreshed = await get(url);
  }
  assert.notEqual(refreshed.body, initial.body);
  assert.ok(refreshed.body.includes(inspectStatus(cwd).reason));
  assert.match(refreshed.body, /NOT_VERIFIED/);
  assert.doesNotMatch(refreshed.body, /private-watch-marker|<script/);
  assert.equal(readFileSync(join(cwd, 'watch.json'), 'utf8'), pin);
});

test('invalid command-line arguments are rejected without echoing them', (t) => {
  const result = spawnSync(process.execPath, [script, marker], {cwd: fixture(t), encoding: 'utf8'});
  assert.equal(result.status, 2);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, /^Usage:/);
  assert.doesNotMatch(result.stderr, /private-watch-marker/);
});
