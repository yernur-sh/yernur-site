// Build script: renders src/template.html with src/content/{kk,ru,en}.json into dist/.
// Node.js built-in modules only. Run: npm run build
import { readFile, writeFile, mkdir, rm, cp } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'src');
const DIST = path.join(ROOT, 'dist');

/** Languages in switcher order. The first one is the default (root redirects to it). */
export const LANGUAGES = [
  { code: 'kk', label: 'KK', name: 'Қазақша' },
  { code: 'ru', label: 'RU', name: 'Русский' },
  { code: 'en', label: 'EN', name: 'English' },
];

const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Escape text for safe use in HTML element content and quoted attribute values. */
export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (ch) => HTML_ESCAPES[ch]);
}

/** Return the sorted dotted paths of all leaf strings in a content object. */
export function flattenKeys(obj, prefix = '') {
  const keys = [];
  for (const [key, value] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${key}` : key;
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      keys.push(...flattenKeys(value, full));
    } else if (typeof value === 'string') {
      keys.push(full);
    } else {
      throw new Error(`Content key "${full}" must be a string or an object, got ${Array.isArray(value) ? 'array' : typeof value}.`);
    }
  }
  return keys.sort();
}

/**
 * Check that every language has exactly the same keys and no empty strings.
 * @param {Record<string, object>} contents e.g. { kk: {...}, ru: {...}, en: {...} }
 * @returns {string[]} the shared sorted key list
 * @throws {Error} listing every missing, extra or empty key per language
 */
export function checkKeys(contents) {
  const langs = Object.keys(contents);
  const perLang = Object.fromEntries(langs.map((lang) => [lang, new Set(flattenKeys(contents[lang]))]));
  const all = new Set(langs.flatMap((lang) => [...perLang[lang]]));
  const problems = [];
  for (const lang of langs) {
    for (const key of [...all].sort()) {
      if (!perLang[lang].has(key)) {
        problems.push(`  [${lang}] missing key "${key}"`);
      } else if (lookup(contents[lang], key).trim() === '') {
        problems.push(`  [${lang}] empty value for "${key}"`);
      }
    }
  }
  if (problems.length > 0) {
    throw new Error(`Translation check failed:\n${problems.join('\n')}`);
  }
  return [...all].sort();
}

/** Read a dotted key such as "request.errors.nameRequired" from a content object. */
export function lookup(obj, key) {
  return key.split('.').reduce((node, part) => (node !== null && typeof node === 'object' ? node[part] : undefined), obj);
}

/**
 * Fill a template.
 * {{some.key}} -> escaped string from `strings` (throws if missing)
 * {{@name}}    -> trusted HTML from `raw` produced by the build itself (throws if missing)
 */
export function render(template, strings, raw = {}) {
  return template.replace(/\{\{\s*(@?)([\w.-]+)\s*\}\}/g, (_match, at, key) => {
    if (at) {
      if (!Object.hasOwn(raw, key)) throw new Error(`Missing build value "{{@${key}}}" in template.`);
      return raw[key];
    }
    const value = lookup(strings, key);
    if (typeof value !== 'string') throw new Error(`Missing content key "${key}" used in template.`);
    return escapeHtml(value);
  });
}

/** <link rel="alternate" hreflang> tags. Relative by default; absolute when siteUrl is given. */
export function alternateLinks(siteUrl = '', prefix = '../') {
  const base = siteUrl ? siteUrl.replace(/\/+$/, '') + '/' : prefix;
  const links = LANGUAGES.map(
    ({ code }) => `  <link rel="alternate" hreflang="${code}" href="${escapeHtml(base + code + '/')}">`,
  );
  links.push(`  <link rel="alternate" hreflang="x-default" href="${escapeHtml(base)}">`);
  return links.join('\n');
}

/** Language switcher list. Links are plain; site.js adds the current #section on click. */
export function languageSwitch(currentLang, prefix = '../') {
  const items = LANGUAGES.map(({ code, label, name }) => {
    const current = code === currentLang ? ' aria-current="true"' : '';
    return `        <li><a href="${prefix}${code}/" hreflang="${code}" lang="${code}" data-lang-link${current}>${label}<span class="visually-hidden"> — ${escapeHtml(name)}</span></a></li>`;
  });
  return `      <ul>\n${items.join('\n')}\n      </ul>`;
}

function rootPage(contents, siteUrl = '') {
  const [first] = LANGUAGES;
  const title = LANGUAGES.map(({ code }) => contents[code].about.name).join(' · ');
  const choices = LANGUAGES.map(
    ({ code, name }) =>
      `      <li><a class="button" href="${code}/" hreflang="${code}" lang="${code}">${escapeHtml(name)}</a> <span lang="${code}">${escapeHtml(contents[code].root.choose)}</span></li>`,
  ).join('\n');
  return `<!doctype html>
<html lang="${first.code}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="refresh" content="0; url=${first.code}/">
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(contents[first.code].meta.description)}">
  <meta name="color-scheme" content="dark">
${alternateLinks(siteUrl, './')}
  <link rel="stylesheet" href="assets/css/main.css">
</head>
<body class="page-simple">
  <main id="content" class="simple">
    <p class="cmd" aria-hidden="true">ls /</p>
    <h1>${escapeHtml(title)}</h1>
    <ul class="choices">
${choices}
    </ul>
  </main>
</body>
</html>
`;
}

function notFoundPage(contents) {
  const [first] = LANGUAGES;
  const title = LANGUAGES.map(({ code }) => contents[code].notFound.title).join(' · ');
  const blocks = LANGUAGES.map(({ code }) => {
    const t = contents[code].notFound;
    return `    <section class="card" lang="${code}">
      <h2>${escapeHtml(t.title)}</h2>
      <p>${escapeHtml(t.text)}</p>
      <p><a href="/${code}/">${escapeHtml(t.back)}</a></p>
    </section>`;
  }).join('\n');
  // Absolute asset paths: this page is served for any missing URL at any depth.
  return `<!doctype html>
<html lang="${first.code}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex">
  <title>${escapeHtml(title)}</title>
  <meta name="color-scheme" content="dark">
  <link rel="stylesheet" href="/assets/css/main.css">
</head>
<body class="page-simple">
  <main id="content" class="simple">
    <p class="cmd" aria-hidden="true">404</p>
    <h1>404</h1>
${blocks}
  </main>
</body>
</html>
`;
}

const HTACCESS = `# Generated by scripts/build.mjs
Options -Indexes
DirectoryIndex index.html

# Force HTTPS (InfinityFree sits behind a proxy, so check both signals)
RewriteEngine On
RewriteCond %{HTTPS} off
RewriteCond %{HTTP:X-Forwarded-Proto} !https
RewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [L,R=301]

# UTF-8 for text files
AddDefaultCharset UTF-8
AddCharset UTF-8 .html .css .js .json .txt

# Custom 404 page
ErrorDocument 404 /404.html
`;

async function readJson(file) {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch (err) {
    throw new Error(`Cannot read ${path.relative(ROOT, file)}: ${err.message}`);
  }
}

/** Run the full build and return the list of written files (relative to the project root). */
export async function build({ siteUrl = process.env.SITE_URL || '' } = {}) {
  const template = await readFile(path.join(SRC, 'template.html'), 'utf8');
  const contents = {};
  for (const { code } of LANGUAGES) {
    contents[code] = await readJson(path.join(SRC, 'content', `${code}.json`));
  }
  checkKeys(contents);

  await rm(DIST, { recursive: true, force: true });
  await mkdir(DIST, { recursive: true });
  const written = [];
  const write = async (rel, text) => {
    const file = path.join(DIST, rel);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, text, 'utf8');
    written.push(path.join('dist', rel));
  };

  for (const { code } of LANGUAGES) {
    const html = render(template, contents[code], {
      lang: code,
      alternates: alternateLinks(siteUrl),
      langSwitch: languageSwitch(code),
    });
    if (/\{\{|\}\}/.test(html)) throw new Error(`Unreplaced placeholder left in ${code}/index.html.`);
    await write(path.join(code, 'index.html'), html);
  }
  await write('index.html', rootPage(contents, siteUrl));
  await write('404.html', notFoundPage(contents));
  await write('.htaccess', HTACCESS);
  await cp(path.join(SRC, 'assets'), path.join(DIST, 'assets'), { recursive: true });
  written.push('dist/assets/');
  return written;
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) {
  build()
    .then((files) => console.log(`Build OK:\n  ${files.join('\n  ')}`))
    .catch((err) => {
      console.error(`Build failed: ${err.message}`);
      process.exit(1);
    });
}
