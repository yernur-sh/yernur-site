# T6. Testing

Run 1: 2026-12-03, Node v25.1.0, macOS (arm64). The website code was **not** changed for this run; failures are
recorded below as defects.

| Suite | Command | Tests | Pass | Fail | Log |
|---|---|---|---|---|---|
| Unit (Node built-in runner) | `npm test` | 19 | 18 | 1 | `../evidence/test_unit_run1.log` |
| Browser (Playwright, Google Chrome 158 + bundled Chromium 159) | `SHOT_DIR=../evidence/screenshots npm run test:e2e` | 38 (19 × 2 browsers) | 34 | 4 | `../evidence/test_e2e_run1.log` |
| **Total** | | **57** | **52** | **5** | |

Run 2: 2026-12-03, same machine, Node and browsers, after fixing D-01, D-02, D-03, O-02 and O-04 (section 4.1).
No existing test was changed or removed; U-20 (O-04) and E-20 (O-02) were added.

| Suite | Command | Tests | Pass | Fail | Log |
|---|---|---|---|---|---|
| Unit (Node built-in runner) | `npm test` | 20 | 20 | 0 | `../evidence/test_unit_run2.log` |
| Browser (Playwright, Google Chrome 158 + bundled Chromium 159) | `SHOT_DIR=../evidence/screenshots npm run test:e2e` | 40 (20 × 2 browsers) | 40 | 0 | `../evidence/test_e2e_run2.log` |
| **Total** | | **60** | **60** | **0** | |

Screenshots (desktop 1280 px and mobile 375 px for kk / ru / en, plus the 404 page, per browser):
`../evidence/screenshots/` (overwritten by run 2; run 1 shots are not kept there).

Run 3: 2026-12-03, same machine, Node and browsers, after the maintainability refactor (`scripts/lib/render.mjs`
split, section 4.2) and the fixes for O-01, O-03 and O-05. Changed tests: U-15 and E-01 (O-01, the root page is
no longer a redirect, so the old redirect checks were replaced), E-19 (O-05 checks added to the shared
`responsive()` helper, so E-05 runs them at 375/768 px too), E-06/E-13/E-16 (root page has no redirect any more;
E-13 also audits `/`), and two test imports (`../scripts/lib/render.mjs`). No test was removed.

| Suite | Command | Tests | Pass | Fail | Log |
|---|---|---|---|---|---|
| Unit (Node built-in runner) | `npm test` | 20 | 20 | 0 | `../evidence/test_unit_run3.log` |
| Browser (Playwright, Google Chrome 158 + bundled Chromium 159) | `SHOT_DIR=../evidence/screenshots_run3 npm run test:e2e` | 40 (20 × 2 browsers) | 40 | 0 | `../evidence/test_e2e_run3.log` |
| **Total** | | **60** | **60** | **0** | |

Screenshots of run 3: `../evidence/screenshots_run3/` (per browser: kk/ru/en at 1280 and 375 px, kk/ru/en at
320 px with the menu open, the root chooser at 1280 and 320 px, the 404 page at 375 px).

Run 3 notes:
- Two earlier full e2e attempts of run 3 are kept: `../evidence/test_e2e_run3_attempt1.log` (21 pass / 19 fail)
  and `../evidence/test_e2e_run3_attempt2.log` (1 pass / 39 fail). In both, every failure is
  `net::ERR_CONNECTION_REFUSED`: the local `scripts/serve.mjs` stopped mid-run (at a different test each time;
  no error output from the server), and every later test could not connect. The site code was the same as in
  the passing run; a Chromium-only run in between passed 20/20. Cause not found. After attempt 2 the e2e script
  got a diagnostic line that logs an unexpected server stop with its exit code and signal; it did not fire in
  the final run. Treat this as an open, unexplained test-environment flake (O-06).
- `../evidence/test_e2e_run3_O-05_before_fix.log`: the extended E-19 run (Chrome only, E-01/E-05/E-19) against
  the code before the O-05 CSS fix; it fails with the exact O-05 symptoms, so the new checks catch the defect.
- `../evidence/dist_compare_run3.txt`: `dist/` built before and after the refactor (default and with
  `SITE_URL`), SHA-256 of every file and `diff -r`: identical, 9 files each.

Run 4: 2026-12-03, same machine, Node v25.1.0 and browsers, after the code review fixes (`docs/review.md`: R-01..R-12,
the accepted part of R-13, R-14 and X-01; section 4.3). Playwright is now loaded from `PLAYWRIGHT_MODULE` (set to
the same local Playwright 1.62.1 copy as before) or the `playwright` package; no local path is in the repository.

| Suite | Command | Tests | Pass | Fail | Log |
|---|---|---|---|---|---|
| Unit (Node built-in runner) | `npm test` | 28 | 28 | 0 | `../evidence/test_unit_run4.log` |
| Browser (Playwright, Google Chrome 158 + bundled Chromium 159) | `SHOT_DIR=../evidence/screenshots_run4 PLAYWRIGHT_MODULE=<local playwright/index.mjs> npm run test:e2e` | 42 (21 × 2 browsers) | 42 | 0 | `../evidence/test_e2e_run4.log` |
| **Total** | | **70** | **70** | **0** | |

Screenshots of run 4: `../evidence/screenshots_run4/` (same set as run 3, 12 per browser).

Run 4 notes:
- New tests: U-21..U-28 and E-21; extended: E-12 (R-05: focus not under the sticky header, Tab and Shift+Tab, at
  1280 and 375 px). Changed: U-13 now asserts that a maximum-length (1000-character) Cyrillic description is NOT
  truncated (the old version asserted the truncation that R-03 reported); its truncation checks moved to a
  1000-emoji description, which still does not fit. U-14 builds with `SITE_URL` and also checks that the
  hreflang URLs are absolute; `tests/dist.test.mjs` builds into temporary folders instead of `dist/` (R-10).
  E-06 also counts the visited pages: a local build has no hreflang links any more (R-11), and those were the
  only links to `/` from the language pages, so the "at least 7 URLs" check would otherwise drop to 6. No test or
  check was removed or weakened.
- The new browser checks were first run against the old CSS (copied into `dist/` by hand, Chromium only): E-12
  reported `Shift+Tab input#req-name: top 42, bottom 89, header bottom 56` (the field under the header, R-05) and
  E-21 reported `cursor blinks forever` (R-04). With the fixed CSS both pass. U-28 failed on the old
  `tests/e2e/site.e2e.mjs` (absolute Playwright path with the user name, X-01) and passes after the fix.
- During development, Chromium-only partial runs were made; one full Chromium run failed only E-06 (`checked 6
  URLs`, see above) before E-06 was extended. These runs are not kept as evidence; the run 4 log is one complete
  run of both browsers.
- O-06 (server stopped mid-run) did not happen in run 4: the diagnostic line `# [serve] local server stopped
  unexpectedly` is not in the log. This was only one full run, so O-06 stays open and unexplained.
- R-02 and R-09 depend on the live host (cookie set by InfinityFree, headers really sent). They are not tested yet:
  E-16 runs against the local server. To check after deployment: `BASE_URL=https://<subdomain> npm run test:e2e`
  and the response headers of the deployed site.

Run 6 (owner feedback redesign): 2026-12-03, same machine, Node v25.1.0, Google Chrome 158 + bundled Chromium 159,
Playwright 1.62.1 (`PLAYWRIGHT_MODULE`). Light minimalist multi-page site with Montserrat and English default; see
section 7 for every replaced, changed and new test.

| Suite | Command | Tests | Pass | Fail | Log |
|---|---|---|---|---|---|
| Unit (Node built-in runner) | `npm test` | 32 | 32 | 0 | `../evidence/test_unit_run6.log` |
| Browser (Playwright, Google Chrome 158 + bundled Chromium 159) | `PLAYWRIGHT_MODULE=<local playwright/index.mjs> SHOT_DIR=../evidence/screenshots_run6 npm run test:e2e` | 46 (23 × 2 browsers) | 46 | 0 | `../evidence/test_e2e_run6.log` |
| **Total** | | **78** | **78** | **0** | |

## 1. Strategy

| Level | What | Where | Tools |
|---|---|---|---|
| Unit | Pure functions: `escapeHtml`, `lookup`, `render`, `checkKeys`, `flattenKeys`, `languageSwitch`, `alternateLinks` (`scripts/lib/render.mjs`); `validate`, `buildIssueUrl` (request-form.js) | `tests/build.test.mjs`, `tests/request-form.test.mjs` | `node:test`, `node:assert` |
| Build | The real build CLI on a temporary copy of the project: missing key, empty value, missing file, broken JSON must fail with exit code 1 and a clear message | `tests/build.test.mjs` (U-07, U-08) | `node:child_process` |
| Built output | Built HTML: lang, charset, titles, hreflang, root language chooser (no redirect), forbidden data, page weight, external links, CSP and security headers, CSS rules from the review | `tests/dist.test.mjs` (runs the build first, since run 4 into temporary folders) | `node:test` |
| Browser (E2E) | Root chooser, navigation, language switch, metadata, UTF-8, responsive layout (incl. mobile header/menu geometry), links/assets, form, accessibility basics, contrast, 404, no-JS, console | `tests/e2e/site.e2e.mjs` | Playwright 1.62.1 with Google Chrome (`channel: "chrome"`) and Playwright's Chromium |

Design decisions of the browser tests:
- The script starts `scripts/serve.mjs` on a free port, or uses `BASE_URL` (e.g. the InfinityFree URL) so the
  same tests can run against the deployed site later.
- Every request to `github.com` is answered by a local stub, and in the form tests `window.open` is replaced
  by a recorder, so no issue is ever opened on GitHub.
- Expected texts are read from `src/content/{kk,ru,en}.json`, so the tests check real translations, not copies.
- Contrast is computed in the page from `getComputedStyle` (WCAG 2.1 formula, backgrounds composited through
  ancestors, opacity included). Pseudo-element text (`$ `, `error: `, `./`) is not covered. No axe-core is
  installed (no-dependency rule), so AC-07 is checked by own structural checks (E-11) plus contrast (E-13).
- Bundled Chromium: this Playwright build expects revision 1234, which is not downloaded on this machine; the
  test falls back to the newest Chromium already installed by Playwright (`chromium_headless_shell-1255`,
  Chromium 159). Nothing was downloaded. `CHROMIUM_PATH` overrides it.
- Variables: `BASE_URL`, `SHOT_DIR` (default `tests/output/`, git-ignored since run 4), `BROWSERS=chrome,chromium`,
  `PLAYWRIGHT_MODULE` (run 4: path of the Playwright module; when not set the `playwright` package is imported).
- Run 4: accessible names and descriptions in E-21 are read from the browser's own accessibility tree (Chrome
  DevTools Protocol `Accessibility.getPartialAXTree`), so CSS alternative text (`content: "./" / ""`) is covered.

## 2. Test cases

Unit (`npm test`):

| ID | Name (covers) | Result (run 1 -> run 2) | Run 3 | Run 4 |
|---|---|---|---|---|
| U-01 | [NFR-05] escapeHtml escapes & < > " ' and keeps Cyrillic/Kazakh text unchanged | Pass | Pass | Pass |
| U-02 | [FR-01, FR-02] language list (kk default, ru, en) and dotted-key lookup | Pass | Pass | Pass |
| U-03 | [FR-01, NFR-05] render fills {{key}} escaped, {{@raw}} unescaped, throws on missing values | Pass | Pass | Pass |
| U-04 | [AC-02] checkKeys passes for identical keys and lists missing, extra and empty keys per language | Pass | Pass | Pass |
| U-05 | [AC-02, FR-01, AC-01] real content: same keys, every template key exists, texts are translated | Pass | Pass | Pass |
| U-06 | [FR-02, FR-03, FR-01] languageSwitch and alternateLinks mark current language and hreflang | Pass | Pass | Pass |
| U-07 | [AC-02] build CLI exits with code 1 and a clear message when a key is missing or empty | Pass | Pass | Pass |
| U-08 | [AC-02, error handling] build fails clearly when a translation file is missing or not valid JSON | Pass | Pass | Pass |
| U-09 | [FR-11, AC-08] validate: empty / whitespace-only form gives a "required" code for every field | Pass | Pass | Pass |
| U-10 | [FR-11] validate: length limits at the boundaries, counted in characters (Kazakh letters, emoji) | Pass | Pass | Pass |
| U-11 | [FR-01, FR-11, AC-08] every validation code has a localized kk/ru/en message that matches LIMITS | Pass | Pass | Pass |
| U-12 | [FR-11, NFR-05, NFR-08] buildIssueUrl encodes Cyrillic and & # < > + % so values come back unchanged | Pass | Pass | Pass |
| U-13 | [FR-11, R-03] buildIssueUrl never cuts a maximum-length (1000) Cyrillic description, title <= 120 chars, URL <= 8000 chars (run 1-3: "... URL <= 6000 chars for long Cyrillic text", which asserted the truncation) | Pass | Pass | Pass (changed in run 4) |
| U-14 | [AC-01, FR-01, NFR-08] dist/xx/index.html: lang, UTF-8, localized title/description, hreflang | Pass | Pass | Pass (stricter: absolute hreflang) |
| U-15 | [FR-03, AC-04, O-01] root dist/index.html is a language chooser in kk/ru/en with three labelled links and no redirect (run 1/2 name: "... sends visitors to /kk/ and offers three labelled language links") | Pass | Pass (changed in run 3) | Pass |
| U-16 | [AC-11, NFR-04] built HTML has no e-mail, phone, prize amount, "lorem" or "TODO" | Pass | Pass | Pass |
| U-17 | [NFR-06, NFR-05] each language page < 100 KB and loads nothing from other hosts | Pass | Pass | Pass |
| U-18 | [AC-12, AC-13, NFR-05] Synyp.kz is plain text; external links have target=_blank rel="noopener noreferrer" | Pass | Pass | Pass |
| U-19 | [NFR-03, AC-13] every new-tab link has the visually hidden "(opens in a new tab)" text | **Fail** (D-03) -> Pass | Pass | Pass |
| U-20 | [AC-02, O-04] build CLI also runs when started through a symlinked path (new in run 2) | - -> Pass | Pass | Pass |
| U-21 | [NFR-05, R-01] security headers in `.htaccess` and the same CSP (without frame-ancestors) as `<meta>` in every page; no inline script/style (new in run 4) | - | - | Pass |
| U-22 | [FR-03, R-11] hreflang alternates only with `SITE_URL` (absolute); a local build has none (new in run 4) | - | - | Pass |
| U-23 | [NFR-03, R-04, R-05, R-06] CSS: cursor blinks at most 5 s and ends visible; `scroll-padding-top` on `html`; `./`, `error: `, `ok: ` have empty alt text (new in run 4) | - | - | Pass |
| U-24 | [NFR-03, R-07, R-08] logo has no aria-label and its name starts with the visible text; root h1 parts have their own `lang` (new in run 4) | - | - | Pass |
| U-25 | [R-10] unit tests build into temporary folders and leave the real `dist/` untouched (new in run 4) | - | - | Pass |
| U-26 | [R-11] `npm run build:deploy` fails without `SITE_URL` and writes absolute hreflang with it (new in run 4) | - | - | Pass |
| U-27 | [AC-14, FR-06, FR-09, R-02, R-09, R-12] content: privacy statement, "text goes to GitHub in the link", course texts only the shared statement, kk course name, Synyp.kz f1 (new in run 4) | - | - | Pass |
| U-28 | [NFR-05, X-01, R-13] no absolute local path or home folder in the repository; Playwright from `PLAYWRIGHT_MODULE` or `playwright`; `tests/output/` git-ignored (new in run 4) | - | - | Pass |

All unit tests: Pass in run 3 and in run 4.

Browser (`npm run test:e2e`). Each case runs in both browsers; the result column is Chrome / Chromium, run 1
(E-01..E-17 passed in run 1 and run 2; E-18/E-19/E-20 show run 1 -> run 2). Run 3 and run 4 columns: Chrome /
Chromium.

| ID | Name (covers) | Chrome | Chromium | Run 3 | Run 4 |
|---|---|---|---|---|---|
| E-01 | [FR-03, AC-04, O-01] root "/" is a language chooser in kk/ru/en with three labelled links and no automatic redirect (1280 and 320 px; each link opens its language, header switch there) (run 1/2: "... and sends visitors to /kk/") | Pass | Pass | Pass / Pass (changed in run 3) | Pass / Pass |
| E-02 | [FR-13, NFR-02] every section reachable from the nav (desktop 1 click, mobile 2 taps) | Pass | Pass | Pass / Pass | Pass / Pass |
| E-03 | [FR-02, AC-03, AC-01] language switch on every page keeps the section in the other language | Pass | Pass | Pass / Pass | Pass / Pass |
| E-04 | [AC-01, FR-01, NFR-08] html lang, title, description, all UI texts per language; UTF-8 Kazakh text | Pass | Pass | Pass / Pass | Pass / Pass |
| E-05 | [NFR-01, AC-05] no horizontal scroll at 375/768/1280 px; menu opens with one tap; screenshots | Pass | Pass | Pass / Pass | Pass / Pass |
| E-06 | [NFR-05, NFR-06] every internal link and asset returns 200; anchors exist; no other hosts | Pass | Pass | Pass / Pass | Pass / Pass (also counts visited pages) |
| E-07 | [AC-13, NFR-05] external links https + target=_blank + rel noopener; GitHub opens in a new tab | Pass | Pass | Pass / Pass | Pass / Pass |
| E-08 | [FR-11, AC-08, AC-01] empty submit: localized errors next to each field, nothing sent | Pass | Pass | Pass / Pass | Pass / Pass |
| E-09 | [FR-11, AC-08] invalid values show the right localized messages; fixed fields clear | Pass | Pass | Pass / Pass | Pass / Pass |
| E-10 | [FR-11, AC-09, NFR-05, NFR-08] valid submit: encoded issue URL (stubbed window.open), localized confirmation, no HTML injection | Pass | Pass | Pass / Pass | Pass / Pass |
| E-11 | [NFR-03, AC-07] one h1, heading order, alt text, labels, landmarks, unique ids, accessible names | Pass | Pass | Pass / Pass | Pass / Pass |
| E-12 | [AC-06, NFR-03, R-05] skip link first and working; visible focus on every focusable element; Esc closes menu (run 4: focused elements lie below the sticky header, Tab and Shift+Tab, 1280 and 375 px) | Pass | Pass | Pass / Pass | Pass / Pass (extended, R-05) |
| E-13 | [NFR-03, AC-07] text contrast >= 4.5:1 (3:1 large), desktop + mobile, incl. error/success texts (run 3: also `/`) | Pass | Pass | Pass / Pass | Pass / Pass |
| E-14 | [error handling, FR-01] unknown URLs / missing language -> localized 404 with styles and links | Pass | Pass | Pass / Pass | Pass / Pass |
| E-15 | [error handling, FR-01, FR-02, NFR-02] no-JS (and failed scripts): content, nav, switch still work | Pass | Pass | Pass / Pass | Pass / Pass |
| E-16 | [NFR-04, NFR-05] no console errors, page errors, failed requests, cookies or storage | Pass | Pass | Pass / Pass | Pass / Pass |
| E-17 | [AC-10, AC-12, AC-14, FR-04..FR-10, FR-12] required content visible; Synyp.kz not a link; privacy note | Pass | Pass | Pass / Pass | Pass / Pass |
| E-18 | [FR-13, NFR-02] footer "back to top" link returns to the top of the page | **Fail** (D-01) -> Pass | **Fail** (D-01) -> Pass | Pass / Pass | Pass / Pass |
| E-19 | [NFR-01, O-05] range limits: no horizontal scroll at 320 px and 1920 px; at 320 px (and in E-05 at 375/768 px) the menu label stays on one line and the open menu, opened mid-page, starts at the header bottom (O-05 checks new in run 3) | **Fail** (D-02) -> Pass | **Fail** (D-02) -> Pass | Pass / Pass | Pass / Pass |
| E-20 | [error handling, FR-11, O-02] request-form.js blocked (alone, or with site.js): form explained + direct issue link; scripts loaded: notice hidden, submit enabled (new in run 2) | - -> Pass | - -> Pass | Pass / Pass | Pass / Pass |
| E-21 | [NFR-03, NFR-05, R-01, R-04, R-06, R-07, R-08] CSP meta active, no CSP violations, scripts and styles still run; cursor animation ends within 5 s and stays visible; nav link and error descriptions announced without `./` / `error:`; logo name starts with visible text; root h1 parts have `lang` (new in run 4) | - | - | - | Pass / Pass |

## 3. Traceability (acceptance criteria -> tests -> result of run 1; run 2, run 3 and run 4: all Pass)

| AC | Criterion (short) | Tests | Result |
|---|---|---|---|
| AC-01 | `/kk/` has `lang="kk"`; headings, nav, buttons, form messages in Kazakh | U-05, U-14, E-03, E-04, E-08 | Pass |
| AC-02 | Missing translation key fails the build | U-04, U-05, U-07, U-08 | Pass |
| AC-03 | `/en/#projects` + "RU" -> `/ru/#projects` | E-03 | Pass |
| AC-04 | `/` shows three clearly labelled language links | U-15, E-01 | Pass (see O-01); run 3: really shown, no redirect (O-01 fixed) |
| AC-05 | 375 px: no horizontal scroll, menu opens with one tap | E-05 | Pass (320 px fails, D-02) |
| AC-06 | Tab: skip link first; visible focus on every interactive element | E-12 | Pass |
| AC-07 | Automated accessibility check: no critical violations | E-11, E-13 | Pass (own checks, no axe-core; minor D-03) |
| AC-08 | Empty submit: localized errors next to fields, nothing sent | U-09, U-11, E-08, E-09 | Pass |
| AC-09 | Valid submit: localized confirmation of the next step | U-12, U-13, E-10 | Pass |
| AC-10 | KBTU, IS, School No. 264, three courses, Inofest, hobbies, plans present | E-17 | Pass |
| AC-11 | Built HTML has no phone, e-mail, prize amount, "lorem", "TODO" | U-16 | Pass |
| AC-12 | Synyp.kz described and not a link | U-18, E-17 | Pass |
| AC-13 | GitHub link -> `https://github.com/yernur-sh`, new tab, `rel="noopener noreferrer"` | U-18, E-07, U-19 | Pass for the GitHub link; U-19 fails on another link (D-03) |
| AC-14 | Footer privacy statement (run 4 wording: the site itself sets no cookies, trackers or analytics; the free host may set a technical security cookie; form data not stored) | E-17, E-16, U-27 (run 4) | Pass |

Other requirements: FR-01 (U-02..U-06, U-11, U-14, E-04), FR-02 (E-03, E-15), FR-03 (E-01, U-15), FR-04..FR-10,
FR-12 (E-17), FR-11 (U-09..U-13, E-08..E-10, E-20), FR-13 (E-02 pass, E-18 fail -> pass), NFR-01 (E-05 pass,
E-19 fail -> pass), NFR-02 (E-02), NFR-03 (E-11..E-13, U-19 fail -> pass), NFR-04 (U-16, E-16), NFR-05 (U-01,
U-03, U-12, U-17, U-18, E-06, E-07, E-10), NFR-06 (U-17, E-06), NFR-08 (U-12, U-14, E-04). Run 2: AC-05, AC-07
and AC-13 have no open defect left. Run 3: AC-04 (O-01) and NFR-01 at 320 px (O-05) have no open observation left.
Run 4 (review findings): NFR-03 (now WCAG 2.2 AA) also U-23, U-24, E-12 (R-05), E-21; NFR-05 also U-21, U-28, E-21;
FR-03 also U-22, U-26; FR-06/FR-09/AC-14 also U-27; FR-11 U-13 (no truncation, R-03).

## 4. Defects (found in run 1)

| ID | Severity | Status (run 2) | Test | Requirement | Defect and exact error |
|---|---|---|---|---|---|
| D-01 | Medium | Fixed, verified | E-18 (Chrome and Chromium, kk/ru/en, with and without reduced motion) | FR-13, NFR-02 | The footer link "Back to top" / "Наверх" / "Жоғарыға оралу" (`href="#top"`) does not scroll to the top. `#top` is the sticky `<header class="site-header" id="top">`, which is always in view, so the browser does not scroll. Error: `[en, motion=no-preference] "Back to top" (href="#top") did not scroll to the top: scrollY=2936 after 4 s` (kk: scrollY=3013, ru: scrollY=3035). |
| D-02 | Low | Fixed, verified | E-19 (both browsers) | NFR-01 (320 px lower bound) | Kazakh page at 320 px scrolls horizontally: the header (logo + KK/RU/EN + "≡ Мәзір" button) is too wide. Error: `[kk 320px] horizontal scroll: scrollWidth 326 > viewport 320; overflowing: button.menu-toggle (right edge 326px)` and `[kk 320px] open menu causes horizontal scroll`. ru/en at 320 px and all languages at 375/768/1280/1920 px pass. |
| D-03 | Low | Fixed, verified | U-19 | NFR-03, AGENTS.md convention for external links | The `<noscript>` link to `https://github.com/yernur-sh/yernur-site/issues/new` opens a new tab but has no visually hidden "(opens in a new tab)" text. Error: `[kk] links without the new-tab hint` actual `[ 'https://github.com/yernur-sh/yernur-site/issues/new ("issue ашу")' ]`. The test stops at the first language; the link comes from the shared template, so ru and en have the same problem. |

### 4.1 Debugging: root cause and fix (run 2)

Each fix is in shared code (template, CSS, JS, build script), so it applies to kk, ru and en at once. Each new
test was first run against the unfixed code and failed (U-20: exit 0 with empty stdout; E-20: "no explanation
shown next to the disabled form" for all 3 languages), then passed after the fix.

| ID | Root cause (evidence) | Fix |
|---|---|---|
| D-01 | `#top` was the id of `<header class="site-header">`, which is `position: sticky; top: 0`. Following a fragment scrolls the target to the top of the viewport, but a stuck sticky header is already there (`getBoundingClientRect().top` = 0 at scrollY 2527), so the browser has nothing to scroll. | `src/template.html`: `id="top"` moved from the header to `<body>`. The body starts at document y = 0 and is not sticky, so `#top` scrolls to 0 (smooth or instant per `prefers-reduced-motion`). The anchor still has a target (E-06). Probe after fix: scrollY 2527 -> 0. |
| D-02 | Header content box at 320 px is 288 px. Flex items default to `min-width: auto`, and `.logo` had `white-space: nowrap`, so nothing could shrink: logo 96 + gap 8 + switch 128 + gap 8 + menu button 69 = 309 px; the kk button ("≡ Мәзір") ends at 326 px. ru/en ("≡ Меню"/"≡ Menu", 61 px) ended at 317 px, only 3 px from failing too. | `src/assets/css/main.css`: `.logo { min-width: 0; overflow: hidden; text-overflow: ellipsis; }`. The logo now gives up the missing space (kk 72 px, ru/en 77 px at 320 px, shown as `> ~/ye…`); its full name stays in `aria-label`. At 375 px and wider nothing changes (logo 96 px). scrollWidth at 320 px: 320 in all languages. |
| D-03 | The `<noscript>` link in the template was written without the `<span class="visually-hidden"> {{contact.newTab}}</span>` that the other three new-tab links have. | `src/template.html`: the span is added (the link is now the `#req-fallback` notice, see O-02). |
| O-02 | The submit button is rendered `disabled` and only `initRequestForm()` in `request-form.js` enables it. The explanation and direct issue link were inside `<noscript>`, which is not rendered when JavaScript is on, so a failed or blocked script left a disabled button and no text. | `src/template.html`: `<noscript>` replaced by a normal `<p class="notice" id="req-fallback">` (same localized text and link). `request-form.js`: `initRequestForm()` sets `req-fallback.hidden = true` right after enabling the button. So the notice shows with JS off, when the script fails to load or throws before init, and is hidden once the form works. Test: E-20. |
| O-04 | Node resolves symlinks in `import.meta.url` of the main module but not in `process.argv[1]`. Started as `node link/scripts/build.mjs`, argv gives `file:///.../link/...` and import.meta.url `file:///.../real/...`; the strings differ, `isMain` is false, nothing runs, exit 0. | `scripts/build.mjs`: `isMainModule()` compares `realpathSync(argv[1])` with `realpathSync(fileURLToPath(import.meta.url))` (false on any error). Test: U-20 builds through a symlink to a temp copy and checks `Build OK` and `dist/{kk,ru,en}/index.html`. |

### 4.2 Run 3: refactor and observation fixes

| ID | Root cause (evidence) | Change |
|---|---|---|
| Refactor | `scripts/build.mjs` mixed pure HTML rendering with file-system work, so the render code could only be imported together with the build CLI. | Pure functions moved unchanged to `scripts/lib/render.mjs` (`LANGUAGES`, `escapeHtml`, `flattenKeys`, `lookup`, `checkKeys`, `render`, `alternateLinks`, `languageSwitch`, plus `rootPage`, `notFoundPage`, `HTACCESS` and the new `languagePage` = render + placeholder check). `scripts/build.mjs` keeps only `readJson`, `build` (read, `rm`/`mkdir`, write, copy assets) and the CLI entry. Tests import from `../scripts/lib/render.mjs`; assertions unchanged. `dist/` before/after: byte-for-byte identical (`../evidence/dist_compare_run3.txt`). |
| O-01 | `rootPage()` wrote `<meta http-equiv="refresh" content="0; url=kk/">`, so the chooser was never visible. | The refresh is removed; `/` is now a chooser page: names heading, "choose a language" in kk/ru/en (`root.choose`), three labelled links each with a one-line description in its own language (new key `root.lead` in all three content files), every text with its own `lang`. No script, no redirect. The header switch on `/kk/`, `/ru/`, `/en/` is unchanged. Tests: U-15, E-01 (checks the visitor stays on `/` after 1.5 s, all texts, 320 px no horizontal scroll, each link). |
| O-05 | At 320 px `.menu-toggle` could wrap ("≡" / label), 47 px instead of 36 px, making the header 64 px; the open nav sticks at `top: var(--header-h)` = 56 px, so it slid 8 px under the header. Before the fix the extended E-19 reported exactly this for kk/ru/en (`../evidence/test_e2e_run3_O-05_before_fix.log`). | `src/assets/css/main.css`: `.menu-toggle { white-space: nowrap; flex-shrink: 0; }`; the logo (already `min-width: 0` with ellipsis, D-02) shrinks instead. At 320 px: button 36 px, header 56 px, open menu starts at 56 px in kk/ru/en. Test: `responsive()` now scrolls to mid-page, opens the menu and checks button height <= one line, nav top >= header bottom, and that the first menu link is not covered (E-19 at 320 px, E-05 at 375/768 px). |
| O-03 | Docs described an older plan (`#plans`/`#request` as nav sections, `src/style.css`, `src/form.js`, `build.mjs` in the root, a redirecting root page). | `docs/design.md` (sitemap, wireframe nav, architecture, components, root page, open question), `docs/diagrams/components.mmd`, `docs/diagrams/sequence-language-and-request.mmd`, `docs/requirements.md`, `README.md` and `AGENTS.md` now describe the current files, the 7 nav sections in page order, the `scripts/lib` split and the root chooser. No new features were claimed; not-implemented "Could" items are marked as such. |

### 4.3 Run 4: code review fixes (`docs/review.md`)

| ID | Finding (decision) | Change |
|---|---|---|
| R-01 | No CSP or security headers (accepted) | `scripts/lib/render.mjs`: `CSP`, `CSP_HEADER`, `CSP_META`; `.htaccess` sets `Content-Security-Policy` (with `frame-ancestors 'none'`), `X-Content-Type-Options`, `Referrer-Policy`, `Strict-Transport-Security` inside `<IfModule mod_headers.c>`; every page (template via `{{@csp}}`, root page, 404) has the same CSP as `<meta>` without `frame-ancestors`. Tests: U-21, E-21. |
| R-02 | "No cookies" may be false on the free host (corrected) | `footer.privacy` in kk/ru/en: the site itself sets no cookies and uses no trackers or analytics; the free hosting provider may set a technical security cookie; nothing typed into the form is stored by this site. Docs and README use the same wording. Tests: U-27, E-17 (new text in the footer). The deployed check is still open. |
| R-03 | Long Cyrillic descriptions cut by about 20% (accepted, option a) | `request-form.js`: `LIMITS.urlMax` 6000 -> 8000. Longest valid kk/ru/en request with the real type labels: 7774 characters, so a 1000-character Cyrillic description arrives in full. Test: U-13 (changed). |
| R-04 | Cursor blinks forever (accepted) | `main.css`: `animation: blink 1.1s steps(1) 4` (4.4 s, ends visible). Tests: U-23, E-21. |
| R-05 | Focus can hide under the sticky header (accepted) | `main.css`: `html { scroll-padding-top: calc(var(--header-h) + 1rem); }`, per-section `scroll-margin-top` removed. NFR-03 now says WCAG 2.2 AA. Tests: U-23, E-12. |
| R-06 | `./`, `error: `, `ok: ` read aloud (accepted) | `main.css`: `content: "./" / "";` etc. (a plain `content` line before it as fallback for old browsers). Tests: U-23, E-21. |
| R-07 | Logo name does not contain its visible text (accepted) | `template.html`: `aria-label` removed; `~/yernur<span class="visually-hidden"> — {{header.homeLabel}}</span>`; the space moved into the hidden `&gt; ` prompt so the name starts exactly with `~/yernur`. Tests: U-24, E-21. |
| R-08 | Root h1 mixes languages under `lang="kk"` (accepted) | `rootPage()`: h1 built from `<span lang="kk|ru|en">` parts. Tests: U-24, E-21 (U-15 unchanged). |
| R-09 | Text is sent to GitHub in the link (accepted) | `request.intro` in kk/ru/en gets one sentence that the text is passed to GitHub in the link that opens; README, privacy-ethics.md and the `request-form.js` comment corrected. Test: U-27. |
| R-10 | Unit tests overwrite `dist/` (accepted) | `build({ siteUrl, outDir })`; `tests/dist.test.mjs` builds into two temporary folders and removes them. Test: U-25. |
| R-11 | Relative hreflang (corrected) | `pageAlternates()`: no alternates without `SITE_URL`, absolute ones with it; `npm run build:deploy` (`build.mjs --deploy`) fails without `SITE_URL`. Tests: U-14, U-22, U-26. |
| R-12 | Content drifts (accepted; timeline order left for the owner) | kk course name "Бағдарламалау принциптері"; per-course texts (`courses.*.text`) removed in all languages and from the template, so only the owner's shared statement (`courses.intro`: the courses taught networking and code structure) remains; Synyp.kz f1 in kk/ru follows the source ("daily lessons and the teacher"). Timeline order not changed. Test: U-27. |
| R-13 | Duplicates (partly rejected) | `.gitignore`: `tests/output/`. The GitHub URLs stay hard-coded in HTML and in the tests (rejected part, see `docs/review.md`). Test: U-28. |
| R-14 | Stale docs (accepted) | `privacy-ethics.md` §2/§3, `requirements.md` (FR-06, FR-11, NFR-03..NFR-05, AC-09, AC-14), `design.md` §7/§10 describe the implemented GitHub-issue flow. The checkpoint change-log rows in `requirements.md` are still "(fill in)": only the owner knows those dates. |
| X-01 | Absolute local path with the user name in the e2e test (fix) | `tests/e2e/site.e2e.mjs` imports `process.env.PLAYWRIGHT_MODULE` when set, otherwise `import('playwright')`; documented in README.md and AGENTS.md. Test: U-28 scans the repository for home-folder paths. |

## 5. Observations (not counted as failures)

Status after run 2: O-02 and O-04 fixed (section 4.1). O-01 and O-03 are open and need an owner decision; no
code was changed for them.

Status after run 3: O-01, O-03 and O-05 fixed and verified (section 4.2). O-06 (new, test environment) is open.
All of O-01..O-05 are closed.

Status after run 4: O-06 is still open. It did not happen in the one full e2e run of run 4 (no
`# [serve] local server stopped unexpectedly` line in `../evidence/test_e2e_run4.log`), but one clean run neither
explains nor rules out the earlier stops.

- O-01 (AC-04): `dist/index.html` has `<meta http-equiv="refresh" content="0; url=kk/">`, so a visitor never
  really sees the three-language chooser; they land on `/kk/`, where the header switch offers KK/RU/EN. E-01
  checks both the chooser (with the refresh removed in the test only) and the redirect. Confirm this is intended.
- O-02 (error handling): when JavaScript is on but `request-form.js` fails to load, the submit button stays
  `disabled` and the `<noscript>` fallback link is not shown, so the visitor gets no explanation (logged as
  `# observation` in E-15). The rest of the page stays readable.
- O-03: `docs/design.md` sitemap lists `#plans` and `#request` as nav sections; the built nav has 7 links
  (plans are inside the timeline, request inside contact). Docs and template should be aligned.
- O-04 (build script): `build.mjs` runs only when `import.meta.url` equals `pathToFileURL(argv[1])`. When the
  script is started through a symlinked path (e.g. macOS `/var/...` -> `/private/var/...`) it exits with code 0
  and builds nothing. Found while writing U-07/U-08 (the test now uses the real path); `npm run build` from the
  project folder is not affected.
- O-05 (new, run 2, NFR-01): at 320 px the menu button label wraps to two lines ("≡" / "Мәзір", "Меню", "Menu";
  button 47 px high), so the header is 64 px while `--header-h` is 3.5rem (56 px) and the open mobile menu is
  stuck 8 px under the header. Present before the D-02 fix as well (same 47 px button in run 1 code); only below
  ~330 px. Possible fix: `.menu-toggle { white-space: nowrap; flex-shrink: 0; }` (the logo would then shrink to
  about `> ~/y…`). Not changed, to keep the D-02 fix minimal.
- O-06 (new, run 3, test environment): in two full e2e attempts the local `scripts/serve.mjs` stopped mid-run
  without any error output, so all later tests failed with `net::ERR_CONNECTION_REFUSED` (logs:
  `../evidence/test_e2e_run3_attempt1.log`, `../evidence/test_e2e_run3_attempt2.log`). The following
  Chromium-only run and two full runs passed (the last one is the run 3 log). Cause not found; the e2e script now
  logs `# [serve] local server stopped unexpectedly: code=... signal=...` if it happens again.

## 6. Deployed site (https://yernur-sh.infinityfreeapp.com/)

Built with `SITE_URL=https://yernur-sh.infinityfreeapp.com npm run build:deploy` and uploaded as `dist/` through the
InfinityFree File Manager. Tests: `BASE_URL=https://yernur-sh.infinityfreeapp.com BROWSERS=<browser> npm run test:e2e`.
The host answers a new visitor with a JavaScript bot-check page that sets a cookie `__test`; the browser tests now
pass this check once per browser and reuse the cookie (the pages are unchanged). Run 5 (local, after this test
change): `npm test` 28/28, `npm run test:e2e` 42/42 (`../evidence/test_unit_run5.log`, `../evidence/test_e2e_run5.log`).

| Run | Log | Tests | Pass | Fail | Notes |
|-----|-----|-------|------|------|-------|
| Deployed 1 (Chrome) | `test_e2e_deployed_run1_chrome.log` | 21 | 19 | 2 | E-16: the host's `__test` cookie was counted as a site cookie (see H-02; E-16 now allows only the host's own bot-check cookie with the same name and value). E-14: see H-01. |
| Deployed 2 (Chrome) | `test_e2e_deployed_run2_chrome.log` | 21 | 19 | 2 | E-14 (H-01). E-03: `page.goto` timeout after 30 s on `/kk/`; E-03 alone passed right after (`test_e2e_deployed_run2_chrome_E-03_rerun.log`, 1/1), so it is recorded as a slow host response (H-03), not a defect. |
| Deployed 2 (Chromium) | `test_e2e_deployed_run2_chromium.log` | 21 | 20 | 1 | E-14 only (H-01). |

Headers checked with a real browser session (`../evidence/deployed_headers_check.log`): `http://` → 301 to `https://`;
`Content-Security-Policy` (with `frame-ancestors 'none'`), `Strict-Transport-Security: max-age=31536000`,
`X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`; HTML, CSS and JS with `charset=utf-8`; unknown
pages return 404. Screenshots of the deployed site: `../evidence/screenshots_deployed/`.

Hosting limitations observed:

- **H-01** A request for `/.htaccess` is closed by the host's front proxy without an answer (`socket hang up`)
  instead of returning 404. The file is not served, so the protection works, but E-14 (which expects status 404) fails
  on the host. The test is left unchanged and this is recorded as a host limitation.
- **H-02** The host sets its own technical cookie `__test` (bot check, not HttpOnly, about 6 hours). The site itself
  sets no cookie; the privacy text in kk/ru/en already says that the free host may set a technical security cookie.
- **H-03** The host is sometimes slow (one 30 s page timeout) and adds `Cache-Control: max-age=2592000` to HTML,
  so after a new upload visitors may see the old pages for a while. Next improvement: own cache headers in `.htaccess`.

## 7. Run 6 (owner feedback redesign)

Owner review of https://yernur-sh.infinityfreeapp.com/ (2026-12-03): no dark background and no terminal look; light
minimalist design with one teal accent; self-hosted Montserrat; English as the default at `/`; separate pages
(Home, Education, Journey, Projects, Life, Contact) in kk/ru/en; header links to every page with
`aria-current="page"` and a language switch to the same page.

Results (official runs, first attempt, no earlier attempt logs):
- `npm test`: 32 tests, 32 pass, 0 fail (`../evidence/test_unit_run6.log`).
- `npm run test:e2e` (Chrome 158 + Chromium 159): 46 tests, 46 pass, 0 fail, 168 s (`../evidence/test_e2e_run6.log`).
  The O-06 diagnostic line (`# [serve] local server stopped unexpectedly`) does not appear.
- Screenshots: `../evidence/screenshots_run6/` (90 files: per browser every page of kk/ru/en at 1280 and 375 px,
  kk/ru/en menu open at 320 px, `/` after the redirect and the `/index.html` fallback at 1280 and 320 px, 404).

Development runs before the official run (single browser, output in a temporary folder, not kept as evidence):
1. Chrome only, 19/23. Two real defects, fixed in the code: **E-15** `menu button hidden without JS` — the new
   `.menu-toggle { display: inline-flex }` overrode the `hidden` attribute; fix `.menu-toggle[hidden] { display: none; }`.
   **E-13** fallback-notice contrast — the disabled submit button used `opacity: 0.6` (white on teal 3.01:1); fix: a
   grey disabled style without opacity (`--muted` on `#e9edf1`). Two errors in newly written checks, corrected in the
   test: E-04 read the logo with `innerText`, which includes the visually hidden " — home page" (now reads the visible
   text node); E-06 required `>= 25` checked URLs, but the site has exactly 23 (18 pages + `/index.html` + `/404.html`
   + CSS + 2 JS; the 9 fonts are checked separately).
2. Chromium only, 23/23.

### 7.1 Code changes covered
`scripts/lib/render.mjs` (`DEFAULT_LANG`, `PAGES`, `siteNav`, `pageLinks`, `rootPrefix`, per-page `alternateLinks` /
`languageSwitch`, new `rootPage`, English-first `notFoundPage`, `font-src 'self'`, `/` -> `/en/` and `font/woff2` in
`.htaccess`), `scripts/build.mjs` (18 pages), `scripts/serve.mjs` (`/` -> `/en/`, woff2 type), `src/template.html`
(layout), `src/pages/*.html` (new), `src/content/*.json` (`pages.*`, `nav.*`, `home.*`, `root.*` new; `meta.*`,
`cmd.*`, `header.logo`, `root.choose`, `root.lead`, old nav keys removed), `src/assets/css/main.css` (new light theme,
`@font-face`), `src/assets/fonts/` (new), `src/assets/js/site.js` (comments, `#content`/`#top` not kept on switch).

### 7.2 Tests replaced (checks of removed features -> equivalent checks of the new behaviour)
| ID | Before | Now | Why |
|---|---|---|---|
| U-15 | root `dist/index.html` is a kk/ru/en language chooser with no redirect | `.htaccess` redirects `/` to `/en/` after the HTTPS rule; `dist/index.html` is English, has a meta refresh to `en/` (no script, after the CSP), a link to `en/`, links to `kk/`/`ru/` with own `lang`; 404 is `lang="en"` with blocks en, kk, ru | root chooser removed (owner: English default) |
| U-23 | cursor blinks at most 5 s; `./`, `error: `, `ok: ` have empty alt text | no `@keyframes`/animation at all, no `.cursor`; `scroll-padding-top` kept; every non-empty CSS `content` has empty alt text; old prefixes gone | terminal decorations removed |
| U-24 (part) | logo `~/yernur`; root h1 parts with own `lang` | logo visible text = name, then hidden " — home page", links to home; root page kk/ru link names carry own `lang` | logo and root page changed |
| E-01 | `/` is a language chooser, visitor stays on `/` | `/` answers a redirect to `/en/` and shows the English home; `/index.html` reaches `/en/` by meta refresh, also with JS off; fallback page content, kk/ru links work, no horizontal scroll at 1280/320 | same |
| E-02 | every section reachable from the side nav (anchors) | every page reachable from the header (desktop 1 click, mobile 2 taps), exactly the current page `aria-current="page"`, logo, home cards and "Request a project" buttons lead to the pages | one-page anchors removed |
| E-03 | switch keeps `#section` in the other language | on all 18 pages the switch opens the same page in both other languages (title, h1, current nav item); `#request` kept on the contact page, also after `hashchange` | same |
| E-21 (part) | cursor animation ends within 5 s; `./` not announced; `error:` drawn but not announced | CSP active without violations on `/index.html`, `/404.html` and all 18 pages; current nav link announced exactly as written; no `error:` in the description and no `::before` drawn; logo name | cursor and prefixes removed (no-cursor check moved to U-23/E-23) |

### 7.3 Tests changed (same checks, extended to the new structure; nothing removed or weakened)
- U-02: switch order kk/ru/en kept; the "kk is default" assertion became `DEFAULT_LANG === 'en'`.
- U-05: template keys of the layout and all page bodies; `{{page.*}}` checked for every page; new: no unused content
  key; nav/pages have one entry per page in page order; translated-text rule extended to `pages`, `home`, `header`, `root`.
- U-06: switch to the same page on every page; x-default is the English page; per-page alternates.
- U-11: data-* messages read from `src/pages/contact.html` (the form moved there).
- U-14: all 18 files (was 3): lang, charset first, own title/description, absolute per-page hreflang, one h1, all titles distinct.
- U-16, U-18, U-21, U-22: run over all 18 pages + root + 404; U-21 requires `font-src 'self'`.
- U-17: every page < 100 KB HTML+CSS+JS; fonts <= 110 KB, licence shipped, `font/woff2` type.
- U-19: new-tab hint checked over all pages of a language (still >= 3 links per language).
- U-27: course-text rule checked in all templates.
- E-04: every page in every language (title, description, h1, header texts; form texts on contact).
- E-05, E-19: every page (was 3); the O-05 menu geometry is measured against the header bar (the page links are now
  inside the sticky header) and the open menu must be on screen; desktop shows all six links; screenshots per page.
- E-06: crawls `/index.html`, 18 pages, `/404.html`, also cross-page anchors (`contact/#request`); fonts served as
  `font/woff2`; licence published.
- E-07: every page (GitHub link on each); popup test on the contact page.
- E-08, E-09, E-10, E-18, E-20: run on `/<lang>/contact/`; E-08/E-10 compare the whole status text (no prefix to strip).
- E-11: all pages; "at least 7 labelled sections" (one-page) replaced by "every section in main is labelled by its own
  heading" + both navigations in the header; 404 is `lang="en"`.
- E-12: skip link and full Tab walk on home and contact; focus-not-obscured on all six pages at 1280 and 375 px; the old
  "checked >= count" became "every focusable element outside the header is reached in each direction" (stricter; the
  header now holds the 6 page links).
- E-13: all pages, the `/index.html` fallback and the form fallback notice.
- E-14: 404 English first (`lang="en"`, order en/kk/ru), light background instead of the dark one.
- E-15: every page without JS (header links visible, menu button hidden, switch to the same page); script failure on home and contact.
- E-16: starts at `/` (redirect), visits all pages, submits the form in each language.
- E-17: each fact checked on its own page; Synyp.kz not a link on any page; privacy note in every footer.

### 7.4 New tests
| ID | Covers | What it checks |
|---|---|---|
| U-29 | FR-02, FR-13, FR-14 | `PAGES` (6 slugs), `rootPrefix`, `pageLinks`; `siteNav` for 3 languages × 6 pages: hrefs, texts, exactly one `aria-current="page"` |
| U-30 | NFR-09, NFR-05, NFR-06 | exactly 9 WOFF2 files (latin/cyrillic/cyrillic-ext × 400/600/700, magic `wOF2`) + `OFL-Montserrat.txt`; 9 `@font-face` with right weight, `font-display: swap`, exact subset `unicode-range`; only local font URLs; body uses Montserrat; every character of kk/ru/en content inside a subset (ә ғ қ ң ө ү һ in cyrillic-ext, і ұ in cyrillic) |
| U-31 | NFR-10 | no `.cmd/.cursor/.prompt`, monospace, shell commands, `~/yernur`, `./`, `error:`, `ok:`, `$ `/`> ` in templates, content, CSS, site.js; no `cmd` keys; `--bg`/`--surface` light, `--text` dark, `color-scheme: light` (checked: the old files match these patterns) |
| U-32 | FR-02, FR-14, NFR-02 | in all 18 built pages the header has the six page links (current one `aria-current="page"`), the switch to the same page in kk/ru/en and the menu button |
| E-22 | NFR-09, NFR-08, NFR-05 | on all 18 pages: computed font-family of body, h1, nav, buttons, inputs starts with Montserrat; `document.fonts` has the 9 Montserrat faces, 400 and 700 loaded; Chrome `CSS.getPlatformFontsForNode` says h1 is drawn with Montserrat; on `/kk/` all Kazakh letters (upper/lower case) in weights 400/600/700 pass `document.fonts.check` and are drawn only with Montserrat (glyph count = every letter); cyrillic and cyrillic-ext loaded; every font request goes to `/assets/fonts/` of the site, none to another host, none failed |
| E-23 | NFR-10, NFR-03 | on all 18 pages + 404: body background `rgb(246, 247, 249)`, dark text, white header, `color-scheme` light, no terminal elements, no monospace element, no terminal decoration in any `::before/::after`, no terminal text, no running CSS animation, primary button teal `rgb(15, 118, 110)`, current page link `rgb(17, 94, 89)` |

### 7.5 Traceability of changed / new requirements (run 6, all Pass)
| Requirement | Tests |
|---|---|
| FR-02 / AC-03 (switch to the same page) | U-06, U-32, E-03, E-15 |
| FR-03 / AC-04 (English default at `/`, 404 English first) | U-02, U-15, E-01, E-14 |
| FR-04..FR-12 (content on its page) | E-04, E-17, U-27 |
| FR-13, FR-14, NFR-02 (pages, header links, `aria-current`) | U-14, U-29, U-32, E-02, E-11 |
| NFR-01 / AC-05 (every page 320-1920 px) | E-05, E-19 |
| NFR-05, NFR-06 (CSP `font-src 'self'`, font budget) | U-17, U-21, E-06, E-21 |
| NFR-09 (Montserrat, Kazakh letters, no other host) | U-30, E-22, E-06, E-16 |
| NFR-10 (light design, no terminal elements) | U-31, U-23, E-23 |

## 8. Run 7 (cache busting after the redesign upload)

After the redesigned build was uploaded, a browser that had visited the old site still showed the new HTML with the
old dark stylesheet: the host sends `Cache-Control: max-age=2592000` (30 days) for every file (H-03) and
`assets/css/main.css` kept the same URL. A fresh browser got the new CSS (checked: body background
rgb(246, 247, 249)), so the files on the host were correct. Fix: the build links CSS and JS with `?v=<first 10 hex
characters of the file's SHA-256>` (`versionAssets` in `scripts/lib/render.mjs`), and `.htaccess` sends
`Cache-Control: no-cache` for HTML, so a new upload is picked up at once. New unit test U-33 checks the pure helper,
that every CSS/JS link in all 20 built pages carries the hash of the current file, and the `.htaccess` rule.
Result: `npm test` 33/33 (`../evidence/test_unit_run7.log`); `npm run test:e2e` 46/46 (`../evidence/test_e2e_run7.log`).

## 9. Deployed site after iteration 3 (redesign and cache busting, commit 0b50980)

Built with `SITE_URL=https://yernur-sh.infinityfreeapp.com npm run build:deploy` and uploaded with the File Manager.
Checked in a fresh browser: `/` opens `/en/`, the CSS link is `main.css?v=0bbb08b4fc`, body background
rgb(246, 247, 249), font Montserrat, HTML `Cache-Control: no-cache`.

| Run | Log | Tests | Pass | Fail | Notes |
|-----|-----|-------|------|------|-------|
| Deployed 3 (Chrome) | `test_e2e_deployed_run3_chrome.log` | 23 | 22 | 1 | E-14 only (H-01). |
| Deployed 3 (Chromium) | `test_e2e_deployed_run3_chromium.log` | 23 | 20 | 3 | E-14 (H-01); E-02 and E-18 failed with `net::ERR_NETWORK_IO_SUSPENDED` on the test computer (network suspended), not a site result. |
| Deployed 3 (Chromium, E-02 and E-18 again) | `test_e2e_deployed_run3_chromium_E-02_E-18_rerun.log` | 2 | 2 | 0 | Both pass. |

Final deployed result after iteration 3: every check passes in Chrome and Chromium except E-14, which fails only
because of the host limitation H-01. Screenshots: `../evidence/screenshots_deployed_run3/`.

## 10. Run 8 (iteration 4: style, courses, font jump)

Owner feedback (2026-12-05): more style but light and calm (decorated background, gentle animations), three new
completed courses (Calculus, Discrete Mathematics, Linear Algebra, owner statement of 5 December 2026), and a bug:
on opening another page the text first appeared in another font and the layout jumped for 1-2 seconds.

Results (2026-12-06, Node v25.1.0, Google Chrome 158 + Playwright Chromium 159, macOS arm64):

| Suite | Command | Tests | Pass | Fail | Log |
|---|---|---|---|---|---|
| Unit | `npm test` | 37 | 37 | 0 | `../evidence/test_unit_run8.log` |
| Browser | `SHOT_DIR=../evidence/screenshots_run8 npm run test:e2e` | 52 (26 × 2 browsers) | 52 | 0 | `../evidence/test_e2e_run8.log` |
| **Total** | | **89** | **89** | **0** | |

Measured in the final run: 159 one-time animations on 19 pages, the last one ends at most 1720 ms after the page
load started (limit 5000 ms), layout shift <= 0.01 on every page at 1280 and 375 px; worst text contrast on the real
decorated background 5.47:1 (white on the teal button of `/index.html`); h1 and first paragraph move 0.0 px at the
font swap on every page at 1280 and 375 px (the log prints "(undefined)" as the location because no page moved at
all). Screenshots: `../evidence/screenshots_run8/` (94 files, including the reduced-motion Journey page).

Earlier attempt (kept): `../evidence/test_e2e_run8_attempt1.log`, 46/52, 3 failures per browser:
1. **E-26** `/kk/ 375px: p height moves by 30.4 px` (one extra line after the swap). Cause in the code: the first
   fallback faces used one average `size-adjust` per weight, but Montserrat is about 10 % wider than Arial for the
   Kazakh letters and about 6 % narrower for the space, so some paragraphs broke into another number of lines. Fix
   (CSS): own fallback faces (by `unicode-range`) for the Kazakh letters and the space in every weight and, in 400,
   for basic Cyrillic, with widths measured over all site texts and tuned in Chrome so that the paragraphs of all
   18 pages keep their line breaks at 320-1280 px (`docs/design.md` D-12).
2. **E-24** `/kk/education/ 375px: layout shift 0.1080` (source `MAIN.container`, the same value on several pages).
   Two causes in the code: the font swap above, and `site.js` loaded with `defer`, so a first frame could show the
   mobile page links expanded before the script collapsed them (and the menu button appeared later and pushed the
   language switch). Fix: `site.js` runs in the `<head>` without `defer` (it only adds the `js` class there, the
   rest waits for DOMContentLoaded), and `.js .menu-toggle[hidden]` already reserves the button's place.
3. **E-25** `/index.html: 7 text lines found` — an error in the new check, not in the site: it required at least 10
   text lines on every page, but the root fallback page has only a heading, two sentences and three links. The
   check now requires 5 lines there (10 on all other pages); the contrast measurement itself is unchanged.

Not a failure, checked on purpose: a page never shows another language first. Every page is complete HTML in its
own language, the header links and the language switch open the target page directly, nothing is translated at
runtime; E-26 records the first state (DOMContentLoaded) of every new document after each language switch and
header link and finds only the target page in the target language.

### 10.1 Code changes covered
`src/assets/css/main.css` (aurora background, rings, frosted cards / header / footer, decorated timeline, math course
cards, animated header underline, hover lift, one-time entrance animations, reduced-motion and forced-colours rules,
ten metric-matched `"Montserrat Fallback"` faces, `--muted` darkened to `#4b5866`, links in `--accent-strong`),
`scripts/lib/render.mjs` (`FONT_PRELOADS`, `NOT_FOUND_FONTS`, `fontFile`, `fontPreloads`; preloads in every language
page and the 404 page), `src/template.html` (`{{@fontPreloads}}`, `site.js` without `defer`), `src/assets/js/site.js`
(comment), `src/pages/education.html` (three course cards), `src/pages/journey.html` (`section--timeline`),
`src/content/{kk,ru,en}.json` (`courses.mathIntro`, `courses.calculus|discrete|linear.title|text`).

### 10.2 Tests changed (requirement changed; nothing else removed or weakened)
| ID | Change | Why |
|---|---|---|
| U-23 | "no `@keyframes` / animation at all" -> no blinking-cursor keyframes (`blink`, `cursor`, `caret`, `steps()`), no `animation-iteration-count` or `alternate`; `infinite` still forbidden, `.cursor` still forbidden | animations are allowed again (NFR-10 changed); the full animation rules moved to U-35 / E-24 |
| U-27 | course rule: the three old courses still only have the shared intro (unchanged); new: exactly the six course keys, the three new courses with the owner's meaning in each language, one sentence, no numbers, short | FR-06 changed |
| U-30 | the nine-face check now filters the family "Montserrat" (the fallback faces are checked in U-34) | new fallback faces in the same CSS |
| E-17 | the Education page must also show the math intro and the three new courses with their sentences | FR-06 / AC-10 changed |
| E-22 | the face list ignores the ten local "Montserrat Fallback" faces and checks that there are exactly ten of them | new fallback faces |
| E-23 | "no running animation" -> waits until every animation has finished (at most 5 s after the start of the load), then nothing may still run | one-time animations are allowed; WCAG 2.2.2 limit |

### 10.3 New tests
| ID | Covers | What it checks |
|---|---|---|
| U-34 | NFR-09, NFR-06 | every built page preloads exactly `FONT_PRELOADS[lang]` (404: `NOT_FOUND_FONTS`, root fallback page: none) as `<link rel="preload" as="font" type="font/woff2" crossorigin>` before the CSS; each href exists in `assets/fonts/` and is a URL the `@font-face` rules use; Latin on all pages, Cyrillic on kk/ru, Cyrillic-ext on kk; fallback faces: local Arial only, no `url()`, Montserrat's ascent / descent / line gap after `size-adjust`, Kazakh letters wider and space narrower than the base face, base face first; `--font` has the fallback right after Montserrat |
| U-35 | NFR-03, NFR-10, WCAG 2.2.2 | CSS: no `infinite` / `alternate` / iteration count; every `@keyframes` animates only `opacity` / `transform`; every animation uses a declared keyframe, runs once, duration + delay <= 2 s, no `forwards` / `both`; transitions only on transform / opacity / shadow / colours, <= 0.5 s; reduced-motion block switches every animation and transition off for `*`, `::before`, `::after`, no smooth scrolling, no hover lift |
| U-36 | NFR-03, NFR-10 | computed contrast of `--text`, `--muted`, `--accent-strong` on the page colour under every decoration tint and every pair of overlapping tints at full strength, with and without a frosted card or the header: all >= 4.5:1, every background stays light; the decoration layers use only the tint tokens |
| U-37 | FR-06, AC-10, FR-01 | built Education page of every language: six course headings in order, each new course with its sentence under its title, both intros; the course texts appear on no other page |
| E-24 | NFR-03, NFR-10, NFR-06, WCAG 2.2.2 | on all 18 pages + 404 at 1280 and 375 px: every CSS animation runs once, ends <= 5000 ms after the load started and changes only opacity / transform; nothing runs after that; layout shift (CLS) <= 0.01; hover transitions <= 0.5 s on allowed properties, card lifts 3 px, header underline grows; with `prefers-reduced-motion: reduce` no element or pseudo-element has an animation or transition, `document.getAnimations()` is empty, hover moves nothing, no smooth scrolling |
| E-25 | NFR-03, NFR-10, AC-07 | real pixels: every visible text line of `/index.html`, the 18 pages and the 404 (contact with error texts, open mobile menu) at 1280 and 375 px; the text is made transparent, a full-page screenshot is decoded (small PNG decoder with `node:zlib`) and the worst background pixel behind each line must keep >= 4.5:1 (3:1 large text) |
| E-26 | NFR-09, NFR-06, font jump | font responses are held back: before the swap the h1 is drawn with the local fallback (Arial), after the swap with Montserrat, and the h1 and first paragraph boxes move <= 3 px (top and height) on every page at 1280 and 375 px; preload links = font files the page really uses, each font downloaded once, no failed request; after every language switch and header link the first state of the new document is already the target page in the target language and no other page is opened on the way |

### 10.4 Traceability of changed / new requirements (run 8, all Pass)
| Requirement | Tests |
|---|---|
| FR-06 / AC-10 (six courses, owner's sentences, kk/ru/en) | U-27, U-37, E-17, U-05 (same keys) |
| NFR-03 (contrast on the decorated background, no motion > 5 s, reduced motion) | U-35, U-36, E-24, E-25, E-13, E-23 |
| NFR-06 (no layout shift from animations or the font swap) | E-24, E-26 |
| NFR-09 (preloads = fonts used, metric-matched fallback, no other language first) | U-34, E-22, E-26 |
| NFR-10 (light decorated style, gentle animations, no terminal look) | U-23, U-31, U-35, U-36, E-23, E-24 |
| R-01 (documents describe only this site) | review of `AGENTS.md`, `README.md`, `docs/context.md`, `docs/design.md`, `docs/requirements.md` |

## 11. Deployed site after iteration 4 and run 9

Built with `SITE_URL=https://yernur-sh.infinityfreeapp.com npm run build:deploy` (commit 7f4be17) and uploaded with the
File Manager. Checked in a fresh browser: `main.css?v=ce4d846d3a`, font stack starts with Montserrat and
"Montserrat Fallback", light background, HTML `Cache-Control: no-cache`.

| Run | Log | Tests | Pass | Fail | Notes |
|-----|-----|-------|------|------|-------|
| Deployed 4 (Chrome) | `test_e2e_deployed_run4_chrome.log` | 26 | 24 | 2 | E-14 (H-01). E-08: "description error is right under the field" (see below). |
| Deployed 4 (Chromium) | `test_e2e_deployed_run4_chromium.log` | 26 | 1 | 25 | 25 × `page.goto: Timeout 30000ms`: the host stopped answering this computer (H-03). Not a site result. |
| E-08 again (Chrome) and Deployed 5 (Chromium) | `test_e2e_deployed_run4_chrome_E-08_rerun.log`, `test_e2e_deployed_run5_chromium.log` | 26 + 26 | 0 | 0 | All tests cancelled: the host check before the tests timed out. |

H-03 in more detail: after many test requests in a short time, InfinityFree stopped answering requests from this
computer for several hours (both subdomains timed out with `curl` while GitHub answered), but the site opened normally
on a phone on another network at the same time. The deployed runs could therefore not be repeated from this computer.

E-08 cause: the check read the bounding box of the field and of its error message one after the other. On the slow
host the one-time entrance animation (`rise`, about 1 s) of the section was still running, so the two boxes could
come from different frames. This is a measuring error of the test, not a layout defect: both elements move together.
The test now reads both boxes in the same frame with one `getBoundingClientRect` call (also for the warning and the
submit button); the condition itself is unchanged.

Run 9 (local, after this test change): `npm test` 37/37 (`../evidence/test_unit_run9.log`); `npm run test:e2e`
52/52 (`../evidence/test_e2e_run9.log`, screenshots `../evidence/screenshots_run9/`).

### 11.1 Deployed run 6 from another network (phone hotspot), after iteration 4 and run 9

| Run | Log | Tests | Pass | Fail | Notes |
|-----|-----|-------|------|------|-------|
| Deployed 6 (Chrome) | `test_e2e_deployed_run6_chrome.log` | 26 | 25 | 1 | E-14 only (H-01). E-08 passes on the host with the same-frame measurement. |
| Deployed 6 (Chromium) | `test_e2e_deployed_run6_chromium.log` | 26 | 24 | 2 | E-14 (H-01); E-24: "card lifts by 3 px on hover" read `matrix(1, 0, 0, 1, 0, 0)` once. |
| E-24 again (Chromium) | `test_e2e_deployed_run6_chromium_E-24_rerun.log` | 1 | 1 | 0 | Passes; the single failure was a timing effect of the slow host, not a defect. |

Final deployed result after iteration 4: every check passes in Chrome and Chromium except E-14, which fails only because
of the host limitation H-01. Screenshots: `../evidence/screenshots_deployed_run6/`.
