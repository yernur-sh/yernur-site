// Pure rendering for the build: no file-system access, no process state. Everything here takes values and returns
// strings, so it can be unit-tested directly. scripts/build.mjs does the reading, writing and copying.

/** Languages in switcher order. The first one is the default: <html lang> of the root chooser and 404 page. */
export const LANGUAGES = [
  { code: 'kk', label: 'KK', name: 'Қазақша' },
  { code: 'ru', label: 'RU', name: 'Русский' },
  { code: 'en', label: 'EN', name: 'English' },
];

/**
 * Content-Security-Policy. The site needs no inline script or style and loads only its own files, so the policy is
 * strict. CSP_META goes into every page as <meta http-equiv> (works even if the host ignores .htaccess headers);
 * frame-ancestors is not allowed in a <meta> policy, so it is only in the HTTP header (HTACCESS below).
 */
export const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'";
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

/**
 * <link rel="alternate" hreflang> tags. Relative with the given prefix, absolute when siteUrl is given.
 * The pages only use the absolute form (see pageAlternates): search engines ignore relative hreflang URLs.
 */
export function alternateLinks(siteUrl = '', prefix = '../') {
  const base = siteUrl ? siteUrl.replace(/\/+$/, '') + '/' : prefix;
  const links = LANGUAGES.map(
    ({ code }) => `  <link rel="alternate" hreflang="${code}" href="${escapeHtml(base + code + '/')}">`,
  );
  links.push(`  <link rel="alternate" hreflang="x-default" href="${escapeHtml(base)}">`);
  return links.join('\n');
}

/** hreflang alternates for a page: absolute links when the site URL is known, otherwise none at all. */
export function pageAlternates(siteUrl = '') {
  return siteUrl ? alternateLinks(siteUrl) : '';
}

/** Language switcher list. Links are plain; site.js adds the current #section on click. */
export function languageSwitch(currentLang, prefix = '../') {
  const items = LANGUAGES.map(({ code, label, name }) => {
    const current = code === currentLang ? ' aria-current="true"' : '';
    return `        <li><a href="${prefix}${code}/" hreflang="${code}" lang="${code}" data-lang-link${current}>${label}<span class="visually-hidden"> — ${escapeHtml(name)}</span></a></li>`;
  });
  return `      <ul>\n${items.join('\n')}\n      </ul>`;
}

/**
 * Root page "/": a small language chooser, no automatic redirect. Every text appears in all three languages, each
 * marked with its own lang attribute; each link points to that language's page.
 */
export function rootPage(contents, siteUrl = '') {
  const [first] = LANGUAGES;
  const title = LANGUAGES.map(({ code }) => contents[code].about.name).join(' · ');
  const heading = LANGUAGES.map(({ code }) => `<span lang="${code}">${escapeHtml(contents[code].about.name)}</span>`).join(' · ');
  const choose = LANGUAGES.map(({ code }) => `<span lang="${code}">${escapeHtml(contents[code].root.choose)}</span>`).join(' · ');
  const choices = LANGUAGES.map(
    ({ code, name }) =>
      `      <li><a class="button" href="${code}/" hreflang="${code}" lang="${code}">${escapeHtml(name)}</a> <span lang="${code}">${escapeHtml(contents[code].root.lead)}</span></li>`,
  ).join('\n');
  return `<!doctype html>
<html lang="${first.code}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
${CSP_META}
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(contents[first.code].meta.description)}">
  <meta name="color-scheme" content="dark">
${pageAlternates(siteUrl)}
  <link rel="stylesheet" href="assets/css/main.css">
</head>
<body class="page-simple">
  <main id="content" class="simple">
    <p class="cmd" aria-hidden="true">ls /</p>
    <h1>${heading}</h1>
    <p class="choose">${choose}</p>
    <ul class="choices">
${choices}
    </ul>
  </main>
</body>
</html>
`;
}

export function notFoundPage(contents) {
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
${CSP_META}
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

export const HTACCESS = `# Generated by scripts/build.mjs
Options -Indexes
DirectoryIndex index.html

# Force HTTPS (InfinityFree sits behind a proxy, so check both signals)
RewriteEngine On
RewriteCond %{HTTPS} off
RewriteCond %{HTTP:X-Forwarded-Proto} !https
RewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [L,R=301]

# Security headers (the same CSP is also a <meta> tag in every page, without frame-ancestors)
<IfModule mod_headers.c>
  Header always set Content-Security-Policy "${CSP_HEADER}"
  Header always set X-Content-Type-Options "nosniff"
  Header always set Referrer-Policy "no-referrer"
  Header always set Strict-Transport-Security "max-age=31536000"
</IfModule>

# UTF-8 for text files
AddDefaultCharset UTF-8
AddCharset UTF-8 .html .css .js .json .txt

# Custom 404 page
ErrorDocument 404 /404.html
`;

/** Render one language page from the template; throws if a placeholder is left unreplaced. */
export function languagePage(template, strings, code, siteUrl = '') {
  const html = render(template, strings, {
    lang: code,
    csp: CSP_META,
    alternates: pageAlternates(siteUrl),
    langSwitch: languageSwitch(code),
  });
  if (/\{\{|\}\}/.test(html)) throw new Error(`Unreplaced placeholder left in ${code}/index.html.`);
  return html;
}
