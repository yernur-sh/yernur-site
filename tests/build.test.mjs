// Unit tests for scripts/lib/render.mjs and the scripts/build.mjs CLI: escapeHtml, lookup, render, checkKeys, pages,
// header navigation, language switch, build failures, the self-hosted font and the absence of the old terminal look.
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
  siteNav,
  pageLinks,
  rootPrefix,
  PAGES,
  DEFAULT_LANG,
} from '../scripts/lib/render.mjs';
import { ROOT, LANGS, loadContents, CYRILLIC, KAZAKH_LETTERS } from './helpers.mjs';

const run = promisify(execFile);

/** The layout and every page body: all templates that the build renders. */
async function readTemplates() {
  const files = { 'template.html': await readFile(path.join(ROOT, 'src', 'template.html'), 'utf8') };
  for (const { id } of PAGES) files[`pages/${id}.html`] = await readFile(path.join(ROOT, 'src', 'pages', `${id}.html`), 'utf8');
  return files;
}

test('U-01 [NFR-05] escapeHtml escapes & < > " \' and keeps Cyrillic/Kazakh text unchanged', () => {
  assert.equal(escapeHtml('<script>alert("x")</script>'), '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;');
  assert.equal(escapeHtml("Tom & Jerry's #1"), 'Tom &amp; Jerry&#39;s #1');
  assert.equal(escapeHtml('&amp;'), '&amp;amp;', 'already-escaped text is escaped again (no double-decoding)');
  assert.equal(escapeHtml('Шахар Ернұр — әғқңөұүһі'), 'Шахар Ернұр — әғқңөұүһі');
  assert.equal(escapeHtml(42), '42', 'non-strings are converted to text');
  assert.equal(escapeHtml(''), '');
});

test('U-02 [FR-01, FR-02, FR-03] language list (switch order kk, ru, en; default en) and dotted-key lookup', () => {
  assert.deepEqual(LANGUAGES.map((l) => l.code), ['kk', 'ru', 'en'], 'switch order KK | RU | EN');
  assert.deepEqual(LANGUAGES.map((l) => l.label), ['KK', 'RU', 'EN']);
  assert.equal(DEFAULT_LANG, 'en', 'English is the default language (run 6, owner feedback)');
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

  const templates = await readTemplates();
  const used = new Set();
  for (const text of Object.values(templates)) {
    for (const m of text.matchAll(/\{\{\s*([\w.-]+)\s*\}\}/g)) used.add(m[1]);
  }
  for (const lang of LANGS) {
    for (const key of used) {
      // {{page.*}} is the current page's pages.<id> entry (set by languagePage).
      const keysToCheck = key.startsWith('page.') ? PAGES.map(({ id }) => `pages.${id}.${key.slice(5)}`) : [key];
      for (const k of keysToCheck) assert.equal(typeof lookup(contents[lang], k), 'string', `[${lang}] template key "${k}" missing`);
    }
  }
  // Run 6: no unused keys are kept. Every key is used by a template, by the header navigation (nav.<page>), by
  // the root page (root.*) or by the 404 page (notFound.*).
  const usedPrefixes = [...used].map((k) => (k.startsWith('page.') ? null : k)).filter(Boolean);
  for (const key of keys) {
    const ok = usedPrefixes.includes(key) || /^pages\.\w+\.(title|description)$/.test(key) || /^nav\.\w+$/.test(key)
      || /^(root|notFound)\./.test(key) || key === 'header.langLabel';
    assert.ok(ok, `content key "${key}" is not used anywhere`);
  }
  for (const { id } of PAGES) assert.equal(typeof lookup(contents.en, `nav.${id}`), 'string', `nav.${id}`);
  assert.deepEqual(Object.keys(contents.en.nav), PAGES.map((p) => p.id), 'one nav label per page, in page order');
  assert.deepEqual(Object.keys(contents.en.pages), PAGES.map((p) => p.id), 'one title/description per page');

  // Visible UI texts (navigation, buttons, headings, messages) must really be translated, not copied from English.
  const mustDiffer = keys.filter((k) => /^(nav|request|footer|skip|pages|home|header|root|education\.(heading|intro)|timeline\.heading|courses\.heading|projects\.(heading|intro)|life\.heading|contact\.heading)/.test(k));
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

test('U-06 [FR-02, FR-03, FR-01] languageSwitch goes to the same page in the other language; alternateLinks per page', () => {
  // Home page (/ru/): links one level up.
  const html = languageSwitch('ru');
  for (const { code, label } of LANGUAGES) {
    assert.match(html, new RegExp(`href="\\.\\./${code}/" hreflang="${code}" lang="${code}" data-lang-link`));
    assert.ok(html.includes(`>${label}<`), `label ${label} shown`);
  }
  assert.equal((html.match(/aria-current="true"/g) || []).length, 1, 'exactly one current language');
  assert.match(html, /href="\.\.\/ru\/"[^>]*aria-current="true"/);
  assert.match(html, /Русский/);
  // Run 6: on every other page the switch opens the same page in the other language (/ru/journey/ -> /kk/journey/).
  for (const { id, slug } of PAGES.filter((p) => p.slug)) {
    const sub = languageSwitch('kk', id);
    for (const { code } of LANGUAGES) {
      assert.ok(sub.includes(`href="../../${code}/${slug}" hreflang="${code}"`), `${id}: ${code} link to the same page`);
    }
    assert.match(sub, new RegExp(`href="\\.\\./\\.\\./kk/${slug}"[^>]*aria-current="true"`));
  }
  assert.throws(() => languageSwitch('en', 'nope'), /Unknown page "nope"/);

  const rel = alternateLinks();
  assert.match(rel, /hreflang="kk" href="\.\.\/kk\/"/);
  assert.match(rel, /hreflang="x-default" href="\.\.\/en\/"/, 'x-default is the English page');
  const abs = alternateLinks('https://example.test///');
  assert.match(abs, /hreflang="en" href="https:\/\/example\.test\/en\/"/);
  assert.match(abs, /hreflang="x-default" href="https:\/\/example\.test\/en\/"/);
  const absPage = alternateLinks('https://example.test', '', 'journey');
  for (const code of ['kk', 'ru', 'en']) assert.ok(absPage.includes(`hreflang="${code}" href="https://example.test/${code}/journey/"`), `journey ${code}`);
  assert.ok(absPage.includes('hreflang="x-default" href="https://example.test/en/journey/"'));
});

test('U-29 [FR-02, FR-13, FR-14] six pages per language; header navigation links every page and marks the current one with aria-current="page"', async () => {
  assert.deepEqual(PAGES.map((p) => [p.id, p.slug]), [
    ['home', ''], ['education', 'education/'], ['journey', 'journey/'], ['projects', 'projects/'], ['life', 'life/'], ['contact', 'contact/'],
  ]);
  assert.equal(rootPrefix('home'), '../');
  assert.equal(rootPrefix('contact'), '../../');
  assert.deepEqual(pageLinks('kk', 'life'), {
    'link.home': '../../kk/', 'link.education': '../../kk/education/', 'link.journey': '../../kk/journey/',
    'link.projects': '../../kk/projects/', 'link.life': '../../kk/life/', 'link.contact': '../../kk/contact/',
  });
  const contents = await loadContents();
  for (const lang of LANGS) {
    for (const { id: current } of PAGES) {
      const nav = siteNav(contents[lang], lang, current);
      const links = [...nav.matchAll(/<a href="([^"]+)"( aria-current="page")?>([^<]+)<\/a>/g)];
      assert.equal(links.length, PAGES.length, `[${lang}/${current}] one link per page`);
      const prefix = rootPrefix(current);
      links.forEach(([, href, cur, text], i) => {
        assert.equal(href, `${prefix}${lang}/${PAGES[i].slug}`, `[${lang}/${current}] href of ${PAGES[i].id}`);
        assert.equal(text, escapeHtml(contents[lang].nav[PAGES[i].id]));
        assert.equal(Boolean(cur), PAGES[i].id === current, `[${lang}/${current}] aria-current on ${PAGES[i].id}`);
      });
    }
  }
  assert.throws(() => siteNav({ nav: {} }, 'en', 'home'), /Missing content key "nav\.home"/);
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

test('U-27 [AC-14, FR-06, FR-09, R-02, R-09, R-12] content says only what is true: privacy, GitHub link, courses (iteration 4: six), Synyp.kz', async () => {
  const contents = await loadContents();
  const template = Object.values(await readTemplates()).join('\n');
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
  // R-12: course names follow the owner; the texts of OOP, Computer Networks and Principles of Programming are only
  // the shared statement (courses.intro).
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
  // Iteration 4 (owner statement, 5 December 2026, docs/context.md): exactly six completed courses. Calculus, Discrete
  // Mathematics and Linear Algebra each have one sentence with the owner's meaning and nothing else.
  for (const lang of LANGS) {
    assert.deepEqual(Object.keys(contents[lang].courses),
      ['heading', 'intro', 'oop', 'networks', 'principles', 'mathIntro', 'calculus', 'discrete', 'linear'], `[${lang}] course list`);
    for (const course of ['calculus', 'discrete', 'linear']) {
      assert.deepEqual(Object.keys(contents[lang].courses[course]), ['title', 'text'], `[${lang}] courses.${course}`);
    }
  }
  const owner = {
    en: {
      titles: ['Calculus', 'Discrete Mathematics', 'Linear Algebra'],
      calculus: [/change and limits/, /step by step/, /how much work a program does/, /data grows/],
      discrete: [/Logic/, /sets/, /graphs/, /counting/, /conditions/, /loops/, /data structures/, /algorithms/],
      linear: [/Vectors and matrices/, /arrays/, /tables of data/, /screen coordinates/],
    },
    ru: {
      titles: ['Математический анализ', 'Дискретная математика', 'Линейная алгебра'],
      calculus: [/изменениях и пределах/, /шаг за шагом/, /сколько работы выполняет программа/, /данных становится больше/],
      discrete: [/Логика/, /множества/, /графы/, /комбинаторика/, /условий/, /циклов/, /структур данных/, /алгоритмов/],
      linear: [/Векторы и матрицы/, /массивами/, /таблицами данных/, /координатами на экране/],
    },
    kk: {
      titles: ['Математикалық талдау', 'Дискретті математика', 'Сызықтық алгебра'],
      calculus: [/Өзгеріс пен шектер/, /қадам-қадаммен/, /бағдарлама қанша жұмыс атқаратынын/, /деректер көбейген сайын/],
      discrete: [/Логика/, /жиындар/, /графтар/, /комбинаторика/, /шарттардың/, /циклдердің/, /деректер құрылымдары/, /алгоритмдердің/],
      linear: [/Векторлар мен матрицалар/, /массивтермен/, /деректер кестелерімен/, /экрандағы координаттармен/],
    },
  };
  for (const lang of LANGS) {
    const c = contents[lang].courses;
    assert.deepEqual([c.calculus.title, c.discrete.title, c.linear.title], owner[lang].titles, `[${lang}] course names`);
    for (const course of ['calculus', 'discrete', 'linear']) {
      for (const re of owner[lang][course]) assert.match(c[course].text, re, `[${lang}] courses.${course}.text`);
      // One short sentence: no second sentence, no numbers, grades or other added claims.
      assert.equal(c[course].text.match(/[.!?](\s|$)/g)?.length, 1, `[${lang}] courses.${course}.text is one sentence`);
      assert.doesNotMatch(c[course].text, /\d/, `[${lang}] courses.${course}.text has no numbers`);
      assert.ok(c[course].text.length <= 160, `[${lang}] courses.${course}.text is short`);
    }
  }
  for (const course of ['calculus', 'discrete', 'linear']) {
    assert.match(template, new RegExp(`\\{\\{courses\\.${course}\\.title\\}\\}`));
    assert.match(template, new RegExp(`\\{\\{courses\\.${course}\\.text\\}\\}`));
  }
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

/** Parse a CSS unicode-range value into [from, to] pairs. */
function parseRanges(value) {
  return value.split(',').map((part) => {
    const [a, b] = part.trim().replace(/^U\+/i, '').split('-');
    return [parseInt(a, 16), parseInt(b ?? a, 16)];
  });
}
const inRanges = (ranges, cp) => ranges.some(([a, b]) => cp >= a && cp <= b);

// Subset ranges of the Fontsource / Google Fonts files used here (@fontsource/montserrat 5.0.19).
const FONT_RANGES = {
  latin: 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+2074, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD',
  cyrillic: 'U+0301, U+0400-045F, U+0490-0491, U+04B0-04B1, U+2116',
  'cyrillic-ext': 'U+0460-052F, U+1C80-1C88, U+20B4, U+2DE0-2DFF, U+A640-A69F, U+FE2E-FE2F',
};

test('U-30 [NFR-09, NFR-05, NFR-06] Montserrat is self-hosted: 9 WOFF2 files + OFL licence, one @font-face per file with the right unicode-range and font-display: swap; Kazakh letters covered', async () => {
  const dir = path.join(ROOT, 'src', 'assets', 'fonts');
  const expected = [];
  for (const subset of Object.keys(FONT_RANGES)) for (const weight of [400, 600, 700]) expected.push(`montserrat-${subset}-${weight}-normal.woff2`);
  const files = (await readdir(dir)).filter((f) => f !== '.DS_Store').sort();
  assert.deepEqual(files, [...expected, 'OFL-Montserrat.txt'].sort(), 'only latin, cyrillic, cyrillic-ext x 400/600/700 + licence');
  let total = 0;
  for (const file of expected) {
    const bytes = await readFile(path.join(dir, file));
    assert.equal(bytes.subarray(0, 4).toString('latin1'), 'wOF2', `${file} is a WOFF2 file`);
    total += bytes.length;
  }
  assert.ok(total <= 110 * 1024, `fonts together ${total} bytes > 110 KB`);
  const licence = await readFile(path.join(dir, 'OFL-Montserrat.txt'), 'utf8');
  assert.match(licence, /The Montserrat Project Authors/);
  assert.match(licence, /SIL Open Font License, Version 1\.1/);

  const css = await readFile(path.join(ROOT, 'src', 'assets', 'css', 'main.css'), 'utf8');
  // Iteration 4: the CSS also declares the local "Montserrat Fallback" faces (checked in U-34); this test checks the
  // nine faces of the family "Montserrat" itself.
  const faces = [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)].map((m) => m[1]).filter((f) => /font-family:\s*"Montserrat";/.test(f));
  assert.equal(faces.length, 9, 'one @font-face per file');
  const seen = new Set();
  for (const face of faces) {
    const get = (prop) => (face.match(new RegExp(`${prop}:\\s*([^;]+);`)) || [])[1]?.trim();
    const [, file, subset, weight] = get('src').match(/^url\("\.\.\/fonts\/(montserrat-([a-z-]+)-(\d00)-normal\.woff2)"\) format\("woff2"\)$/) || [];
    assert.ok(file, `src must be a local WOFF2 file: ${get('src')}`);
    seen.add(file);
    assert.equal(get('font-family'), '"Montserrat"');
    assert.equal(get('font-style'), 'normal');
    assert.equal(get('font-weight'), weight, `${file}: weight`);
    assert.equal(get('font-display'), 'swap', `${file}: font-display`);
    assert.equal(get('unicode-range'), FONT_RANGES[subset], `${file}: unicode-range`);
  }
  assert.deepEqual([...seen].sort(), [...expected].sort());
  // Only local font files are referenced: no other url(), no @import, no Google Fonts.
  const urls = [...css.matchAll(/url\(([^)]*)\)/g)].map((m) => m[1]);
  assert.ok(urls.every((u) => /^"\.\.\/fonts\/montserrat-[a-z-]+-\d00-normal\.woff2"$/.test(u)), urls.join(', '));
  assert.doesNotMatch(css, /@import|fonts\.googleapis|fonts\.gstatic|https?:/i);
  // The page font is Montserrat (first in the stack, used by body and form controls).
  assert.match(css, /--font:\s*"Montserrat",/);
  assert.match(css.match(/(^|\n)body\s*\{[^}]*\}/)[0], /font-family:\s*var\(--font\)/);

  // Every Kazakh, Russian and English letter of the content is inside a declared subset.
  const all = Object.values(FONT_RANGES).flatMap(parseRanges);
  const contents = await loadContents();
  const missing = new Set();
  for (const lang of LANGS) for (const ch of JSON.stringify(contents[lang])) if (!inRanges(all, ch.codePointAt(0))) missing.add(ch);
  assert.deepEqual([...missing], [], 'characters outside every Montserrat subset');
  const cyr = parseRanges(FONT_RANGES.cyrillic);
  const ext = parseRanges(FONT_RANGES['cyrillic-ext']);
  for (const ch of 'әғқңөүһӘҒҚҢӨҮҺ') assert.ok(inRanges(ext, ch.codePointAt(0)), `${ch} in cyrillic-ext`);
  for (const ch of 'іұІҰ') assert.ok(inRanges(cyr, ch.codePointAt(0)), `${ch} in cyrillic`);
});

test('U-31 [NFR-10] owner feedback: no terminal / coding look left in templates, content, CSS or scripts; light colour scheme', async () => {
  const templates = await readTemplates();
  const css = await readFile(path.join(ROOT, 'src', 'assets', 'css', 'main.css'), 'utf8');
  const js = await readFile(path.join(ROOT, 'src', 'assets', 'js', 'site.js'), 'utf8');
  const contents = await loadContents();
  const sources = { ...templates, 'main.css': css, 'site.js': js, ...Object.fromEntries(LANGS.map((l) => [`${l}.json`, JSON.stringify(contents[l])])) };
  const forbidden = [
    ['command line class', /class="[^"]*\b(cmd|cursor|prompt)\b/],
    ['terminal CSS', /\.(cmd|cursor|prompt)\b|@keyframes\s+blink/],
    ['monospace font', /monospace|ui-monospace|SFMono|Menlo|Consolas/i],
    ['shell commands', /whoami|git log|cat [a-z]+\.txt|ls [a-z]+\/|\.\/request\.sh/],
    ['home-folder logo', /~\/yernur/],
    ['"./" decoration', /content:\s*"\.\/"/],
    ['"error:" / "ok:" decoration', /content:\s*"(error|ok): "/],
    ['"$ " or "> " decoration', /content:\s*"(\$|>) "/],
    ['"&gt; " prompt', /&gt; /],
  ];
  const found = [];
  for (const [file, text] of Object.entries(sources)) {
    for (const [label, re] of forbidden) if (re.test(text)) found.push(`${file}: ${label} (${text.match(re)[0]})`);
  }
  assert.deepEqual(found, [], 'terminal elements left');
  for (const lang of LANGS) assert.equal(contents[lang].cmd, undefined, `[${lang}] cmd.* keys removed`);
  // Light colours: the page background is near white, the text is dark grey, the scheme is light.
  const hex = (name) => css.match(new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`, 'i'))[1];
  const lum = (h) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  assert.ok(lum(hex('bg')) > 0.85, `--bg ${hex('bg')} is not light`);
  assert.ok(lum(hex('surface')) > 0.95, `--surface ${hex('surface')} is not white`);
  assert.ok(lum(hex('text')) < 0.05, `--text ${hex('text')} is not dark`);
  assert.match(css, /color-scheme:\s*light/);
  assert.doesNotMatch(css, /color-scheme:\s*dark/);
  assert.match(templates['template.html'], /<meta name="color-scheme" content="light">/);
});

test('U-33 [H-03, NFR-06] cache busting: every CSS/JS link of every built page carries the hash of the current file; HTML is not cached', async () => {
  const { versionAssets, VERSIONED_ASSETS } = await import('../scripts/lib/render.mjs');
  const { createHash } = await import('node:crypto');
  const { mkdtemp, readFile: rf, rm: rmDir } = await import('node:fs/promises');
  const os = await import('node:os');
  const { build } = await import('../scripts/build.mjs');
  // Pure helper.
  assert.equal(versionAssets('<link href="../assets/css/main.css">', { 'assets/css/main.css': 'abc' }), '<link href="../assets/css/main.css?v=abc">');
  assert.equal(versionAssets('<a href="assets/css/other.css">', {}), '<a href="assets/css/other.css">', 'other files untouched');
  assert.throws(() => versionAssets('<script src="assets/js/site.js"></script>', {}), /No version/);
  // Real build into a temporary folder.
  const out = await mkdtemp(path.join(os.tmpdir(), 'yernur-cache-'));
  try {
    await build({ outDir: out });
    const expected = {};
    for (const a of VERSIONED_ASSETS) expected[a] = createHash('sha256').update(await rf(path.join(ROOT, 'src', a))).digest('hex').slice(0, 10);
    const pages = ['index.html', '404.html', ...['kk', 'ru', 'en'].flatMap((l) => ['', 'education/', 'journey/', 'projects/', 'life/', 'contact/'].map((p) => `${l}/${p}index.html`))];
    for (const p of pages) {
      const html = await rf(path.join(out, p), 'utf8');
      const links = [...html.matchAll(/(?:href|src)="[^"]*(assets\/(?:css|js)\/[\w.-]+\.(?:css|js))(\?v=[0-9a-f]+)?"/g)];
      assert.ok(links.length >= 1, `${p} links CSS`);
      for (const [, asset, v] of links) assert.equal(v, `?v=${expected[asset]}`, `${p}: ${asset}`);
    }
    const htaccess = await rf(path.join(out, '.htaccess'), 'utf8');
    assert.match(htaccess, /<FilesMatch "\\\.html\$">\s*Header set Cache-Control "no-cache"/);
  } finally { await rmDir(out, { recursive: true, force: true }); }
});

// ---------- iteration 4: animations and the decorated background ----------

/** CSS without comments. */
const stripComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
/** The text of the block that starts at the first "{" after `start` (brace matching), and its end index. */
function blockAt(css, start) {
  const open = css.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}' && --depth === 0) return { body: css.slice(open + 1, i), end: i + 1 };
  }
  throw new Error('unbalanced braces');
}
/** Seconds of a CSS time value ("0.7s", "150ms"). */
const seconds = (t) => (t.endsWith('ms') ? parseFloat(t) / 1000 : parseFloat(t));

test('U-35 [NFR-03, NFR-10, WCAG 2.2.2] CSS animations run once, end within 5 s, animate only opacity/transform; short hover transitions; reduced motion switches everything off', async () => {
  const css = stripComments(await readFile(path.join(ROOT, 'src', 'assets', 'css', 'main.css'), 'utf8'));
  const rmStart = css.indexOf('@media (prefers-reduced-motion: reduce)');
  assert.ok(rmStart > 0, 'a prefers-reduced-motion: reduce block exists');
  const reduced = blockAt(css, rmStart);
  const normal = css.slice(0, rmStart) + css.slice(reduced.end);

  // Nothing loops or pauses-and-repeats.
  assert.doesNotMatch(css, /\binfinite\b|\balternate\b|animation-iteration-count:\s*(?!1\b)/, 'no endless or repeated animation');
  // Keyframes animate only opacity and transform: no layout shift.
  const keyframes = [...normal.matchAll(/@keyframes\s+([\w-]+)/g)];
  assert.ok(keyframes.length >= 3, 'the new design has entrance animations');
  const names = new Set();
  for (const m of keyframes) {
    names.add(m[1]);
    const props = [...blockAt(normal, m.index).body.matchAll(/([\w-]+)\s*:/g)].map((p) => p[1]);
    assert.ok(props.length > 0 && props.every((p) => p === 'opacity' || p === 'transform'), `@keyframes ${m[1]} animates ${props.join(', ')}`);
  }
  // Every animation: a known keyframe, one run, duration + delay <= 5 s (in fact <= 2 s).
  const uses = [...normal.matchAll(/(?:^|[;{\s])animation:\s*([^;}]+)/g)].map((m) => m[1].trim()).filter((v) => v !== 'none');
  assert.ok(uses.length >= 5, `animations found: ${uses.length}`);
  for (const value of uses) {
    const name = value.split(/\s+/).find((w) => names.has(w));
    assert.ok(name, `animation "${value}" uses a declared @keyframes`);
    const times = value.match(/\b\d*\.?\d+m?s\b/g) || [];
    assert.ok(times.length >= 1, `animation "${value}" has a duration`);
    const [duration, delay = '0s'] = times;
    assert.ok(seconds(duration) + seconds(delay) <= 2, `animation "${value}" ends after ${seconds(duration) + seconds(delay)} s`);
    assert.doesNotMatch(value, /\b(forwards|both)\b/, `animation "${value}": fill-mode backwards keeps the normal style as the end state`);
  }
  const delays = [...normal.matchAll(/animation-delay:\s*([^;}]+)/g)].map((m) => m[1].trim()).filter((v) => v !== 'inherit');
  for (const d of delays) assert.ok(seconds(d) + 0.7 <= 2, `animation-delay ${d} too long`);
  // Transitions (hover / focus only): short and never on layout properties.
  const transitions = [...normal.matchAll(/(?:^|[;{\s])transition:\s*([^;}]+)/g)].map((m) => m[1].trim());
  assert.ok(transitions.length >= 3, 'hover transitions exist');
  for (const value of transitions) {
    for (const part of value.split(',')) {
      const [prop] = part.trim().split(/\s+/);
      assert.match(prop, /^(transform|opacity|box-shadow|background-color|border-color|color)$/, `transition of "${prop}" may move the layout`);
      for (const t of part.match(/\b\d*\.?\d+m?s\b/g) || []) assert.ok(seconds(t) <= 0.5, `transition "${part.trim()}" longer than 0.5 s`);
    }
  }
  // Reduced motion: every animation and transition is off for every element and pseudo-element, smooth scrolling too.
  assert.match(reduced.body, /\*,\s*\*::before,\s*\*::after\s*\{\s*animation:\s*none\s*!important;\s*transition:\s*none\s*!important;\s*\}/);
  assert.match(reduced.body, /html\s*\{\s*scroll-behavior:\s*auto;\s*\}/);
  // Hover lifts are not movements either under reduced motion.
  for (const sel of ['.card:hover', '.timeline__item:hover', '.button:hover']) assert.ok(reduced.body.includes(sel), `${sel} not moved under reduced motion`);
  assert.match(reduced.body, /\{\s*transform:\s*none;\s*\}/);
});

/** Parse "#rrggbb" or "rgba(r, g, b, a)" into { r, g, b, a }. */
function parseColor(value) {
  const hex = value.match(/^#([0-9a-f]{6})$/i);
  if (hex) return { r: parseInt(hex[1].slice(0, 2), 16), g: parseInt(hex[1].slice(2, 4), 16), b: parseInt(hex[1].slice(4, 6), 16), a: 1 };
  const m = value.match(/^rgba?\(([^)]+)\)$/);
  assert.ok(m, `colour "${value}"`);
  const [r, g, b, a = 1] = m[1].split(',').map((x) => Number(x.trim()));
  return { r, g, b, a };
}
const over = (top, bottom) => ({ r: top.r * top.a + bottom.r * (1 - top.a), g: top.g * top.a + bottom.g * (1 - top.a), b: top.b * top.a + bottom.b * (1 - top.a), a: 1 });
function luminance({ r, g, b }) {
  const ch = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
}
const contrast = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

test('U-36 [NFR-03, NFR-10] decorated background stays light: text colours keep >= 4.5:1 on the worst case of the aurora tints and rings (also overlapping), with and without a frosted card', async () => {
  const css = await readFile(path.join(ROOT, 'src', 'assets', 'css', 'main.css'), 'utf8');
  const token = (name) => {
    const m = css.match(new RegExp(`--${name}:\\s*(#[0-9a-f]{6}|rgba?\\([^)]+\\))`, 'i'));
    assert.ok(m, `--${name} declared`);
    return parseColor(m[1]);
  };
  const bg = token('bg');
  const decorations = ['tint-mint', 'tint-sky', 'tint-lavender', 'ring', 'ring-soft', 'ring-lavender'].map((n) => [n, token(n)]);
  // Every colour used by the aurora and ring layers is one of these tokens (no other colour sneaks in).
  const layers = [...css.matchAll(/body::(before|after)\s*\{([^}]*)\}/g)].map((m) => m[2]).join('\n');
  assert.doesNotMatch(layers.replace(/rgba?\(0, 0, 0, 0\)/g, ''), /#[0-9a-f]{3,6}\b|rgba?\(/i, 'decoration colours come only from the tokens');
  // Worst case: every single decoration, and every pair stacked on each other, at full strength over the page colour.
  const backgrounds = [['bg', bg]];
  for (const [n1, c1] of decorations) {
    backgrounds.push([n1, over(c1, bg)]);
    for (const [n2, c2] of decorations) if (n1 !== n2) backgrounds.push([`${n1}+${n2}`, over(c2, over(c1, bg))]);
  }
  const glass = token('glass');
  const glassHeader = token('glass-header');
  const texts = ['text', 'muted', 'accent-strong'].map((n) => [n, token(n)]);
  let worst = Infinity;
  for (const [where, back] of backgrounds) {
    assert.ok(luminance(back) > 0.6, `${where}: background stays light (luminance ${luminance(back).toFixed(3)})`);
    for (const surface of [['page', back], ['frosted card', over(glass, back)], ['header/footer', over(glassHeader, back)]]) {
      for (const [name, colour] of texts) {
        const ratio = contrast(colour, surface[1]);
        worst = Math.min(worst, ratio);
        assert.ok(ratio >= 4.5, `--${name} on ${surface[0]} over ${where}: ${ratio.toFixed(2)}:1`);
      }
    }
  }
  // White text on the teal accent (primary button, current language) is unchanged.
  assert.ok(contrast({ r: 255, g: 255, b: 255 }, token('accent')) >= 4.5);
  assert.ok(worst >= 4.5, `worst case ${worst.toFixed(2)}:1`);
});
