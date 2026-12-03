// Unit tests on the built output (the test runs the build first). The build goes into temporary folders, so the
// real dist/ (which may be a SITE_URL deploy build waiting for upload) is never overwritten (R-10).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat, mkdtemp, rm, realpath } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { build } from '../scripts/build.mjs';
import { CSP, CSP_HEADER, HTACCESS } from '../scripts/lib/render.mjs';
import { ROOT, LANGS, loadContents } from './helpers.mjs';

const SITE_URL = 'https://example.test';
const REAL_DIST = path.join(ROOT, 'dist');
let DIST; // deploy-style build with SITE_URL
let LOCAL; // local build without SITE_URL
let realDistBefore;
let contents;
const pages = {};
const localPages = {};
const fingerprint = (file) => stat(file).then((s) => `${s.mtimeMs} ${s.size}`, () => 'missing');

before(async () => {
  realDistBefore = await fingerprint(path.join(REAL_DIST, 'kk', 'index.html'));
  DIST = await realpath(await mkdtemp(path.join(os.tmpdir(), 'yernur-dist-')));
  LOCAL = await realpath(await mkdtemp(path.join(os.tmpdir(), 'yernur-dist-local-')));
  await build({ siteUrl: SITE_URL, outDir: DIST });
  await build({ siteUrl: '', outDir: LOCAL });
  contents = await loadContents();
  for (const lang of LANGS) pages[lang] = await readFile(path.join(DIST, lang, 'index.html'), 'utf8');
  pages.root = await readFile(path.join(DIST, 'index.html'), 'utf8');
  pages['404'] = await readFile(path.join(DIST, '404.html'), 'utf8');
  for (const lang of LANGS) localPages[lang] = await readFile(path.join(LOCAL, lang, 'index.html'), 'utf8');
  localPages.root = await readFile(path.join(LOCAL, 'index.html'), 'utf8');
});

after(async () => {
  await rm(DIST, { recursive: true, force: true });
  await rm(LOCAL, { recursive: true, force: true });
});

const decode = (s) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");

test('U-14 [AC-01, FR-01, NFR-08] each dist/xx/index.html has lang, UTF-8 charset, localized title/description and hreflang', () => {
  for (const lang of LANGS) {
    const html = pages[lang];
    assert.match(html, new RegExp(`^<!doctype html>\\s*<html lang="${lang}">`, 'i'));
    const head = html.slice(0, html.indexOf('</head>'));
    assert.match(head, /^[\s\S]*?<head>\s*<meta charset="utf-8">/, 'charset is the first element in <head>');
    assert.equal(decode(head.match(/<title>([^<]*)<\/title>/)[1]), contents[lang].meta.title);
    assert.equal(decode(head.match(/<meta name="description" content="([^"]*)">/)[1]), contents[lang].meta.description);
    for (const alt of ['kk', 'ru', 'en', 'x-default']) {
      assert.match(head, new RegExp(`<link rel="alternate" hreflang="${alt}" href="[^"]+">`), `[${lang}] hreflang ${alt}`);
      // R-11: with SITE_URL the alternates are absolute (search engines ignore relative hreflang URLs).
      const href = alt === 'x-default' ? `${SITE_URL}/` : `${SITE_URL}/${alt}/`;
      assert.ok(head.includes(`<link rel="alternate" hreflang="${alt}" href="${href}">`), `[${lang}] absolute hreflang ${alt}`);
    }
    assert.ok(!/\{\{|\}\}/.test(html), 'no unreplaced placeholders');
    assert.equal((html.match(/<h1[\s>]/g) || []).length, 1, 'exactly one h1');
  }
  const titles = LANGS.map((l) => pages[l].match(/<title>([^<]*)/)[1]);
  assert.equal(new Set(titles).size, 3, 'titles differ per language');
});

test('U-15 [FR-03, AC-04, O-01] root dist/index.html is a language chooser in kk/ru/en with three labelled links and no redirect', () => {
  const html = pages.root;
  assert.match(html, /<meta charset="utf-8">/);
  assert.doesNotMatch(html, /http-equiv="refresh"/i, 'no automatic redirect (O-01)');
  assert.doesNotMatch(html, /<script\b/i, 'no script redirect either');
  for (const [code, name] of [['kk', 'Қазақша'], ['ru', 'Русский'], ['en', 'English']]) {
    assert.match(html, new RegExp(`<a class="button" href="${code}/" hreflang="${code}" lang="${code}">${name}</a>`));
    // Every visible text exists in all three languages, each marked with its own lang.
    assert.ok(html.includes(`<span lang="${code}">${contents[code].root.choose}</span>`), `[${code}] "choose a language"`);
    assert.ok(html.includes(`<span lang="${code}">${contents[code].root.lead}</span>`), `[${code}] link description`);
    assert.ok(html.includes(contents[code].about.name), `[${code}] name in the heading`);
  }
  assert.equal((html.match(/<a\b/g) || []).length, 3, 'exactly three links');
  assert.equal((html.match(/<h1[\s>]/g) || []).length, 1, 'exactly one h1');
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

test('U-17 [NFR-06, NFR-05] each language page < 100 KB (HTML+CSS+JS) and loads nothing from other hosts', async () => {
  const assetSizes = 0
    + (await stat(path.join(DIST, 'assets', 'css', 'main.css'))).size
    + (await stat(path.join(DIST, 'assets', 'js', 'site.js'))).size
    + (await stat(path.join(DIST, 'assets', 'js', 'request-form.js'))).size;
  for (const lang of LANGS) {
    const total = Buffer.byteLength(pages[lang]) + assetSizes;
    assert.ok(total < 100 * 1024, `[${lang}] page weight ${total} bytes >= 100 KB`);
    const external = [...pages[lang].matchAll(/<(script|link|img|iframe|source)\b[^>]*\b(src|href)="(https?:)?\/\/[^"]*"/gi)]
      .filter((m) => !/rel="alternate"/.test(m[0]));
    assert.deepEqual(external.map((m) => m[0]), [], `[${lang}] external resources`);
  }
  const css = await readFile(path.join(DIST, 'assets', 'css', 'main.css'), 'utf8');
  assert.doesNotMatch(css, /@import|url\(\s*['"]?https?:/i, 'no external fonts or images in CSS');
});

test('U-18 [AC-12, AC-13, NFR-05] Synyp.kz is plain text; every external link opens a new tab with rel="noopener noreferrer"', () => {
  for (const lang of LANGS) {
    const html = pages[lang];
    assert.ok(html.includes('Synyp.kz'), `[${lang}] Synyp.kz mentioned`);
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
    const anchors = [...pages[lang].matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].filter(([, attrs]) => /target="_blank"/.test(attrs));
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
  for (const directive of ["default-src 'none'", "script-src 'self'", "style-src 'self'", "img-src 'self'", "base-uri 'none'", "form-action 'none'"]) {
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
  for (const file of ['kk', 'ru', 'en', 'root']) {
    const alternates = [...pages[file].matchAll(/<link rel="alternate" hreflang="[^"]+" href="([^"]+)">/g)].map((m) => m[1]);
    assert.equal(alternates.length, 4, `${file}: 4 alternates with SITE_URL`);
    for (const href of alternates) assert.ok(href.startsWith(`${SITE_URL}/`), `${file}: ${href} is absolute`);
  }
});

test('U-23 [NFR-03, R-04, R-05, R-06] CSS: cursor blinks a limited number of times, focus stops below the header, decorative prefixes have empty alt text', async () => {
  const css = await readFile(path.join(DIST, 'assets', 'css', 'main.css'), 'utf8');
  assert.doesNotMatch(css, /\binfinite\b/, 'no endless animation (WCAG 2.2.2)');
  const cursor = css.match(/\.cursor\s*\{[^}]*\}/)[0];
  const [, duration, count] = cursor.match(/animation:\s*blink\s+([\d.]+)s\s+steps\(1\)\s+(\d+)\s*;/) || [];
  assert.ok(duration && count, `cursor animation not found: ${cursor}`);
  assert.ok(Number(duration) * Number(count) <= 5, `cursor blinks ${duration}s x ${count} > 5 s`);
  assert.match(css, /@keyframes blink \{ 50% \{ opacity: 0; \} \}/, 'opacity is only 0 mid-cycle, so the cursor ends visible');

  const html = css.match(/(^|\n)html\s*\{[^}]*\}/)[0];
  assert.match(html, /scroll-padding-top:\s*calc\(var\(--header-h\) \+ 1rem\)/, 'html has scroll-padding-top for the sticky header');
  assert.doesNotMatch(css, /scroll-margin-top/, 'per-section scroll-margin-top replaced by scroll-padding-top');

  for (const [selector, text] of [['.site-nav a::before', './'], ['.field-error::before, .status--error::before', 'error: '], ['.status--ok::before', 'ok: ']]) {
    const rule = css.slice(css.indexOf(`${selector} {`));
    const body = rule.slice(0, rule.indexOf('}'));
    assert.ok(body.includes(`content: "${text}" / "";`), `${selector}: content must be "${text}" / "" (visual only)`);
  }
});

test('U-24 [NFR-03, R-07, R-08] logo name starts with its visible text; root h1 parts carry their own lang', () => {
  for (const lang of LANGS) {
    const logo = pages[lang].match(/<a class="logo"[^>]*>[\s\S]*?<\/a>/)[0];
    assert.doesNotMatch(logo, /aria-label/, `[${lang}] logo must not hide its visible text behind aria-label`);
    const visible = contents[lang].header.logo;
    assert.ok(
      logo.includes(`</span>${visible}<span class="visually-hidden"> — ${contents[lang].header.homeLabel}</span></a>`),
      `[${lang}] logo: visible "${visible}" first, then the hidden description: ${logo}`,
    );
  }
  const h1 = pages.root.match(/<h1>([\s\S]*?)<\/h1>/)[1];
  assert.equal(h1, LANGS.map((code) => `<span lang="${code}">${contents[code].about.name}</span>`).join(' · '));
});

test('U-25 [R-10] the unit tests build into temporary folders and leave the real dist/ untouched', async () => {
  for (const dir of [DIST, LOCAL]) {
    assert.ok(!dir.startsWith(ROOT + path.sep), `${dir} must be outside the project`);
  }
  assert.equal(await fingerprint(path.join(REAL_DIST, 'kk', 'index.html')), realDistBefore, 'dist/kk/index.html was rewritten by the tests');
});
