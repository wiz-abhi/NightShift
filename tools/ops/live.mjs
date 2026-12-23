import {createServer} from 'node:http';
import {inspectStatus} from './status.mjs';

const refreshSeconds = 5;
const loopback = '127.0.0.1';
const args = process.argv.slice(2);

if (args.length === 0) {
  showTerminal();
} else if (args.length === 1 && args[0] === '--html') {
  serveHtml();
} else {
  console.error('Usage: node /absolute/path/to/tools/ops/live.mjs [--html]');
  process.exitCode = 2;
}

function snapshot() {
  const now = Date.now();
  return {checkedUtc: new Date(now).toISOString(), ...inspectStatus('.', now)};
}

function showTerminal() {
  function refresh() {
    const clear = process.stdout.isTTY ? '\x1b[2J\x1b[H' : '';
    process.stdout.write(clear + JSON.stringify(snapshot(), null, process.stdout.isTTY ? 2 : 0) + '\n');
  }
  refresh();
  setInterval(refresh, refreshSeconds * 1000);
}

function serveHtml() {
  let page = renderPage(snapshot());
  let authority;
  const server = createServer({maxHeaderSize: 4096}, (request, response) => {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('Content-Security-Policy',
      "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    response.setHeader('Referrer-Policy', 'no-referrer');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    if (request.socket.remoteAddress !== loopback ||
        request.headersDistinct.host?.length !== 1 || request.headers.host !== authority) {
      response.writeHead(400).end();
      return;
    }
    if (request.url !== '/') {
      response.writeHead(404).end();
      return;
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405, {Allow: 'GET, HEAD'}).end();
      return;
    }
    response.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Length': Buffer.byteLength(page),
    }).end(request.method === 'GET' ? page : undefined);
  });
  server.on('error', () => {
    console.error('Unable to serve the live monitor on loopback.');
    process.exitCode = 1;
  });
  server.listen(0, loopback, () => {
    authority = loopback + ':' + server.address().port;
    console.log('http://' + authority + '/'); // NOSONAR: strictly bound to loopback 127.0.0.1
    const timer = setInterval(() => {
      page = renderPage(snapshot());
    }, refreshSeconds * 1000);
    timer.unref();
  });
}

function escapeHtml(value) {
  const entities = {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'};
  return String(value).replace(/[&<>"']/g, (character) => entities[character]);
}

function renderPage({state, reason, ...fields}) {
  const labels = {
    checkedUtc: 'Checked (UTC)',
    qualification: 'Qualification',
    mode: 'Mode',
    sourceSha: 'Source SHA',
    recordedSourceAdmission: 'Recorded source admission',
    runId: 'Run ID',
    watchStartUtc: 'Watch started (UTC)',
    startUtc: 'Trace started (UTC)',
    lastHeartbeatUtc: 'Last heartbeat (UTC)',
    heartbeatAgeSeconds: 'Heartbeat age (seconds)',
    lastDrainedMinute: 'Last drained minute',
    partialTail: 'Partial journal tail',
  };
  const rows = Object.entries(labels).map(([key, label]) =>
    '<dt>' + label + '</dt><dd>' + escapeHtml(fields[key] ?? '—') + '</dd>');
  return `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="refresh" content="${refreshSeconds}">
<title>NightShift watch monitor</title>
<style>
  :root { color-scheme: light dark; font: 100%/1.55 system-ui, sans-serif; }
  body { max-width: 50rem; margin: 3rem auto; padding: 0 1.25rem; }
  h1 { font-size: 1.25rem; font-weight: 600; }
  h2 { font-size: clamp(1.35rem, 5vw, 2.5rem); margin-bottom: 0; }
  h2, p, dd { overflow-wrap: anywhere; }
  dl { display: grid; grid-template-columns: minmax(7rem, 1fr) minmax(0, 2fr); gap: .5rem 1rem;
       padding-top: 1rem; border-top: 1px solid currentColor; }
  dd { margin: 0; font-family: ui-monospace, monospace; }
</style>
<main>
  <h1>NightShift watch monitor</h1>
  <h2>${escapeHtml(state)}</h2>
  <p>${escapeHtml(reason)}</p>
  <dl>${rows.join('\n')}</dl>
</main>
</html>
`;
}
