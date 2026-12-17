#!/usr/bin/env node
/* Prueba rápida de la app: la abre en un Chromium sin interfaz, en tamaño de móvil, recorre las pantallas
 * principales y falla si alguna no se dibuja, si la app avisa «No se pudo abrir esta pantalla» o si hay
 * errores de JavaScript. Se ejecuta en GitHub Actions antes de publicar (doc 07).
 *
 * Uso: npm ci --prefix tools/checks   (una vez)
 *      node tools/checks/smoke.mjs     (VER=1 para ver el texto de cada pantalla)
 * Necesita Chromium o Google Chrome instalado (o su ruta en CHROMIUM_PATH). Sin conexión a internet: todo
 * lo externo (tiempo real, avisos, mapa base, camino a pie) se sustituye por respuestas fijas o se corta,
 * para que la prueba no dependa de servicios de terceros. Si algo falla, guarda una captura en SMOKE_OUT
 * (por defecto, una carpeta temporal).
 */
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { execSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const APP = join(ROOT, 'app');
const OUT = process.env.SMOKE_OUT || join(tmpdir(), 'vigobus-smoke');
const VER = !!process.env.VER;
const GH = !!process.env.GITHUB_ACTIONS;

/* ---------- Servidor local de app/ ---------- */
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png',
  '.ico': 'image/x-icon', '.svg': 'image/svg+xml', '.woff2': 'font/woff2',
};
const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
  const file = join(APP, path.endsWith('/') ? path + 'index.html' : path);
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(body);
  } catch {
    res.writeHead(404); res.end('no existe');
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}/`;

/* ---------- Respuestas fijas para lo externo ---------- */
const hoy = new Date();
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const AVISO_TITULO = 'Aviso de prueba en la C1';
const AVISOS = [{
  id: 999001, titulo: AVISO_TITULO, resumen: 'Desvío de prueba por obras.',
  fecha_inicio: iso(new Date(hoy.getTime() - 864e5)), fecha_fin: iso(new Date(hoy.getTime() + 864e5)),
  lineas_afectadas: 'C1', paradas_afectadas: '',
}];
let liveLines = []; // líneas de la parada abierta, para que el tiempo real de ejemplo sea coherente
async function routeExternal(route) {
  const url = route.request().url();
  if (url.startsWith(BASE)) return route.continue();
  if (url.includes('/vci_api_app/')) {
    const est = liveLines.slice(0, 3).map((l, i) => ({ linea: l.s, ruta: l.h, minutos: 2 + i * 5, metros: 400 + i * 1500 }));
    return route.fulfill({ status: 200, contentType: 'application/json; charset=ISO-8859-1', body: JSON.stringify({ estimaciones: est }) });
  }
  if (url.includes('avisos_transporte')) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(AVISOS) });
  return route.abort(); // mapa base, camino a pie, etc.: como sin conexión
}

/* ---------- Errores ---------- */
const fallos = [];
let actual = 'arranque';
function vigilar(page) {
  page.on('pageerror', (e) => fallos.push(`${actual}: error de JavaScript: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const t = m.text();
    // Recursos externos cortados a propósito (mapa base, camino a pie…): no son fallos de la app.
    if (/Failed to load resource|ERR_FAILED|ERR_INTERNET_DISCONNECTED|AJAXError|Failed to fetch/.test(t)) return;
    fallos.push(`${actual}: consola: ${t.slice(0, 300)}`);
  });
}

const MAX_PASO_MS = 30000;
async function paso(page, nombre, fn) {
  // Avisos flotantes de pasos anteriores: fuera, para no atribuirlos a este
  await page.evaluate(() => { const t = document.querySelector('#toast'); if (t) { t.textContent = ''; t.classList.remove('show'); } }).catch(() => {});
  actual = nombre;
  const antes = fallos.length;
  let timer;
  try {
    await Promise.race([fn(), new Promise((_, no) => { timer = setTimeout(() => no(new Error(`más de ${MAX_PASO_MS / 1000} s`)), MAX_PASO_MS); })]);
  } catch (e) {
    fallos.push(`${nombre}: ${e.message.split('\n')[0]}`);
  } finally {
    clearTimeout(timer);
  }
  await page.waitForTimeout(150); // errores asíncronos de la pantalla recién abierta
  // La app avisa así cuando una pantalla falla (route() en app.js) y vuelve a Inicio
  const t = await page.evaluate(() => { const el = document.querySelector('#toast'); return el && el.classList.contains('show') ? el.textContent : ''; }).catch(() => '');
  if (/No se pudo abrir esta pantalla/.test(t)) fallos.push(`${nombre}: la app avisa «${t.trim()}»`);
  const ok = fallos.length === antes;
  console.log(`${ok ? '✓' : '✗'} ${nombre}`);
  for (const f of fallos.slice(antes)) console.log(`  ${f.slice(nombre.length + 2)}`);
  if (!ok) {
    await mkdir(OUT, { recursive: true });
    const f = join(OUT, nombre.replace(/[^\p{L}\p{N}]+/gu, '-') + '.png');
    await page.screenshot({ path: f }).catch(() => {});
    console.log(`  captura: ${f}`);
  }
}

/* Abre una pantalla con la navegación de la app y espera a que el panel muestre el texto esperado. */
async function pantalla(page, nombre, hash, texto, timeout = 8000) {
  await paso(page, nombre, async () => {
    await page.evaluate((h) => go(h), hash);
    await esperarTexto(page, texto, timeout);
  });
}
async function esperarTexto(page, texto, timeout = 8000) {
  try {
    await page.waitForFunction((re) => {
      const p = document.querySelector('#panel');
      return p && !p.hidden && new RegExp(re, 'i').test(p.innerText);
    }, texto.source, { timeout });
  } catch {
    const txt = await page.evaluate(() => document.querySelector('#panel')?.innerText || '(panel vacío)');
    throw new Error(`no aparece /${texto.source}/ en el panel. Se ve: «${txt.replace(/\s+/g, ' ').slice(0, 160)}»`);
  }
  if (VER) console.log('   ', (await page.evaluate(() => document.querySelector('#panel').innerText)).replace(/\s+/g, ' ').slice(0, 200));
}

/* ---------- Navegador ---------- */
function buscarChromium() {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  for (const b of ['chromium', 'chromium-browser', 'google-chrome', 'google-chrome-stable']) {
    try { return execSync(`command -v ${b}`, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { /* siguiente */ }
  }
  throw new Error('Hace falta Chromium o Google Chrome (o su ruta en CHROMIUM_PATH)');
}
const browser = await chromium.launch({ executablePath: buscarChromium(), args: ['--no-sandbox'] });
const VIGO = { latitude: 42.2368, longitude: -8.7206 }; // centro (Porta do Sol)
const contextOpts = {
  viewport: { width: 375, height: 812 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true,
  locale: 'es-ES', timezoneId: 'Europe/Madrid', geolocation: VIGO, permissions: ['geolocation'],
};

try {
  /* 1) Recorrido por las pantallas (sin service worker, para controlar todas las peticiones) */
  const ctx = await browser.newContext({ ...contextOpts, serviceWorkers: 'block' });
  await ctx.route('**/*', routeExternal);
  const page = await ctx.newPage();
  vigilar(page);

  await paso(page, 'Bienvenida (primera vez)', async () => {
    await page.goto(BASE);
    await page.locator('#wlSkip').click({ timeout: 10000 });
    await page.waitForFunction(() => document.body.classList.contains('home') && !document.body.classList.contains('welcome-open'));
  });
  await paso(page, 'Inicio', () => esperarTexto(page, /Cómo llegar/));

  // Una línea con servicio y una parada suya con varias líneas (datos reales del día)
  const datos = await page.evaluate(() => {
    const ri = state.routes.findIndex((r) => r.d.length && r.d[0].st.length > 10);
    const v = state.routes[ri].d[0];
    const code = v.st.map((c) => state.stopByCode.get(c)).filter(Boolean).sort((a, b) => b.routes.length - a.routes.length)[0].code;
    const lines = state.stopByCode.get(code).routes.map((i) => ({ s: state.routes[i].s, h: (state.routes[i].d[0] || {}).h || '' }));
    return { ri, line: state.routes[ri].s, code, lines, from: v.st[0], to: v.st[Math.floor(v.st.length * 0.7)] };
  });
  liveLines = datos.lines;

  await paso(page, 'Mapa', async () => {
    await page.evaluate(() => go('#/mapa'));
    await page.waitForFunction(() => state.view === 'mapa', null, { timeout: 5000 });
    const h = await page.evaluate(() => document.querySelector('#map').getBoundingClientRect().height);
    if (h < 100) throw new Error(`el mapa mide ${h} px de alto`);
  });
  await pantalla(page, `Parada ${datos.code} con tiempo real`, `#/parada/${datos.code}`, new RegExp(`${datos.lines[0].s}[\\s\\S]*\\d+\\s*min`));
  await pantalla(page, `Línea ${datos.line}`, `#/linea/${datos.ri}`, /Ver horario de salidas/);
  await pantalla(page, `Horario de la parada ${datos.code}`, `#/horario/parada/${datos.code}`, /\d{1,2}:\d{2}/, 12000);
  await pantalla(page, 'Horarios', '#/horarios', /Elige una parada/);
  await pantalla(page, 'Líneas', '#/lineas', new RegExp(datos.line));
  await pantalla(page, 'Cerca', '#/cerca', /\d+\s*m\b/, 10000);
  await pantalla(page, 'Avisos', '#/avisos', new RegExp(AVISO_TITULO));
  await pantalla(page, 'Cómo llegar', '#/ruta', /Salir ahora/);
  await pantalla(page, 'Mis datos', '#/datos', /copia/);
  await pantalla(page, 'Ajustes', '#/ajustes', /Tema/);
  await pantalla(page, 'Todos los accesos', '#/accesos', /Horarios/);

  await paso(page, 'Buscador de paradas', async () => {
    const name = await page.evaluate((c) => state.stopByCode.get(c).name, datos.code);
    const word = name.split(/[\s,()–-]+/).find((w) => w.length >= 5) || name.slice(0, 6);
    await page.evaluate(() => go('#/mapa'));
    await page.locator('#searchInput').fill(word);
    await page.waitForFunction(() => { const r = document.querySelector('#searchResults'); return r && !r.hidden && r.querySelectorAll('a').length > 0; }, null, { timeout: 5000 })
      .catch(() => { throw new Error(`buscar «${word}» no da resultados`); });
    await page.locator('#searchInput').fill('');
  });

  await paso(page, 'Calculador de rutas (datos reales)', async () => {
    const n = await page.evaluate(async ({ from, to }) => {
      const a = state.stopByCode.get(from), b = state.stopByCode.get(to);
      const t = new Date(); // próximo miércoles a las 10:30
      t.setDate(t.getDate() + ((3 - t.getDay() + 7) % 7 || 7)); t.setHours(10, 30, 0, 0);
      const res = await planTrips({ from: { lat: a.lat, lon: a.lon, label: a.name }, to: { lat: b.lat, lon: b.lon, label: b.name }, mode: 'dep', time: t });
      return res.journeys.length;
    }, datos);
    if (!(n > 0)) throw new Error(`sin rutas entre las paradas ${datos.from} y ${datos.to} de la línea ${datos.line} (${n})`);
  });

  await paso(page, 'Tema oscuro', async () => {
    await page.evaluate(() => { localStorage.setItem('vigobus.theme', JSON.stringify('dark')); });
    await page.evaluate(() => go('#/inicio'));
    await page.reload();
    await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark', null, { timeout: 5000 });
    await esperarTexto(page, /Cómo llegar/);
  });
  await ctx.close();

  /* 2) Sin conexión: con el service worker instalado, la app abre y muestra Inicio y una parada */
  const ctx2 = await browser.newContext({ ...contextOpts, serviceWorkers: 'allow' });
  await ctx2.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  const page2 = await ctx2.newPage();
  vigilar(page2);
  await paso(page2, 'Service worker instalado', async () => {
    await page2.goto(BASE);
    await page2.locator('#wlSkip').click({ timeout: 10000 });
    // Activo = la instalación terminó: todos los archivos de SHELL (sw.js) existen y están en la caché
    // (waitForFunction no espera a una función asíncrona: se comprueba cada medio segundo)
    for (let i = 0; ; i++) {
      if (await page2.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())?.active)) break;
      if (i >= 30) throw new Error('el service worker no llega a activarse (¿falta algún archivo de SHELL en sw.js?)');
      await page2.waitForTimeout(500);
    }
  });
  await paso(page2, 'Sin conexión', async () => {
    await ctx2.setOffline(true);
    await page2.reload();
    await esperarTexto(page2, /Cómo llegar/, 10000);
    await page2.evaluate((c) => go(`#/parada/${c}`), datos.code);
    await esperarTexto(page2, new RegExp(datos.lines[0].s), 10000);
  });
  await ctx2.close();
} finally {
  await browser.close();
  server.close();
}

// En GitHub Actions, además, como anotaciones en el resumen de la ejecución
if (GH) for (const f of fallos) console.log(`::error title=Prueba rápida::${f.split('\n')[0]}`);
console.log(fallos.length ? `Prueba rápida: ${fallos.length} fallos.` : 'Prueba rápida: todo correcto.');
process.exit(fallos.length ? 1 : 0);
