// Pure rendering for the build: no file-system access, no process state. Everything here takes values and returns
// strings, so it can be unit-tested directly. scripts/build.mjs does the reading, writing and copying.

/** Languages in switcher order (KK | RU | EN). */
export const LANGUAGES = [
  { code: 'kk', label: 'KK', name: 'Қазақша' },
  { code: 'ru', label: 'RU', name: 'Русский' },
  { code: 'en', label: 'EN', name: 'English' },
];

/** Default language: "/" opens it, and the root fallback page and the 404 page are written in it. */
export const DEFAULT_LANG = 'en';

/**
 * Pages of every language, in header-navigation order. `slug` is the folder below /<lang>/ (same in every
 * language); the page body template is src/pages/<id>.html and its texts are under `pages.<id>` / `nav.<id>`.
 */
export const PAGES = [
  { id: 'home', slug: '' },
  { id: 'education', slug: 'education/' },
  { id: 'journey', slug: 'journey/' },
  { id: 'projects', slug: 'projects/' },
  { id: 'life', slug: 'life/' },
  { id: 'contact', slug: 'contact/' },
];

/**
 * Montserrat files preloaded by the pages of each language (iteration 4, font jump). Measured in Chrome: these are
 * exactly the files a page of that language uses (the same on all six pages), so nothing is preloaded in vain and
 * nothing the page draws has to wait for a late font request. Latin 400/600/700 is used everywhere; Russian pages also
 * use cyrillic 400/600/700; Kazakh pages all nine files (ә ғ қ ң ө ү һ are in cyrillic-ext). English and Russian pages
 * also use the 600 weight of cyrillic / cyrillic-ext for the language names "Қазақша" and "Русский" in the language
 * switch (visually hidden, read by screen readers). tests/e2e (E-26) checks preload = used on every page.
 */
export const FONT_PRELOADS = {
  en: ['latin-400', 'latin-600', 'latin-700', 'cyrillic-600', 'cyrillic-ext-600'],
  ru: ['latin-400', 'latin-600', 'latin-700', 'cyrillic-400', 'cyrillic-600', 'cyrillic-700', 'cyrillic-ext-600'],
  kk: ['latin-400', 'latin-600', 'latin-700', 'cyrillic-400', 'cyrillic-600', 'cyrillic-700', 'cyrillic-ext-400', 'cyrillic-ext-600', 'cyrillic-ext-700'],
};
/** Files used by the 404 page (English, Kazakh and Russian text in 400 and 700). */
export const NOT_FOUND_FONTS = ['latin-400', 'latin-700', 'cyrillic-400', 'cyrillic-700', 'cyrillic-ext-400'];

/** The font file name for a preload key such as "cyrillic-ext-600". */
export const fontFile = (key) => `montserrat-${key}-normal.woff2`;

/**
 * <link rel="preload"> tags for font files. Fonts are always fetched in CORS mode, so the preload needs
 * "crossorigin" (also for files of the same site), otherwise the browser downloads the file a second time.
 * @param {string[]} keys e.g. FONT_PRELOADS.kk
 * @param {string} base  path from the page to the site root ("../", "../../" or "/")
 */
export function fontPreloads(keys, base) {
  return keys
    .map((key) => `  <link rel="preload" href="${base}assets/fonts/${fontFile(key)}" as="font" type="font/woff2" crossorigin>`)
    .join('\n');
}

/**
 * Content-Security-Policy. The site needs no inline script or style and loads only its own files (including the
 * self-hosted Montserrat font), so the policy is strict. CSP_META goes into every page as <meta http-equiv> (works
 * even if the host ignores .htaccess headers); frame-ancestors is not allowed in a <meta> policy, so it is only in
 * the HTTP header (HTACCESS below).
 */
export const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'";
export const CSP_HEADER = `${CSP}; frame-ancestors 'none'`;
export const CSP_META = `  <meta http-equiv="Content-Security-Policy" content="${CSP}">`;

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

/** The page object for an id; throws for an unknown page. */
export function pageById(id) {
  const page = PAGES.find((p) => p.id === id);
  if (!page) throw new Error(`Unknown page "${id}".`);
  return page;
}

/** Relative path from a page's folder to the site root: "../" for /<lang>/, "../../" for /<lang>/<page>/. */
export function rootPrefix(pageId) {
  return pageById(pageId).slug ? '../../' : '../';
}

/**
 * <link rel="alternate" hreflang> tags for one page. Relative with the given prefix, absolute when siteUrl is
 * given. x-default is the page in the default language (English). The pages only use the absolute form (see
 * pageAlternates): search engines ignore relative hreflang URLs.
 */
export function alternateLinks(siteUrl = '', prefix = '../', pageId = 'home') {
  const { slug } = pageById(pageId);
  const base = siteUrl ? siteUrl.replace(/\/+$/, '') + '/' : prefix;
  const links = LANGUAGES.map(
    ({ code }) => `  <link rel="alternate" hreflang="${code}" href="${escapeHtml(base + code + '/' + slug)}">`,
  );
  links.push(`  <link rel="alternate" hreflang="x-default" href="${escapeHtml(base + DEFAULT_LANG + '/' + slug)}">`);
  return links.join('\n');
}

/** hreflang alternates for a page: absolute links when the site URL is known, otherwise none at all. */
export function pageAlternates(siteUrl = '', pageId = 'home') {
  return siteUrl ? alternateLinks(siteUrl, '', pageId) : '';
}

/**
 * Language switcher list: each link opens the SAME page in that language. The current language is marked with
 * aria-current="true". site.js adds a kept #fragment (e.g. #request) on click.
 */
export function languageSwitch(currentLang, pageId = 'home', root = rootPrefix(pageId)) {
  const { slug } = pageById(pageId);
  const items = LANGUAGES.map(({ code, label, name }) => {
    const current = code === currentLang ? ' aria-current="true"' : '';
    return `        <li><a href="${root}${code}/${slug}" hreflang="${code}" lang="${code}" data-lang-link${current}>${label}<span class="visually-hidden"> — ${escapeHtml(name)}</span></a></li>`;
  });
  return `      <ul>\n${items.join('\n')}\n      </ul>`;
}

/** Header navigation to every page of one language; the current page gets aria-current="page". */
export function siteNav(strings, lang, pageId = 'home', root = rootPrefix(pageId)) {
  pageById(pageId);
  const items = PAGES.map(({ id, slug }) => {
    const current = id === pageId ? ' aria-current="page"' : '';
    const label = lookup(strings, `nav.${id}`);
    if (typeof label !== 'string') throw new Error(`Missing content key "nav.${id}" used in the navigation.`);
    return `        <li><a href="${root}${lang}/${slug}"${current}>${escapeHtml(label)}</a></li>`;
  });
  return `      <ul>\n${items.join('\n')}\n      </ul>`;
}

/** Relative links from one page to every page of the same language: { 'link.home': '../', 'link.contact': ... }. */
export function pageLinks(lang, pageId) {
  const root = rootPrefix(pageId);
  return Object.fromEntries(PAGES.map(({ id, slug }) => [`link.${id}`, `${root}${lang}/${slug}`]));
}

/**
 * Root page "/" (dist/index.html). The server redirects "/" to /en/ (.htaccess, scripts/serve.mjs); if a host
 * ignores that redirect, this short English page sends the visitor to en/ with a meta refresh (allowed by the CSP,
 * no script) and also offers plain links to en/, kk/ and ru/.
 */
export function rootPage(contents, siteUrl = '') {
  const t = contents[DEFAULT_LANG];
  const others = LANGUAGES.filter(({ code }) => code !== DEFAULT_LANG)
    .map(({ code, name }) => `<a href="${code}/" hreflang="${code}" lang="${code}">${escapeHtml(name)}</a>`)
    .join(' · ');
  return `<!doctype html>
<html lang="${DEFAULT_LANG}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
${CSP_META}
  <meta http-equiv="refresh" content="0; url=${DEFAULT_LANG}/">
  <title>${escapeHtml(t.pages.home.title)}</title>
  <meta name="description" content="${escapeHtml(t.pages.home.description)}">
  <meta name="color-scheme" content="light">
${pageAlternates(siteUrl, 'home')}
  <link rel="stylesheet" href="assets/css/main.css">
</head>
<body class="page-simple">
  <main id="content" class="simple">
    <h1>${escapeHtml(t.about.name)}</h1>
    <p>${escapeHtml(t.root.redirect)}</p>
    <p><a class="button button--primary" href="${DEFAULT_LANG}/" hreflang="${DEFAULT_LANG}">${escapeHtml(t.root.continue)}</a></p>
    <p class="other-languages">${escapeHtml(t.header.langLabel)}: ${others}</p>
  </main>
</body>
</html>
`;
}

/** 404 page: English first (default language), then the same text in Kazakh and Russian, each with its own lang. */
export function notFoundPage(contents) {
  const ordered = [DEFAULT_LANG, ...LANGUAGES.map(({ code }) => code).filter((code) => code !== DEFAULT_LANG)];
  const blocks = ordered.map((code) => {
    const t = contents[code].notFound;
    return `    <section class="card" lang="${code}">
      <h2>${escapeHtml(t.title)}</h2>
      <p>${escapeHtml(t.text)}</p>
      <p><a href="/${code}/">${escapeHtml(t.back)}</a></p>
    </section>`;
  }).join('\n');
  // Absolute asset paths: this page is served for any missing URL at any depth.
  return `<!doctype html>
<html lang="${DEFAULT_LANG}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex">
${CSP_META}
  <title>${escapeHtml(contents[DEFAULT_LANG].notFound.title)}</title>
  <meta name="color-scheme" content="light">
${fontPreloads(NOT_FOUND_FONTS, '/')}
  <link rel="stylesheet" href="/assets/css/main.css">
</head>
<body class="page-simple">
  <main id="content" class="simple">
    <h1>404</h1>
${blocks}
  </main>
</body>
</html>
`;
}

export const HTACCESS = `# Generated by scripts/build.mjs
Options -Indexes
DirectoryIndex index.html

RewriteEngine On

# Force HTTPS (InfinityFree sits behind a proxy, so check both signals)
RewriteCond %{HTTPS} off
RewriteCond %{HTTP:X-Forwarded-Proto} !https
RewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [L,R=301]

# English is the default language: "/" opens /${DEFAULT_LANG}/ (index.html also refreshes to ${DEFAULT_LANG}/ if this is ignored)
RewriteRule ^$ https://%{HTTP_HOST}/${DEFAULT_LANG}/ [L,R=302]

# Security headers (the same CSP is also a <meta> tag in every page, without frame-ancestors)
<IfModule mod_headers.c>
  Header always set Content-Security-Policy "${CSP_HEADER}"
  Header always set X-Content-Type-Options "nosniff"
  Header always set Referrer-Policy "no-referrer"
  Header always set Strict-Transport-Security "max-age=31536000"
</IfModule>

# UTF-8 for text files; WOFF2 for the self-hosted font
AddDefaultCharset UTF-8
AddCharset UTF-8 .html .css .js .json .txt
AddType font/woff2 .woff2

# Caching: the free host adds "max-age=2592000" (30 days) to every file. HTML must be revalidated on every visit;
# CSS and JS are linked with ?v=<content hash>, so a new build always gets new URLs and old copies are never reused.
<IfModule mod_headers.c>
  <FilesMatch "\\.html$">
    Header set Cache-Control "no-cache"
  </FilesMatch>
</IfModule>

# Custom 404 page
ErrorDocument 404 /404.html
`;

/** The CSS and JS files linked from every page; their links get ?v=<content hash> (see versionAssets). */
export const VERSIONED_ASSETS = ['assets/css/main.css', 'assets/js/site.js', 'assets/js/request-form.js'];

/**
 * Add a cache-busting version to every link of a versioned asset in a built page, e.g.
 * href="../../assets/css/main.css" -> href="../../assets/css/main.css?v=1a2b3c4d". Pure; versions maps asset -> hash.
 * Throws if a versioned asset has no version, so a page can never link a stale file without noticing.
 */
export function versionAssets(html, versions) {
  return html.replace(/((?:href|src)="[^"]*?)(assets\/(?:css|js)\/[\w.-]+\.(?:css|js))"/g, (match, before, asset) => {
    if (!VERSIONED_ASSETS.includes(asset)) return match;
    if (!versions[asset]) throw new Error(`No version for ${asset}`);
    return `${before}${asset}?v=${versions[asset]}"`;
  });
}

/**
 * Render one page of one language: the page body (src/pages/<id>.html) inside the layout (src/template.html).
 * Throws if a placeholder is left unreplaced.
 * @param {string} layout  src/template.html (contains {{@main}})
 * @param {string} body    src/pages/<pageId>.html
 */
export function languagePage(layout, body, strings, code, pageId = 'home', siteUrl = '') {
  const page = pageById(pageId);
  const root = rootPrefix(pageId);
  const pageStrings = { ...strings, page: strings.pages?.[pageId] };
  const raw = {
    lang: code,
    csp: CSP_META,
    root,
    page: pageId,
    alternates: pageAlternates(siteUrl, pageId),
    fontPreloads: fontPreloads(FONT_PRELOADS[code] ?? FONT_PRELOADS[DEFAULT_LANG], root),
    langSwitch: languageSwitch(code, pageId, root),
    siteNav: siteNav(strings, code, pageId, root),
    ...pageLinks(code, pageId),
  };
  const main = render(body, pageStrings, raw);
  const html = render(layout, pageStrings, { ...raw, main });
  if (/\{\{|\}\}/.test(html)) throw new Error(`Unreplaced placeholder left in ${code}/${page.slug}index.html.`);
  return html;
}
