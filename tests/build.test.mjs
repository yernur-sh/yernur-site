// Unit tests for scripts/lib/render.mjs and the scripts/build.mjs CLI: escapeHtml, lookup, render, checkKeys, language switch and build failures.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, cp, rm, readFile, writeFile, access, realpath, symlink, readdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import {
  LANGUAGES,
  escapeHtml,
  flattenKeys,
  checkKeys,
  lookup,
  render,
  alternateLinks,
  languageSwitch,
} from '../scripts/lib/render.mjs';
import { ROOT, LANGS, loadContents, CYRILLIC, KAZAKH_LETTERS } from './helpers.mjs';

const run = promisify(execFile);

test('U-01 [NFR-05] escapeHtml escapes & < > " \' and keeps Cyrillic/Kazakh text unchanged', () => {
  assert.equal(escapeHtml('<script>alert("x")</script>'), '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;');
  assert.equal(escapeHtml("Tom & Jerry's #1"), 'Tom &amp; Jerry&#39;s #1');
  assert.equal(escapeHtml('&amp;'), '&amp;amp;', 'already-escaped text is escaped again (no double-decoding)');
  assert.equal(escapeHtml('Шахар Ернұр — әғқңөұүһі'), 'Шахар Ернұр — әғқңөұүһі');
  assert.equal(escapeHtml(42), '42', 'non-strings are converted to text');
  assert.equal(escapeHtml(''), '');
});

test('U-02 [FR-01, FR-02] language list (kk default, ru, en) and dotted-key lookup', () => {
  assert.deepEqual(LANGUAGES.map((l) => l.code), ['kk', 'ru', 'en'], 'kk is first = default language');
  assert.deepEqual(LANGUAGES.map((l) => l.label), ['KK', 'RU', 'EN']);
  const obj = { request: { errors: { nameRequired: 'X' } }, skip: 'S' };
  assert.equal(lookup(obj, 'request.errors.nameRequired'), 'X');
  assert.equal(lookup(obj, 'skip'), 'S');
  assert.equal(lookup(obj, 'request.missing'), undefined);
  assert.equal(lookup(obj, 'skip.deeper'), undefined, 'lookup through a string returns undefined');
  assert.equal(lookup(obj, 'nope.nope.nope'), undefined);
});

test('U-03 [FR-01, NFR-05] render fills {{key}} escaped, {{@raw}} unescaped, and throws on missing values', () => {
  const strings = { a: { b: 'Fish & <Chips>' }, kk: 'Қазақша' };
  assert.equal(render('<p>{{a.b}}</p>', strings), '<p>Fish &amp; &lt;Chips&gt;</p>');
  assert.equal(render('<p>{{ kk }}</p>', strings), '<p>Қазақша</p>', 'spaces inside braces are allowed');
  assert.equal(render('<html lang="{{@lang}}">', strings, { lang: 'kk' }), '<html lang="kk">');
  assert.equal(render('{{@html}}', {}, { html: '<b>ok</b>' }), '<b>ok</b>', 'raw build values are not escaped');
  assert.throws(() => render('{{a.missing}}', strings), /Missing content key "a\.missing"/);
  assert.throws(() => render('{{a}}', strings), /Missing content key "a"/, 'an object is not a string');
  assert.throws(() => render('{{@nope}}', strings, {}), /Missing build value "\{\{@nope\}\}"/);
});

test('U-04 [AC-02] checkKeys passes for identical keys and lists missing, extra and empty keys per language', () => {
  const good = { kk: { a: 'x', b: { c: 'y' } }, ru: { a: 'x', b: { c: 'y' } }, en: { b: { c: 'y' }, a: 'x' } };
  assert.deepEqual(checkKeys(good), ['a', 'b.c']);

  const missing = { kk: { a: 'x', b: { c: 'y' } }, ru: { a: 'x', b: {} }, en: { a: 'x', b: { c: 'y' } } };
  assert.throws(() => checkKeys(missing), (err) => {
    assert.match(err.message, /Translation check failed/);
    assert.match(err.message, /\[ru\] missing key "b\.c"/);
    return true;
  });

  const extra = { kk: { a: 'x', z: 'extra' }, ru: { a: 'x' }, en: { a: 'x' } };
  assert.throws(() => checkKeys(extra), (err) => {
    assert.match(err.message, /\[ru\] missing key "z"/);
    assert.match(err.message, /\[en\] missing key "z"/);
    return true;
  });

  const empty = { kk: { a: '   ' }, ru: { a: '' }, en: { a: 'x' } };
  assert.throws(() => checkKeys(empty), (err) => {
    assert.match(err.message, /\[kk\] empty value for "a"/);
    assert.match(err.message, /\[ru\] empty value for "a"/);
    assert.doesNotMatch(err.message, /\[en\]/);
    return true;
  });

  assert.throws(() => flattenKeys({ a: ['x'] }), /"a" must be a string or an object, got array/);
  assert.throws(() => flattenKeys({ a: 5 }), /"a" must be a string or an object, got number/);
});

test('U-05 [AC-02, FR-01, AC-01] real content: same keys in kk/ru/en, every template key exists, texts are translated', async () => {
  const contents = await loadContents();
  const keys = checkKeys(contents); // throws if anything is missing or empty
  assert.ok(keys.length > 100, `expected many keys, got ${keys.length}`);

  const template = await readFile(path.join(ROOT, 'src', 'template.html'), 'utf8');
  const used = [...template.matchAll(/\{\{\s*([\w.-]+)\s*\}\}/g)].map((m) => m[1]);
  for (const lang of LANGS) {
    for (const key of used) {
      assert.equal(typeof lookup(contents[lang], key), 'string', `[${lang}] template key "${key}" missing`);
    }
  }

  // Visible UI texts (navigation, buttons, headings, messages) must really be translated, not copied from English.
  const mustDiffer = keys.filter((k) => /^(nav|request|footer|skip|meta|education\.heading|timeline\.heading|courses\.heading|projects\.heading|life\.heading|contact\.heading)/.test(k));
  for (const key of mustDiffer) {
    const en = lookup(contents.en, key);
    for (const lang of ['kk', 'ru']) {
      const text = lookup(contents[lang], key);
      if (/^[\x20-\x7E]*$/.test(en) && en.length < 4) continue; // tiny tokens are allowed to match
      assert.notEqual(text, en, `[${lang}] "${key}" is identical to English: "${en}"`);
      assert.match(text, CYRILLIC, `[${lang}] "${key}" has no Cyrillic letters: "${text}"`);
    }
  }
  const kkText = JSON.stringify(contents.kk);
  for (const letter of ['ә', 'ғ', 'қ', 'ң', 'ө', 'ұ', 'ү', 'і']) {
    assert.ok(kkText.includes(letter), `Kazakh letter "${letter}" never used in kk.json`);
  }
  assert.doesNotMatch(JSON.stringify(contents.ru), KAZAKH_LETTERS, 'ru.json should not contain Kazakh-only letters');
});

test('U-06 [FR-02, FR-03, FR-01] languageSwitch and alternateLinks mark current language and hreflang', () => {
  const html = languageSwitch('ru');
  for (const { code, label } of LANGUAGES) {
    assert.match(html, new RegExp(`href="\\.\\./${code}/" hreflang="${code}" lang="${code}" data-lang-link`));
    assert.ok(html.includes(`>${label}<`), `label ${label} shown`);
  }
  assert.equal((html.match(/aria-current="true"/g) || []).length, 1, 'exactly one current language');
  assert.match(html, /href="\.\.\/ru\/"[^>]*aria-current="true"/);
  assert.match(html, /Русский/);

  const rel = alternateLinks();
  assert.match(rel, /hreflang="kk" href="\.\.\/kk\/"/);
  assert.match(rel, /hreflang="x-default" href="\.\.\/"/);
  const abs = alternateLinks('https://example.test///');
  assert.match(abs, /hreflang="en" href="https:\/\/example\.test\/en\/"/);
  assert.match(abs, /hreflang="x-default" href="https:\/\/example\.test\/"/);
});

/** Copy the build script and sources to a temp folder so failure cases never touch the real project. */
async function tempProject() {
  // realpath: on macOS /var is a symlink to /private/var; build.mjs compares argv[1] with import.meta.url.
  const dir = await realpath(await mkdtemp(path.join(os.tmpdir(), 'yernur-build-')));
  await cp(path.join(ROOT, 'scripts'), path.join(dir, 'scripts'), { recursive: true });
  await cp(path.join(ROOT, 'src'), path.join(dir, 'src'), { recursive: true });
  await writeFile(path.join(dir, 'package.json'), '{"type":"module"}');
  return dir;
}

async function runBuild(dir, args = [], env = process.env) {
  try {
    const { stdout, stderr } = await run(process.execPath, [path.join(dir, 'scripts', 'build.mjs'), ...args], { cwd: dir, env });
    return { code: 0, stdout, stderr };
  } catch (err) {
    return { code: err.code, stdout: err.stdout, stderr: err.stderr };
  }
}

const exists = (p) => access(p).then(() => true, () => false);

test('U-07 [AC-02] build CLI exits with code 1 and a clear message when a key is missing or empty', async () => {
  const dir = await tempProject();
  try {
    const kkFile = path.join(dir, 'src', 'content', 'kk.json');
    const kk = JSON.parse(await readFile(kkFile, 'utf8'));
    delete kk.request.errors.nameRequired;
    kk.nav.projects = '  ';
    await writeFile(kkFile, JSON.stringify(kk, null, 2));

    const result = await runBuild(dir);
    assert.equal(result.code, 1, 'build must fail');
    assert.match(result.stderr, /Build failed: Translation check failed/);
    assert.match(result.stderr, /\[kk\] missing key "request\.errors\.nameRequired"/);
    assert.match(result.stderr, /\[kk\] empty value for "nav\.projects"/);
    assert.equal(await exists(path.join(dir, 'dist')), false, 'no dist/ is written on failure');

    // Sanity check: the untouched copy builds fine.
    await rm(path.join(dir, 'src'), { recursive: true, force: true });
    await cp(path.join(ROOT, 'src'), path.join(dir, 'src'), { recursive: true });
    const ok = await runBuild(dir);
    assert.equal(ok.code, 0, ok.stderr);
    assert.match(ok.stdout, /Build OK/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('U-08 [AC-02, error handling] build fails clearly when a translation file is missing or not valid JSON', async () => {
  const dir = await tempProject();
  try {
    await rm(path.join(dir, 'src', 'content', 'ru.json'));
    let result = await runBuild(dir);
    assert.equal(result.code, 1);
    assert.match(result.stderr, /Build failed: Cannot read src[\\/]content[\\/]ru\.json/);

    await writeFile(path.join(dir, 'src', 'content', 'ru.json'), '{ "meta": ');
    result = await runBuild(dir);
    assert.equal(result.code, 1);
    assert.match(result.stderr, /Cannot read src[\\/]content[\\/]ru\.json: .*JSON/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('U-20 [AC-02, O-04] build CLI also runs when started through a symlinked path', async () => {
  const dir = await tempProject();
  // A symlink to the project folder, like macOS /var -> /private/var or a symlinked checkout.
  const link = path.join(await realpath(os.tmpdir()), `yernur-link-${process.pid}-${Date.now()}`);
  try {
    await symlink(dir, link, 'dir');
    const result = await runBuild(link);
    assert.equal(result.code, 0, result.stderr);
    assert.match(result.stdout, /Build OK/, 'the script must not exit silently without building');
    for (const lang of LANGS) {
      assert.ok(await exists(path.join(dir, 'dist', lang, 'index.html')), `dist/${lang}/index.html written`);
    }
  } finally {
    await rm(link, { force: true });
    await rm(dir, { recursive: true, force: true });
  }
});

test('U-26 [R-11] "npm run build:deploy" (build.mjs --deploy) fails without SITE_URL and writes absolute hreflang with it', async () => {
  const pkg = JSON.parse(await readFile(path.join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.scripts['build:deploy'], 'node scripts/build.mjs --deploy');
  const dir = await tempProject();
  try {
    const { SITE_URL: _ignored, ...envWithout } = process.env;
    const failed = await runBuild(dir, ['--deploy'], envWithout);
    assert.equal(failed.code, 1, 'deploy build without SITE_URL must fail');
    assert.match(failed.stderr, /Build failed: --deploy needs SITE_URL/);
    assert.equal(await exists(path.join(dir, 'dist')), false, 'no dist/ is written on failure');

    const ok = await runBuild(dir, ['--deploy'], { ...envWithout, SITE_URL: 'https://example.test/' });
    assert.equal(ok.code, 0, ok.stderr);
    const html = await readFile(path.join(dir, 'dist', 'ru', 'index.html'), 'utf8');
    assert.match(html, /<link rel="alternate" hreflang="kk" href="https:\/\/example\.test\/kk\/">/);

    const local = await runBuild(dir, [], envWithout);
    assert.equal(local.code, 0, 'a normal local build still works without SITE_URL');
    assert.doesNotMatch(await readFile(path.join(dir, 'dist', 'ru', 'index.html'), 'utf8'), /rel="alternate"/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('U-27 [AC-14, FR-06, FR-09, R-02, R-09, R-12] content says only what is true: privacy, GitHub link, courses, Synyp.kz', async () => {
  const contents = await loadContents();
  const template = await readFile(path.join(ROOT, 'src', 'template.html'), 'utf8');
  // R-02: the site itself sets no cookies / trackers; the free host may set a technical security cookie; the form
  // text is not stored by this site.
  const privacy = {
    kk: [/Сайттың өзі cookie орнатпайды/, /трекер/, /аналитика/, /Тегін хостинг/, /техникалық cookie/, /сақтамайды/],
    ru: [/Сам сайт не устанавливает cookie/, /трекеры/, /аналитику/, /Бесплатный хостинг/, /технический cookie/, /не сохраняет/],
    en: [/This site itself sets no cookies/, /trackers/, /analytics/, /free hosting provider/, /technical security cookie/, /stored by this site/],
  };
  for (const lang of LANGS) {
    for (const re of privacy[lang]) assert.match(contents[lang].footer.privacy, re, `[${lang}] footer.privacy`);
    assert.doesNotMatch(contents[lang].footer.privacy, /(has no|нет|жоқ) cookie/i, `[${lang}] old absolute "no cookies" claim`);
  }
  // R-09: the form intro says the text goes to GitHub inside the link.
  const linkSentence = { kk: /GitHub-қа ашылатын сілтеменің ішінде беріледі/, ru: /передаётся в GitHub прямо в ссылке/, en: /passed to GitHub in the link that opens/ };
  for (const lang of LANGS) assert.match(contents[lang].request.intro, linkSentence[lang], `[${lang}] request.intro`);
  // R-12: course names follow the owner; course texts are only the shared statement (courses.intro).
  assert.equal(contents.kk.courses.principles.title, 'Бағдарламалау принциптері');
  assert.equal(contents.ru.courses.principles.title, 'Принципы программирования');
  assert.equal(contents.en.courses.principles.title, 'Principles of Programming');
  const shared = { kk: /желілер.*код құрылымын/i, ru: /сет.*структуре кода/i, en: /networking and code structure/i };
  for (const lang of LANGS) {
    assert.match(contents[lang].courses.intro, shared[lang], `[${lang}] courses.intro is the shared statement`);
    for (const course of ['oop', 'networks', 'principles']) {
      assert.deepEqual(Object.keys(contents[lang].courses[course]), ['title'], `[${lang}] courses.${course} has no own claim`);
    }
  }
  assert.doesNotMatch(template, /courses\.(oop|networks|principles)\.text/);
  // R-12: Synyp.kz f1 follows the source: "daily lessons and the teacher" (not "the teacher's work").
  assert.equal(contents.en.projects.synyp.f1, 'Parents follow the daily lessons and the teacher.');
  assert.doesNotMatch(contents.ru.projects.synyp.f1, /работ/);
  assert.match(contents.ru.projects.synyp.f1, /ежедневными уроками и учителем/);
  assert.doesNotMatch(contents.kk.projects.synyp.f1, /жұмыс/);
  assert.match(contents.kk.projects.synyp.f1, /күнделікті сабақтарды және мұғалімді/);
});

/** Text files of the project that would be committed (dist/, node_modules/ and the screenshot folder are ignored). */
async function projectFiles(dir = ROOT) {
  const files = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const rel = path.relative(ROOT, full);
    if (['dist', 'node_modules', '.git', path.join('tests', 'output')].includes(rel) || entry.name === '.DS_Store') continue;
    if (entry.isDirectory()) files.push(...(await projectFiles(full)));
    else if (entry.isFile()) files.push(full);
  }
  return files;
}

test('U-28 [NFR-05, X-01, R-13] no absolute local path or home folder in the repository; screenshots are git-ignored', async () => {
  const home = os.homedir();
  const patterns = [
    /\/Users\/[^/\s'"`]+\//, // macOS home folders
    /\/home\/[^/\s'"`]+\//, // Linux home folders
    /[A-Za-z]:\\Users\\/, // Windows home folders
  ];
  const files = await projectFiles();
  assert.ok(files.length > 20, `scanned ${files.length} files`);
  const found = [];
  for (const file of files) {
    const text = await readFile(file, 'utf8');
    for (const re of patterns) if (re.test(text)) found.push(`${path.relative(ROOT, file)}: ${text.match(re)[0]}`);
    if (home && home.length > 1 && text.includes(home)) found.push(`${path.relative(ROOT, file)}: contains the home folder`);
  }
  assert.deepEqual(found, [], 'absolute local paths');
  const e2e = await readFile(path.join(ROOT, 'tests', 'e2e', 'site.e2e.mjs'), 'utf8');
  assert.match(e2e, /process\.env\.PLAYWRIGHT_MODULE/, 'Playwright path comes from PLAYWRIGHT_MODULE');
  assert.match(e2e, /import\('playwright'\)/, 'otherwise the installed "playwright" package is used');
  const gitignore = (await readFile(path.join(ROOT, '.gitignore'), 'utf8')).split(/\r?\n/);
  for (const entry of ['dist/', 'node_modules/', 'tests/output/']) assert.ok(gitignore.includes(entry), `.gitignore misses ${entry}`);
});
