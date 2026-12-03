// Shared helpers for the unit tests (Node built-in modules only).
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const LANGS = ['kk', 'ru', 'en'];

export async function loadContents() {
  const contents = {};
  for (const lang of LANGS) {
    contents[lang] = JSON.parse(await readFile(path.join(ROOT, 'src', 'content', `${lang}.json`), 'utf8'));
  }
  return contents;
}

/** Kazakh-specific letters that do not exist in Russian. */
export const KAZAKH_LETTERS = /[әғқңөұүһіӘҒҚҢӨҰҮҺІ]/;
export const CYRILLIC = /[Ѐ-ӿ]/;
