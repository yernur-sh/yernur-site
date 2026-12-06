// Browser tests (Playwright + node:test) for the built site in dist/: six pages (home, education, journey, projects,
// life, contact) in each of kk / ru / en, "/" opening English, light Montserrat design.
//
//   npm run test:e2e                          # builds, starts scripts/serve.mjs on a free port, runs everything
//   BASE_URL=https://example.test npm run test:e2e   # same tests against a deployed copy (no local server)
//
// Environment variables:
//   BASE_URL           site to test (default: local server started by this script)
//   SHOT_DIR           where screenshots go (default: tests/output/)
//   BROWSERS           comma list of "chrome" (Google Chrome, channel "chrome") and "chromium" (Playwright's bundled)
//   PLAYWRIGHT_MODULE  path (or package name) of the Playwright module to load, e.g. a copy outside this project:
//                      PLAYWRIGHT_MODULE=/path/to/node_modules/playwright/index.mjs npm run test:e2e
//                      Not set: the "playwright" package is imported normally (npm install --no-save playwright).
//
// Deployed copy on a free host (InfinityFree): the host answers a new visitor with a JavaScript check page that sets a
// technical cookie (__test) and reloads. With BASE_URL set, every browser passes this check once and its cookies are
// added to every test context; the tested pages themselves are unchanged.
//
// Nothing is ever sent to GitHub: every request to github.com is answered by a local stub, and window.open is
// replaced by a recorder in the form tests.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, readFile, access, readdir } from 'node:fs/promises';
import os from 'node:os';
import net from 'node:net';
import { inflateSync } from 'node:zlib';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
// No machine-specific path in the repository (X-01): PLAYWRIGHT_MODULE when set, otherwise the "playwright" package.
const PLAYWRIGHT_MODULE = process.env.PLAYWRIGHT_MODULE;
const { chromium } = PLAYWRIGHT_MODULE
  ? await import(/^(\.|\/|[A-Za-z]:[\\/])/.test(PLAYWRIGHT_MODULE) ? pathToFileURL(path.resolve(PLAYWRIGHT_MODULE)).href : PLAYWRIGHT_MODULE)
  : await import('playwright');

const LANGS = ['kk', 'ru', 'en'];
// The six pages of every language (same slugs in all languages) and the text of their h1.
const PAGES = [
  { id: 'home', slug: '', h1: (c) => c.about.name },
  { id: 'education', slug: 'education/', h1: (c) => c.education.heading },
  { id: 'journey', slug: 'journey/', h1: (c) => c.timeline.heading },
  { id: 'projects', slug: 'projects/', h1: (c) => c.projects.heading },
  { id: 'life', slug: 'life/', h1: (c) => c.life.heading },
  { id: 'contact', slug: 'contact/', h1: (c) => c.contact.heading },
];
const ALL_PAGES = LANGS.flatMap((lang) => PAGES.map((p) => ({ ...p, lang, path: `/${lang}/${p.slug}` })));
const CONTACT = (lang) => `/${lang}/contact/`;
const LIGHT_BG = 'rgb(246, 247, 249)'; // --bg
const ACCENT = 'rgb(15, 118, 110)'; // --accent (teal)
const ISSUE_URL = 'https://github.com/yernur-sh/yernur-site/issues/new';
const SHOT_DIR = path.resolve(process.env.SHOT_DIR || path.join(ROOT, 'tests', 'output'));
const ALL_BROWSERS = [
  { id: 'chrome', name: 'Google Chrome (channel "chrome")', options: { channel: 'chrome' } },
  { id: 'chromium', name: 'Playwright bundled Chromium', options: {} },
];
const wanted = (process.env.BROWSERS || 'chrome,chromium').split(',').map((s) => s.trim());
const BROWSERS = ALL_BROWSERS.filter((b) => wanted.includes(b.id));
const T = { timeout: 600_000 };

const content = {};
for (const lang of LANGS) {
  content[lang] = JSON.parse(await readFile(path.join(ROOT, 'src', 'content', `${lang}.json`), 'utf8'));
}

// ---------- local server ----------

let BASE = (process.env.BASE_URL || '').replace(/\/+$/, '');
let server;
const hostCookies = new WeakMap(); // browser -> cookies from the host's bot check (deployed BASE_URL only)

/** Opens the deployed root once in this browser and returns the cookies the host's bot check set there. */
async function passHostCheck(browser) {
  const ctx = await browser.newContext();
  try {
    const page = await ctx.newPage();
    await page.goto(`${BASE}/`);
    await page.waitForFunction(() => !document.querySelector('script[src="/aes.js"]'), null, { timeout: 30_000 });
    await page.waitForLoadState('load');
    return await ctx.cookies(`${BASE}/`);
  } finally { await ctx.close(); }
}

async function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

async function startServer() {
  await access(path.join(ROOT, 'dist', 'kk', 'index.html')).catch(() => {
    throw new Error('dist/ is missing: run "npm run build" first.');
  });
  const port = await freePort();
  server = spawn(process.execPath, [path.join(ROOT, 'scripts', 'serve.mjs')], {
    env: { ...process.env, PORT: String(port), HOST: '127.0.0.1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('server did not start in 10 s')), 10_000);
    server.stdout.on('data', (chunk) => {
      if (String(chunk).includes('Serving')) { clearTimeout(timer); resolve(); }
    });
    server.stderr.on('data', (chunk) => process.stderr.write(`[serve] ${chunk}`));
    server.on('exit', (code) => reject(new Error(`server exited with code ${code}`)));
  });
  // Diagnostics only: a server that stops mid-run makes every later test fail with ERR_CONNECTION_REFUSED.
  server.on('exit', (code, signal) => {
    if (!server.stopping) console.log(`# [serve] local server stopped unexpectedly: code=${code} signal=${signal}`);
  });
  return `http://127.0.0.1:${port}`;
}

before(async () => {
  if (!BASE) BASE = await startServer();
  await mkdir(SHOT_DIR, { recursive: true });
  console.log(`# BASE_URL=${BASE}  SHOT_DIR=${SHOT_DIR}  browsers=${BROWSERS.map((b) => b.id).join(',')}`);
});
after(() => { if (server) { server.stopping = true; server.kill(); } });

// ---------- browsers ----------

/**
 * Launch a browser. For the bundled Chromium, if this Playwright build's own revision is not downloaded, fall back to
 * the newest Chromium that Playwright already installed in its cache (CHROMIUM_PATH overrides). No downloads.
 */
async function launch(B) {
  const options = { ...B.options, headless: true };
  if (B.id === 'chromium' && process.env.CHROMIUM_PATH) {
    B.fallback = process.env.CHROMIUM_PATH;
    return chromium.launch({ ...options, executablePath: B.fallback });
  }
  try {
    return await chromium.launch(options);
  } catch (err) {
    if (B.id !== 'chromium' || !/Executable doesn't exist/.test(err.message)) throw err;
    const cache = process.env.PLAYWRIGHT_BROWSERS_PATH || path.join(os.homedir(), 'Library', 'Caches', 'ms-playwright');
    const dirs = (await readdir(cache).catch(() => []))
      .filter((d) => /^chromium_headless_shell-\d+$/.test(d))
      .sort((a, b) => Number(b.split('-')[1]) - Number(a.split('-')[1]));
    for (const d of dirs) {
      for (const sub of await readdir(path.join(cache, d)).catch(() => [])) {
        const exe = path.join(cache, d, sub, 'chrome-headless-shell');
        if (await access(exe).then(() => true, () => false)) {
          B.fallback = exe;
          return chromium.launch({ ...options, executablePath: exe });
        }
      }
    }
    throw err;
  }
}

// ---------- helpers ----------

/**
 * New isolated page. Records console errors, page errors, failed requests, HTTP errors and requests to other
 * hosts. github.com is always stubbed so no test ever reaches the real GitHub.
 */
async function openPage(browser, { width = 1280, height = 800, js = true, motion = 'no-preference', stubOpen = false } = {}) {
  const context = await browser.newContext({
    viewport: { width, height },
    javaScriptEnabled: js,
    reducedMotion: motion,
    locale: 'en-US',
  });
  const cookies = hostCookies.get(browser);
  if (cookies?.length) await context.addCookies(cookies);
  const log = { console: [], pageErrors: [], failed: [], httpErrors: [], external: [], github: [], dialogs: [] };
  await context.route(/^https:\/\/github\.com\//, (route) => {
    log.github.push(route.request().url());
    return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: '<!doctype html><title>stub</title><p>GitHub stub</p>' });
  });
  if (stubOpen) {
    await context.addInitScript(() => {
      window.__opened = [];
      window.open = (...args) => { window.__opened.push(args); return null; };
    });
  }
  const page = await context.newPage();
  const origin = new URL(BASE).origin;
  page.on('console', (msg) => { if (msg.type() === 'error') log.console.push(msg.text()); });
  page.on('pageerror', (err) => log.pageErrors.push(String(err)));
  page.on('requestfailed', (req) => log.failed.push(`${req.url()} ${req.failure()?.errorText}`));
  page.on('response', (res) => { if (res.status() >= 400) log.httpErrors.push(`${res.status()} ${res.url()}`); });
  page.on('request', (req) => {
    const u = req.url();
    if (!u.startsWith(origin) && !u.startsWith('data:') && !u.startsWith('https://github.com/')) log.external.push(u);
  });
  page.on('dialog', (d) => { log.dialogs.push(d.message()); d.dismiss().catch(() => {}); });
  return { context, page, log };
}

const url = (p) => `${BASE}${p}`;

/** Wait until the element with this id is scrolled into view below the sticky header. */
async function waitInView(page, id) {
  await page.waitForFunction((sid) => {
    const el = document.getElementById(sid);
    const header = document.querySelector('.site-header');
    if (!el) return false;
    const top = el.getBoundingClientRect().top;
    const headerBottom = header ? header.getBoundingClientRect().bottom : 0;
    return top >= headerBottom - 2 && top < window.innerHeight - 40;
  }, id, { timeout: 5000 });
}

/** In the page: resolves when every animation has finished, or 5 s after the start of the page load at the latest. */
function settleAnimations() {
  const left = Math.max(0, 5000 - performance.now());
  return Promise.race([
    Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))),
    new Promise((resolve) => setTimeout(resolve, left)),
  ]).then(() => true);
}

/**
 * Minimal PNG decoder (8-bit RGB / RGBA, not interlaced: what Chrome's screenshots are) with node:zlib, so the
 * contrast test can read real pixels without any dependency. Returns { width, height, channels, data }.
 */
function decodePng(buffer) {
  assert.equal(buffer.subarray(1, 4).toString('latin1'), 'PNG', 'PNG signature');
  let pos = 8;
  let width; let height; let colorType; let bitDepth; let interlace;
  const idat = [];
  while (pos < buffer.length) {
    const length = buffer.readUInt32BE(pos);
    const type = buffer.subarray(pos + 4, pos + 8).toString('latin1');
    const data = buffer.subarray(pos + 8, pos + 8 + length);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0); height = data.readUInt32BE(4);
      bitDepth = data[8]; colorType = data[9]; interlace = data[12];
    } else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    pos += 12 + length;
  }
  assert.ok(bitDepth === 8 && (colorType === 2 || colorType === 6) && interlace === 0, `unsupported PNG (depth ${bitDepth}, type ${colorType})`);
  const channels = colorType === 6 ? 4 : 3;
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const out = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? out[y * stride + x - channels] : 0;
      const b = y > 0 ? out[(y - 1) * stride + x] : 0;
      const c = x >= channels && y > 0 ? out[(y - 1) * stride + x - channels] : 0;
      let v = line[x];
      if (filter === 1) v += a;
      else if (filter === 2) v += b;
      else if (filter === 3) v += (a + b) >> 1;
      else if (filter === 4) { const p = a + b - c; const pa = Math.abs(p - a); const pb = Math.abs(p - b); const pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      out[y * stride + x] = v & 255;
    }
  }
  return { width, height, channels, data: out };
}

/** WCAG relative luminance and contrast ratio of { r, g, b } colours (0-255). */
const relLum = ({ r, g, b }) => {
  const ch = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
};
const ratioOf = (a, b) => { const [x, y] = [relLum(a), relLum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

function decodeIssue(href) {
  const u = new URL(href);
  return { base: `${u.origin}${u.pathname}`, title: u.searchParams.get('title'), body: u.searchParams.get('body'), keys: [...u.searchParams.keys()] };
}

// Contrast calculation (WCAG 2.1) run inside the page; returns every text element below the required ratio.
function contrastAudit() {
  const parse = (c) => {
    const m = /rgba?\(([^)]+)\)/.exec(c);
    if (!m) return null;
    const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  };
  const over = (top, bottom) => {
    const a = top.a + bottom.a * (1 - top.a);
    if (a === 0) return { r: 0, g: 0, b: 0, a: 0 };
    const mix = (k) => (top[k] * top.a + bottom[k] * bottom.a * (1 - top.a)) / a;
    return { r: mix('r'), g: mix('g'), b: mix('b'), a };
  };
  const lum = ({ r, g, b }) => {
    const ch = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
  };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  const background = (el) => {
    const chain = [];
    for (let n = el; n; n = n.parentElement) chain.push(parse(getComputedStyle(n).backgroundColor) || { r: 0, g: 0, b: 0, a: 0 });
    let bg = { r: 255, g: 255, b: 255, a: 1 };
    for (const layer of chain.reverse()) bg = over(layer, bg);
    return bg;
  };
  const results = [];
  let min = Infinity;
  for (const el of document.body.querySelectorAll('*')) {
    const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim();
    if (!own || ['SCRIPT', 'STYLE', 'NOSCRIPT', 'OPTION'].includes(el.tagName)) continue;
    if (!el.checkVisibility({ visibilityProperty: true })) continue;
    const cs = getComputedStyle(el);
    let opacity = 1;
    for (let n = el; n; n = n.parentElement) opacity *= Number(getComputedStyle(n).opacity);
    const fgRaw = parse(cs.color);
    const bg = background(el);
    const fg = over({ ...fgRaw, a: fgRaw.a * opacity }, bg);
    const size = parseFloat(cs.fontSize);
    const large = size >= 24 || (size >= 18.66 && Number(cs.fontWeight) >= 700);
    const need = large ? 3 : 4.5;
    const r = ratio(fg, bg);
    min = Math.min(min, r);
    if (r < need) results.push({ text: own.slice(0, 40), tag: el.tagName, cls: el.className, ratio: Math.round(r * 100) / 100, need, color: cs.color, bg: `rgb(${Math.round(bg.r)}, ${Math.round(bg.g)}, ${Math.round(bg.b)})` });
  }
  return { failures: results, min: Math.round(min * 100) / 100 };
}

/**
 * Show the root fallback page dist/index.html as a visitor sees it when the host ignores the "/" -> /en/ redirect.
 * Its meta refresh would leave at once, so the refresh target answers 204 No Content (the browser then stays on
 * the page). Only used to look at that page; E-01 checks that the refresh itself works.
 */
async function openRootFallback(page) {
  await page.route(url('/en/'), (route) => route.fulfill({ status: 204, body: '' }));
  const res = await page.goto(url('/index.html'));
  await page.waitForTimeout(500);
  return res;
}

/** Every visible page link in the header, as [href, aria-current, text]. */
const headerNav = (page) => page.locator('#site-nav a').evaluateAll((as) => as.map((a) => [a.getAttribute('href'), a.getAttribute('aria-current'), a.textContent.trim()]));

/** Check every page of every language at the given sizes; returns a list of problems. Screenshots at 375 and 1280 px. */
async function responsive(browser, B, sizes) {
  const problems = [];
  const check = (ok, msg) => { if (!ok) problems.push(msg); };
  for (const { lang, id, path: p } of ALL_PAGES) {
    for (const [width, height] of sizes) {
      const { context, page } = await openPage(browser, { width, height, motion: 'reduce' });
      const where = `[${lang}/${id} ${width}px]`;
      try {
        await page.goto(url(p));
        const overflow = await page.evaluate(() => {
          const vw = document.documentElement.clientWidth;
          const wide = [...document.querySelectorAll('body *')]
            .filter((el) => !el.closest('.visually-hidden') && !el.classList.contains('skip-link') && !el.classList.contains('menu-toggle__label') && el.checkVisibility())
            .filter((el) => el.getBoundingClientRect().right > vw + 1)
            .map((el) => `${el.tagName.toLowerCase()}.${el.className} (right edge ${Math.round(el.getBoundingClientRect().right)}px)`);
          return { scrollWidth: document.documentElement.scrollWidth, vw, wide: wide.slice(0, 5) };
        });
        check(overflow.scrollWidth <= overflow.vw && overflow.wide.length === 0,
          `${where} horizontal scroll: scrollWidth ${overflow.scrollWidth} > viewport ${overflow.vw}; overflowing: ${overflow.wide.join(', ')}`);
        const toggle = page.locator('.menu-toggle');
        const nav = page.locator('#site-nav');
        // The language switch is always visible in the header (NFR-02).
        check(await page.locator('.lang-switch').isVisible(), `${where} language switch not visible`);
        if (width < 960) {
          check(await toggle.isVisible(), `${where} menu button not visible`);
          check(!(await nav.isVisible()), `${where} nav not collapsed`);
          await toggle.click();
          check(await nav.isVisible(), `${where} one tap does not open the menu`);
          check(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${where} open menu causes horizontal scroll`);
          await toggle.click();
          // O-05: the menu label stays on one line, and the menu opened further down the page (the header is
          // sticky) starts at the bottom edge of the header bar instead of hiding under it. Run 6: the page links
          // are part of the sticky header, so the open menu is measured against the header bar above it.
          await page.evaluate(() => window.scrollTo(0, Math.round(document.documentElement.scrollHeight / 2)));
          await toggle.click();
          const geo = await page.evaluate(() => {
            const button = document.querySelector('.menu-toggle');
            const cs = getComputedStyle(button);
            const bar = document.querySelector('.site-header__bar').getBoundingClientRect();
            const navBox = document.getElementById('site-nav').getBoundingClientRect();
            const first = document.querySelector('#site-nav a').getBoundingClientRect();
            const hit = document.elementFromPoint(first.left + 2, first.top + 2);
            return {
              buttonH: button.getBoundingClientRect().height,
              oneLineH: parseFloat(cs.minHeight),
              headerBottom: bar.bottom,
              navTop: navBox.top,
              firstLinkVisible: Boolean(hit && hit.closest('#site-nav')),
              inViewport: navBox.top >= 0 && navBox.top < window.innerHeight,
            };
          });
          check(geo.buttonH <= geo.oneLineH + 1,
            `${where} menu button label wraps: button ${Math.round(geo.buttonH)}px high, one line is ${Math.round(geo.oneLineH)}px`);
          check(geo.navTop >= geo.headerBottom - 0.5,
            `${where} open menu starts ${Math.round(geo.headerBottom - geo.navTop)}px under the header bar (nav top ${Math.round(geo.navTop)}px, bar bottom ${Math.round(geo.headerBottom)}px)`);
          check(geo.inViewport, `${where} menu opened mid-page is not on screen (nav top ${Math.round(geo.navTop)}px)`);
          check(geo.firstLinkVisible, `${where} first menu link is covered`);
          if (width === 320 && id === 'home') await page.screenshot({ path: path.join(SHOT_DIR, `${B.id}-${lang}-menu-open-320.png`) });
          await toggle.click();
          await page.evaluate(() => window.scrollTo(0, 0));
        } else {
          check(!(await toggle.isVisible()), `${where} menu button shown on desktop`);
          check(await nav.isVisible(), `${where} header page links not visible`);
          const links = await page.locator('#site-nav a').evaluateAll((as) => as.map((a) => a.checkVisibility()));
          check(links.length === 6 && links.every(Boolean), `${where} not all six page links visible`);
        }
        if (width === 375 || width === 1280) {
          const kind = width === 375 ? 'mobile' : 'desktop';
          await page.screenshot({ path: path.join(SHOT_DIR, `${B.id}-${lang}-${id}-${kind}-${width}.png`), fullPage: true });
        }
      } finally { await context.close(); }
    }
  }
  return problems;
}

// ---------- tests ----------

for (const B of BROWSERS) {
  describe(`${B.name}`, () => {
    let browser;
    before(async () => {
      browser = await launch(B);
      console.log(`# ${B.id}: ${B.name}, version ${browser.version()}${B.fallback ? ` (executable: ${B.fallback})` : ''}`);
      if (process.env.BASE_URL) {
        const cookies = await passHostCheck(browser);
        hostCookies.set(browser, cookies);
        console.log(`# ${B.id}: host cookies after the bot check: ${cookies.map((c) => c.name).join(', ') || 'none'}`);
      }
    });
    after(async () => { await browser?.close(); });

    // Run 6 (owner feedback): replaces "root '/' is a language chooser ... no automatic redirect".
    test(`E-01 [${B.id}] [FR-03, AC-04] "/" opens the English home page; dist/index.html still leads to /en/ if the server redirect is ignored (also without JS); kk/ru reachable from there`, T, async () => {
      for (const [width, height] of [[1280, 800], [320, 640]]) {
        const { context, page, log } = await openPage(browser, { width, height, motion: 'reduce' });
        try {
          // 1. Server redirect: "/" -> "/en/" (.htaccess on the host, scripts/serve.mjs locally).
          const raw = await page.request.get(url('/'), { maxRedirects: 0 });
          assert.ok([301, 302, 303, 307, 308].includes(raw.status()), `"/" answers ${raw.status()}, expected a redirect`);
          assert.equal(new URL(raw.headers().location, url('/')).href, url('/en/'), 'redirect target');
          const res = await page.goto(url('/'));
          assert.equal(res.status(), 200);
          assert.match(res.headers()['content-type'] || '', /utf-8/i);
          assert.equal(page.url(), url('/en/'), 'the visitor lands on /en/');
          assert.equal(await page.getAttribute('html', 'lang'), 'en');
          assert.equal(await page.title(), content.en.pages.home.title);
          assert.equal((await page.locator('h1').innerText()).trim(), content.en.about.name);
          assert.equal(await page.getAttribute('#site-nav a[aria-current="page"]', 'href'), '../en/', 'Home is the current page');
          assert.equal(await page.getAttribute('.lang-switch a[hreflang="en"]', 'aria-current'), 'true');
          for (const [other, label] of [['kk', 'KK'], ['ru', 'RU'], ['en', 'EN']]) {
            const sw = page.locator(`.lang-switch a[hreflang="${other}"]`);
            assert.ok(await sw.isVisible(), `${other} switch visible`);
            assert.match(await sw.innerText(), new RegExp(label));
          }
          await page.screenshot({ path: path.join(SHOT_DIR, `${B.id}-root-redirect-${width}.png`), fullPage: true });

          // 2. dist/index.html without the server redirect: the meta refresh opens en/.
          const idx = await page.goto(url('/index.html'));
          assert.equal(idx.status(), 200, '/index.html is served (no redirect for the file itself)');
          await page.waitForURL(url('/en/'), { timeout: 10_000 });
          assert.equal(await page.locator('#site-nav').count(), 1, 'the real English home page (with the header) is shown');
          assert.equal(await page.getAttribute('html', 'lang'), 'en');
          assert.deepEqual(log.pageErrors, []);
          assert.deepEqual(log.httpErrors, []);
        } finally { await context.close(); }

        // 3. The same without JavaScript (the refresh is a <meta> tag, no script).
        const noJs = await openPage(browser, { width, height, js: false });
        try {
          await noJs.page.goto(url('/index.html'));
          await noJs.page.waitForURL(url('/en/'), { timeout: 10_000 });
          assert.equal(await noJs.page.locator('#site-nav').count(), 1, 'no-JS visitor lands on the English home page');
        } finally { await noJs.context.close(); }

        // 4. What the fallback page shows while it is open: English text, a link to en/, kk/ru links in their language.
        const fb = await openPage(browser, { width, height, motion: 'reduce' });
        try {
          const res = await openRootFallback(fb.page);
          assert.equal(res.status(), 200);
          assert.equal(fb.page.url(), url('/index.html'));
          assert.equal(await fb.page.getAttribute('html', 'lang'), 'en');
          assert.equal((await fb.page.locator('h1').innerText()).trim(), content.en.about.name);
          assert.ok((await fb.page.locator('main').innerText()).includes(content.en.root.redirect));
          const en = fb.page.locator('main a[href="en/"]');
          assert.ok(await en.isVisible());
          assert.equal((await en.innerText()).trim(), content.en.root.continue);
          for (const [code, name] of [['kk', 'Қазақша'], ['ru', 'Русский']]) {
            const link = fb.page.locator(`main a[hreflang="${code}"]`);
            assert.ok(await link.isVisible(), `${code} link visible`);
            assert.equal((await link.innerText()).trim(), name);
            assert.equal(await link.getAttribute('lang'), code);
            assert.equal(await link.getAttribute('href'), `${code}/`);
          }
          const scroll = await fb.page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
          assert.ok(scroll[0] <= scroll[1], `${width}px: horizontal scroll ${scroll[0]} > ${scroll[1]}`);
          await fb.page.screenshot({ path: path.join(SHOT_DIR, `${B.id}-root-fallback-${width}.png`), fullPage: true });
          await fb.page.unrouteAll();
          for (const code of ['kk', 'ru']) {
            await openRootFallback(fb.page);
            await fb.page.unrouteAll();
            await Promise.all([fb.page.waitForURL(url(`/${code}/`)), fb.page.locator(`main a[hreflang="${code}"]`).click()]);
            assert.equal(await fb.page.getAttribute('html', 'lang'), code);
          }
        } finally { await fb.context.close(); }
      }
    });

    // Run 6: replaces "every section is reachable from the nav" (the one-page anchors are gone).
    test(`E-02 [${B.id}] [FR-13, FR-14, NFR-02] header links reach every page (desktop: 1 click, mobile: 2 taps); exactly the current page has aria-current="page"; home cards and buttons lead to the pages`, T, async () => {
      for (const lang of LANGS) {
        const c = content[lang];
        // Desktop: the page links are always visible in the header.
        let { context, page } = await openPage(browser, { width: 1280, height: 800 });
        try {
          await page.goto(url(`/${lang}/`));
          for (const target of [...PAGES.slice(1), ...[...PAGES].reverse()]) {
            const link = page.locator('#site-nav a', { hasText: c.nav[target.id] }).first();
            const expected = url(`/${lang}/${target.slug}`);
            if (page.url() !== expected) await Promise.all([page.waitForURL(expected), link.click()]);
            const nav = await headerNav(page);
            assert.deepEqual(nav.map(([, , t]) => t), PAGES.map((p) => c.nav[p.id]), `[${lang}/${target.id}] nav texts`);
            assert.deepEqual(nav.filter(([, cur]) => cur === 'page').map(([, , t]) => t), [c.nav[target.id]], `[${lang}/${target.id}] aria-current="page"`);
            assert.ok(nav.every(([, cur, t]) => (t === c.nav[target.id] ? cur === 'page' : cur === null)), `[${lang}/${target.id}] other links not current`);
            assert.equal(await page.title(), c.pages[target.id].title);
            assert.equal((await page.locator('h1').innerText()).trim(), target.h1(c), `[${lang}/${target.id}] h1`);
          }
          // Logo goes home; the home cards lead to every other page; "Request a project" opens the form.
          await page.goto(url(`/${lang}/journey/`));
          await Promise.all([page.waitForURL(url(`/${lang}/`)), page.locator('.logo').click()]);
          for (const target of PAGES.slice(1)) {
            await page.goto(url(`/${lang}/`));
            await Promise.all([page.waitForURL(url(`/${lang}/${target.slug}`)), page.locator('.cards--links a', { hasText: c.nav[target.id] }).click()]);
          }
          await page.goto(url(`/${lang}/`));
          await Promise.all([page.waitForURL(url(`${CONTACT(lang)}#request`)), page.locator('.hero .actions a[href$="#request"]').click()]);
          await waitInView(page, 'request');
          await page.goto(url(`/${lang}/projects/`));
          await Promise.all([page.waitForURL(url(`${CONTACT(lang)}#request`)), page.locator('main a[href$="contact/#request"]').click()]);
          await waitInView(page, 'request');
        } finally { await context.close(); }

        // Mobile: menu button (tap 1) + page link (tap 2).
        ({ context, page } = await openPage(browser, { width: 375, height: 812 }));
        try {
          await page.goto(url(`/${lang}/`));
          for (const target of [...PAGES.slice(1), PAGES[0]]) {
            const toggle = page.locator('.menu-toggle');
            await toggle.click();
            assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
            await Promise.all([
              page.waitForURL(url(`/${lang}/${target.slug}`)),
              page.locator('#site-nav a', { hasText: c.nav[target.id] }).first().click(),
            ]);
            assert.equal(await page.locator('.menu-toggle').getAttribute('aria-expanded'), 'false', 'menu is closed on the new page');
            assert.equal(await page.getAttribute('#site-nav a[aria-current="page"]', 'href'), target.slug ? `../../${lang}/${target.slug}` : `../${lang}/`);
            assert.equal((await page.locator('h1').innerText()).trim(), target.h1(c));
          }
        } finally { await context.close(); }
      }
    });

    test(`E-18 [${B.id}] [FR-13, NFR-02] footer "back to top" link returns the visitor to the top of the page`, T, async () => {
      const problems = [];
      for (const lang of LANGS) {
        for (const motion of ['no-preference', 'reduce']) {
          const { context, page } = await openPage(browser, { width: 1280, height: 800, motion });
          try {
            await page.goto(url(`${CONTACT(lang)}#request`));
            await waitInView(page, 'request');
            await page.locator('.footer-links a[href="#top"]').click();
            const atTop = await page.waitForFunction(() => window.scrollY < 5, null, { timeout: 4000 }).then(() => true, () => false);
            if (!atTop) {
              const y = await page.evaluate(() => Math.round(window.scrollY));
              problems.push(`[${lang}, motion=${motion}] "${content[lang].footer.toTop}" (href="#top") did not scroll to the top: scrollY=${y} after 4 s`);
            }
          } finally { await context.close(); }
        }
      }
      assert.deepEqual(problems, [], '"#top" must scroll to the top (it is the <body>, not the sticky header)');
    });

    // Run 6: replaces "language switch on every page goes to the same section in the other language".
    test(`E-03 [${B.id}] [FR-02, AC-03, AC-01] language switch on every page opens the same page in the other language (and keeps #request on the contact page)`, T, async () => {
      const { context, page } = await openPage(browser);
      try {
        for (const from of LANGS) {
          for (const p of PAGES) {
            for (const to of LANGS.filter((l) => l !== from)) {
              await page.goto(url(`/${from}/${p.slug}`));
              assert.equal(await page.getAttribute(`.lang-switch a[hreflang="${from}"]`, 'aria-current'), 'true');
              await Promise.all([
                page.waitForURL(url(`/${to}/${p.slug}`)),
                page.locator(`.lang-switch a[hreflang="${to}"]`).click(),
              ]);
              assert.equal(await page.getAttribute('html', 'lang'), to, `${from}/${p.id} -> ${to}`);
              assert.equal(await page.title(), content[to].pages[p.id].title);
              assert.equal(await page.getAttribute(`.lang-switch a[hreflang="${to}"]`, 'aria-current'), 'true');
              assert.equal((await page.locator('#site-nav a[aria-current="page"]').innerText()).trim(), content[to].nav[p.id], 'same page is current');
              assert.equal((await page.locator('h1').innerText()).trim(), p.h1(content[to]));
            }
          }
          // AC-03 on the page with an anchor: /from/contact/#request -> /to/contact/#request at the same place.
          const to = from === 'en' ? 'ru' : 'en';
          await page.goto(url(`${CONTACT(from)}#request`));
          await waitInView(page, 'request');
          await Promise.all([page.waitForURL(url(`${CONTACT(to)}#request`)), page.locator(`.lang-switch a[hreflang="${to}"]`).click()]);
          await waitInView(page, 'request');
          // After moving inside the page (hashchange) the switch keeps the new fragment; without one it opens the top.
          await page.goto(url(CONTACT(from)));
          await page.evaluate(() => { location.hash = '#request'; });
          await Promise.all([page.waitForURL(url(`${CONTACT(to)}#request`)), page.locator(`.lang-switch a[hreflang="${to}"]`).click()]);
          await page.goto(url(CONTACT(from)));
          await Promise.all([page.waitForURL(url(CONTACT(to))), page.locator(`.lang-switch a[hreflang="${to}"]`).click()]);
        }
      } finally { await context.close(); }
    });

    test(`E-04 [${B.id}] [AC-01, FR-01, FR-14, NFR-08] every page in every language: <html lang>, title, description and UI texts; UTF-8 Kazakh/Cyrillic text`, T, async () => {
      const { context, page } = await openPage(browser);
      try {
        let kkText = '';
        for (const { lang, id, path: p, h1 } of ALL_PAGES) {
          const c = content[lang];
          const res = await page.goto(url(p));
          assert.equal(res.status(), 200, `${p} status`);
          assert.match(res.headers()['content-type'] || '', /charset=utf-8/i, 'server declares UTF-8');
          assert.equal(await page.evaluate(() => document.characterSet), 'UTF-8');
          assert.equal(await page.getAttribute('html', 'lang'), lang);
          assert.equal(await page.title(), c.pages[id].title, `${p} title`);
          assert.equal(await page.getAttribute('meta[name="description"]', 'content'), c.pages[id].description, `${p} description`);
          assert.equal((await page.locator('h1').innerText()).trim(), h1(c), `${p} h1`);
          assert.equal((await page.locator('.skip-link').textContent()).trim(), c.skip);
          assert.equal(await page.getAttribute('.lang-switch', 'aria-label'), c.header.langLabel);
          assert.equal(await page.getAttribute('#site-nav', 'aria-label'), c.header.navLabel);
          assert.deepEqual((await headerNav(page)).map(([, , t]) => t), PAGES.map((pg) => c.nav[pg.id]));
          // The visible logo text is the name (a visually hidden " — home page" follows it for screen readers).
          assert.equal((await page.locator('.logo').evaluate((a) => a.firstChild.textContent)).trim(), c.about.name);
          if (id === 'contact') {
            assert.equal((await page.locator('#request-title').innerText()).trim(), c.request.heading);
            assert.equal((await page.locator('button[type="submit"]').innerText()).trim(), c.request.submit);
            assert.equal((await page.locator('label[for="req-name"]').innerText()).trim(), c.request.nameLabel);
            assert.equal(await page.locator('#req-type option').first().innerText(), c.request.typePlaceholder);
          }
          if (id === 'education') {
            const h2 = (await page.locator('main h2').allInnerTexts()).map((t) => t.trim());
            assert.deepEqual(h2, [c.education.kbtu.title, c.education.school.title, c.courses.heading]);
          }

          const text = await page.evaluate(() => document.body.innerText);
          assert.ok(!text.includes('�'), `${p}: no replacement characters`);
          assert.doesNotMatch(text, /Ã.|Ð.|Ñ.|Ò./, `${p}: no mojibake (UTF-8 read as Latin-1)`);
          if (lang !== 'en') assert.match(text, /[Ѐ-ӿ]/);
          if (lang === 'kk') kkText += text;
          if (p === '/kk/') {
            // Every Kazakh letter is drawn with a real glyph (wider than zero). E-22 checks that it is Montserrat.
            const widths = await page.evaluate(() => {
              const ctx = document.createElement('canvas').getContext('2d');
              ctx.font = getComputedStyle(document.body).font;
              const tofu = ctx.measureText('\u{10FFFD}').width;
              return { tofu, letters: [...'әғқңөұүһі'].map((ch) => ctx.measureText(ch).width) };
            });
            assert.ok(widths.letters.every((w) => w > 0), JSON.stringify(widths));
          }
        }
        for (const ch of ['ә', 'ғ', 'қ', 'ң', 'ө', 'ұ', 'ү', 'і']) assert.ok(kkText.includes(ch), `Kazakh letter ${ch} rendered`);
      } finally { await context.close(); }
    });

    test(`E-05 [${B.id}] [NFR-01, AC-05] every page: no horizontal scroll at 375/768/1280 px; mobile menu opens with one tap; desktop+mobile screenshots`, T, async () => {
      const problems = await responsive(browser, B, [[375, 812], [768, 1024], [1280, 800]]);
      // The 404 page, for the record.
      const { context, page } = await openPage(browser, { width: 375, height: 812, motion: 'reduce' });
      try {
        await page.goto(url('/404-check-missing-page'));
        await page.screenshot({ path: path.join(SHOT_DIR, `${B.id}-404-mobile-375.png`), fullPage: true });
      } finally { await context.close(); }
      assert.deepEqual(problems, [], 'responsive layout problems');
    });

    test(`E-19 [${B.id}] [NFR-01, O-05] range limits on every page: no horizontal scroll at 320 px and 1920 px; at 320 px the menu button stays one line high and the open menu is not under the header`, T, async () => {
      const problems = await responsive(browser, B, [[320, 640], [1920, 1080]]);
      assert.deepEqual(problems, [], 'responsive layout problems');
    });

    test(`E-06 [${B.id}] [NFR-05, NFR-06] every internal link and asset of every page returns 200; in-page anchors exist; fonts are served as font/woff2; no requests to other hosts`, T, async () => {
      const { context, page, log } = await openPage(browser);
      try {
        const origin = new URL(BASE).origin;
        const checked = new Map();
        for (const p of ['/index.html', ...ALL_PAGES.map((x) => x.path), '/404.html']) {
          const pageRes = await page.goto(url(p), { waitUntil: 'load' });
          if (p === '/index.html') await page.waitForURL(url('/en/')); // let its meta refresh finish first
          const pageUrl = url(p);
          checked.set(new URL(pageUrl).href, pageRes.status());
          assert.equal(pageRes.status(), 200, `${p} returned ${pageRes.status()}`);
          const refs = await page.request.get(pageUrl).then((r) => r.text()).then((html) =>
            [...html.matchAll(/\b(href|src)="([^"]+)"/g)].map((m) => m[2]));
          for (const ref of refs) {
            const abs = new URL(ref.replace(/&amp;/g, '&'), pageUrl);
            if (abs.origin !== origin) continue;
            if (ref.startsWith('#') || (abs.hash && abs.pathname !== new URL(pageUrl).pathname)) {
              // In-page anchors, and anchors on another page (contact/#request), must have a target.
              const target = abs.hash.slice(1);
              const at = new URL(abs.href); at.hash = '';
              await page.goto(at.href);
              const exists = await page.evaluate((id) => !!document.getElementById(id), target);
              assert.ok(exists, `${p}: anchor ${ref} has no target`);
              if (ref.startsWith('#')) continue;
            }
            abs.hash = '';
            if (!checked.has(abs.href)) {
              const res = await page.request.get(abs.href, { maxRedirects: 0 });
              checked.set(abs.href, res.status());
            }
            assert.equal(checked.get(abs.href), 200, `${p}: ${ref} -> ${abs.href} returned ${checked.get(abs.href)}`);
          }
        }
        // 18 language pages + /index.html + /404.html + main.css, site.js, request-form.js (the fonts are checked below).
        assert.ok(checked.size >= 23, `checked ${checked.size} URLs`);
        // Assets really are served with the right types (the fonts are referenced from the CSS, not from HTML).
        const css = await (await page.request.get(url('/assets/css/main.css'))).text();
        const fonts = [...css.matchAll(/url\("\.\.\/fonts\/([^"]+)"\)/g)].map((m) => `/assets/fonts/${m[1]}`);
        assert.equal(fonts.length, 9);
        for (const [asset, type] of [['/assets/css/main.css', /text\/css/], ['/assets/js/site.js', /javascript/], ['/assets/js/request-form.js', /javascript/], ...fonts.map((f) => [f, /font\/woff2/])]) {
          const res = await page.request.get(url(asset));
          assert.equal(res.status(), 200, asset);
          assert.match(res.headers()['content-type'] || '', type, asset);
        }
        assert.equal((await page.request.get(url('/assets/fonts/OFL-Montserrat.txt'))).status(), 200, 'font licence is published');
        assert.deepEqual(log.external, [], 'no requests to other hosts (fonts, CDNs, trackers)');
        assert.deepEqual(log.failed, []);
      } finally { await context.close(); }
    });

    test(`E-07 [${B.id}] [AC-13, NFR-05] external links on every page: https, target=_blank, rel="noopener noreferrer"; GitHub opens in a new tab without opener`, T, async () => {
      const { context, page, log } = await openPage(browser);
      try {
        for (const lang of LANGS) {
          let count = 0;
          for (const p of PAGES) {
            await page.goto(url(`/${lang}/${p.slug}`));
            const ext = await page.locator('a[href^="http"]').evaluateAll((as) => as.map((a) => ({
              href: a.getAttribute('href'), target: a.getAttribute('target'), rel: (a.getAttribute('rel') || '').split(/\s+/),
            })));
            assert.ok(ext.length >= 1, `[${lang}/${p.id}] external links found`);
            count += ext.length;
            for (const a of ext) {
              assert.match(a.href, /^https:\/\//, `[${lang}/${p.id}] ${a.href} uses https`);
              assert.equal(a.target, '_blank', `[${lang}/${p.id}] ${a.href}`);
              assert.ok(a.rel.includes('noopener') && a.rel.includes('noreferrer'), `[${lang}/${p.id}] ${a.href} rel=${a.rel.join(' ')}`);
            }
            assert.ok(ext.some((a) => a.href === 'https://github.com/yernur-sh'), `[${lang}/${p.id}] GitHub profile link`);
          }
          assert.ok(count >= 3, `[${lang}] external links found`);
          await page.goto(url(CONTACT(lang)));
          const [popup] = await Promise.all([
            context.waitForEvent('page'),
            page.locator('main a[href="https://github.com/yernur-sh"]').click(),
          ]);
          await popup.waitForLoadState();
          assert.equal(popup.url(), 'https://github.com/yernur-sh', 'opens the GitHub profile (stubbed)');
          assert.equal(await popup.evaluate(() => window.opener), null, 'new tab has no window.opener');
          assert.equal(page.url(), url(CONTACT(lang)), 'the site stays open in the original tab');
          await popup.close();
        }
        assert.ok(log.github.every((u) => u === 'https://github.com/yernur-sh'), 'only the stub was hit');
      } finally { await context.close(); }
    });

    test(`E-08 [${B.id}] [FR-11, AC-08, AC-01] empty submit shows localized errors next to each field and sends nothing`, T, async () => {
      for (const lang of LANGS) {
        const c = content[lang].request;
        const { context, page, log } = await openPage(browser, { stubOpen: true });
        try {
          await page.goto(url(`${CONTACT(lang)}#request`));
          const submit = page.locator('#request-form button[type="submit"]');
          assert.ok(await submit.isEnabled(), 'JS enables the button');
          // Public-issue warning is visible right next to the button.
          const warn = page.locator('#req-warning');
          assert.ok(await warn.isVisible());
          assert.equal((await warn.innerText()).trim(), c.publicWarning);
          const [w, b] = await page.evaluate(() => ['#req-warning', '#request-form button[type="submit"]'].map((sel) => {
            const r = document.querySelector(sel).getBoundingClientRect();
            return { y: r.y, height: r.height };
          }));
          assert.ok(b.y - (w.y + w.height) < 60 && b.y > w.y, 'warning directly above the button');

          await submit.click();
          for (const [field, key] of [['name', 'nameRequired'], ['type', 'typeRequired'], ['description', 'descriptionRequired']]) {
            const err = page.locator(`#req-${field}-error`);
            assert.ok(await err.isVisible(), `[${lang}] ${field} error visible`);
            assert.equal((await err.textContent()).trim(), c.errors[key], `[${lang}] ${field} message`);
            assert.equal(await page.getAttribute(`#req-${field}`, 'aria-invalid'), 'true');
            // Both boxes in the same frame: during the one-time entrance animation the whole section moves, so boxes
            // read one after another can come from different frames (seen on the slow host, deployed run 4).
            const [fieldBox, errBox] = await page.evaluate((f) => [`#req-${f}`, `#req-${f}-error`].map((sel) => {
              const r = document.querySelector(sel).getBoundingClientRect();
              return { y: r.y, height: r.height };
            }), field);
            assert.ok(errBox.y >= fieldBox.y + fieldBox.height - 1 && errBox.y - (fieldBox.y + fieldBox.height) < 40, `${field} error is right under the field`);
          }
          // Run 6: no "error:" prefix any more, so the summary is exactly the localized text.
          assert.equal((await page.locator('#req-status').innerText()).trim(), c.errors.summary);
          assert.equal(await page.evaluate(() => document.activeElement.id), 'req-name', 'focus moves to the first invalid field');
          assert.deepEqual(await page.evaluate(() => window.__opened), [], 'window.open not called');
          assert.equal(page.url(), url(`${CONTACT(lang)}#request`), 'no navigation');
          assert.deepEqual(log.github, [], 'nothing sent to GitHub');
        } finally { await context.close(); }
      }
    });

    test(`E-09 [${B.id}] [FR-11, AC-08] invalid values (too short / too long / no type) show the right localized messages; fixed fields clear`, T, async () => {
      for (const lang of LANGS) {
        const e = content[lang].request.errors;
        const { context, page, log } = await openPage(browser, { stubOpen: true });
        try {
          await page.goto(url(`${CONTACT(lang)}#request`));
          const submit = page.locator('#request-form button[type="submit"]');
          const msg = async (f) => ((await page.locator(`#req-${f}-error`).isVisible()) ? (await page.locator(`#req-${f}-error`).textContent()).trim() : '');

          await page.fill('#req-name', 'Ә');
          await page.fill('#req-description', 'қысқа');
          await submit.click();
          assert.equal(await msg('name'), e.nameTooShort);
          assert.equal(await msg('type'), e.typeRequired);
          assert.equal(await msg('description'), e.descriptionTooShort);

          await page.fill('#req-name', 'Ә'.repeat(81));
          await page.selectOption('#req-type', 'website');
          await page.fill('#req-description', 'ө'.repeat(1001));
          await submit.click();
          assert.equal(await msg('name'), e.nameTooLong);
          assert.equal(await msg('type'), '', 'type error cleared');
          assert.equal(await msg('description'), e.descriptionTooLong);

          // Typing a valid value clears the error immediately (input event).
          await page.fill('#req-name', 'Ернұр');
          assert.equal(await msg('name'), '');
          assert.equal(await page.getAttribute('#req-name', 'aria-invalid'), null);
          await page.fill('#req-description', '   ');
          assert.equal(await msg('description'), e.descriptionRequired, 'whitespace only counts as empty');

          assert.deepEqual(await page.evaluate(() => window.__opened), []);
          assert.deepEqual(log.github, []);
        } finally { await context.close(); }
      }
    });

    test(`E-10 [${B.id}] [FR-11, AC-09, NFR-05, NFR-08] valid submit builds an encoded GitHub issue URL (stubbed window.open) and shows a localized confirmation`, T, async () => {
      for (const lang of LANGS) {
        const c = content[lang].request;
        const { context, page, log } = await openPage(browser, { stubOpen: true });
        try {
          await page.goto(url(`${CONTACT(lang)}#request`));
          const name = 'Ернұр <b>&</b> #1';
          const description = 'Қосымша керек: баға < 100% & өлшем > 3 #tag <img src=x onerror=alert(1)> a=b&c=d';
          await page.fill('#req-name', name);
          await page.selectOption('#req-type', 'mobile');
          await page.fill('#req-description', description);
          await page.locator('#request-form button[type="submit"]').click();

          const opened = await page.evaluate(() => window.__opened);
          assert.equal(opened.length, 1, 'window.open called exactly once');
          const [href, target, features] = opened[0];
          assert.equal(target, '_blank');
          assert.match(features, /noopener/);
          const issue = decodeIssue(href);
          assert.equal(issue.base, ISSUE_URL);
          assert.deepEqual(issue.keys, ['title', 'body']);
          assert.equal(issue.title, `${c.issue.titlePrefix}: ${c.typeMobile} — ${name}`);
          assert.ok(issue.body.includes(description), 'description unchanged after encoding');
          assert.ok(issue.body.includes(`**${c.issue.type}:** ${c.typeMobile}`), 'localized project type in body');
          assert.ok(href.length <= 6000);

          const status = page.locator('#req-status');
          // Run 6: no "ok:" prefix any more, so the message is exactly the localized text.
          assert.equal((await status.locator('.status--ok').innerText()).trim(), c.success);
          const link = status.locator('a');
          assert.equal(await link.getAttribute('href'), href);
          assert.equal(await link.getAttribute('rel'), 'noopener noreferrer');
          assert.equal((await link.innerText()).trim(), c.successLink);
          // User input never becomes HTML.
          assert.equal(await page.locator('img').count(), 0, 'no <img> injected');
          assert.equal(await page.locator('#request-form b').count(), 0, 'no <b> injected');
          assert.deepEqual(log.dialogs, [], 'no script executed from input');
          assert.deepEqual(log.github, [], 'nothing was requested from GitHub');
        } finally { await context.close(); }
      }
    });

    test(`E-11 [${B.id}] [NFR-03, AC-07] structure of every page: one h1, heading order, alt text, labels, landmarks, unique ids, accessible names, labelled sections`, T, async () => {
      const { context, page } = await openPage(browser);
      try {
        for (const p of [...ALL_PAGES.map((x) => x.path), '/404.html']) {
          await page.goto(url(p));
          const audit = await page.evaluate(() => {
            const problems = [];
            const hs = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].map((h) => Number(h.tagName[1]));
            if (hs.filter((l) => l === 1).length !== 1) problems.push(`h1 count ${hs.filter((l) => l === 1).length}`);
            if (hs[0] !== 1) problems.push('first heading is not h1');
            hs.forEach((l, i) => { if (i && l > hs[i - 1] + 1) problems.push(`heading jump h${hs[i - 1]} -> h${l}`); });
            for (const img of document.querySelectorAll('img')) if (!img.hasAttribute('alt')) problems.push(`img without alt ${img.src}`);
            for (const el of document.querySelectorAll('input, select, textarea')) {
              const label = el.id && document.querySelector(`label[for="${el.id}"]`);
              if (!(label && label.textContent.trim()) && !el.getAttribute('aria-label')) problems.push(`unlabelled ${el.name}`);
            }
            const ids = [...document.querySelectorAll('[id]')].map((e) => e.id);
            ids.filter((id, i) => ids.indexOf(id) !== i).forEach((id) => problems.push(`duplicate id ${id}`));
            for (const el of document.querySelectorAll('[aria-describedby],[aria-labelledby],[aria-controls]')) {
              for (const attr of ['aria-describedby', 'aria-labelledby', 'aria-controls']) {
                for (const id of (el.getAttribute(attr) || '').split(/\s+/).filter(Boolean)) {
                  if (!document.getElementById(id)) problems.push(`${attr}="${id}" points nowhere`);
                }
              }
            }
            for (const el of document.querySelectorAll('a[href], button')) {
              if (!(el.textContent.trim() || el.getAttribute('aria-label'))) problems.push(`no accessible name: ${el.outerHTML.slice(0, 60)}`);
            }
            // Run 6 (replaces "at least 7 labelled sections" of the one-page layout): every section in <main> is
            // labelled by a heading inside it.
            for (const sec of document.querySelectorAll('main section:not([lang])')) {
              const by = sec.getAttribute('aria-labelledby');
              const h = by && document.getElementById(by);
              if (!h || !sec.contains(h) || !/^H[1-6]$/.test(h.tagName)) problems.push(`section without its own heading label: ${sec.outerHTML.slice(0, 60)}`);
            }
            if (!/^(kk|ru|en)$/.test(document.documentElement.lang)) problems.push('bad html lang');
            return { problems, images: document.querySelectorAll('img').length, headings: hs.length, sections: document.querySelectorAll('main section[aria-labelledby]').length };
          });
          assert.deepEqual(audit.problems, [], `${p}: ${JSON.stringify(audit)}`);
          assert.equal(await page.getByRole('main').count(), 1, `${p}: one main landmark`);
          if (p !== '/404.html') {
            assert.ok(audit.sections >= 1, `${p}: at least one labelled section`);
            assert.equal(await page.getByRole('banner').count(), 1, `${p}: header landmark`);
            assert.equal(await page.getByRole('contentinfo').count(), 1, `${p}: footer landmark`);
            assert.equal(await page.getByRole('navigation').count(), 2, `${p}: language nav + page nav`);
            assert.equal(await page.locator('header.site-header nav').count(), 2, `${p}: both navigations are in the header`);
          } else {
            assert.equal(await page.getAttribute('html', 'lang'), 'en', '404 defaults to English');
          }
        }
      } finally { await context.close(); }
    });

    test(`E-12 [${B.id}] [AC-06, NFR-03, R-05] keyboard: skip link is first and works; every focusable element shows a visible focus and is not under the sticky header (Tab and Shift+Tab, every page); Esc closes the menu`, T, async () => {
      for (const lang of LANGS) {
        for (const target of [PAGES[0], PAGES[5]]) {
          let { context, page } = await openPage(browser, { width: 1280, height: 800 });
          try {
            await page.goto(url(`/${lang}/${target.slug}`));
            await page.keyboard.press('Tab');
            const first = await page.evaluate(() => {
              const el = document.activeElement;
              const r = el.getBoundingClientRect();
              return { cls: el.className, text: el.textContent.trim(), top: r.top, bottom: r.bottom, outline: getComputedStyle(el).outlineStyle };
            });
            assert.equal(first.cls, 'skip-link', 'first Tab focuses the skip link');
            assert.equal(first.text, content[lang].skip);
            assert.ok(first.top >= 0 && first.bottom <= 800, `skip link appears on screen: ${JSON.stringify(first)}`);
            assert.notEqual(first.outline, 'none');
            await page.keyboard.press('Enter');
            await page.waitForFunction(() => location.hash === '#content');
            assert.equal(await page.evaluate(() => document.activeElement.id), 'content', 'focus moves to <main>');
            await page.keyboard.press('Tab');
            assert.ok(await page.evaluate(() => !!document.activeElement.closest('main')), 'next Tab stays in the main content');

            // Walk through the whole page with Tab.
            await page.goto(url(`/${lang}/${target.slug}`));
            await page.evaluate(() => document.activeElement?.blur());
            const expected = await page.evaluate(() => [...document.querySelectorAll('a[href], button, input, select, textarea, [tabindex]')]
              .filter((el) => el.tabIndex >= 0 && !el.disabled && el.checkVisibility()).length);
            const seen = [];
            for (let i = 0; i < expected; i++) {
              await page.keyboard.press('Tab');
              seen.push(await page.evaluate(() => {
                const el = document.activeElement;
                const cs = getComputedStyle(el);
                const visible = (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 2) || cs.boxShadow !== 'none';
                return { el: `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}.${el.className} "${el.textContent.trim().slice(0, 20)}"`, visible, outline: `${cs.outlineStyle} ${cs.outlineWidth} ${cs.outlineColor}` };
              }));
            }
            const invisible = seen.filter((s) => !s.visible);
            assert.deepEqual(invisible, [], 'elements without a visible focus indicator');
            assert.ok(new Set(seen.map((s) => s.el)).size >= 15, `Tab reached ${seen.length} elements`);
          } finally { await context.close(); }
        }

        // Mobile: the menu works with the keyboard and Esc closes it.
        let { context, page } = await openPage(browser, { width: 375, height: 812 });
        try {
          await page.goto(url(`/${lang}/`));
          await page.locator('.menu-toggle').focus();
          await page.keyboard.press('Enter');
          assert.equal(await page.getAttribute('.menu-toggle', 'aria-expanded'), 'true');
          await page.keyboard.press('Tab');
          assert.ok(await page.evaluate(() => !!document.activeElement.closest('#site-nav')), 'Tab moves into the opened menu');
          await page.keyboard.press('Escape');
          assert.equal(await page.getAttribute('.menu-toggle', 'aria-expanded'), 'false');
          assert.equal(await page.evaluate(() => document.activeElement.className), 'menu-toggle', 'focus returns to the menu button');
        } finally { await context.close(); }

        // R-05 (WCAG 2.2 SC 2.4.11 Focus Not Obscured), now on every page: walk forwards with Tab, then backwards
        // with Shift+Tab; every focused element outside the header must lie completely below the sticky header.
        for (const target of PAGES) {
          for (const [width, height] of [[1280, 800], [375, 812]]) {
            ({ context, page } = await openPage(browser, { width, height, motion: 'reduce' }));
            try {
              await page.goto(url(`/${lang}/${target.slug}`));
              await page.evaluate(() => document.activeElement?.blur());
              // Number every focusable element; those outside the header (and not the skip link) must all be
              // reached and lie below the header.
              const { count, outside } = await page.evaluate(() => {
                const header = document.querySelector('.site-header');
                const all = [...document.querySelectorAll('a[href], button, input, select, textarea, [tabindex]')]
                  .filter((el) => el.tabIndex >= 0 && !el.disabled && el.checkVisibility());
                all.forEach((el, i) => el.setAttribute('data-e2e-focus', String(i)));
                return { count: all.length, outside: all.filter((el) => !header.contains(el) && !el.classList.contains('skip-link')).map((el) => el.getAttribute('data-e2e-focus')) };
              });
              const probe = () => page.evaluate(() => {
                const el = document.activeElement;
                const header = document.querySelector('.site-header');
                if (!el || el === document.body || header.contains(el) || el.classList.contains('skip-link')) return { skip: true };
                const r = el.getBoundingClientRect();
                const headerBottom = header.getBoundingClientRect().bottom;
                const name = `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''} "${el.textContent.trim().slice(0, 20)}"`;
                return { index: el.getAttribute('data-e2e-focus'), name, ok: r.top >= headerBottom - 1 && r.bottom > headerBottom, top: Math.round(r.top), bottom: Math.round(r.bottom), headerBottom: Math.round(headerBottom) };
              });
              const covered = [];
              for (const key of ['Tab', 'Shift+Tab']) {
                const reached = new Set();
                for (let i = 0; i < count; i++) {
                  await page.keyboard.press(key);
                  const r = await probe();
                  if (r.skip) continue;
                  reached.add(r.index);
                  if (!r.ok) covered.push(`${key} ${r.name}: top ${r.top}, bottom ${r.bottom}, header bottom ${r.headerBottom}`);
                }
                // Run 6 (the header now holds the page links, so "checked >= count" no longer fits): every focusable
                // element outside the header is reached and probed in each direction.
                // Shift+Tab starts ON the last element (where the Tab walk ended), so that one is not moved to again.
                const missed = outside.filter((i) => !reached.has(i) && !(key === 'Shift+Tab' && i === String(count - 1)));
                assert.ok(outside.length >= 2 && missed.length === 0,
                  `[${lang}/${target.id} ${width}px] ${key}: ${missed.length} of ${outside.length} elements outside the header not reached`);
              }
              assert.deepEqual(covered, [], `[${lang}/${target.id} ${width}px] focused elements under the sticky header`);
            } finally { await context.close(); }
          }
        }
      }
    });

    test(`E-13 [${B.id}] [NFR-03, AC-07] text colour contrast computed from styles is at least 4.5:1 (3:1 large text) on every page`, T, async () => {
      for (const [width, height] of [[1280, 800], [375, 812]]) {
        const { context, page } = await openPage(browser, { width, height, stubOpen: true, motion: 'reduce' });
        try {
          await openRootFallback(page);
          let audit = await page.evaluate(contrastAudit);
          assert.deepEqual(audit.failures, [], `/index.html (fallback) at ${width}px: low contrast`);
          await page.unrouteAll();
          for (const p of [...ALL_PAGES.map((x) => x.path), '/404.html']) {
            await page.goto(url(p));
            if (/\/contact\/$/.test(p)) await page.locator('#request-form button[type="submit"]').click(); // also audit the error texts
            if (p !== '/404.html' && width < 960) await page.locator('.menu-toggle').click(); // and the opened menu
            const { failures, min } = await page.evaluate(contrastAudit);
            assert.deepEqual(failures, [], `${p} at ${width}px: low contrast`);
            assert.ok(min >= 4.5 || min >= 3, `${p} min ratio ${min}`);
          }
          // Success message colour too.
          await page.goto(url('/en/contact/#request'));
          await page.fill('#req-name', 'Test');
          await page.selectOption('#req-type', 'website');
          await page.fill('#req-description', 'A website for my small project, please.');
          await page.locator('#request-form button[type="submit"]').click();
          assert.deepEqual((await page.evaluate(contrastAudit)).failures, []);
          // And the fallback notice of the form (shown when the form script does not run).
          await context.route(/\/assets\/js\/request-form\.js/, (route) => route.abort());
          await page.goto(url('/kk/contact/'));
          assert.ok(await page.locator('#req-fallback').isVisible());
          audit = await page.evaluate(contrastAudit);
          assert.deepEqual(audit.failures, [], 'fallback notice contrast');
        } finally { await context.close(); }
      }
    });

    test(`E-14 [${B.id}] [error handling, FR-01] unknown URLs and a missing language return the 404 page (English first, then kk/ru) with working styles and links`, T, async () => {
      const { context, page, log } = await openPage(browser);
      try {
        for (const p of ['/no-such-page', '/de/', '/kk/missing/deep/page.html', '/en/blog/']) {
          const res = await page.goto(url(p));
          assert.equal(res.status(), 404, `${p} status`);
          assert.equal((await page.locator('h1').innerText()).trim(), '404');
          assert.equal(await page.getAttribute('html', 'lang'), 'en', 'English is the default');
          assert.equal(await page.title(), content.en.notFound.title);
          assert.deepEqual(await page.locator('main section[lang]').evaluateAll((s) => s.map((x) => x.lang)), ['en', 'kk', 'ru']);
          for (const lang of LANGS) {
            const block = page.locator(`section[lang="${lang}"]`);
            assert.equal((await block.locator('h2').innerText()).trim(), content[lang].notFound.title);
            assert.ok((await block.innerText()).includes(content[lang].notFound.text));
            assert.equal(await block.locator('a').getAttribute('href'), `/${lang}/`);
          }
          const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
          assert.equal(bg, LIGHT_BG, `${p}: stylesheet loaded (light theme)`);
        }
        await Promise.all([page.waitForURL(url('/en/')), page.locator('section[lang="en"] a').click()]);
        assert.equal(await page.getAttribute('html', 'lang'), 'en');
        const stylesheetErrors = log.httpErrors.filter((e) => !/\/(no-such-page|de\/|kk\/missing\/deep\/page\.html|en\/blog\/)$/.test(e));
        assert.deepEqual(stylesheetErrors, [], 'only the missing pages themselves returned errors');
        // Hidden files are not served.
        assert.equal((await page.request.get(url('/.htaccess'))).status(), 404);
      } finally { await context.close(); }
    });

    test(`E-15 [${B.id}] [error handling, FR-01, FR-02, NFR-02] without JavaScript (or if scripts fail) every page, the header links and the language switch still work`, T, async () => {
      for (const lang of LANGS) {
        const c = content[lang];
        let { context, page, log } = await openPage(browser, { width: 375, height: 812, js: false });
        try {
          for (const p of PAGES) {
            await page.goto(url(`/${lang}/${p.slug}`));
            assert.equal(await page.getAttribute('html', 'class'), null, 'no .js class');
            assert.ok(await page.locator('#site-nav').isVisible(), `${p.id}: page links visible (not collapsed) without JS`);
            assert.ok(!(await page.locator('.menu-toggle').isVisible()), `${p.id}: menu button hidden without JS`);
            assert.ok(await page.locator('h1').isVisible(), `${p.id}: h1 visible`);
            assert.equal((await page.locator('h1').innerText()).trim(), p.h1(c));
          }
          await page.goto(url(CONTACT(lang)));
          const notice = page.locator('.notice');
          assert.ok(await notice.isVisible(), 'noscript notice shown');
          assert.ok((await notice.innerText()).includes(c.request.noscript));
          assert.equal(await notice.locator('a').getAttribute('href'), ISSUE_URL);
          assert.ok(await page.locator('#request-form button[type="submit"]').isDisabled(), 'form cannot be submitted without JS');
          await Promise.all([page.waitForURL(url(`/${lang}/projects/`)), page.locator('#site-nav a', { hasText: c.nav.projects }).click()]);
          const to = lang === 'ru' ? 'en' : 'ru';
          await Promise.all([page.waitForURL(url(`/${to}/projects/`)), page.locator(`.lang-switch a[hreflang="${to}"]`).click()]);
          assert.equal(await page.getAttribute('html', 'lang'), to, 'switch works without JS (same page)');
          assert.deepEqual(log.github, []);
        } finally { await context.close(); }

        // JS on, but both scripts fail to load (e.g. blocked by the host): content must stay readable.
        ({ context, page, log } = await openPage(browser, { width: 375, height: 812 }));
        try {
          await context.route(/\/assets\/js\//, (route) => route.abort());
          for (const p of [PAGES[0], PAGES[5]]) {
            await page.goto(url(`/${lang}/${p.slug}`));
            assert.ok(await page.locator('#site-nav').isVisible(), 'page links stay visible when site.js fails');
            assert.equal((await page.locator('h1').innerText()).trim(), p.h1(c));
          }
          assert.deepEqual(log.pageErrors, [], 'no uncaught errors');
        } finally { await context.close(); }
      }
    });

    test(`E-20 [${B.id}] [error handling, FR-11, O-02] if request-form.js fails to load, the disabled form is explained and the direct GitHub link is offered`, T, async () => {
      const problems = [];
      const check = (ok, msg) => { if (!ok) problems.push(msg); };
      for (const lang of LANGS) {
        const c = content[lang];
        // Only the form script fails (site.js works) / both scripts fail / everything works.
        for (const blocked of [/\/assets\/js\/request-form\.js/, /\/assets\/js\//, null]) {
          const label = blocked ? `[${lang}, blocked ${blocked}]` : `[${lang}, scripts load]`;
          const { context, page, log } = await openPage(browser, { width: 375, height: 812 });
          try {
            if (blocked) await context.route(blocked, (route) => route.abort());
            await page.goto(url(CONTACT(lang)), { waitUntil: 'load' });
            const submit = page.locator('#request-form button[type="submit"]');
            const notice = page.locator('#req-fallback');
            if (blocked) {
              check(await submit.isDisabled(), `${label} submit should stay disabled`);
              check(await notice.isVisible(), `${label} no explanation shown next to the disabled form`);
              if (await notice.isVisible()) {
                check((await notice.innerText()).includes(c.request.noscript), `${label} explanation text is not localized`);
                check(await notice.locator('a').getAttribute('href') === ISSUE_URL, `${label} fallback link does not open a new issue`);
                check(await notice.locator('a').getAttribute('target') === '_blank', `${label} fallback link not in a new tab`);
              }
            } else {
              check(!(await submit.isDisabled()), `${label} submit not enabled`);
              check(!(await notice.isVisible()), `${label} fallback notice still shown although the form works`);
            }
            check(log.pageErrors.length === 0, `${label} page errors: ${log.pageErrors.join('; ')}`);
            check(log.github.length === 0, `${label} GitHub was contacted`);
          } finally { await context.close(); }
        }
      }
      assert.deepEqual(problems, [], 'request form fallback');
    });

    test(`E-16 [${B.id}] [NFR-04, NFR-05] no console errors, page errors, failed requests, cookies or storage on any page`, T, async () => {
      for (const [width, height] of [[1280, 800], [375, 812]]) {
        const { context, page, log } = await openPage(browser, { width, height, stubOpen: true });
        try {
          await page.goto(url('/'));
          await page.waitForURL(url('/en/'));
          for (const lang of LANGS) {
            for (const p of PAGES) {
              await page.goto(url(`/${lang}/${p.slug}`));
              if (width < 960) { await page.locator('.menu-toggle').click(); await page.locator('.menu-toggle').click(); }
            }
            await page.goto(url(`${CONTACT(lang)}#request`));
            await page.locator('#request-form button[type="submit"]').click();
            await page.fill('#req-name', 'Тест');
            await page.selectOption('#req-type', 'other');
            await page.fill('#req-description', 'Тексеру үшін жазылған сипаттама мәтіні.');
            await page.locator('#request-form button[type="submit"]').click();
            await page.goto(url(`/${lang}/journey/`));
          }
          assert.deepEqual(log.console, [], 'console errors');
          assert.deepEqual(log.pageErrors, [], 'uncaught page errors');
          assert.deepEqual(log.failed, [], 'failed requests');
          assert.deepEqual(log.httpErrors, [], 'HTTP errors');
          assert.deepEqual(log.external, [], 'requests to other hosts');
          // The only cookies allowed are the host's own bot-check cookies added before the test (deployed run only,
          // same name and value); the site itself must not set or change any cookie.
          const host = hostCookies.get(browser) ?? [];
          const isHost = (name, value) => host.some((h) => h.name === name && h.value === value);
          assert.deepEqual((await context.cookies()).filter((c) => !isHost(c.name, c.value)), [], 'no cookies set by the site');
          const storage = await page.evaluate(() => ({ local: localStorage.length, session: sessionStorage.length, cookie: document.cookie }));
          storage.cookie = storage.cookie.split('; ').filter((kv) => kv && !isHost(kv.split('=')[0], kv.slice(kv.indexOf('=') + 1))).join('; ');
          assert.deepEqual(storage, { local: 0, session: 0, cookie: '' });
        } finally { await context.close(); }
      }
    });

    test(`E-17 [${B.id}] [AC-10, AC-12, AC-14, FR-04..FR-10, FR-12] required content is visible on its page in every language; Synyp.kz is not a link; privacy note in every footer`, T, async () => {
      const { context, page } = await openPage(browser);
      try {
        for (const lang of LANGS) {
          const c = content[lang];
          const required = {
            home: { 'FR-04 intro': [c.about.name, c.about.lead, c.about.freelance] },
            education: {
              'FR-05 education': [c.education.kbtu.title, c.education.kbtu.text, c.education.school.title],
              'FR-06 courses': [c.courses.intro, c.courses.oop.title, c.courses.networks.title, c.courses.principles.title,
                c.courses.mathIntro, c.courses.calculus.title, c.courses.calculus.text, c.courses.discrete.title, c.courses.discrete.text,
                c.courses.linear.title, c.courses.linear.text], // iteration 4: six courses
            },
            journey: {
              'FR-07 timeline': [c.timeline.school.title, c.timeline.inofest.title, c.timeline.inofest.text, c.timeline.kbtu.title, c.timeline.freelance.title, c.timeline.synyp.title],
              'FR-10 plans': [c.timeline.plans.title, c.timeline.plans.text],
            },
            projects: { 'FR-09 project': [c.projects.synyp.title, c.projects.synyp.f1, c.projects.synyp.f2, c.projects.synyp.f3, c.projects.synyp.f4, c.projects.freelance.text] },
            life: { 'FR-08 life': [c.life.running, c.life.games, c.life.coding, c.life.outsideText] },
            contact: { 'FR-12 contact': [c.contact.intro, c.contact.githubText, c.request.heading] },
          };
          for (const p of PAGES) {
            await page.goto(url(`/${lang}/${p.slug}`));
            const text = await page.evaluate(() => document.body.innerText);
            for (const [req, strings] of Object.entries(required[p.id])) {
              for (const s of strings) assert.ok(text.includes(s), `[${lang}/${p.id}] ${req}: "${s}" not visible`);
            }
            // AC-12 on every page
            assert.equal(await page.locator('a', { hasText: /synyp/i }).count(), 0, `[${lang}/${p.id}] Synyp.kz is not a link`);
            // AC-14
            const footer = page.locator('footer.site-footer');
            assert.ok(await footer.isVisible());
            assert.ok((await footer.innerText()).includes(c.footer.privacy), `[${lang}/${p.id}] privacy statement in footer`);
            if (p.id === 'journey') {
              // Timeline order: school -> Inofest -> KBTU -> freelance -> Synyp.kz -> plans.
              const order = (await page.locator('.timeline h2').allInnerTexts()).map((t) => t.trim());
              assert.deepEqual(order, [c.timeline.school.title, c.timeline.inofest.title, c.timeline.kbtu.title, c.timeline.freelance.title, c.timeline.synyp.title, c.timeline.plans.title]);
              assert.ok(/Yelnur|Елнұр|Елнур/.test(c.timeline.inofest.text), 'twin brother named (Kazakh/Russian use declined forms)');
            }
            if (p.id === 'projects') assert.ok(await page.locator('.project-name', { hasText: 'Synyp.kz' }).isVisible());
            // FR-12 / AC-13
            if (p.id === 'contact') assert.ok(await page.locator('main a[href="https://github.com/yernur-sh"]').isVisible());
          }
        }
      } finally { await context.close(); }
    });

    test(`E-21 [${B.id}] [NFR-03, NFR-05, R-01, R-06, R-07, R-08] review fixes in the browser: CSP active without violations on every page, link and error names announced without decorations, logo name`, T, async () => {
      const { context, page, log } = await openPage(browser, { width: 1280, height: 800, stubOpen: true });
      try {
        await context.addInitScript(() => {
          window.__cspViolations = [];
          document.addEventListener('securitypolicyviolation', (e) => window.__cspViolations.push(`${e.violatedDirective} ${e.blockedURI}`));
        });
        const cdp = await context.newCDPSession(page);
        await cdp.send('DOM.enable');
        await cdp.send('Accessibility.enable');
        /** Accessible name and description as computed by the browser itself (Chrome accessibility tree). */
        const ax = async (selector) => {
          const { root } = await cdp.send('DOM.getDocument', { depth: -1 });
          const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector });
          assert.ok(nodeId, `${selector} not found`);
          const { nodes } = await cdp.send('Accessibility.getPartialAXTree', { nodeId, fetchRelatives: false });
          return { name: nodes[0].name?.value ?? '', description: nodes[0].description?.value ?? '' };
        };

        await openRootFallback(page);
        assert.match(await page.getAttribute('meta[http-equiv="Content-Security-Policy"]', 'content'), /default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'/, '/index.html: CSP meta');
        assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), LIGHT_BG, '/index.html: stylesheet allowed by the CSP');
        assert.deepEqual(await page.evaluate(() => window.__cspViolations), [], '/index.html: CSP violations');
        // R-08: the Kazakh and Russian link names on the English root page are marked with their own language.
        assert.deepEqual(await page.locator('main a[lang]').evaluateAll((as) => as.map((a) => a.lang)), ['kk', 'ru']);
        await page.unrouteAll();
        await page.goto(url('/404.html'));
        assert.match(await page.getAttribute('meta[http-equiv="Content-Security-Policy"]', 'content'), /font-src 'self'/, '/404.html: CSP meta');
        assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), LIGHT_BG, '/404.html: stylesheet allowed by the CSP');
        assert.deepEqual(await page.evaluate(() => window.__cspViolations), [], '/404.html: CSP violations');

        for (const { lang, id, path: p } of ALL_PAGES) {
          const c = content[lang];
          await page.goto(url(p));
          await page.evaluate(() => document.fonts.ready);
          // R-01: the strict CSP is active and the page still works (scripts ran, styles and fonts were not blocked).
          assert.ok(await page.getAttribute('meta[http-equiv="Content-Security-Policy"]', 'content'), `[${p}] CSP meta`);
          assert.equal(await page.getAttribute('html', 'class'), 'js', `[${p}] site.js ran under the CSP`);
          assert.deepEqual(await page.evaluate(() => window.__cspViolations), [], `[${p}] CSP violations`);
          // R-07: the logo's accessible name starts with its visible text (WCAG 2.5.3).
          const logo = await ax('.logo');
          assert.equal(logo.name, `${c.about.name} — ${c.header.homeLabel}`, `[${p}] logo name`);
          // R-06: the page links are announced exactly as written (no decorative prefix).
          const nav = await ax('#site-nav a[aria-current="page"]');
          assert.equal(nav.name, c.nav[id], `[${p}] nav link name`);
          if (id === 'contact') {
            assert.ok(!(await page.locator('#request-form button[type="submit"]').isDisabled()), `[${p}] request-form.js ran under the CSP`);
            // R-06: the localized error message is the whole description (no English "error:" prefix).
            await page.locator('#request-form button[type="submit"]').click();
            const field = await ax('#req-name');
            assert.ok(field.description.includes(c.request.errors.nameRequired), `[${p}] error message in the description: "${field.description}"`);
            assert.doesNotMatch(field.description, /error:/, `[${p}] English "error:" prefix announced`);
            assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('#req-name-error'), '::before').content), 'none', `[${p}] no prefix drawn either`);
            assert.deepEqual(await page.evaluate(() => window.__cspViolations), [], `[${p}] CSP violations`);
          }
        }
        assert.deepEqual(log.console, [], 'console errors');
        assert.deepEqual(log.pageErrors, [], 'page errors');
      } finally { await context.close(); }
    });

    test(`E-22 [${B.id}] [NFR-09, NFR-08, NFR-05] Montserrat is the font in use (document.fonts + computed style); Kazakh letters are drawn with Montserrat; fonts come only from this site`, T, async () => {
      const { context, page, log } = await openPage(browser, { width: 1280, height: 800 });
      try {
        const fontRequests = [];
        page.on('request', (req) => { if (req.resourceType() === 'font' || /\.woff2?(\?|$)/.test(req.url())) fontRequests.push(req.url()); });
        const cdp = await context.newCDPSession(page);
        await cdp.send('DOM.enable');
        await cdp.send('CSS.enable');
        /** Fonts the browser really used to draw the text of an element (Chrome DevTools Protocol). */
        const platformFonts = async (selector) => {
          const { root } = await cdp.send('DOM.getDocument', { depth: -1 });
          const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector });
          assert.ok(nodeId, `${selector} not found`);
          return (await cdp.send('CSS.getPlatformFontsForNode', { nodeId })).fonts;
        };
        for (const { lang, id, path: p } of ALL_PAGES) {
          await page.goto(url(p));
          await page.evaluate(() => document.fonts.ready);
          const info = await page.evaluate(() => {
            const fam = (sel) => { const el = document.querySelector(sel); return el ? getComputedStyle(el).fontFamily : null; };
            return {
              body: fam('body'), h1: fam('h1'), nav: fam('#site-nav a'), button: fam('.button, button'), input: fam('input'),
              // Iteration 4: the local, metric-matched "Montserrat Fallback" faces are declared too (checked in E-26).
              faces: [...document.fonts].map((f) => ({ family: f.family.replace(/"/g, ''), weight: f.weight, status: f.status, range: f.unicodeRange }))
                .filter((f) => f.family !== 'Montserrat Fallback'),
              fallbackFaces: [...document.fonts].filter((f) => f.family.replace(/"/g, '') === 'Montserrat Fallback').length,
            };
          });
          for (const [where, family] of Object.entries(info)) {
            if (where === 'faces' || where === 'fallbackFaces' || family === null) continue;
            assert.match(family, /^"?Montserrat"?,/, `[${p}] ${where} font-family is "${family}"`);
          }
          assert.equal(info.faces.length, 9, `[${p}] nine Montserrat faces declared`);
          assert.ok(info.faces.every((f) => f.family === 'Montserrat'), `[${p}] only Montserrat faces`);
          assert.equal(info.fallbackFaces, 10, `[${p}] besides them only the ten local fallback faces (400: 4, 600: 3, 700: 3; checked in U-34)`);
          const loaded = info.faces.filter((f) => f.status === 'loaded');
          assert.ok(loaded.some((f) => f.weight === '700') && loaded.some((f) => f.weight === '400'), `[${p}] regular and bold loaded: ${JSON.stringify(loaded)}`);
          const used = await platformFonts('h1');
          assert.ok(used.length > 0 && used.every((f) => /Montserrat/.test(f.familyName) && f.isCustomFont), `[${p}] h1 drawn with ${JSON.stringify(used)}`);
          if (lang === 'kk' && id === 'home') {
            // All Kazakh-specific letters, upper and lower case, in every weight the site uses.
            const letters = 'әғқңөұүһі ӘҒҚҢӨҰҮҺІ';
            for (const weight of [400, 600, 700]) {
              await page.evaluate(([text, w]) => document.fonts.load(`${w} 16px Montserrat`, text), [letters, weight]);
              await page.evaluate(([text, w]) => {
                const probe = document.createElement('p');
                probe.id = `kk-probe-${w}`;
                probe.textContent = text;
                probe.style.fontWeight = String(w);
                document.querySelector('main').append(probe);
              }, [letters, weight]);
              await page.evaluate(() => document.fonts.ready);
              assert.ok(await page.evaluate(([text, w]) => document.fonts.check(`${w} 16px Montserrat`, text), [letters, weight]), `document.fonts.check for weight ${weight}`);
              const fonts = await platformFonts(`#kk-probe-${weight}`);
              assert.ok(fonts.length > 0 && fonts.every((f) => /Montserrat/.test(f.familyName) && f.isCustomFont), `Kazakh letters (weight ${weight}) drawn with ${JSON.stringify(fonts)}`);
              assert.equal(fonts.reduce((n, f) => n + f.glyphCount, 0), [...letters.replace(/ /g, '')].length + 1, 'every letter (and the space) from Montserrat');
            }
            // The Kazakh page also loaded the cyrillic and cyrillic-ext subsets (ә ғ қ ң ө ү һ / і ұ).
            assert.ok(fontRequests.some((u) => /montserrat-cyrillic-ext-\d00-normal\.woff2$/.test(u)), 'cyrillic-ext subset loaded');
            assert.ok(fontRequests.some((u) => /montserrat-cyrillic-\d00-normal\.woff2$/.test(u)), 'cyrillic subset loaded');
          }
        }
        assert.ok(fontRequests.length >= 3, `font requests seen: ${fontRequests.length}`);
        const origin = new URL(BASE).origin;
        const foreign = fontRequests.filter((u) => !u.startsWith(`${origin}/assets/fonts/montserrat-`));
        assert.deepEqual(foreign, [], 'every font request goes to this site\'s /assets/fonts/');
        assert.deepEqual(log.external, [], 'no request to any other host (no Google Fonts, no CDN)');
        assert.deepEqual(log.failed, [], 'no failed (e.g. CSP-blocked) font request');
      } finally { await context.close(); }
    });

    test(`E-23 [${B.id}] [NFR-10, NFR-03] light design on every page: light background, dark text, teal accent, no terminal elements (command lines, cursor, prompt, monospace, "./", "error:", "ok:"), no animation still running after 5 s`, T, async () => {
      const { context, page } = await openPage(browser, { width: 1280, height: 800, stubOpen: true });
      try {
        for (const p of [...ALL_PAGES.map((x) => x.path), '/404.html']) {
          await page.goto(url(p));
          // Iteration 4: wait until every animation has finished, but at most until 5 s after the start of the page
          // load (WCAG 2.2.2 limit for automatic movement); anything still running then is reported below.
          await page.evaluate(settleAnimations);
          if (/\/contact\/$/.test(p)) {
            await page.locator('#request-form button[type="submit"]').click(); // error texts
            await page.mouse.move(1, 1); // leave the button, so its hover colour (and transition) is over
            await page.waitForTimeout(400);
          }
          const r = await page.evaluate(() => {
            const lum = (c) => {
              const [r, g, b] = c.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number).map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
              return 0.2126 * r + 0.7152 * g + 0.0722 * b;
            };
            const els = [document.documentElement, document.body, ...document.body.querySelectorAll('*')];
            const mono = els.filter((el) => /mono/i.test(getComputedStyle(el).fontFamily)).map((el) => el.tagName + '.' + el.className);
            const pseudo = [];
            for (const el of els) {
              for (const which of ['::before', '::after']) {
                const content = getComputedStyle(el, which).content;
                if (content && content !== 'none' && content !== 'normal' && /\.\/|\$|error:|ok:|>|~\/|\[|\]/.test(content)) pseudo.push(`${el.tagName}.${el.className}${which} ${content}`);
              }
            }
            const header = document.querySelector('.site-header');
            return {
              bodyBg: getComputedStyle(document.body).backgroundColor,
              bgLum: lum(getComputedStyle(document.body).backgroundColor),
              textLum: lum(getComputedStyle(document.body).color),
              headerLum: header ? lum(getComputedStyle(header).backgroundColor) : 1,
              scheme: document.querySelector('meta[name="color-scheme"]')?.content,
              terminal: document.querySelectorAll('.cmd, .cursor, .prompt').length,
              mono,
              pseudo,
              text: document.body.innerText,
              // Iteration 4: one-time entrance animations are allowed (E-24); by now (>= 5 s) none may still run.
              animations: document.getAnimations().filter((a) => a instanceof CSSAnimation && a.playState === 'running').map((a) => a.animationName),
              primary: document.querySelector('.button--primary') ? getComputedStyle(document.querySelector('.button--primary')).backgroundColor : null,
              current: document.querySelector('#site-nav a[aria-current="page"]') ? getComputedStyle(document.querySelector('#site-nav a[aria-current="page"]')).color : null,
            };
          });
          assert.equal(r.bodyBg, LIGHT_BG, `${p}: light grey page background`);
          assert.ok(r.bgLum > 0.85 && r.headerLum > 0.95, `${p}: background luminance ${r.bgLum}, header ${r.headerLum}`);
          assert.ok(r.textLum < 0.05, `${p}: dark grey text (luminance ${r.textLum})`);
          assert.equal(r.scheme, 'light', `${p}: color-scheme light`);
          assert.equal(r.terminal, 0, `${p}: .cmd / .cursor / .prompt elements`);
          assert.deepEqual(r.mono, [], `${p}: monospace text`);
          assert.deepEqual(r.pseudo, [], `${p}: terminal decorations drawn by CSS`);
          assert.doesNotMatch(r.text, /~\/yernur|\$ |whoami|git log|cat [a-z]+\.txt|\.\/request\.sh|^error:|^ok:/m, `${p}: terminal text`);
          assert.deepEqual(r.animations, [], `${p}: no animation still running after 5 s (no blinking cursor)`);
          if (r.primary) assert.equal(r.primary, ACCENT, `${p}: primary button uses the teal accent`);
          if (r.current) assert.equal(r.current, 'rgb(17, 94, 89)', `${p}: current page link in the darker teal`);
        }
        await page.screenshot({ path: path.join(SHOT_DIR, `${B.id}-light-design-404.png`), fullPage: true });
      } finally { await context.close(); }
    });

    // ---------- iteration 4: animations, decorated background, font jump ----------

    test(`E-24 [${B.id}] [NFR-03, NFR-10, WCAG 2.2.2] animations: each runs once, ends within 5 s of loading and changes only opacity/transform (no layout shift); hover effects are short; with prefers-reduced-motion every animation and transition is off`, T, async () => {
      const LIST = [...ALL_PAGES.map((x) => x.path), '/404.html'];
      const describeAnimations = () => document.getAnimations().map((a) => {
        const t = a.effect.getComputedTiming();
        const props = [...new Set(a.effect.getKeyframes().flatMap((k) => Object.keys(k)))]
          .filter((k) => !['offset', 'computedOffset', 'easing', 'composite'].includes(k));
        const target = a.effect.target;
        return {
          kind: a.constructor.name,
          name: a.animationName || a.transitionProperty,
          target: `${target?.tagName?.toLowerCase() ?? ''}.${target?.className ?? ''}${a.effect.pseudoElement ?? ''}`,
          iterations: t.iterations,
          duration: t.duration,
          // End of the animation in ms after the start of the page load.
          end: (a.startTime ?? document.timeline.currentTime) + t.endTime,
          props,
        };
      });
      for (const [width, height] of [[1280, 800], [375, 812]]) {
        const { context, page, log } = await openPage(browser, { width, height });
        try {
          // Layout shifts (CLS entries) of every page load; animations with transform/opacity never create one.
          await context.addInitScript(() => {
            window.__shifts = [];
            new PerformanceObserver((list) => {
              for (const e of list.getEntries()) {
                if (!e.hadRecentInput) window.__shifts.push({ value: e.value, sources: (e.sources || []).map((s) => (s.node ? `${s.node.nodeName}.${s.node.className || ''}` : '?')) });
              }
            }).observe({ type: 'layout-shift', buffered: true });
          });
          let count = 0;
          let latest = 0;
          for (const p of LIST) {
            await page.goto(url(p));
            const animations = (await page.evaluate(describeAnimations)).filter((a) => a.kind === 'CSSAnimation');
            count += animations.length;
            for (const a of animations) {
              const where = `${p} ${width}px ${a.target} "${a.name}"`;
              assert.equal(a.iterations, 1, `${where}: runs once (iterations ${a.iterations})`);
              assert.ok(Number.isFinite(a.end) && a.end <= 5000, `${where}: ends ${Math.round(a.end)} ms after the page load started (limit 5000)`);
              assert.ok(a.props.length > 0 && a.props.every((x) => x === 'opacity' || x === 'transform'), `${where}: animates ${a.props.join(', ')}`);
              latest = Math.max(latest, a.end);
            }
            await page.evaluate(settleAnimations);
            const running = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').map((a) => a.animationName || a.transitionProperty));
            assert.deepEqual(running, [], `${p} ${width}px: animations still running at 5 s`);
            const shifts = await page.evaluate(() => window.__shifts);
            const cls = shifts.reduce((n, s) => n + s.value, 0);
            assert.ok(cls <= 0.01, `${p} ${width}px: layout shift ${cls.toFixed(4)} ${JSON.stringify(shifts)}`);
          }
          assert.ok(count >= LIST.length * 3, `entrance animations found: ${count}`);
          console.log(`# E-24 ${B.id} ${width}px: ${count} one-time animations on ${LIST.length} pages, the last one ends ${Math.round(latest)} ms after the page load started`);

          // Hover effects: short transitions; the card lifts, the header link gets its underline.
          await page.goto(url('/en/'));
          await page.evaluate(settleAnimations);
          const card = page.locator('.cards--links .card').first();
          await card.hover();
          const transitions = (await page.evaluate(describeAnimations)).filter((a) => a.kind === 'CSSTransition');
          assert.ok(transitions.length >= 1, 'hover starts a transition');
          for (const t of transitions) assert.ok(t.duration <= 500 && /^(transform|opacity|box-shadow|border(-(top|right|bottom|left))?-color|background-color|color)$/.test(t.name), `transition ${JSON.stringify(t)}`);
          await page.evaluate(settleAnimations);
          assert.match(await card.evaluate((el) => getComputedStyle(el).transform), /^matrix\(1, 0, 0, 1, 0, -3\)$/, 'card lifts by 3 px on hover');
          if (width >= 960) {
            const link = page.locator('#site-nav a:not([aria-current])').first();
            assert.equal(await link.evaluate((el) => getComputedStyle(el, '::after').transform), 'matrix(0, 0, 0, 1, 0, 0)', 'underline hidden before hover');
            await link.hover();
            await page.evaluate(settleAnimations);
            assert.equal(await link.evaluate((el) => getComputedStyle(el, '::after').transform), 'matrix(1, 0, 0, 1, 0, 0)', 'underline drawn on hover');
          }
          assert.deepEqual(log.pageErrors, []);
        } finally { await context.close(); }
      }

      // prefers-reduced-motion: reduce -> no animation, no transition, no hover movement, no smooth scrolling.
      for (const [width, height] of [[1280, 800], [375, 812]]) {
        const { context, page } = await openPage(browser, { width, height, motion: 'reduce' });
        try {
          for (const p of LIST) {
            await page.goto(url(p));
            const r = await page.evaluate(() => {
              const moving = [];
              for (const el of [document.documentElement, ...document.querySelectorAll('*')]) {
                for (const pseudo of [null, '::before', '::after']) {
                  const cs = getComputedStyle(el, pseudo);
                  const durations = cs.transitionDuration.split(',').map((d) => parseFloat(d));
                  if (cs.animationName !== 'none' || durations.some((d) => d > 0)) moving.push(`${el.tagName.toLowerCase()}.${el.className}${pseudo ?? ''}: animation ${cs.animationName}, transition ${cs.transitionDuration}`);
                }
              }
              return { animations: document.getAnimations().length, moving: moving.slice(0, 5), scroll: getComputedStyle(document.documentElement).scrollBehavior };
            });
            assert.equal(r.animations, 0, `${p} ${width}px: no animation with reduced motion`);
            assert.deepEqual(r.moving, [], `${p} ${width}px: animation or transition left on`);
            assert.equal(r.scroll, 'auto', `${p} ${width}px: no smooth scrolling`);
          }
          await page.goto(url('/en/'));
          const card = page.locator('.cards--links .card').first();
          await card.hover();
          assert.equal(await page.evaluate(() => document.getAnimations().length), 0, 'hover starts no transition');
          assert.equal(await card.evaluate((el) => getComputedStyle(el).transform), 'none', 'the card does not move on hover');
          const button = page.locator('.hero .button--primary');
          await button.hover();
          assert.equal(await button.evaluate((el) => getComputedStyle(el).transform), 'none', 'the button does not move on hover');
          await page.goto(url('/en/journey/'));
          const item = page.locator('.timeline__item').first();
          await item.hover();
          assert.equal(await item.evaluate((el) => getComputedStyle(el).transform), 'none', 'the timeline card does not move on hover');
          assert.equal(await page.evaluate(() => document.getAnimations().length), 0);
          await page.screenshot({ path: path.join(SHOT_DIR, `${B.id}-reduced-motion-journey-${width}.png`), fullPage: true });
        } finally { await context.close(); }
      }
    });

    test(`E-25 [${B.id}] [NFR-03, NFR-10, AC-07] contrast on the decorated background, measured on the real pixels: behind every line of text the worst pixel keeps >= 4.5:1 (3:1 large text) on every page at 1280 and 375 px`, T, async () => {
      /** In the page: every visible text line with its colour, then the text is made transparent for the screenshot. */
      const collectAndHide = () => {
        const parse = (c) => { const p = c.match(/[\d.]+/g).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
        const lines = [];
        for (const el of document.body.querySelectorAll('*')) {
          if (['SCRIPT', 'STYLE', 'NOSCRIPT', 'OPTION', 'SELECT'].includes(el.tagName)) continue;
          const nodes = [...el.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim());
          if (!nodes.length || !el.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
          if (el.closest('.visually-hidden, .menu-toggle__label') && el.closest('.visually-hidden, .menu-toggle__label').getBoundingClientRect().width <= 1) continue;
          const cs = getComputedStyle(el);
          let opacity = 1;
          for (let n = el; n; n = n.parentElement) opacity *= Number(getComputedStyle(n).opacity);
          const size = parseFloat(cs.fontSize);
          const large = size >= 24 || (size >= 18.66 && Number(cs.fontWeight) >= 700);
          for (const node of nodes) {
            const range = document.createRange();
            range.selectNodeContents(node);
            for (const r of range.getClientRects()) {
              if (r.width < 2 || r.height < 2) continue;
              lines.push({ text: node.textContent.trim().slice(0, 40), cls: `${el.tagName.toLowerCase()}.${el.className}`, color: parse(cs.color), opacity, large, x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height });
            }
          }
        }
        const sheet = new CSSStyleSheet();
        sheet.replaceSync('*, *::before, *::after { color: transparent !important; -webkit-text-fill-color: transparent !important; text-shadow: none !important; text-decoration-color: transparent !important; caret-color: transparent !important; }');
        document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
        return lines;
      };
      let worst = { ratio: Infinity };
      for (const [width, height] of [[1280, 800], [375, 812]]) {
        const { context, page } = await openPage(browser, { width, height, motion: 'reduce', stubOpen: true });
        try {
          const targets = ['/index.html', ...ALL_PAGES.map((x) => x.path), '/404.html'];
          for (const p of targets) {
            if (p === '/index.html') await openRootFallback(page);
            else {
              await page.unrouteAll();
              await page.goto(url(p));
            }
            if (/\/contact\/$/.test(p)) await page.locator('#request-form button[type="submit"]').click(); // error texts too
            if (width < 960 && await page.locator('.menu-toggle').isVisible()) await page.locator('.menu-toggle').click(); // and the open menu
            await page.evaluate(() => document.fonts.ready);
            await page.evaluate(() => window.scrollTo(0, 0));
            const lines = await page.evaluate(collectAndHide);
            // The root fallback page is short (heading, two sentences, three links); every other page has more text.
            const minLines = p === '/index.html' ? 5 : 10;
            assert.ok(lines.length >= minLines, `${p}: ${lines.length} text lines found`);
            const shot = decodePng(await page.screenshot({ fullPage: true }));
            // The text really is invisible now: otherwise the "background" would contain the letters themselves.
            const failures = [];
            for (const line of lines) {
              let lineWorst = Infinity;
              const x0 = Math.max(0, Math.ceil(line.x) + 1); const x1 = Math.min(shot.width, Math.floor(line.x + line.w) - 1);
              const y0 = Math.max(0, Math.ceil(line.y) + 1); const y1 = Math.min(shot.height, Math.floor(line.y + line.h) - 1);
              let pixels = 0;
              for (let y = y0; y < y1; y++) {
                for (let x = x0; x < x1; x++) {
                  const i = (y * shot.width + x) * shot.channels;
                  const back = { r: shot.data[i], g: shot.data[i + 1], b: shot.data[i + 2] };
                  const a = line.color.a * line.opacity;
                  const fg = { r: line.color.r * a + back.r * (1 - a), g: line.color.g * a + back.g * (1 - a), b: line.color.b * a + back.b * (1 - a) };
                  lineWorst = Math.min(lineWorst, ratioOf(fg, back));
                  pixels++;
                }
              }
              if (!pixels) continue;
              const need = line.large ? 3 : 4.5;
              if (lineWorst < worst.ratio) worst = { ratio: lineWorst, where: `${p} ${width}px ${line.cls} "${line.text}"` };
              if (lineWorst < need) failures.push(`${line.cls} "${line.text}": ${lineWorst.toFixed(2)} < ${need}`);
            }
            assert.deepEqual(failures, [], `${p} at ${width}px: low contrast on the decorated background`);
          }
        } finally { await context.close(); }
      }
      console.log(`# E-25 ${B.id}: worst text contrast on the real background ${worst.ratio.toFixed(2)}:1 (${worst.where})`);
      assert.ok(worst.ratio >= 4.5 || worst.ratio >= 3, 'worst case');
    });

    test(`E-26 [${B.id}] [NFR-09, NFR-06, font jump] every page preloads exactly the font files it uses (each downloaded once); while Montserrat loads, the metric-matched fallback keeps the h1 and the first paragraph within 3 px; a new page never shows another language first`, T, async () => {
      const origin = new URL(BASE).origin;
      const subsetOf = (range) => (/U\+0-FF\b/i.test(range) ? 'latin' : /U\+460-52F/i.test(range) ? 'cyrillic-ext' : 'cyrillic');
      let largest = { jump: 0 };
      for (const [width, height] of [[1280, 800], [375, 812]]) {
        for (const { lang, id, path: p } of [...ALL_PAGES, { lang: 'en', id: '404', path: '/404.html' }]) {
          const where = `${p} ${width}px`;
          const { context, page, log } = await openPage(browser, { width, height, motion: 'reduce' });
          try {
            // Hold every font response until the fallback state has been measured.
            let release;
            const gate = new Promise((resolve) => { release = resolve; });
            const fontRequests = [];
            await page.route(/\/assets\/fonts\/[^/?]+\.woff2(\?.*)?$/, async (route) => {
              fontRequests.push(route.request().url());
              await gate;
              await route.continue();
            });
            const cdp = await context.newCDPSession(page);
            await cdp.send('DOM.enable');
            await cdp.send('CSS.enable');
            const drawnWith = async (selector) => {
              const { root } = await cdp.send('DOM.getDocument', { depth: -1 });
              const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector });
              return (await cdp.send('CSS.getPlatformFontsForNode', { nodeId })).fonts.map((f) => f.familyName);
            };
            const measure = () => page.evaluate(() => {
              const box = (el) => { const r = el.getBoundingClientRect(); return { top: r.top + scrollY, height: r.height }; };
              return {
                h1: box(document.querySelector('main h1')),
                p: box(document.querySelector('main p')),
                loaded: [...document.fonts].filter((f) => f.family.replace(/"/g, '') === 'Montserrat' && f.status === 'loaded').length,
              };
            });
            await page.goto(url(p), { waitUntil: 'domcontentloaded' });
            await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
            const before = await measure();
            assert.equal(before.loaded, 0, `${where}: no Montserrat face may be loaded yet`);
            const fallback = await drawnWith('main h1');
            assert.ok(fallback.length > 0 && fallback.every((f) => /^Arial/.test(f)), `${where}: before the swap the h1 is drawn with the local fallback (${fallback})`);
            release();
            await page.waitForLoadState('load');
            await page.evaluate(() => document.fonts.ready);
            await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
            const after = await measure();
            const used = await drawnWith('main h1');
            assert.ok(used.every((f) => /Montserrat/.test(f)), `${where}: after the swap the h1 is drawn with Montserrat (${used})`);
            for (const part of ['h1', 'p']) {
              for (const k of ['top', 'height']) {
                const jump = Math.abs(after[part][k] - before[part][k]);
                if (jump > largest.jump) largest = { jump, where: `${where} ${part}.${k}` };
                assert.ok(jump <= 3, `${where}: ${part} ${k} moves by ${jump.toFixed(1)} px when Montserrat replaces the fallback (${before[part][k].toFixed(1)} -> ${after[part][k].toFixed(1)})`);
              }
            }

            // Preloads = the files the page really uses.
            const info = await page.evaluate(() => ({
              preloads: [...document.querySelectorAll('link[rel="preload"]')].map((l) => ({ href: l.href, as: l.getAttribute('as'), type: l.type, crossOrigin: l.crossOrigin })),
              used: [...document.fonts].filter((f) => f.family.replace(/"/g, '') === 'Montserrat' && f.status === 'loaded').map((f) => ({ range: f.unicodeRange, weight: f.weight })),
            }));
            for (const l of info.preloads) assert.deepEqual([l.as, l.type, l.crossOrigin], ['font', 'font/woff2', 'anonymous'], `${where}: ${l.href}`);
            const preloaded = info.preloads.map((l) => l.href.replace(/\?.*$/, '')).sort();
            const usedFiles = info.used.map((f) => `${origin}/assets/fonts/montserrat-${subsetOf(f.range)}-${f.weight}-normal.woff2`).sort();
            assert.deepEqual(preloaded, usedFiles, `${where}: preloaded font files = font files the page uses`);
            if (id !== '404') {
              assert.ok(preloaded.some((u) => /latin-400/.test(u)), `${where}: Latin preloaded`);
              if (lang !== 'en') assert.ok(preloaded.some((u) => /cyrillic-400/.test(u)), `${where}: Cyrillic preloaded`);
              if (lang === 'kk') assert.ok(preloaded.some((u) => /cyrillic-ext-400/.test(u)), `${where}: Cyrillic-ext preloaded`);
            }
            // Each file is downloaded once: the preload (crossorigin) is reused by @font-face, no second request.
            assert.deepEqual([...fontRequests].sort(), preloaded, `${where}: font requests`);
            assert.deepEqual(log.failed, [], `${where}: failed requests`);
          } finally { await context.close(); }
        }
      }
      console.log(`# E-26 ${B.id}: largest h1/paragraph movement at the font swap ${largest.jump.toFixed(1)} px (${largest.where})`);

      // A page never shows another language first: the first state of every new document (DOMContentLoaded, before
      // any script of the site) is already the target page in the target language, and no other page is opened on
      // the way (language switch and header links, every page).
      const { context, page, log } = await openPage(browser, { width: 1280, height: 800 });
      try {
        const firstStates = [];
        await context.exposeBinding('__firstState', (_source, state) => { firstStates.push(state); });
        await context.addInitScript(() => {
          document.addEventListener('DOMContentLoaded', () => {
            window.__firstState({ path: location.pathname, lang: document.documentElement.lang, h1: document.querySelector('h1')?.textContent.trim(), title: document.title });
          }, { capture: true, once: true });
        });
        const navigations = [];
        page.on('framenavigated', (frame) => { if (frame === page.mainFrame()) navigations.push(new URL(frame.url()).pathname); });
        const next = { en: 'ru', ru: 'kk', kk: 'en' };
        for (const { lang, id, slug, h1, path: p } of ALL_PAGES) {
          await page.goto(url(p));
          firstStates.length = 0;
          navigations.length = 0;
          const target = next[lang];
          await page.locator(`.lang-switch a[hreflang="${target}"]`).click();
          await page.waitForURL(url(`/${target}/${slug}`));
          await page.waitForLoadState('load');
          assert.deepEqual(navigations, [`/${target}/${slug}`], `[${p}] -> ${target}: only the target page is opened`);
          assert.deepEqual(firstStates, [{ path: `/${target}/${slug}`, lang: target, h1: h1(content[target]), title: content[target].pages[id].title }], `[${p}] -> ${target}: first state`);
          // Header link to the next page of the same language.
          const following = PAGES[(PAGES.findIndex((x) => x.id === id) + 1) % PAGES.length];
          firstStates.length = 0;
          navigations.length = 0;
          await page.locator(`#site-nav a[href$="${target}/${following.slug}"]`).click();
          await page.waitForURL(url(`/${target}/${following.slug}`));
          await page.waitForLoadState('load');
          assert.deepEqual(navigations, [`/${target}/${following.slug}`], `[/${target}/${slug}] -> ${following.id}: only the target page is opened`);
          assert.deepEqual(firstStates.map((s) => [s.lang, s.h1]), [[target, following.h1(content[target])]], `[/${target}/${slug}] -> ${following.id}: first state`);
        }
        assert.deepEqual(log.pageErrors, []);
      } finally { await context.close(); }
    });
  });
}
