// Browser tests (Playwright + node:test) for the built site in dist/.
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
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
// No machine-specific path in the repository (X-01): PLAYWRIGHT_MODULE when set, otherwise the "playwright" package.
const PLAYWRIGHT_MODULE = process.env.PLAYWRIGHT_MODULE;
const { chromium } = PLAYWRIGHT_MODULE
  ? await import(/^(\.|\/|[A-Za-z]:[\\/])/.test(PLAYWRIGHT_MODULE) ? pathToFileURL(path.resolve(PLAYWRIGHT_MODULE)).href : PLAYWRIGHT_MODULE)
  : await import('playwright');

const LANGS = ['kk', 'ru', 'en'];
const SECTIONS = ['about', 'education', 'timeline', 'courses', 'projects', 'life', 'contact'];
const ISSUE_URL = 'https://github.com/yernur-sh/yernur-site/issues/new';
const SHOT_DIR = path.resolve(process.env.SHOT_DIR || path.join(ROOT, 'tests', 'output'));
const ALL_BROWSERS = [
  { id: 'chrome', name: 'Google Chrome (channel "chrome")', options: { channel: 'chrome' } },
  { id: 'chromium', name: 'Playwright bundled Chromium', options: {} },
];
const wanted = (process.env.BROWSERS || 'chrome,chromium').split(',').map((s) => s.trim());
const BROWSERS = ALL_BROWSERS.filter((b) => wanted.includes(b.id));
const T = { timeout: 180_000 };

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

/** Check every language page at the given sizes; returns a list of problems. Screenshots at 375 and 1280 px. */
async function responsive(browser, B, sizes) {
  const problems = [];
  const check = (ok, msg) => { if (!ok) problems.push(msg); };
  for (const lang of LANGS) {
    for (const [width, height] of sizes) {
      const { context, page } = await openPage(browser, { width, height, motion: 'reduce' });
      try {
        await page.goto(url(`/${lang}/`));
        const overflow = await page.evaluate(() => {
          const vw = document.documentElement.clientWidth;
          const wide = [...document.querySelectorAll('body *')]
            .filter((el) => !el.closest('.visually-hidden') && !el.classList.contains('skip-link') && el.checkVisibility())
            .filter((el) => el.getBoundingClientRect().right > vw + 1)
            .map((el) => `${el.tagName.toLowerCase()}.${el.className} (right edge ${Math.round(el.getBoundingClientRect().right)}px)`);
          return { scrollWidth: document.documentElement.scrollWidth, vw, wide: wide.slice(0, 5) };
        });
        check(overflow.scrollWidth <= overflow.vw && overflow.wide.length === 0,
          `[${lang} ${width}px] horizontal scroll: scrollWidth ${overflow.scrollWidth} > viewport ${overflow.vw}; overflowing: ${overflow.wide.join(', ')}`);
        const toggle = page.locator('.menu-toggle');
        const nav = page.locator('#site-nav');
        if (width < 960) {
          check(await toggle.isVisible(), `[${lang} ${width}px] menu button not visible`);
          check(!(await nav.isVisible()), `[${lang} ${width}px] nav not collapsed`);
          await toggle.click();
          check(await nav.isVisible(), `[${lang} ${width}px] one tap does not open the menu`);
          check(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `[${lang} ${width}px] open menu causes horizontal scroll`);
          await toggle.click();
          // O-05: the menu label stays on one line, and the menu opened further down the page (where the nav is
          // sticky at top: var(--header-h)) starts at the header's bottom edge instead of hiding under the header.
          await page.evaluate(() => window.scrollTo(0, Math.round(document.documentElement.scrollHeight / 2)));
          await toggle.click();
          const geo = await page.evaluate(() => {
            const button = document.querySelector('.menu-toggle');
            const cs = getComputedStyle(button);
            const header = document.querySelector('.site-header').getBoundingClientRect();
            const navBox = document.getElementById('site-nav').getBoundingClientRect();
            const first = document.querySelector('#site-nav a').getBoundingClientRect();
            const hit = document.elementFromPoint(first.left + 2, first.top + 2);
            return {
              buttonH: button.getBoundingClientRect().height,
              oneLineH: parseFloat(cs.minHeight),
              headerBottom: header.bottom,
              navTop: navBox.top,
              firstLinkVisible: Boolean(hit && hit.closest('#site-nav')),
            };
          });
          check(geo.buttonH <= geo.oneLineH + 1,
            `[${lang} ${width}px] menu button label wraps: button ${Math.round(geo.buttonH)}px high, one line is ${Math.round(geo.oneLineH)}px`);
          check(geo.navTop >= geo.headerBottom - 0.5,
            `[${lang} ${width}px] open menu starts ${Math.round(geo.headerBottom - geo.navTop)}px under the header (nav top ${Math.round(geo.navTop)}px, header bottom ${Math.round(geo.headerBottom)}px)`);
          check(geo.firstLinkVisible, `[${lang} ${width}px] first menu link is covered by the header`);
          if (width === 320) await page.screenshot({ path: path.join(SHOT_DIR, `${B.id}-${lang}-menu-open-320.png`) });
          await toggle.click();
          await page.evaluate(() => window.scrollTo(0, 0));
        } else {
          check(!(await toggle.isVisible()), `[${lang} ${width}px] menu button shown on desktop`);
          check(await nav.isVisible(), `[${lang} ${width}px] side nav not visible`);
        }
        if (width === 375 || width === 1280) {
          const kind = width === 375 ? 'mobile' : 'desktop';
          await page.screenshot({ path: path.join(SHOT_DIR, `${B.id}-${lang}-${kind}-${width}.png`), fullPage: true });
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

    test(`E-01 [${B.id}] [FR-03, AC-04, O-01] root "/" is a language chooser in kk/ru/en with three labelled links and no automatic redirect`, T, async () => {
      const names = { kk: 'Қазақша', ru: 'Русский', en: 'English' };
      for (const [width, height] of [[1280, 800], [320, 640]]) {
        const { context, page, log } = await openPage(browser, { width, height, motion: 'reduce' });
        try {
          const res = await page.goto(url('/'));
          assert.equal(res.status(), 200);
          assert.match(res.headers()['content-type'] || '', /utf-8/i);
          assert.equal(await page.locator('meta[http-equiv="refresh" i]').count(), 0, 'no meta refresh');
          // The visitor stays on "/" and really sees the chooser (O-01: it used to redirect to /kk/ after 0 s).
          await page.waitForTimeout(1500);
          assert.equal(page.url(), url('/'), 'still on the root page');
          assert.equal((await page.locator('h1').innerText()).trim(), LANGS.map((l) => content[l].about.name).join(' · '));
          for (const code of LANGS) {
            const prompt = page.locator(`.choose [lang="${code}"]`);
            assert.ok(await prompt.isVisible(), `[${code}] "choose a language" visible`);
            assert.equal((await prompt.innerText()).trim(), content[code].root.choose);
          }
          const links = page.locator('.choices a');
          assert.equal(await links.count(), 3);
          for (const code of LANGS) {
            const link = page.locator(`.choices a[hreflang="${code}"]`);
            assert.ok(await link.isVisible());
            assert.equal((await link.innerText()).trim(), names[code]);
            assert.equal(await link.getAttribute('lang'), code);
            assert.equal(await link.getAttribute('href'), `${code}/`);
            const lead = page.locator(`.choices li:has(a[hreflang="${code}"]) span[lang="${code}"]`);
            assert.equal((await lead.innerText()).trim(), content[code].root.lead);
          }
          const scroll = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
          assert.ok(scroll[0] <= scroll[1], `${width}px: horizontal scroll ${scroll[0]} > ${scroll[1]}`);
          await page.screenshot({ path: path.join(SHOT_DIR, `${B.id}-root-${width}.png`), fullPage: true });

          // Each link opens that language; the header switch there still offers all three languages.
          for (const code of LANGS) {
            await page.goto(url('/'));
            await Promise.all([page.waitForURL(url(`/${code}/`)), page.locator(`.choices a[hreflang="${code}"]`).click()]);
            assert.equal(await page.getAttribute('html', 'lang'), code);
            for (const [other, label] of [['kk', 'KK'], ['ru', 'RU'], ['en', 'EN']]) {
              const sw = page.locator(`.lang-switch a[hreflang="${other}"]`);
              assert.ok(await sw.isVisible(), `[${code}] ${other} switch visible`);
              assert.match(await sw.innerText(), new RegExp(label));
            }
          }
          assert.deepEqual(log.pageErrors, []);
          assert.deepEqual(log.httpErrors, []);
        } finally { await context.close(); }
      }
    });

    test(`E-02 [${B.id}] [FR-13, NFR-02] every section is reachable from the nav (desktop: 1 click, mobile: 2 taps)`, T, async () => {
      for (const lang of LANGS) {
        // Desktop: sticky side navigation.
        let { context, page } = await openPage(browser, { width: 1280, height: 800 });
        try {
          await page.goto(url(`/${lang}/`));
          const hrefs = await page.locator('#site-nav a').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
          assert.deepEqual(hrefs, SECTIONS.map((s) => `#${s}`), `[${lang}] nav links`);
          const texts = await page.locator('#site-nav a').allInnerTexts();
          assert.deepEqual(texts.map((t) => t.replace(/^\.\//, '').trim()), SECTIONS.map((s) => content[lang].nav[s]));
          for (const id of [...SECTIONS].reverse()) {
            await page.locator(`#site-nav a[href="#${id}"]`).click();
            assert.equal(new URL(page.url()).hash, `#${id}`);
            await waitInView(page, id);
          }
          // Call-to-action goes to the request form; footer link goes back to the top.
          await page.locator('.actions a[href="#request"]').click();
          await waitInView(page, 'request');
        } finally { await context.close(); }

        // Mobile: menu button (tap 1) + link (tap 2); the menu closes afterwards.
        ({ context, page } = await openPage(browser, { width: 375, height: 812 }));
        try {
          await page.goto(url(`/${lang}/`));
          const toggle = page.locator('.menu-toggle');
          for (const id of SECTIONS) {
            await toggle.click();
            assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
            await page.locator(`#site-nav a[href="#${id}"]`).click();
            assert.equal(await toggle.getAttribute('aria-expanded'), 'false', 'menu closes after choosing a link');
            await waitInView(page, id);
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
            await page.goto(url(`/${lang}/#contact`));
            await waitInView(page, 'contact');
            await page.locator('.footer-links a[href="#top"]').click();
            const atTop = await page.waitForFunction(() => window.scrollY < 5, null, { timeout: 4000 }).then(() => true, () => false);
            if (!atTop) {
              const y = await page.evaluate(() => Math.round(window.scrollY));
              problems.push(`[${lang}, motion=${motion}] "${content[lang].footer.toTop}" (href="#top") did not scroll to the top: scrollY=${y} after 4 s`);
            }
          } finally { await context.close(); }
        }
      }
      assert.deepEqual(problems, [], '"#top" points at the sticky <header id="top">, which is always in view, so the browser does not scroll');
    });

    test(`E-03 [${B.id}] [FR-02, AC-03, AC-01] language switch on every page goes to the same section in the other language`, T, async () => {
      const { context, page } = await openPage(browser);
      try {
        for (const from of LANGS) {
          for (const to of LANGS.filter((l) => l !== from)) {
            await page.goto(url(`/${from}/#projects`));
            await waitInView(page, 'projects');
            assert.equal(await page.getAttribute(`.lang-switch a[hreflang="${from}"]`, 'aria-current'), 'true');
            await Promise.all([
              page.waitForURL(url(`/${to}/#projects`)),
              page.locator(`.lang-switch a[hreflang="${to}"]`).click(),
            ]);
            assert.equal(await page.getAttribute('html', 'lang'), to, `${from} -> ${to}`);
            assert.equal(await page.title(), content[to].meta.title);
            assert.equal(await page.getAttribute(`.lang-switch a[hreflang="${to}"]`, 'aria-current'), 'true');
            await waitInView(page, 'projects');
          }
          // After navigating inside the page (hashchange) the switch keeps the new section.
          await page.goto(url(`/${from}/`));
          await page.locator('#site-nav a[href="#courses"]').click();
          const to = from === 'en' ? 'kk' : 'en';
          await Promise.all([page.waitForURL(url(`/${to}/#courses`)), page.locator(`.lang-switch a[hreflang="${to}"]`).click()]);
          await waitInView(page, 'courses');
          // Without a section the switch opens the top of the other language.
          await page.goto(url(`/${from}/`));
          await Promise.all([page.waitForURL(url(`/${to}/`)), page.locator(`.lang-switch a[hreflang="${to}"]`).click()]);
        }
      } finally { await context.close(); }
    });

    test(`E-04 [${B.id}] [AC-01, FR-01, NFR-08] <html lang>, title, description and all UI texts per language; UTF-8 Kazakh/Cyrillic text`, T, async () => {
      const { context, page } = await openPage(browser);
      try {
        for (const lang of LANGS) {
          const c = content[lang];
          const res = await page.goto(url(`/${lang}/`));
          assert.equal(res.status(), 200);
          assert.match(res.headers()['content-type'] || '', /charset=utf-8/i, 'server declares UTF-8');
          assert.equal(await page.evaluate(() => document.characterSet), 'UTF-8');
          assert.equal(await page.getAttribute('html', 'lang'), lang);
          assert.equal(await page.title(), c.meta.title);
          assert.equal(await page.getAttribute('meta[name="description"]', 'content'), c.meta.description);
          assert.equal((await page.locator('h1').innerText()).trim(), c.about.name);
          const h2 = (await page.locator('main h2').allInnerTexts()).map((t) => t.trim());
          assert.deepEqual(h2, [c.education.heading, c.timeline.heading, c.courses.heading, c.projects.heading, c.life.heading, c.contact.heading]);
          assert.equal((await page.locator('#request-title').innerText()).trim(), c.request.heading);
          assert.equal((await page.locator('button[type="submit"]').innerText()).trim(), c.request.submit);
          assert.equal((await page.locator('.skip-link').textContent()).trim(), c.skip);
          assert.equal((await page.locator('label[for="req-name"]').innerText()).trim(), c.request.nameLabel);
          assert.equal(await page.getAttribute('.lang-switch', 'aria-label'), c.header.langLabel);
          assert.equal(await page.getAttribute('#site-nav', 'aria-label'), c.header.navLabel);
          assert.equal(await page.locator('#req-type option').first().innerText(), c.request.typePlaceholder);

          const text = await page.evaluate(() => document.body.innerText);
          assert.ok(!text.includes('�'), 'no replacement characters');
          assert.doesNotMatch(text, /Ã.|Ð.|Ñ.|Ò./, 'no mojibake (UTF-8 read as Latin-1)');
          if (lang === 'kk') {
            for (const ch of ['ә', 'ғ', 'қ', 'ң', 'ө', 'ұ', 'ү', 'і']) assert.ok(text.includes(ch), `Kazakh letter ${ch} rendered`);
            // Every Kazakh letter is drawn with a real glyph (wider than zero, not the same box as an unknown char).
            const widths = await page.evaluate(() => {
              const ctx = document.createElement('canvas').getContext('2d');
              ctx.font = getComputedStyle(document.body).font;
              const tofu = ctx.measureText('\u{10FFFD}').width;
              return { tofu, letters: [...'әғқңөұүһі'].map((ch) => ctx.measureText(ch).width) };
            });
            assert.ok(widths.letters.every((w) => w > 0), JSON.stringify(widths));
          }
          if (lang !== 'en') assert.match(text, /[Ѐ-ӿ]/);
        }
      } finally { await context.close(); }
    });

    test(`E-05 [${B.id}] [NFR-01, AC-05] no horizontal scroll at 375/768/1280 px; mobile menu opens with one tap; desktop+mobile screenshots`, T, async () => {
      const problems = await responsive(browser, B, [[375, 812], [768, 1024], [1280, 800]]);
      // The 404 page, for the record.
      const { context, page } = await openPage(browser, { width: 375, height: 812, motion: 'reduce' });
      try {
        await page.goto(url('/404-check-missing-page'));
        await page.screenshot({ path: path.join(SHOT_DIR, `${B.id}-404-mobile-375.png`), fullPage: true });
      } finally { await context.close(); }
      assert.deepEqual(problems, [], 'responsive layout problems');
    });

    test(`E-19 [${B.id}] [NFR-01, O-05] range limits: no horizontal scroll at 320 px and 1920 px; at 320 px the menu label stays on one line and the open menu is not under the header`, T, async () => {
      const problems = await responsive(browser, B, [[320, 640], [1920, 1080]]);
      assert.deepEqual(problems, [], 'responsive layout problems');
    });

    test(`E-06 [${B.id}] [NFR-05, NFR-06] every internal link and asset returns 200; in-page anchors exist; no requests to other hosts`, T, async () => {
      const { context, page, log } = await openPage(browser);
      try {
        const origin = new URL(BASE).origin;
        const checked = new Map();
        for (const p of ['/', '/kk/', '/ru/', '/en/', '/404.html']) {
          const pageRes = await page.goto(url(p), { waitUntil: 'load' });
          const pageUrl = url(p);
          // The visited pages count too: a local build has no hreflang links any more (R-11), which used to be the
          // only link to "/" from the language pages.
          checked.set(new URL(pageUrl).href, pageRes.status());
          assert.equal(pageRes.status(), 200, `${p} returned ${pageRes.status()}`);
          const refs = await page.request.get(pageUrl).then((r) => r.text()).then((html) =>
            [...html.matchAll(/\b(href|src)="([^"]+)"/g)].map((m) => m[2]));
          for (const ref of refs) {
            const abs = new URL(ref.replace(/&amp;/g, '&'), pageUrl);
            if (abs.origin !== origin) continue;
            if (ref.startsWith('#')) {
              await page.goto(pageUrl);
              const exists = await page.evaluate((id) => !!document.getElementById(id), ref.slice(1));
              assert.ok(exists, `${p}: anchor ${ref} has no target`);
              continue;
            }
            abs.hash = '';
            if (!checked.has(abs.href)) {
              const res = await page.request.get(abs.href, { maxRedirects: 0 });
              checked.set(abs.href, res.status());
            }
            assert.equal(checked.get(abs.href), 200, `${p}: ${ref} -> ${abs.href} returned ${checked.get(abs.href)}`);
          }
        }
        assert.ok(checked.size >= 7, `checked ${checked.size} URLs`);
        // Assets really are served with the right types.
        for (const [asset, type] of [['/assets/css/main.css', /text\/css/], ['/assets/js/site.js', /javascript/], ['/assets/js/request-form.js', /javascript/]]) {
          const res = await page.request.get(url(asset));
          assert.equal(res.status(), 200, asset);
          assert.match(res.headers()['content-type'] || '', type, asset);
        }
        assert.deepEqual(log.external, [], 'no requests to other hosts (fonts, CDNs, trackers)');
        assert.deepEqual(log.failed, []);
      } finally { await context.close(); }
    });

    test(`E-07 [${B.id}] [AC-13, NFR-05] external links: https, target=_blank, rel="noopener noreferrer"; GitHub opens in a new tab without opener`, T, async () => {
      const { context, page, log } = await openPage(browser);
      try {
        for (const lang of LANGS) {
          await page.goto(url(`/${lang}/`));
          const ext = await page.locator('a[href^="http"]').evaluateAll((as) => as.map((a) => ({
            href: a.getAttribute('href'), target: a.getAttribute('target'), rel: (a.getAttribute('rel') || '').split(/\s+/),
          })));
          assert.ok(ext.length >= 3, `[${lang}] external links found`);
          for (const a of ext) {
            assert.match(a.href, /^https:\/\//, `[${lang}] ${a.href} uses https`);
            assert.equal(a.target, '_blank', `[${lang}] ${a.href}`);
            assert.ok(a.rel.includes('noopener') && a.rel.includes('noreferrer'), `[${lang}] ${a.href} rel=${a.rel.join(' ')}`);
          }
          assert.ok(ext.some((a) => a.href === 'https://github.com/yernur-sh'), 'GitHub profile link');
          const [popup] = await Promise.all([
            context.waitForEvent('page'),
            page.locator('#contact a[href="https://github.com/yernur-sh"]').click(),
          ]);
          await popup.waitForLoadState();
          assert.equal(popup.url(), 'https://github.com/yernur-sh', 'opens the GitHub profile (stubbed)');
          assert.equal(await popup.evaluate(() => window.opener), null, 'new tab has no window.opener');
          assert.equal(page.url(), url(`/${lang}/`), 'the site stays open in the original tab');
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
          await page.goto(url(`/${lang}/#request`));
          const submit = page.locator('#request-form button[type="submit"]');
          assert.ok(await submit.isEnabled(), 'JS enables the button');
          // Public-issue warning is visible right next to the button.
          const warn = page.locator('#req-warning');
          assert.ok(await warn.isVisible());
          assert.equal((await warn.innerText()).trim(), c.publicWarning);
          const [w, b] = [await warn.boundingBox(), await submit.boundingBox()];
          assert.ok(b.y - (w.y + w.height) < 60 && b.y > w.y, 'warning directly above the button');

          await submit.click();
          for (const [field, key] of [['name', 'nameRequired'], ['type', 'typeRequired'], ['description', 'descriptionRequired']]) {
            const err = page.locator(`#req-${field}-error`);
            assert.ok(await err.isVisible(), `[${lang}] ${field} error visible`);
            assert.equal((await err.textContent()).trim(), c.errors[key], `[${lang}] ${field} message`);
            assert.equal(await page.getAttribute(`#req-${field}`, 'aria-invalid'), 'true');
            const [fieldBox, errBox] = [await page.locator(`#req-${field}`).boundingBox(), await err.boundingBox()];
            assert.ok(errBox.y >= fieldBox.y + fieldBox.height - 1 && errBox.y - (fieldBox.y + fieldBox.height) < 40, `${field} error is right under the field`);
          }
          assert.equal((await page.locator('#req-status').innerText()).trim().replace(/^error:\s*/, ''), c.errors.summary);
          assert.equal(await page.evaluate(() => document.activeElement.id), 'req-name', 'focus moves to the first invalid field');
          assert.deepEqual(await page.evaluate(() => window.__opened), [], 'window.open not called');
          assert.equal(page.url(), url(`/${lang}/#request`), 'no navigation');
          assert.deepEqual(log.github, [], 'nothing sent to GitHub');
        } finally { await context.close(); }
      }
    });

    test(`E-09 [${B.id}] [FR-11, AC-08] invalid values (too short / too long / no type) show the right localized messages; fixed fields clear`, T, async () => {
      for (const lang of LANGS) {
        const e = content[lang].request.errors;
        const { context, page, log } = await openPage(browser, { stubOpen: true });
        try {
          await page.goto(url(`/${lang}/#request`));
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
          await page.goto(url(`/${lang}/#request`));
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
          assert.equal((await status.locator('.status--ok').innerText()).trim().replace(/^ok:\s*/, ''), c.success);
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

    test(`E-11 [${B.id}] [NFR-03, AC-07] structure: one h1, heading order, alt text, labels, landmarks, unique ids, accessible names`, T, async () => {
      const { context, page } = await openPage(browser);
      try {
        for (const p of ['/kk/', '/ru/', '/en/', '/404.html']) {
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
            if (!/^(kk|ru|en)$/.test(document.documentElement.lang)) problems.push('bad html lang');
            return { problems, images: document.querySelectorAll('img').length, headings: hs.length };
          });
          assert.deepEqual(audit.problems, [], `${p}: ${JSON.stringify(audit)}`);
          assert.equal(await page.getByRole('main').count(), 1, `${p}: one main landmark`);
          if (p !== '/404.html') {
            assert.equal(await page.getByRole('banner').count(), 1, `${p}: header landmark`);
            assert.equal(await page.getByRole('contentinfo').count(), 1, `${p}: footer landmark`);
            assert.equal(await page.getByRole('navigation').count(), 2, `${p}: language nav + section nav`);
            assert.ok((await page.locator('section[aria-labelledby]').count()) >= 7, `${p}: labelled sections`);
            // Decorative "$ command" lines are hidden from screen readers.
            assert.equal(await page.locator('.cmd:not([aria-hidden="true"])').count(), 0);
          }
        }
      } finally { await context.close(); }
    });

    test(`E-12 [${B.id}] [AC-06, NFR-03, R-05] keyboard: skip link is first and works; every focusable element shows a visible focus and is not under the sticky header (Tab and Shift+Tab); Esc closes the menu`, T, async () => {
      for (const lang of LANGS) {
        let { context, page } = await openPage(browser, { width: 1280, height: 800 });
        try {
          await page.goto(url(`/${lang}/`));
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
          await page.goto(url(`/${lang}/`));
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

        // Mobile: the menu works with the keyboard and Esc closes it.
        ({ context, page } = await openPage(browser, { width: 375, height: 812 }));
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

        // R-05 (WCAG 2.2 SC 2.4.11 Focus Not Obscured): walk forwards with Tab, then backwards with Shift+Tab; every
        // focused element outside the header must lie completely below the sticky header (stricter than "not
        // entirely hidden"). Reduced motion, so the check does not race a smooth scroll.
        for (const [width, height] of [[1280, 800], [375, 812]]) {
          ({ context, page } = await openPage(browser, { width, height, motion: 'reduce' }));
          try {
            await page.goto(url(`/${lang}/`));
            await page.evaluate(() => document.activeElement?.blur());
            const count = await page.evaluate(() => [...document.querySelectorAll('a[href], button, input, select, textarea, [tabindex]')]
              .filter((el) => el.tabIndex >= 0 && !el.disabled && el.checkVisibility()).length);
            const probe = () => page.evaluate(() => {
              const el = document.activeElement;
              const header = document.querySelector('.site-header');
              if (!el || el === document.body || header.contains(el) || el.classList.contains('skip-link')) return { skip: true };
              const r = el.getBoundingClientRect();
              const headerBottom = header.getBoundingClientRect().bottom;
              const name = `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''} "${el.textContent.trim().slice(0, 20)}"`;
              return { name, ok: r.top >= headerBottom - 1 && r.bottom > headerBottom, top: Math.round(r.top), bottom: Math.round(r.bottom), headerBottom: Math.round(headerBottom) };
            });
            const covered = [];
            let checked = 0;
            for (const key of ['Tab', 'Shift+Tab']) {
              for (let i = 0; i < count; i++) {
                await page.keyboard.press(key);
                const r = await probe();
                if (r.skip) continue;
                checked++;
                if (!r.ok) covered.push(`${key} ${r.name}: top ${r.top}, bottom ${r.bottom}, header bottom ${r.headerBottom}`);
              }
            }
            assert.ok(checked >= count, `[${lang} ${width}px] checked only ${checked} focus positions for ${count} focusable elements`);
            assert.deepEqual(covered, [], `[${lang} ${width}px] focused elements under the sticky header`);
          } finally { await context.close(); }
        }
      }
    });

    test(`E-13 [${B.id}] [NFR-03, AC-07] text colour contrast computed from styles is at least 4.5:1 (3:1 large text)`, T, async () => {
      for (const [width, height] of [[1280, 800], [375, 812]]) {
        const { context, page } = await openPage(browser, { width, height, stubOpen: true, motion: 'reduce' });
        try {
          for (const p of ['/', '/kk/', '/ru/', '/en/', '/404.html']) {
            await page.goto(url(p));
            if (/\/(kk|ru|en)\/$/.test(p)) {
              await page.locator('#request-form button[type="submit"]').click(); // also audit the error texts
              if (width < 960) await page.locator('.menu-toggle').click(); // and the opened menu
            }
            const { failures, min } = await page.evaluate(contrastAudit);
            assert.deepEqual(failures, [], `${p} at ${width}px: low contrast`);
            assert.ok(min >= 4.5 || min >= 3, `${p} min ratio ${min}`);
          }
          // Success message colour too.
          await page.goto(url('/en/#request'));
          await page.fill('#req-name', 'Test');
          await page.selectOption('#req-type', 'website');
          await page.fill('#req-description', 'A website for my small project, please.');
          await page.locator('#request-form button[type="submit"]').click();
          assert.deepEqual((await page.evaluate(contrastAudit)).failures, []);
        } finally { await context.close(); }
      }
    });

    test(`E-14 [${B.id}] [error handling, FR-01] unknown URLs and a missing language return the localized 404 page with working styles and links`, T, async () => {
      const { context, page, log } = await openPage(browser);
      try {
        for (const p of ['/no-such-page', '/de/', '/kk/missing/deep/page.html']) {
          const res = await page.goto(url(p));
          assert.equal(res.status(), 404, `${p} status`);
          assert.equal((await page.locator('h1').innerText()).trim(), '404');
          for (const lang of LANGS) {
            const block = page.locator(`section[lang="${lang}"]`);
            assert.equal((await block.locator('h2').innerText()).trim(), content[lang].notFound.title);
            assert.ok((await block.innerText()).includes(content[lang].notFound.text));
            assert.equal(await block.locator('a').getAttribute('href'), `/${lang}/`);
          }
          const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
          assert.equal(bg, 'rgb(11, 15, 20)', `${p}: stylesheet loaded (dark theme)`);
        }
        await Promise.all([page.waitForURL(url('/en/')), page.locator('section[lang="en"] a').click()]);
        assert.equal(await page.getAttribute('html', 'lang'), 'en');
        const stylesheetErrors = log.httpErrors.filter((e) => !/\/(no-such-page|de\/|kk\/missing\/deep\/page\.html)$/.test(e));
        assert.deepEqual(stylesheetErrors, [], 'only the missing pages themselves returned errors');
        // Hidden files are not served.
        assert.equal((await page.request.get(url('/.htaccess'))).status(), 404);
      } finally { await context.close(); }
    });

    test(`E-15 [${B.id}] [error handling, FR-01, FR-02, NFR-02] without JavaScript (or if scripts fail) the content, nav and language switch still work`, T, async () => {
      for (const lang of LANGS) {
        const c = content[lang];
        let { context, page, log } = await openPage(browser, { width: 375, height: 812, js: false });
        try {
          await page.goto(url(`/${lang}/`));
          assert.equal(await page.getAttribute('html', 'class'), null, 'no .js class');
          assert.ok(await page.locator('#site-nav').isVisible(), 'nav is visible (not collapsed) without JS');
          assert.ok(!(await page.locator('.menu-toggle').isVisible()), 'menu button hidden without JS');
          for (const id of SECTIONS) assert.ok(await page.locator(`#${id} :is(h1,h2)`).isVisible(), `${id} heading visible`);
          const notice = page.locator('.notice');
          assert.ok(await notice.isVisible(), 'noscript notice shown');
          assert.ok((await notice.innerText()).includes(c.request.noscript));
          assert.equal(await notice.locator('a').getAttribute('href'), ISSUE_URL);
          assert.ok(await page.locator('#request-form button[type="submit"]').isDisabled(), 'form cannot be submitted without JS');
          await page.locator('#site-nav a[href="#projects"]').click();
          assert.equal(new URL(page.url()).hash, '#projects');
          const to = lang === 'ru' ? 'en' : 'ru';
          await Promise.all([page.waitForURL(url(`/${to}/`)), page.locator(`.lang-switch a[hreflang="${to}"]`).click()]);
          assert.equal(await page.getAttribute('html', 'lang'), to, 'switch works without JS (opens top of page)');
          assert.deepEqual(log.github, []);
        } finally { await context.close(); }

        // JS on, but both scripts fail to load (e.g. blocked by the host): content must stay readable.
        ({ context, page, log } = await openPage(browser, { width: 375, height: 812 }));
        try {
          await context.route(/\/assets\/js\//, (route) => route.abort());
          await page.goto(url(`/${lang}/`));
          assert.ok(await page.locator('#site-nav').isVisible(), 'nav stays visible when site.js fails');
          assert.equal((await page.locator('h1').innerText()).trim(), c.about.name);
          assert.deepEqual(log.pageErrors, [], 'no uncaught errors');
          const disabled = await page.locator('#request-form button[type="submit"]').isDisabled();
          const noticeShown = await page.locator('.notice').isVisible();
          if (disabled && !noticeShown) {
            console.log(`# observation [${B.id}/${lang}]: when request-form.js fails to load with JS on, the submit button stays disabled and no explanation/fallback link is shown`);
          }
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
            await page.goto(url(`/${lang}/`), { waitUntil: 'load' });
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
          await Promise.all([page.waitForURL(url('/kk/')), page.locator('.choices a[hreflang="kk"]').click()]);
          for (const lang of LANGS) {
            await page.goto(url(`/${lang}/`));
            if (width < 960) { await page.locator('.menu-toggle').click(); await page.locator('#site-nav a[href="#contact"]').click(); }
            await page.locator('#request-form button[type="submit"]').click();
            await page.fill('#req-name', 'Тест');
            await page.selectOption('#req-type', 'other');
            await page.fill('#req-description', 'Тексеру үшін жазылған сипаттама мәтіні.');
            await page.locator('#request-form button[type="submit"]').click();
            await page.goto(url(`/${lang}/#timeline`));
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

    test(`E-17 [${B.id}] [AC-10, AC-12, AC-14, FR-04..FR-10, FR-12] required content is visible in every language; Synyp.kz is not a link; privacy note in footer`, T, async () => {
      const { context, page } = await openPage(browser);
      try {
        for (const lang of LANGS) {
          const c = content[lang];
          await page.goto(url(`/${lang}/`));
          const text = await page.evaluate(() => document.body.innerText);
          const required = {
            'FR-04 intro': [c.about.name, c.about.lead, c.about.freelance],
            'FR-05 education': [c.education.kbtu.title, c.education.kbtu.text, c.education.school.title],
            'FR-06 courses': [c.courses.oop.title, c.courses.networks.title, c.courses.principles.title],
            'FR-07 timeline': [c.timeline.school.title, c.timeline.inofest.title, c.timeline.inofest.text, c.timeline.kbtu.title, c.timeline.freelance.title, c.timeline.synyp.title],
            'FR-08 life': [c.life.running, c.life.games, c.life.coding, c.life.outsideText],
            'FR-09 project': [c.projects.synyp.title, c.projects.synyp.f1, c.projects.synyp.f2, c.projects.synyp.f3, c.projects.synyp.f4],
            'FR-10 plans': [c.timeline.plans.title, c.timeline.plans.text],
          };
          for (const [req, strings] of Object.entries(required)) {
            for (const s of strings) assert.ok(text.includes(s), `[${lang}] ${req}: "${s}" not visible`);
          }
          // Timeline order: school -> Inofest -> KBTU -> freelance -> Synyp.kz -> plans.
          const order = (await page.locator('.timeline h3').allInnerTexts()).map((t) => t.trim());
          assert.deepEqual(order, [c.timeline.school.title, c.timeline.inofest.title, c.timeline.kbtu.title, c.timeline.freelance.title, c.timeline.synyp.title, c.timeline.plans.title]);
          assert.ok(/Yelnur|Елнұр|Елнур/.test(c.timeline.inofest.text), 'twin brother named (Kazakh/Russian use declined forms)');
          // AC-12
          assert.equal(await page.locator('a', { hasText: /synyp/i }).count(), 0, 'Synyp.kz is not a link');
          assert.ok(await page.locator('.project-name', { hasText: 'Synyp.kz' }).isVisible());
          // FR-12 / AC-13
          assert.ok(await page.locator('#contact a[href="https://github.com/yernur-sh"]').isVisible());
          // AC-14
          const footer = page.locator('footer.site-footer');
          assert.ok(await footer.isVisible());
          assert.ok((await footer.innerText()).includes(c.footer.privacy), `[${lang}] privacy statement in footer`);
        }
      } finally { await context.close(); }
    });

    test(`E-21 [${B.id}] [NFR-03, NFR-05, R-01, R-04, R-06, R-07, R-08] review fixes in the browser: CSP active without violations, cursor stops blinking, decorative prefixes and logo names as announced`, T, async () => {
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

        for (const p of ['/', '/404.html']) {
          await page.goto(url(p));
          const csp = await page.getAttribute('meta[http-equiv="Content-Security-Policy"]', 'content');
          assert.match(csp, /default-src 'none'; script-src 'self'; style-src 'self'/, `${p}: CSP meta`);
          assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(11, 15, 20)', `${p}: stylesheet allowed by the CSP`);
          assert.deepEqual(await page.evaluate(() => window.__cspViolations), [], `${p}: CSP violations`);
        }
        // R-08: the root heading parts are marked with their own language.
        await page.goto(url('/'));
        assert.deepEqual(await page.locator('h1 > span').evaluateAll((spans) => spans.map((s) => s.lang)), LANGS);

        for (const lang of LANGS) {
          const c = content[lang];
          await page.goto(url(`/${lang}/`));
          // R-01: the strict CSP is active and the page still works (scripts ran, nothing was blocked).
          assert.ok(await page.getAttribute('meta[http-equiv="Content-Security-Policy"]', 'content'), `[${lang}] CSP meta`);
          assert.equal(await page.getAttribute('html', 'class'), 'js', `[${lang}] site.js ran under the CSP`);
          assert.ok(!(await page.locator('#request-form button[type="submit"]').isDisabled()), `[${lang}] request-form.js ran under the CSP`);
          // R-04: the cursor animation ends within 5 s and the cursor stays visible.
          const blink = await page.evaluate(() => {
            const cursor = document.querySelector('.cursor');
            const timing = cursor.getAnimations()[0]?.effect.getComputedTiming();
            return { count: getComputedStyle(cursor).animationIterationCount, end: timing?.endTime };
          });
          assert.notEqual(blink.count, 'infinite', `[${lang}] cursor blinks forever`);
          assert.ok(blink.end > 0 && blink.end <= 5000, `[${lang}] cursor animation ends after ${blink.end} ms`);
          await page.evaluate(() => document.querySelector('.cursor').getAnimations().forEach((a) => a.finish()));
          assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.cursor')).opacity), '1', `[${lang}] cursor visible after blinking`);
          // R-07: the logo's accessible name starts with its visible text (WCAG 2.5.3).
          const logo = await ax('.logo');
          assert.equal(logo.name, `${c.header.logo} — ${c.header.homeLabel}`, `[${lang}] logo name`);
          // R-06: "./" before the nav links is not announced.
          const nav = await ax('#site-nav a[href="#about"]');
          assert.equal(nav.name, c.nav.about, `[${lang}] nav link name without "./"`);
          // R-06: "error: " before the localized error message is not announced.
          await page.locator('#request-form button[type="submit"]').click();
          const field = await ax('#req-name');
          assert.ok(field.description.includes(c.request.errors.nameRequired), `[${lang}] error message in the description: "${field.description}"`);
          assert.doesNotMatch(field.description, /error:/, `[${lang}] English "error:" prefix announced`);
          assert.ok(await page.evaluate(() => getComputedStyle(document.querySelector('#req-name-error'), '::before').content.startsWith('"error: "')), `[${lang}] prefix still shown`);
          assert.deepEqual(await page.evaluate(() => window.__cspViolations), [], `[${lang}] CSP violations`);
        }
        assert.deepEqual(log.console, [], 'console errors');
        assert.deepEqual(log.pageErrors, [], 'page errors');
      } finally { await context.close(); }
    });
  });
}
