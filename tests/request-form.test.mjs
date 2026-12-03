// Unit tests for src/assets/js/request-form.js: validate() and buildIssueUrl().
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { validate, buildIssueUrl, LIMITS, ISSUE_URL, PROJECT_TYPES } from '../src/assets/js/request-form.js';
import { lookup } from '../scripts/lib/render.mjs';
import { ROOT, LANGS, loadContents, CYRILLIC } from './helpers.mjs';

const valid = { name: 'Ернұр', type: 'website', description: 'Мектепке арналған сайт керек, бес бет.' };

test('U-09 [FR-11, AC-08] validate: empty and whitespace-only form gives a "required" code for every field', () => {
  for (const values of [{}, { name: '', type: '', description: '' }, { name: '   ', type: ' ', description: '\n\t ' }, undefined, null]) {
    const result = validate(values);
    assert.equal(result.valid, false);
    assert.deepEqual(result.errors, { name: 'nameRequired', type: 'typeRequired', description: 'descriptionRequired' });
  }
  assert.deepEqual(validate(valid), { valid: true, errors: {} });
  for (const type of PROJECT_TYPES) assert.equal(validate({ ...valid, type }).valid, true, type);
  assert.equal(validate({ ...valid, type: 'hack' }).errors.type, 'typeRequired', 'unknown option is rejected');
  assert.equal(validate({ ...valid, type: '<script>' }).errors.type, 'typeRequired');
});

test('U-10 [FR-11] validate: length limits at the boundaries, counted in characters (Kazakh letters, emoji)', () => {
  const { nameMin, nameMax, descriptionMin, descriptionMax } = LIMITS;
  assert.deepEqual([nameMin, nameMax, descriptionMin, descriptionMax], [2, 80, 20, 1000]);
  const name = (n) => validate({ ...valid, name: 'ә'.repeat(n) }).errors.name;
  const desc = (n) => validate({ ...valid, description: 'қ'.repeat(n) }).errors.description;

  assert.equal(name(1), 'nameTooShort');
  assert.equal(name(2), undefined);
  assert.equal(name(80), undefined);
  assert.equal(name(81), 'nameTooLong');
  assert.equal(desc(19), 'descriptionTooShort');
  assert.equal(desc(20), undefined);
  assert.equal(desc(1000), undefined);
  assert.equal(desc(1001), 'descriptionTooLong');

  // Emoji are one character for the user (two UTF-16 units) -> "😀😀" is a 2-character name.
  assert.equal(validate({ ...valid, name: '😀😀' }).errors.name, undefined);
  assert.equal(validate({ ...valid, name: '😀' }).errors.name, 'nameTooShort');
  // Surrounding spaces are trimmed before counting.
  assert.equal(validate({ ...valid, name: '   A   ' }).errors.name, 'nameTooShort');
  // Special characters are allowed (they are encoded later, never rendered as HTML).
  assert.equal(validate({ ...valid, name: 'A&B <#1>', description: 'Price < 5 & size > 3 # tags "quoted"' }).valid, true);
});

/** Same mapping as MESSAGE_ATTR in request-form.js, expressed as content keys. */
const CODE_TO_KEY = {
  nameRequired: 'request.errors.nameRequired',
  nameTooShort: 'request.errors.nameTooShort',
  nameTooLong: 'request.errors.nameTooLong',
  typeRequired: 'request.errors.typeRequired',
  descriptionRequired: 'request.errors.descriptionRequired',
  descriptionTooShort: 'request.errors.descriptionTooShort',
  descriptionTooLong: 'request.errors.descriptionTooLong',
};

test('U-11 [FR-01, FR-11, AC-08] every validation code has a localized message in kk, ru and en that matches LIMITS', async () => {
  const contents = await loadContents();
  const formJs = await readFile(path.join(ROOT, 'src', 'assets', 'js', 'request-form.js'), 'utf8');
  // Run 6: the form lives in the contact page body (src/pages/contact.html).
  const template = await readFile(path.join(ROOT, 'src', 'pages', 'contact.html'), 'utf8');
  // Every code the validator can return must be wired in the JS and in the template data-* attributes.
  for (const code of Object.keys(CODE_TO_KEY)) {
    assert.ok(formJs.includes(`${code}:`), `MESSAGE_ATTR has no entry for ${code}`);
    const attr = 'data-msg-' + code.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());
    assert.ok(template.includes(`${attr}="{{${CODE_TO_KEY[code]}}}"`), `template misses ${attr}`);
  }

  const numbers = {
    nameTooShort: LIMITS.nameMin, nameTooLong: LIMITS.nameMax,
    descriptionTooShort: LIMITS.descriptionMin, descriptionTooLong: LIMITS.descriptionMax,
  };
  for (const [code, key] of Object.entries(CODE_TO_KEY)) {
    const texts = LANGS.map((lang) => lookup(contents[lang], key));
    texts.forEach((t, i) => assert.ok(typeof t === 'string' && t.trim().length > 5, `[${LANGS[i]}] ${key} empty`));
    assert.equal(new Set(texts).size, 3, `${key} must differ in kk/ru/en: ${texts.join(' | ')}`);
    assert.match(texts[0], CYRILLIC, `[kk] ${key}`);
    assert.match(texts[1], CYRILLIC, `[ru] ${key}`);
    assert.doesNotMatch(texts[2], CYRILLIC, `[en] ${key}`);
    if (numbers[code]) {
      for (let i = 0; i < 3; i++) assert.ok(texts[i].includes(String(numbers[code])), `[${LANGS[i]}] ${key} must mention ${numbers[code]}`);
    }
  }
  for (const lang of LANGS) {
    const hint = contents[lang].request.descriptionHint;
    assert.ok(hint.includes(String(LIMITS.descriptionMin)) && hint.includes(String(LIMITS.descriptionMax)), `[${lang}] hint matches limits`);
  }
});

const labels = (lang, contents, typeLabel) => ({
  titlePrefix: contents[lang].request.issue.titlePrefix,
  name: contents[lang].request.issue.name,
  type: contents[lang].request.issue.type,
  description: contents[lang].request.issue.description,
  footer: contents[lang].request.issue.footer,
  typeLabel,
});

test('U-12 [FR-11, NFR-05, NFR-08] buildIssueUrl encodes Cyrillic and & # < > + % so the values come back unchanged', async () => {
  const contents = await loadContents();
  const values = {
    name: '  Ернұр & Co <dev> #1  ',
    type: 'mobile',
    description: 'Қосымша керек: баға < 100% & өлшем > 3 #hashtag + "quotes" a=b&c=d',
  };
  const url = buildIssueUrl(values, labels('kk', contents, 'Мобильді қосымша'));
  assert.ok(url.startsWith(ISSUE_URL + '?'), url);
  assert.doesNotMatch(url, /[\s<>"]/, 'no raw spaces, < > or quotes');
  assert.equal(url.indexOf('#'), -1, 'a raw # would cut the URL into a fragment');
  assert.ok(!url.includes('+'), 'spaces are %20 and "+" is %2B, never a raw +');
  assert.ok(/^[\x21-\x7E]+$/.test(url), 'URL is pure ASCII (Cyrillic is percent-encoded UTF-8)');
  assert.ok(url.includes('%D2%B1'), '"ұ" is encoded as UTF-8 %D2%B1');

  const params = new URL(url).searchParams;
  assert.deepEqual([...params.keys()], ['title', 'body'], '& inside values must not create extra parameters');
  assert.equal(params.get('title'), `${contents.kk.request.issue.titlePrefix}: Мобильді қосымша — Ернұр & Co <dev> #1`);
  const body = params.get('body');
  assert.ok(body.includes(`**${contents.kk.request.issue.name}:** Ернұр & Co <dev> #1`), body);
  assert.ok(body.includes(`**${contents.kk.request.issue.type}:** Мобильді қосымша`), body);
  assert.ok(body.includes(values.description), 'description survives encoding unchanged');
  assert.ok(body.endsWith(contents.kk.request.issue.footer));

  // Without a typeLabel the raw type value is used; values are trimmed.
  const plain = new URL(buildIssueUrl({ name: ' A ', type: ' other ', description: 'x'.repeat(20) }, labels('en', contents)));
  assert.equal(plain.searchParams.get('title'), 'Project request: other — A');
});

test('U-13 [FR-11, R-03] buildIssueUrl never cuts a maximum-length Cyrillic description; title <= 120 chars; URL <= 8000 chars', async () => {
  const contents = await loadContents();
  assert.equal(LIMITS.urlMax, 8000, 'URL limit raised to 8000 (R-03 option a)');
  for (const lang of LANGS) {
    for (const typeKey of ['typeWebsite', 'typeMobile', 'typeOther']) {
      for (const letter of ['қ', 'ж', 'Ә']) {
        // Longest valid request: 80-character Cyrillic name, 1000-character Cyrillic description.
        const values = { name: 'Ә'.repeat(LIMITS.nameMax), type: 'website', description: letter.repeat(LIMITS.descriptionMax) };
        const url = buildIssueUrl(values, labels(lang, contents, contents[lang].request[typeKey]));
        const label = `[${lang}, ${typeKey}, "${letter}"]`;
        assert.ok(url.length <= LIMITS.urlMax, `${label} URL length ${url.length} > ${LIMITS.urlMax}`);
        const params = new URL(url).searchParams;
        assert.ok([...params.get('title')].length <= LIMITS.titleMax, `${label} title length`);
        const body = params.get('body');
        assert.ok(body.includes(`\n${values.description}\n`), `${label} the full ${LIMITS.descriptionMax}-character description must arrive unchanged`);
        assert.ok(!body.includes('…'), `${label} description must not be truncated`);
        assert.ok(body.endsWith(contents[lang].request.issue.footer), `${label} footer is never cut off`);
      }
    }
  }
  // A long type label still forces the title over 120 characters: it is cut with an ellipsis.
  for (const lang of LANGS) {
    const url = buildIssueUrl({ ...valid, name: 'Ә'.repeat(80) }, labels(lang, contents, contents[lang].request.typeWebsite + ' ' + 'ш'.repeat(40)));
    const title = new URL(url).searchParams.get('title');
    assert.ok([...title].length <= LIMITS.titleMax, `[${lang}] title length ${[...title].length}`);
    assert.ok(title.endsWith('…'), 'long title is cut with an ellipsis');
  }
  // A short request is not shortened.
  const short = buildIssueUrl(valid, labels('ru', contents, 'Сайт'));
  assert.ok(new URL(short).searchParams.get('body').includes(valid.description));
  assert.ok(!new URL(short).searchParams.get('body').includes('…'));
  // Text that really does not fit (1000 emoji = 12 URL characters each) is still shortened, stays under the limit
  // and keeps the footer.
  const emoji = buildIssueUrl({ ...valid, description: '😀'.repeat(LIMITS.descriptionMax) }, labels('kk', contents, 'Сайт'));
  assert.ok(emoji.length <= LIMITS.urlMax, `emoji URL length ${emoji.length}`);
  const emojiBody = new URL(emoji).searchParams.get('body');
  assert.ok(emojiBody.includes('😀😀😀'), 'part of the description is kept');
  assert.ok(emojiBody.includes('…'), 'shortened description ends with an ellipsis');
  assert.ok(emojiBody.endsWith(contents.kk.request.issue.footer), 'footer is never cut off');
  // Tiny URL limit: description is dropped completely instead of looping forever.
  const tiny = buildIssueUrl(valid, labels('en', contents), { ...LIMITS, urlMax: 10 });
  assert.ok(tiny.startsWith(ISSUE_URL));
});
