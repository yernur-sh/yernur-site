// Build script: renders src/template.html with src/content/{kk,ru,en}.json into dist/.
// This file only reads sources, writes dist/ and copies assets; all HTML is produced by the pure functions in
// scripts/lib/render.mjs. Node.js built-in modules only.
//   npm run build                                   # local build, no hreflang links (SITE_URL not set)
//   SITE_URL=https://<subdomain> npm run build:deploy  # deploy build; fails if SITE_URL is missing
import { readFile, writeFile, mkdir, rm, cp } from 'node:fs/promises';
import { realpathSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { LANGUAGES, checkKeys, languagePage, rootPage, notFoundPage, HTACCESS } from './lib/render.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'src');
const DIST = path.join(ROOT, 'dist');

async function readJson(file) {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch (err) {
    throw new Error(`Cannot read ${path.relative(ROOT, file)}: ${err.message}`);
  }
}

/**
 * Run the full build and return the list of written files (relative to the project root, or absolute when outDir
 * is outside it). outDir lets the tests build into a temporary folder so the real dist/ is never overwritten.
 */
export async function build({ siteUrl = process.env.SITE_URL || '', outDir = DIST } = {}) {
  const out = path.resolve(outDir);
  const template = await readFile(path.join(SRC, 'template.html'), 'utf8');
  const contents = {};
  for (const { code } of LANGUAGES) {
    contents[code] = await readJson(path.join(SRC, 'content', `${code}.json`));
  }
  checkKeys(contents);

  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });
  const shown = (rel) => {
    const relative = path.relative(ROOT, path.join(out, rel));
    return relative.startsWith('..') || path.isAbsolute(relative) ? path.join(out, rel) : relative;
  };
  const written = [];
  const write = async (rel, text) => {
    const file = path.join(out, rel);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, text, 'utf8');
    written.push(shown(rel));
  };

  for (const { code } of LANGUAGES) {
    await write(path.join(code, 'index.html'), languagePage(template, contents[code], code, siteUrl));
  }
  await write('index.html', rootPage(contents, siteUrl));
  await write('404.html', notFoundPage(contents));
  await write('.htaccess', HTACCESS);
  await cp(path.join(SRC, 'assets'), path.join(out, 'assets'), { recursive: true });
  written.push(shown('assets') + path.sep);
  return written;
}

/** True when this file is the script Node was started with. Node resolves symlinks in import.meta.url but not in
 *  process.argv[1], so both sides are compared as real paths (e.g. macOS /var/... vs /private/var/...). */
function isMainModule() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(path.resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isMainModule()) {
  const deploy = process.argv.includes('--deploy');
  if (deploy && !process.env.SITE_URL) {
    console.error('Build failed: --deploy needs SITE_URL, e.g. SITE_URL=https://example.infinityfreeapp.com npm run build:deploy');
    process.exit(1);
  }
  build()
    .then((files) => console.log(`Build OK:\n  ${files.join('\n  ')}`))
    .catch((err) => {
      console.error(`Build failed: ${err.message}`);
      process.exit(1);
    });
}
