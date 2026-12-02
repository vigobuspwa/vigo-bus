#!/usr/bin/env node
/* Exporta a PDF (docs/pdf/) la versión verde del manual y de la infografía con Chromium sin
 * interfaz, controlado por el protocolo de DevTools:
 *  - Infografía: UNA sola página de ancho A4 y el alto que ocupe (póster, sin cortes).
 *  - Manual: A4 maquetado; portada con el índice y cada apartado empieza en página nueva.
 * Uso: node tools/export_pdf.mjs   (necesita chromium o google-chrome y conexión, por las fuentes)
 */
import { spawn, execSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const browser = ['chromium', 'google-chrome', 'google-chrome-stable']
  .map((b) => { try { return execSync(`command -v ${b}`).toString().trim(); } catch { return null; } })
  .find(Boolean);
if (!browser) { console.error('Hace falta chromium o google-chrome'); process.exit(1); }

const A4_W = 794; // px a 96 ppp (210 mm)
const COMMON = `*{-webkit-print-color-adjust:exact;print-color-adjust:exact}`;
const JOBS = [
  {
    src: 'infografia-verde.html', out: 'Infografía de Vigo Bus.pdf', poster: true,
    css: `${COMMON}@page{margin:0}.figs{grid-template-columns:repeat(3,1fr)}.flow{grid-template-columns:repeat(4,1fr)}`,
  },
  {
    src: 'manual-verde.html', out: 'Manual de Vigo Bus.pdf', poster: false,
    css: `${COMMON}@page{size:A4;margin:0}
      body{font-size:15.5px}
      .hero{padding-block:120px 0}.hero h1{font-size:92px}.hero p{font-size:21px}
      nav.toc ol{display:grid;grid-template-columns:1fr 1fr;gap:10px;padding-block:40px}
      nav.toc a{font-size:17px;padding:8px 14px 8px 8px}
      section{break-before:page;break-inside:avoid;border-bottom:0;padding-block:36px}
      /* tras la portada, los apartados siguen uno tras otro si caben (sin partirse) */
      section:not(#instalar){break-before:auto;padding-top:8px}
      section:nth-of-type(even){background:var(--bg)}
      .steps li,.tip,.label,tr,dt,dd,li{break-inside:avoid}
      h2,h3{break-after:avoid}
      table{min-width:0;font-size:12.5px}th,td{padding:7px 8px}
      footer{display:none}`,
  },
];

const tmp = mkdtempSync(join(tmpdir(), 'vigobus-pdf-'));
const port = 9350 + Math.floor(Math.random() * 300);
const proc = spawn(browser, ['--headless=new', '--no-first-run', '--disable-extensions', `--user-data-dir=${join(tmp, 'p')}`,
  `--remote-debugging-port=${port}`, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function cdp() {
  for (let i = 0; i < 50; i++) {
    try {
      const tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
      const page = tabs.find((t) => t.type === 'page');
      if (page) {
        const ws = new WebSocket(page.webSocketDebuggerUrl);
        await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
        let id = 0; const pend = new Map();
        ws.onmessage = (m) => { const d = JSON.parse(m.data); if (pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } };
        const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
        return { ws, send };
      }
    } catch { /* aún arrancando */ }
    await sleep(200);
  }
  throw new Error('No se pudo conectar con Chromium');
}

try {
  const { ws, send } = await cdp();
  await send('Page.enable');
  for (const job of JOBS) {
    // Las páginas se publican sin <head>: se envuelven con charset, viewport y CSS de impresión.
    const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body>${readFileSync(join(ROOT, 'docs', job.src), 'utf8')}<style>${job.css}</style></body></html>`;
    const file = join(tmp, job.src);
    writeFileSync(file, html);
    await send('Emulation.setDeviceMetricsOverride', { width: A4_W, height: 1123, deviceScaleFactor: 1, mobile: false });
    await send('Emulation.setEmulatedMedia', { media: 'print' });
    await send('Page.navigate', { url: `file://${file}` });
    await sleep(1500);
    await send('Runtime.evaluate', { expression: 'document.fonts.ready.then(() => true)', awaitPromise: true });
    await sleep(800);
    let paperHeight = 11.69; // A4 en pulgadas
    if (job.poster) {
      const r = await send('Runtime.evaluate', { expression: 'Math.ceil(document.documentElement.scrollHeight)', returnByValue: true });
      paperHeight = r.result.result.value / 96 + 0.02;
    }
    const res = await send('Page.printToPDF', {
      printBackground: true, preferCSSPageSize: !job.poster, paperWidth: A4_W / 96, paperHeight,
      marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0,
    });
    if (!res.result) throw new Error(JSON.stringify(res.error));
    writeFileSync(join(ROOT, 'docs', 'pdf', job.out), Buffer.from(res.result.data, 'base64'));
    console.log(`docs/pdf/${job.out}`);
  }
  ws.close();
} finally {
  proc.kill();
  await sleep(300);
  rmSync(tmp, { recursive: true, force: true });
}
