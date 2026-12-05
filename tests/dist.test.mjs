// Unit tests on the built output (the test runs the build first). The build goes into temporary folders, so the
// real dist/ (which may be a SITE_URL deploy build waiting for upload) is never overwritten (R-10).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat, mkdtemp, rm, realpath } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { build } from '../scripts/build.mjs';
import { CSP, CSP_HEADER, HTACCESS, PAGES, FONT_PRELOADS, NOT_FOUND_FONTS, fontFile } from '../scripts/lib/render.mjs';
import { ROOT, LANGS, loadContents } from './helpers.mjs';

const SITE_URL = 'https://example.test';
const REAL_DIST = path.join(ROOT, 'dist');
let DIST; // deploy-style build with SITE_URL
let LOCAL; // local build without SITE_URL
let realDistBefore;
let contents;
const pages = {}; // 'kk' (home), 'kk/journey', ..., 'root', '404'
const localPages = {};
const PAGE_KEYS = LANGS.flatMap((lang) => PAGES.map(({ slug }) => (slug ? `${lang}/${slug.replace(/\/$/, '')}` : lang)));
const pageFile = (key) => path.join(...key.split('/'), 'index.html');
const pageId = (key) => (key.includes('/') ? key.split('/')[1] : 'home');
const fingerprint = (file) => stat(file).then((s) => `${s.mtimeMs} ${s.size}`, () => 'missing');

before(async () => {
  realDistBefore = await fingerprint(path.join(REAL_DIST, 'kk', 'index.html'));
  DIST = await realpath(await mkdtemp(path.join(os.tmpdir(), 'yernur-dist-')));
  LOCAL = await realpath(await mkdtemp(path.join(os.tmpdir(), 'yernur-dist-local-')));
  await build({ siteUrl: SITE_URL, outDir: DIST });
  await build({ siteUrl: '', outDir: LOCAL });
  contents = await loadContents();
  for (const key of PAGE_KEYS) pages[key] = await readFile(path.join(DIST, pageFile(key)), 'utf8');
  pages.root = await readFile(path.join(DIST, 'index.html'), 'utf8');
  pages['404'] = await readFile(path.join(DIST, '404.html'), 'utf8');
  for (const key of PAGE_KEYS) localPages[key] = await readFile(path.join(LOCAL, pageFile(key)), 'utf8');
  localPages.root = await readFile(path.join(LOCAL, 'index.html'), 'utf8');
});

after(async () => {
  await rm(DIST, { recursive: true, force: true });
  await rm(LOCAL, { recursive: true, force: true });
});

const decode = (s) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");

test('U-14 [AC-01, FR-01, FR-14, NFR-08] every page in every language (6 x 3 files) has lang, UTF-8 charset, its own localized title/description and per-page hreflang', () => {
  assert.equal(PAGE_KEYS.length, 18, 'six pages in each of the three languages');
  for (const key of PAGE_KEYS) {
    const [lang] = key.split('/');
    const id = pageId(key);
    const { slug } = PAGES.find((p) => p.id === id);
    const html = pages[key];
    assert.match(html, new RegExp(`^<!doctype html>\\s*<html lang="${lang}">`, 'i'), key);
    const head = html.slice(0, html.indexOf('</head>'));
    assert.match(head, /^[\s\S]*?<head>\s*<meta charset="utf-8">/, `${key}: charset is the first element in <head>`);
    assert.equal(decode(head.match(/<title>([^<]*)<\/title>/)[1]), contents[lang].pages[id].title, `${key} title`);
    assert.equal(decode(head.match(/<meta name="description" content="([^"]*)">/)[1]), contents[lang].pages[id].description, `${key} description`);
    for (const alt of ['kk', 'ru', 'en', 'x-default']) {
      assert.match(head, new RegExp(`<link rel="alternate" hreflang="${alt}" href="[^"]+">`), `[${key}] hreflang ${alt}`);
      // R-11: with SITE_URL the alternates are absolute (search engines ignore relative hreflang URLs).
      // Run 6: per page; x-default is the English version of the same page.
      const href = `${SITE_URL}/${alt === 'x-default' ? 'en' : alt}/${slug}`;
      assert.ok(head.includes(`<link rel="alternate" hreflang="${alt}" href="${href}">`), `[${key}] absolute hreflang ${alt}`);
    }
    assert.ok(!/\{\{|\}\}/.test(html), `${key}: no unreplaced placeholders`);
    assert.equal((html.match(/<h1[\s>]/g) || []).length, 1, `${key}: exactly one h1`);
    assert.match(html, new RegExp(`<body id="top" data-page="${id}">`), `${key}: page id`);
  }
  for (const { id } of PAGES) {
    const titles = LANGS.map((l) => pages[id === 'home' ? l : `${l}/${id}`].match(/<title>([^<]*)/)[1]);
    assert.equal(new Set(titles).size, 3, `${id}: titles differ per language`);
  }
  const allTitles = PAGE_KEYS.map((k) => pages[k].match(/<title>([^<]*)/)[1]);
  assert.equal(new Set(allTitles).size, allTitles.length, 'every page has its own title');
});

test('U-32 [FR-02, FR-14, NFR-02] header of every page: links to all six pages (current one aria-current="page") and a language switch to the same page in kk/ru/en', () => {
  for (const key of PAGE_KEYS) {
    const [lang] = key.split('/');
    const id = pageId(key);
    const { slug } = PAGES.find((p) => p.id === id);
    const prefix = slug ? '../../' : '../';
    const header = pages[key].match(/<header class="site-header">[\s\S]*?<\/header>/)[0];
    const nav = header.match(/<nav class="site-nav" id="site-nav" aria-label="([^"]+)">([\s\S]*?)<\/nav>/);
    assert.ok(nav, `${key}: page navigation inside the header`);
    assert.equal(decode(nav[1]), contents[lang].header.navLabel);
    const links = [...nav[2].matchAll(/<a href="([^"]+)"( aria-current="page")?>([^<]+)<\/a>/g)];
    assert.deepEqual(links.map((m) => m[1]), PAGES.map((p) => `${prefix}${lang}/${p.slug}`), `${key}: nav hrefs`);
    assert.deepEqual(links.map((m) => decode(m[3])), PAGES.map((p) => contents[lang].nav[p.id]), `${key}: nav texts`);
    assert.deepEqual(links.filter((m) => m[2]).map((m) => m[1]), [`${prefix}${lang}/${slug}`], `${key}: exactly the current page is aria-current="page"`);
    const sw = [...header.matchAll(/<a href="([^"]+)" hreflang="(kk|ru|en)" lang="\2" data-lang-link( aria-current="true")?>/g)];
    assert.deepEqual(sw.map((m) => m[1]), LANGS.map((l) => `${prefix}${l}/${slug}`), `${key}: language switch opens the same page`);
    assert.deepEqual(sw.filter((m) => m[3]).map((m) => m[2]), [lang], `${key}: current language marked`);
    assert.match(header, /<button class="menu-toggle" type="button" aria-expanded="false" aria-controls="site-nav" hidden>/, `${key}: menu button for small screens`);
  }
});

test('U-15 [FR-03, AC-04] "/" opens English: .htaccess redirects / to /en/, and dist/index.html is a short English page that refreshes to en/ (if the redirect is ignored) with plain links', () => {
  // Server redirect on the host (after the HTTPS rule, so http:// still goes to https:// first).
  assert.match(HTACCESS, /RewriteRule \^\$ https:\/\/%\{HTTP_HOST\}\/en\/ \[L,R=302\]/);
  assert.ok(HTACCESS.indexOf('RewriteRule ^$') > HTACCESS.indexOf('RewriteRule ^ https://'), 'HTTPS rule first');
  const html = pages.root;
  assert.match(html, /^<!doctype html>\s*<html lang="en">/i, 'root fallback page is English');
  assert.match(html, /<meta charset="utf-8">/);
  assert.match(html, /<meta http-equiv="refresh" content="0; url=en\/">/, 'meta refresh to en/ (no script needed)');
  assert.doesNotMatch(html, /<script\b/i, 'no script redirect');
  assert.ok(html.indexOf('Content-Security-Policy') < html.indexOf('http-equiv="refresh"'), 'CSP first');
  assert.equal(decode(html.match(/<title>([^<]*)/)[1]), contents.en.pages.home.title);
  assert.equal(decode(html.match(/<h1>([^<]*)<\/h1>/)[1]), contents.en.about.name);
  assert.ok(html.includes(contents.en.root.redirect));
  assert.match(html, new RegExp(`<a class="button button--primary" href="en/" hreflang="en">${contents.en.root.continue}</a>`));
  // Visitors who want another language can go there directly; each link is named in its own language.
  for (const [code, name] of [['kk', 'Қазақша'], ['ru', 'Русский']]) {
    assert.match(html, new RegExp(`<a href="${code}/" hreflang="${code}" lang="${code}">${name}</a>`));
  }
  assert.equal((html.match(/<a\b/g) || []).length, 3, 'exactly three links (en, kk, ru)');
  assert.equal((html.match(/<h1[\s>]/g) || []).length, 1, 'exactly one h1');
  // The 404 page defaults to English too: lang="en", English block first.
  const nf = pages['404'];
  assert.match(nf, /^<!doctype html>\s*<html lang="en">/i);
  assert.equal(decode(nf.match(/<title>([^<]*)/)[1]), contents.en.notFound.title);
  const order = [...nf.matchAll(/<section class="card" lang="(\w+)">/g)].map((m) => m[1]);
  assert.deepEqual(order, ['en', 'kk', 'ru']);
});

test('U-16 [AC-11, NFR-04] built HTML has no e-mail, phone number, prize amount, "lorem" or "TODO"', () => {
  const checks = [
    ['e-mail address', /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i],
    ['phone number', /(\+?\d[\s().-]*){10,}/],
    ['prize amount / money', /\d[\d\s.,]*\s*(₸|тг\b|тенге|теңге|tenge|kzt|usd|\$|руб|рубл|сом)/i],
    ['money before amount', /(₸|\$|kzt|usd)\s*\d/i],
    ['lorem', /lorem/i],
    ['TODO', /\bTODO\b|\bFIXME\b/i],
    ['mailto/tel links', /href="(mailto|tel):/i],
  ];
  for (const [file, html] of Object.entries(pages)) {
    const text = html.replace(/<style[\s\S]*?<\/style>/g, '');
    for (const [label, re] of checks) {
      const m = text.match(re);
      assert.equal(m, null, `${file}: found ${label}: "${m && m[0]}"`);
    }
  }
});

test('U-17 [NFR-06, NFR-05, NFR-09] every page < 100 KB (HTML+CSS+JS), fonts <= 110 KB, nothing loaded from other hosts', async () => {
  const assetSizes = 0
    + (await stat(path.join(DIST, 'assets', 'css', 'main.css'))).size
    + (await stat(path.join(DIST, 'assets', 'js', 'site.js'))).size
    + (await stat(path.join(DIST, 'assets', 'js', 'request-form.js'))).size;
  for (const key of [...PAGE_KEYS, 'root', '404']) {
    const total = Buffer.byteLength(pages[key]) + assetSizes;
    assert.ok(total < 100 * 1024, `[${key}] page weight ${total} bytes >= 100 KB`);
    const external = [...pages[key].matchAll(/<(script|link|img|iframe|source)\b[^>]*\b(src|href)="(https?:)?\/\/[^"]*"/gi)]
      .filter((m) => !/rel="alternate"/.test(m[0]));
    assert.deepEqual(external.map((m) => m[0]), [], `[${key}] external resources`);
  }
  const css = await readFile(path.join(DIST, 'assets', 'css', 'main.css'), 'utf8');
  assert.doesNotMatch(css, /@import|url\(\s*['"]?https?:/i, 'no external fonts or images in CSS');
  // Run 6: the Montserrat files are in dist/ next to the CSS that references them, with the licence.
  const fontUrls = [...css.matchAll(/url\("\.\.\/fonts\/([^"]+)"\)/g)].map((m) => m[1]);
  assert.equal(fontUrls.length, 9);
  let fontBytes = 0;
  for (const file of fontUrls) fontBytes += (await stat(path.join(DIST, 'assets', 'fonts', file))).size;
  assert.ok(fontBytes <= 110 * 1024, `fonts ${fontBytes} bytes > 110 KB`);
  assert.ok((await stat(path.join(DIST, 'assets', 'fonts', 'OFL-Montserrat.txt'))).size > 1000, 'licence shipped with the font');
  assert.match(HTACCESS, /AddType font\/woff2 \.woff2/);
});

test('U-18 [AC-12, AC-13, NFR-05] Synyp.kz is plain text; every external link opens a new tab with rel="noopener noreferrer"', () => {
  for (const lang of LANGS) assert.ok(pages[`${lang}/projects`].includes('Synyp.kz'), `[${lang}] Synyp.kz on the projects page`);
  for (const key of PAGE_KEYS) {
    const lang = key;
    const html = pages[key];
    const anchors = [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)];
    for (const [, attrs, inner] of anchors) {
      assert.doesNotMatch(inner + attrs, /synyp/i, `[${lang}] Synyp.kz must not be a link`);
      const href = (attrs.match(/href="([^"]*)"/) || [])[1] || '';
      if (/^https?:/.test(href)) {
        assert.match(attrs, /target="_blank"/, `[${lang}] ${href} target`);
        assert.match(attrs, /rel="noopener noreferrer"/, `[${lang}] ${href} rel`);
      }
    }
    const github = anchors.filter(([, attrs]) => attrs.includes('href="https://github.com/yernur-sh"'));
    assert.ok(github.length >= 1, `[${lang}] GitHub link present`);
  }
});

test('U-19 [NFR-03, AC-13] every link that opens a new tab says so with a visually hidden "(opens in a new tab)" text', () => {
  for (const lang of LANGS) {
    // Run 6: the links are spread over the six pages of a language (home, contact, footer of every page).
    const html = PAGE_KEYS.filter((k) => k.split('/')[0] === lang).map((k) => pages[k]).join('\n');
    const anchors = [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].filter(([, attrs]) => /target="_blank"/.test(attrs));
    assert.ok(anchors.length >= 3, `[${lang}] new-tab links found`);
    const missing = anchors
      .filter(([, , inner]) => !inner.includes(`<span class="visually-hidden"> ${contents[lang].contact.newTab}</span>`))
      .map(([, attrs, inner]) => `${(attrs.match(/href="([^"]*)"/) || [])[1]} ("${inner.trim()}")`);
    assert.deepEqual(missing, [], `[${lang}] links without the new-tab hint`);
  }
});

test('U-21 [NFR-05, R-01] security headers in .htaccess and the same CSP (without frame-ancestors) as <meta> in every page', async () => {
  const htaccess = await readFile(path.join(DIST, '.htaccess'), 'utf8');
  assert.equal(htaccess, HTACCESS);
  assert.match(htaccess, /<IfModule mod_headers\.c>[\s\S]*<\/IfModule>/);
  for (const line of [
    `Header always set Content-Security-Policy "${CSP_HEADER}"`,
    'Header always set X-Content-Type-Options "nosniff"',
    'Header always set Referrer-Policy "no-referrer"',
    'Header always set Strict-Transport-Security "max-age=31536000"',
  ]) {
    assert.ok(htaccess.includes(line), `.htaccess misses: ${line}`);
  }
  assert.match(CSP_HEADER, /frame-ancestors 'none'/, 'header forbids framing (clickjacking)');
  for (const directive of ["default-src 'none'", "script-src 'self'", "style-src 'self'", "img-src 'self'", "font-src 'self'", "base-uri 'none'", "form-action 'none'"]) {
    assert.ok(CSP.includes(directive), `CSP misses ${directive}`);
  }
  assert.doesNotMatch(CSP, /unsafe|\*|https?:|frame-ancestors/, 'meta CSP: no wildcards, no other hosts, no unsafe-*, no frame-ancestors');
  for (const [file, html] of Object.entries(pages)) {
    const head = html.slice(0, html.indexOf('</head>'));
    const metas = head.match(/<meta http-equiv="Content-Security-Policy" content="([^"]*)">/g) || [];
    assert.equal(metas.length, 1, `${file}: exactly one CSP <meta>`);
    assert.ok(head.includes(`<meta http-equiv="Content-Security-Policy" content="${CSP}">`), `${file}: CSP <meta> matches CSP`);
    assert.ok(head.indexOf('<meta charset="utf-8">') < head.indexOf('Content-Security-Policy'), `${file}: CSP after charset`);
    assert.ok(head.indexOf('Content-Security-Policy') < Math.min(...['<link', '<script'].map((t) => (head.includes(t) ? head.indexOf(t) : Infinity))), `${file}: CSP before any stylesheet or script`);
    // The strict policy only works because the pages need nothing inline.
    assert.doesNotMatch(html, /<script(?![^>]*\ssrc=)[^>]*>/i, `${file}: inline <script>`);
    assert.doesNotMatch(html, /<style\b|\sstyle="|\son[a-z]+="/i, `${file}: inline style or event handler`);
  }
});

test('U-22 [FR-03, R-11] hreflang alternates only with SITE_URL; a local build has none (no relative hreflang)', () => {
  for (const [file, html] of Object.entries(localPages)) {
    assert.doesNotMatch(html, /rel="alternate"|hreflang="x-default"/, `${file}: no alternates without SITE_URL`);
    assert.ok(!/\{\{|\}\}/.test(html), `${file}: no unreplaced placeholders`);
  }
  for (const file of [...PAGE_KEYS, 'root']) {
    const alternates = [...pages[file].matchAll(/<link rel="alternate" hreflang="[^"]+" href="([^"]+)">/g)].map((m) => m[1]);
    assert.equal(alternates.length, 4, `${file}: 4 alternates with SITE_URL`);
    for (const href of alternates) assert.ok(href.startsWith(`${SITE_URL}/`), `${file}: ${href} is absolute`);
  }
});

test('U-23 [NFR-03, NFR-10, R-04, R-05, R-06] CSS: no blinking cursor or endless animation, focus stops below the sticky header, no decorative text prefixes, decorative arrow has empty alt text', async () => {
  const css = await readFile(path.join(DIST, 'assets', 'css', 'main.css'), 'utf8');
  assert.doesNotMatch(css, /\binfinite\b/, 'no endless animation (WCAG 2.2.2)');
  // Iteration 4 (owner feedback): gentle one-time animations are allowed again (rules checked in U-35 and E-24), but
  // never a blinking cursor (R-04) and never a repeating animation.
  assert.doesNotMatch(css, /@keyframes\s+(blink|cursor|caret)|animation:[^;]*\b(blink|steps\()/, 'no blinking-cursor animation');
  assert.doesNotMatch(css, /animation-iteration-count|\balternate\b/, 'no repeated animation');
  assert.doesNotMatch(css, /\.cursor\b/);

  const html = css.match(/(^|\n)html\s*\{[^}]*\}/)[0];
  assert.match(html, /scroll-padding-top:\s*calc\(var\(--header-h\) \+ 1rem\)/, 'html has scroll-padding-top for the sticky header');
  assert.doesNotMatch(css, /scroll-margin-top/, 'per-section scroll-margin-top replaced by scroll-padding-top');

  // R-06: every pseudo-element text is either empty (shapes) or has empty alternative text.
  const contentsInCss = [...css.matchAll(/content:\s*("[^"]*")(\s*\/\s*"[^"]*")?\s*;/g)];
  assert.ok(contentsInCss.length > 0);
  for (const [decl, text, alt] of contentsInCss) {
    if (text === '""') continue;
    // Old browsers get the plain declaration first; the next one must give the same text with empty alt text.
    if (!alt) {
      assert.ok(css.includes(`content: ${text} / "";`), `${decl}: needs a "content: ${text} / \"\";" twin`);
      continue;
    }
    assert.equal(alt.replace(/\s/g, ''), '/""', `${decl}: alt text must be empty`);
  }
  for (const text of ['./', 'error: ', 'ok: ', '$ ', '> ']) assert.ok(!css.includes(`content: "${text}"`), `old prefix "${text}" removed`);
});

test('U-24 [NFR-03, R-07, R-08] logo name starts with its visible text (the name); root page parts in other languages carry their own lang', () => {
  for (const key of PAGE_KEYS) {
    const [lang] = key.split('/');
    const logo = pages[key].match(/<a class="logo"[^>]*>[\s\S]*?<\/a>/)[0];
    assert.doesNotMatch(logo, /aria-label/, `[${key}] logo must not hide its visible text behind aria-label`);
    const visible = contents[lang].about.name;
    assert.ok(
      logo.includes(`>${visible}<span class="visually-hidden"> — ${contents[lang].header.homeLabel}</span></a>`),
      `[${key}] logo: visible "${visible}" first, then the hidden description: ${logo}`,
    );
    assert.match(logo, new RegExp(`href="${key.includes('/') ? '../../' : '../'}${lang}/"`), `[${key}] logo links to the home page`);
  }
  // R-08 (run 6): the root page is English (lang="en"); the Kazakh and Russian link names carry their own lang.
  const links = [...pages.root.matchAll(/<a href="(kk|ru)\/" hreflang="\1" lang="(\w+)">/g)];
  assert.deepEqual(links.map((m) => [m[1], m[2]]), [['kk', 'kk'], ['ru', 'ru']]);
});

test('U-25 [R-10] the unit tests build into temporary folders and leave the real dist/ untouched', async () => {
  for (const dir of [DIST, LOCAL]) {
    assert.ok(!dir.startsWith(ROOT + path.sep), `${dir} must be outside the project`);
  }
  assert.equal(await fingerprint(path.join(REAL_DIST, 'kk', 'index.html')), realDistBefore, 'dist/kk/index.html was rewritten by the tests');
});

// ---------- iteration 4: font jump and new courses ----------

test('U-34 [NFR-09, NFR-06, font jump] every page preloads exactly the Montserrat files of its language (crossorigin, before the CSS); the local fallback face is metric-matched', async () => {
  const css = await readFile(path.join(DIST, 'assets', 'css', 'main.css'), 'utf8');
  const cssFonts = new Set([...css.matchAll(/url\("\.\.\/fonts\/([^"]+)"\)/g)].map((m) => m[1]));
  const preloadsOf = (html) => [...html.matchAll(/<link rel="preload"[^>]*>/g)].map((m) => m[0]);
  const check = async (key, html, keys, pageDir) => {
    const links = preloadsOf(html);
    assert.equal(links.length, keys.length, `[${key}] ${links.length} preload links, expected ${keys.length}`);
    const files = [];
    for (const link of links) {
      assert.match(link, /^<link rel="preload" href="[^"]+" as="font" type="font\/woff2" crossorigin>$/, `[${key}] ${link}`);
      const href = link.match(/href="([^"]+)"/)[1];
      const file = href.startsWith('/') ? path.join(DIST, href) : path.resolve(pageDir, href);
      assert.equal(path.dirname(file), path.join(DIST, 'assets', 'fonts'), `[${key}] ${href} points into assets/fonts/`);
      assert.ok((await stat(file)).size > 1000, `[${key}] ${href} exists`);
      assert.ok(cssFonts.has(path.basename(file)), `[${key}] ${href} is a file the @font-face rules use (same URL, no second download)`);
      files.push(path.basename(file));
    }
    assert.deepEqual(files, keys.map(fontFile), `[${key}] preloaded files`);
    // Preloads come before the stylesheet, so the fonts start downloading at once.
    assert.ok(html.indexOf('rel="preload"') < html.indexOf('rel="stylesheet"'), `[${key}] preloads before the CSS`);
  };
  for (const key of PAGE_KEYS) {
    const lang = key.split('/')[0];
    // Latin for every page; Russian pages also Cyrillic, Kazakh pages Cyrillic and Cyrillic-ext.
    assert.ok(FONT_PRELOADS[lang].includes('latin-400') && FONT_PRELOADS[lang].includes('latin-700'));
    if (lang !== 'en') assert.ok(['cyrillic-400', 'cyrillic-700'].every((k) => FONT_PRELOADS[lang].includes(k)), `[${lang}] Cyrillic preloaded`);
    if (lang === 'kk') assert.ok(['cyrillic-ext-400', 'cyrillic-ext-700'].every((k) => FONT_PRELOADS.kk.includes(k)), '[kk] Cyrillic-ext preloaded');
    await check(key, pages[key], FONT_PRELOADS[lang], path.dirname(path.join(DIST, pageFile(key))));
  }
  await check('404', pages['404'], NOT_FOUND_FONTS, DIST);
  // The root fallback page leaves at once (meta refresh to en/), so it preloads nothing.
  assert.equal(preloadsOf(pages.root).length, 0, 'root fallback page: no preload');

  // Metric-matched fallback: local Arial faces only (no download) for 400, 600 and 700: one face for all characters
  // per weight, plus faces for the Kazakh letters and the space (and basic Cyrillic in 400) with their own width.
  // After size-adjust every face has Montserrat's vertical metrics (ascent 968, descent 251, line gap 0 per 1000).
  const faces = [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)].map((m) => m[1]).filter((f) => /font-family:\s*"Montserrat Fallback";/.test(f));
  const pct = (face, prop) => { const m = face.match(new RegExp(`${prop}:\\s*([\\d.]+)%;`)); assert.ok(m, `${prop} missing`); return parseFloat(m[1]) / 100; };
  const KK_RANGE = 'U+0492-0493, U+049A-049B, U+04A2-04A3, U+04AE-04B1, U+04BA-04BB, U+04D8-04D9, U+04E8-04E9';
  const byWeight = {};
  for (const face of faces) {
    const weight = face.match(/font-weight:\s*(\d00);/)[1];
    const range = face.match(/unicode-range:\s*([^;]+);/)?.[1] ?? 'all';
    (byWeight[weight] ||= {})[range] = face;
    const where = `weight ${weight}, ${range}`;
    assert.match(face, /src:\s*local\("Arial( Bold)?"\), local\("Arial(MT|-BoldMT)"\);/, `${where}: local Arial only`);
    assert.doesNotMatch(face, /url\(/, `${where}: nothing is downloaded`);
    assert.equal(/Bold/.test(face), weight !== '400', `${where}: matching Arial weight`);
    const size = pct(face, 'size-adjust');
    assert.ok(size > 0.9 && size < 1.3, `${where}: size-adjust ${size}`);
    assert.ok(Math.abs(pct(face, 'ascent-override') * size - 0.968) < 0.002, `${where}: ascent matches Montserrat`);
    assert.ok(Math.abs(pct(face, 'descent-override') * size - 0.251) < 0.002, `${where}: descent matches Montserrat`);
    assert.equal(pct(face, 'line-gap-override'), 0, `${where}: line gap`);
  }
  assert.deepEqual(Object.keys(byWeight), ['400', '600', '700'], 'fallback faces for 400, 600, 700');
  for (const [weight, set] of Object.entries(byWeight)) {
    assert.ok(set.all, `weight ${weight}: a face for every character`);
    assert.ok(set[KK_RANGE] && set['U+0020'], `weight ${weight}: Kazakh letters and space have their own width`);
    // Measured: the Kazakh letters are wider and the space is narrower in Montserrat than the other letters.
    assert.ok(pct(set[KK_RANGE], 'size-adjust') > pct(set.all, 'size-adjust') && pct(set['U+0020'], 'size-adjust') < pct(set.all, 'size-adjust'), `weight ${weight}: widths`);
    // The first face of each weight has no unicode-range, so the special faces (declared later) win for their characters.
    assert.ok(css.indexOf(set.all) < css.indexOf(set[KK_RANGE]) && css.indexOf(set.all) < css.indexOf(set['U+0020']), `weight ${weight}: order`);
  }
  assert.match(css, /--font:\s*"Montserrat", "Montserrat Fallback", system-ui,/, 'fallback directly after Montserrat');
});

test('U-37 [FR-06, AC-10, FR-01] the Education page of every language shows all six completed courses; Calculus, Discrete Mathematics and Linear Algebra with their sentence', () => {
  const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  for (const lang of LANGS) {
    const c = contents[lang].courses;
    const html = pages[`${lang}/education`];
    const section = html.slice(html.indexOf('id="courses"'), html.indexOf('</section>', html.indexOf('id="courses"')));
    const h3 = [...section.matchAll(/<h3>([^<]*)<\/h3>/g)].map((m) => m[1]);
    assert.deepEqual(h3, [c.oop.title, c.networks.title, c.principles.title, c.calculus.title, c.discrete.title, c.linear.title].map(esc), `[${lang}] six courses in order`);
    for (const course of ['calculus', 'discrete', 'linear']) {
      const at = section.indexOf(`<h3>${esc(c[course].title)}</h3>`);
      assert.ok(section.indexOf(`<p>${esc(c[course].text)}</p>`, at) > at, `[${lang}] ${course}: sentence under its title`);
    }
    assert.ok(section.includes(esc(c.intro)) && section.includes(esc(c.mathIntro)), `[${lang}] both course intros`);
    // The other pages do not repeat the courses.
    for (const key of PAGE_KEYS.filter((k) => k.startsWith(lang) && k !== `${lang}/education`)) {
      assert.ok(!pages[key].includes(esc(c.calculus.text)), `[${key}] course text only on the Education page`);
    }
  }
});
