import { createHash } from 'node:crypto';

const escape = value => String(value ?? '').replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[character]);
const number = new Intl.NumberFormat('en-US');
const count = value => number.format(value);
const word = (value, singular, plural = singular + 's') => value === 1 ? singular : plural;
const text = (value, fallback = 'Unavailable') => typeof value === 'string' && value ? escape(value) : fallback;
const span = (start, end) => start === end ? String(start) : `${start}–${end}`;

function duration(ms) {
  if (ms < 1000) return `${count(Math.round(ms))} ms`;
  if (ms < 60_000) return `${number.format(Math.round(ms / 10) / 100)} s`;
  const mins = Math.floor(ms / 60_000);
  const hours = Math.floor(mins / 60);
  return hours ? `${hours}h ${mins % 60}m` : `${mins}m ${Math.floor(ms / 1000) % 60}s`;
}

function timestamp(value) {
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) return 'Unavailable';
  return new Intl.DateTimeFormat('en-GB', {
    dateStyle: 'medium', timeStyle: 'medium', timeZone: 'UTC'
  }).format(new Date(value)) + ' UTC';
}

function timeline(bins) {
  const plot = { left: 46, top: 14, width: 867, bottom: 160 };
  const maxVolume = Math.max(1, ...bins.map(bin => Math.max(bin.released, bin.incidents)));
  const gridStep = Math.max(1, Math.ceil(maxVolume / 4));
  const max = Math.ceil(maxVolume / gridStep) * gridStep;
  const step = plot.width / bins.length;
  const y = value => plot.bottom - (plot.bottom - plot.top) * value / max;
  const grid = Array.from({ length: max / gridStep + 1 }, (_, index) => {
    const value = index * gridStep;
    return `<line x1="${plot.left}" x2="925" y1="${y(value)}" y2="${y(value)}"/>
      <text x="34" y="${y(value) + 4}" text-anchor="end">${value}</text>`;
  }).join('');
  const bars = bins.map((bin, index) => {
    const center = plot.left + step * (index + .5);
    const barWidth = Math.min(24, step / 3);
    const label = `Trace minutes ${span(bin.start, bin.end)}: ${bin.released} released, ${bin.incidents} ${word(bin.incidents, 'incident')}`;
    const showTick = index % (bins.length > 14 ? 2 : 1) === 0;
    const volume = `<title>${label}</title>
      <rect class="hit" x="${center - step / 2}" y="${plot.top}" width="${step}" height="${plot.bottom - plot.top}"/>
      <rect class="releases" x="${center - barWidth - 2}" y="${y(bin.released)}" width="${barWidth}" height="${plot.bottom - y(bin.released)}" rx="3"/>
      <rect class="exceptions" x="${center + 2}" y="${y(bin.incidents)}" width="${barWidth}" height="${plot.bottom - y(bin.incidents)}" rx="3"/>
      ${showTick ? `<text x="${center}" y="184" text-anchor="middle">${bin.start}</text>` : ''}`;
    return bin.incidents
      ? `<a href="#incidents" data-window="${bin.start}" aria-label="${label}">${volume}</a>`
      : `<g>${volume}</g>`;
  }).join('');
  return `<div class="chart-scroll" aria-label="Scrollable run timeline">
    <svg viewBox="0 0 940 199" aria-label="Timeline of released deliveries and incidents by trace minute">
      <title>Release and incident counts by trace minute</title><g class="grid">${grid}</g>${bars}
    </svg>
  </div>`;
}

function rows(incidents) {
  return incidents.map(incident => {
    const { ordinal, eventId, minute, category, status, disposition, attempts, reasons, history, bin } = incident;
    const note = [...reasons].map(reason => escape(reason.replaceAll('-', ' '))).join(', ');
    const historyRows = history.map(event => {
      const detail = [event.disposition, event.reason].filter(value => typeof value === 'string').join(' · ');
      return `<li>${text(event.kind)}${Number.isSafeInteger(event.attempt) ? ` · attempt ${event.attempt}` : ''}
        ${detail ? `<span>${escape(detail)}</span>` : ''}</li>`;
    }).join('');
    const details = historyRows ? `<details><summary>${text(eventId, `Delivery ${ordinal}`)}</summary>
      <ol class="history">${historyRows}</ol></details>` : text(eventId, `Delivery ${ordinal}`);
    const result = status === 'finalized' ? 'Finalized' : status === 'held' ? 'Held' : 'Outcome missing';
    return `<tr data-category="${category}" data-bin="${bin ?? ''}">
      <td><span class="ordinal">#${ordinal}</span>${details}</td>
      <td>${minute ?? '—'}</td>
      <td><span class="tag ${category === 'Held' || category === 'Outcome missing' ? 'alert' : 'amber'}">${category}</span>
        ${incident.synthetic ? '<small>Synthetic stop</small>' : note ? `<small>${note}</small>` : ''}</td>
      <td>${attempts}</td>
      <td>${result}${typeof disposition === 'string' ? `<small>${escape(disposition)}</small>` : ''}</td>
    </tr>`;
  }).join('');
}

function evidence(verified) {
  const local = verified?.wallLocalQualified;
  const model = verified?.sampledModelWorkEvidenced;
  const gate = verified?.sourceSonarRecheck ?? verified?.sourceSonarGate;
  const heartbeat = Array.isArray(verified?.heartbeat?.hours)
    ? verified.heartbeat.hours.filter(hour => hour?.observed === true).length : undefined;
  const card = (name, value, detail) => `<article><h3>${name}</h3><strong>${value}</strong><p>${detail}</p></article>`;
  return [
    card('Wall-local verdict', local === true ? 'Qualified' : local === false ? 'Unqualified' : 'Unavailable',
      heartbeat === undefined ? 'Recorded by the wall-local verifier.' : `${heartbeat} hourly observations recorded by the verifier.`),
    card('Sampled model work', model === true ? 'Evidenced' : model === false ? 'Unevidenced' : 'Unavailable',
      'Recorder verdict for sampled local model work. Advisory outputs require the workflow’s evidence checks.'),
    card('Public source gate', text(gate?.decision), typeof gate?.sha === 'string'
      ? `Recorded for <code title="${escape(gate.sha)}">${escape(gate.sha.slice(0, 12))}</code>.`
      : 'Source-gate verdict and revision unavailable.')
  ].join('');
}

const styles = `
  :root{color-scheme:light;--ink:#202537;--muted:#566172;--line:#e2e6ed;--surface:#fff;--paper:#f6f8fb;--blue:#4055bd;--mint:#187556;--amber:#845507;--mono:ui-monospace,Consolas,monospace}
  *{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:15px/1.5 system-ui,-apple-system,sans-serif}
  a{color:var(--blue)}a:hover{text-decoration-thickness:2px}a:focus-visible,select:focus-visible,input:focus-visible,summary:focus-visible,button:focus-visible,[tabindex]:focus-visible{outline:3px solid var(--blue);outline-offset:3px}
  .shell{width:min(1160px,calc(100% - 64px));margin:auto}.masthead{background:#fff;border-bottom:1px solid var(--line)}.masthead .shell{display:flex;align-items:center;justify-content:space-between;min-height:66px;gap:20px}
  .brand{display:inline-flex;align-items:center;gap:11px;font-size:18px;font-weight:750;letter-spacing:-.035em}.mark{display:grid;place-items:center;background:#29336a;color:#fff;border-radius:9px;width:34px;height:34px}.mark svg{width:22px;height:22px}
  nav{display:flex;gap:24px}nav a{color:#455268;font-size:13px;font-weight:650;text-decoration:none}nav a:hover{text-decoration:underline}
  main{padding:42px 0 54px}.hero{display:flex;justify-content:space-between;align-items:flex-end;gap:24px;margin-bottom:25px}
  h1,h2,h3,p{margin:0}h1{font-size:clamp(36px,6vw,64px);line-height:1.02;letter-spacing:-.061em;font-weight:750}
  h2{font-size:24px;letter-spacing:-.035em;line-height:1.2}h3{font-size:13px;color:var(--muted);font-weight:650}
  .subtitle{margin-top:10px;color:var(--muted)}.hero .run{text-align:right;min-width:0}
  .run code{display:block;margin-top:7px;color:var(--muted);overflow-wrap:anywhere;font-size:11px}.run .stamp{display:block;color:var(--muted);font-size:12px;margin-top:6px}
  .tag{display:inline-block;border-radius:6px;padding:3px 8px;font-size:12px;font-weight:700;background:#edf0fa;color:#354797;white-space:nowrap}
  .good{background:#e8f6ef;color:#156344}.amber{background:#fff1d5;color:#734902}.alert{background:#fbe8e8;color:#99282a}
  .metrics,.evidence-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin:0 0 20px}
  .metrics article,.evidence-grid article,.panel{background:var(--surface);border:1px solid var(--line);border-radius:13px;min-width:0}
  .metrics article{padding:17px 19px}.metrics strong{display:block;font-size:35px;letter-spacing:-.05em;line-height:1.3;font-variant-numeric:tabular-nums}
  .metrics p,.evidence-grid p,small{display:block;color:var(--muted);font-size:12px;overflow-wrap:anywhere}
  .panel{margin-top:16px;padding:24px}.panel-head{display:flex;align-items:flex-end;justify-content:space-between;gap:14px;margin-bottom:15px}.panel-head p{color:var(--muted);font-size:13px;margin-top:5px}
  .legend{display:flex;gap:16px;white-space:nowrap;font-size:12px;color:var(--muted)}.legend span{display:flex;align-items:center;gap:6px}.legend i{width:9px;height:9px;border-radius:2px;background:#5064cc}.legend .incident{background:#cc6a32}
  .chart-scroll,.table-scroll{overflow-x:auto}.chart-scroll svg{display:block;width:100%;min-width:610px}.chart-scroll svg text{font:11px system-ui,sans-serif;fill:#566172}.chart-scroll .grid line{stroke:#e7eaf0}.releases{fill:#5064cc}.exceptions{fill:#cc6a32}.hit{fill:transparent}.chart-scroll a:hover .hit,.chart-scroll a:focus .hit{fill:#f0f2ff}
  .filters{display:flex;flex-wrap:wrap;align-items:end;gap:12px;padding:12px 0 14px}.filters[hidden],tr[hidden],p[hidden]{display:none}.filters label{display:grid;gap:4px;font-size:12px;color:var(--muted);font-weight:650}
  input,select,button{min-height:38px;border:1px solid #c7cedc;border-radius:7px;font:inherit;font-size:13px;color:var(--ink);background:#fff;padding:7px 11px;max-width:100%}
  button{cursor:pointer;font-weight:650}button:hover{background:#f1f4fa}.filters label:first-child{flex:1;min-width:180px}.results{color:var(--muted);font-size:13px;margin-bottom:10px}
  table{border-collapse:collapse;width:100%;min-width:590px;text-align:left}th{background:#f2f4f8;color:#49546a;font-size:12px;font-weight:650}th,td{padding:11px 12px;vertical-align:top;border-bottom:1px solid var(--line)}td{font-size:13px;overflow-wrap:anywhere}td:first-child{width:42%}td small{margin-top:3px}.ordinal{display:inline-block;color:var(--muted);font:11px var(--mono);margin-right:9px}details{display:inline-block;max-width:100%}summary{color:var(--blue);font-weight:650;cursor:pointer}.history{margin:8px 0;padding-left:20px;color:#394459}.history span{display:block;color:var(--muted);font-size:11px}
  .evidence-grid{grid-template-columns:repeat(3,minmax(0,1fr));margin:0}.evidence-grid article{padding:15px;background:#f8f9fc}.evidence-grid strong{display:block;margin:4px 0;font-size:18px;overflow-wrap:anywhere}
  .notice{margin:0 0 20px;padding:14px 18px;border:1px solid #ecd5ad;border-radius:9px;background:#fff7e7;color:#5f420d}.notice ul{margin:4px 0 0;padding-left:18px}.note{margin-top:14px;color:var(--muted);font-size:12px}.note code,footer code{font-family:var(--mono);overflow-wrap:anywhere}
  footer{border-top:1px solid var(--line);padding:15px 0 34px;color:var(--muted);font-size:12px}
  @media(max-width:690px){.shell{width:calc(100% - 28px)}.masthead .shell{min-height:56px}nav{gap:11px}nav a{font-size:12px}.mark{width:25px;height:25px}.mark svg{width:18px;height:18px}
  main{padding-top:29px}.hero{display:block}.hero .run{text-align:left;margin-top:14px}.metrics{grid-template-columns:repeat(2,minmax(0,1fr))}.metrics article,.panel{padding:14px}.metrics strong{font-size:28px}.panel-head{align-items:flex-start;flex-direction:column}.evidence-grid{grid-template-columns:1fr}}
  @media print{body{background:#fff}.shell{width:100%}nav,.filters{display:none!important}main{padding:18px 0}.panel,.metrics article{break-inside:avoid}.chart-scroll svg,table{min-width:0}}
`;

const interaction = `
  const search = document.querySelector('#search');
  const category = document.querySelector('#category');
  const windowSelect = document.querySelector('#trace-window');
  const incidentRows = [...document.querySelectorAll('#incident-rows tr')];
  const resultCount = document.querySelector('#result-count');
  const empty = document.querySelector('#empty-filter');
  const filter = () => {
    const query = search.value.trim().toLowerCase();
    let shown = 0;
    for (const row of incidentRows) {
      row.hidden = !(row.textContent.toLowerCase().includes(query) &&
        (!category.value || category.value === row.dataset.category) &&
        (!windowSelect.value || windowSelect.value === row.dataset.bin));
      shown += Number(!row.hidden);
    }
    resultCount.textContent = 'Showing ' + shown + ' of ' + incidentRows.length + ' incidents';
    empty.hidden = shown > 0 || incidentRows.length === 0;
  };
  document.querySelector('.filters').hidden = incidentRows.length === 0;
  search.addEventListener('input', filter);
  category.addEventListener('change', filter);
  windowSelect.addEventListener('change', filter);
  document.querySelector('#reset').addEventListener('click', () => {
    search.value = category.value = windowSelect.value = '';
    filter();
  });
  for (const link of document.querySelectorAll('[data-window]')) {
    link.addEventListener('click', () => {
      search.value = category.value = '';
      windowSelect.value = link.dataset.window;
      filter();
    });
  }
`;

export function renderDashboard({ trace, start, stop, verified, incidents, bins, source, warnings }) {
  const drained = stop?.status === 'drained';
  const mode = trace.mode === 'LONG' ? 'LONG trace' : trace.mode.startsWith('FAST') ? 'FAST · nonqualifying' : escape(trace.mode);
  const incidentTotal = `${count(incidents.length)} ${word(incidents.length, 'incident')}`;
  const metric = (label, value, detail) => `<article><h3>${label}</h3><strong>${value}</strong><p>${detail}</p></article>`;
  const categories = [...new Set(incidents.map(incident => incident.category))].sort((a, b) => a.localeCompare(b, 'en'));
  const styleHash = createHash('sha256').update(styles).digest('base64');
  const scriptHash = createHash('sha256').update(interaction).digest('base64');
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'sha256-${styleHash}'; script-src 'sha256-${scriptHash}'; base-uri 'none'; form-action 'none'">
  <title>NightShift | Run dashboard</title><style>${styles}</style>
</head>
<body>
  <header class="masthead"><div class="shell">
    <span class="brand"><span class="mark"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.2 2.4a9.7 9.7 0 1 0 8.4 13.7 8.2 8.2 0 0 1-8.4-13.7Z" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M18 4v6m-3-3h6" stroke="currentColor" stroke-linecap="round" stroke-width="1.4"/></svg></span>NightShift</span>
    <nav aria-label="Report sections"><a href="#timeline">Timeline</a><a href="#incidents">Incidents</a><a href="#evidence">Evidence</a></nav>
  </div></header>
  <main class="shell">
    <div class="hero"><div><h1>Run dashboard</h1>
      <p class="subtitle">${mode} <span aria-hidden="true">·</span> Started ${timestamp(start?.at)}</p></div>
    <div class="run"><span class="tag ${drained ? 'good' : 'alert'}">${drained ? 'Drained' : 'Incomplete log'}</span>
      <code>${escape(trace.runId)}</code><span class="stamp">Stopped ${timestamp(stop?.at)}</span></div></div>
    ${warnings.length ? `<aside class="notice"><strong>Artifact warnings</strong><ul>${warnings.map(warning => `<li>${escape(warning)}</li>`).join('')}</ul></aside>` : ''}
    <section class="metrics" aria-label="Trace summary">
      ${metric('Measured elapsed', duration(trace.elapsedMs), `${duration(trace.activeMs)} active · ${duration(trace.idleMs)} idle`)}
      ${metric('Finalized', count(trace.finalized), `${count(trace.held)} held · ${count(trace.pending)} pending`)}
      ${metric('Attempts', count(trace.attempts), `${count(trace.retries)} retries · ${count(trace.acks)} acknowledgments`)}
      ${metric('Ack losses', count(trace.ackLosses), 'Post-commit losses recorded by the trace')}
    </section>
    <section class="panel" id="timeline" aria-labelledby="timeline-heading">
      <div class="panel-head"><div><h2 id="timeline-heading">Run timeline</h2><p>Scheduled trace minutes · through minute ${count(trace.lastMinute)}</p></div>
      <div class="legend"><span><i></i>Released</span><span><i class="incident"></i>Incidents</span></div></div>
      ${timeline(bins)}
      <p class="note">Select an incident bar to filter by its trace window. Measured elapsed time appears in the summary above.</p>
    </section>
    <section class="panel" id="incidents" aria-labelledby="incident-heading">
      <div class="panel-head"><div><h2 id="incident-heading">Incident log</h2><p>One row per affected delivery. Expand a delivery to see its recorded attempts.</p></div></div>
      <div class="filters" hidden><label>Search deliveries<input type="search" id="search" placeholder="Delivery ID, ordinal, or outcome"></label>
      <label>Incident type<select id="category"><option value="">All types</option>
        ${categories.map(category => `<option>${category}</option>`).join('')}</select></label>
      <label>Trace window<select id="trace-window"><option value="">All minutes</option>
        ${bins.filter(bin => bin.incidents).map(bin => `<option value="${bin.start}">Minutes ${span(bin.start, bin.end)}</option>`).join('')}</select></label>
      <button type="button" id="reset">Clear</button></div>
      <p class="results" id="result-count" aria-live="polite">${incidentTotal} recorded</p>
      ${incidents.length ? `<div class="table-scroll" aria-label="Scrollable incident table"><table>
        <thead><tr><th scope="col">Delivery</th><th scope="col">Minute</th><th scope="col">Incident</th><th scope="col">Attempts</th><th scope="col">Outcome</th></tr></thead>
        <tbody id="incident-rows">${rows(incidents)}</tbody></table></div>` : ''}
      <p id="empty-filter" hidden>No incidents match these filters.</p>
    </section>
    <section class="panel" id="evidence" aria-labelledby="evidence-heading">
      <div class="panel-head"><div><h2 id="evidence-heading">Evidence and scope</h2>
      <p>${verified ? 'Recorded verdicts from verified.json.' : 'Matching verifier evidence is unavailable for this report.'}</p></div></div>
      <div class="evidence-grid">${evidence(verified)}</div>
      <p class="note">The dashboard displays saved artifacts without rerunning the checker. Scheduled trace minutes describe the input schedule. Synthetic stops exercise fixture recovery paths. A recorded source-gate verdict applies to its source revision. Submission eligibility and candidate approval require independent checks.</p>
    </section>
  </main>
  <footer><div class="shell">Sources · <code>trace.json</code> · <code>${escape(source)}</code>${verified ? ' · <code>verified.json</code>' : ''}</div></footer>
  <script>${interaction}</script>
</body>
</html>\n`;
}
