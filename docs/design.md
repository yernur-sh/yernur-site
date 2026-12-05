# T3. Software design

Run 6 (owner review of the deployed site, 2026-12-03): redesigned from a dark one-page "terminal" site to a light,
minimalist multi-page site with Montserrat and English as the default language. Decisions that changed are D-02,
D-05 and the new D-06..D-09 in section 8; the old design is described in the git history (commit `c53913d`).

Iteration 4 (owner feedback, 2026-12-05): more style, still light and calm: a soft "aurora" background, frosted
cards, gentle one-time and hover animations, a decorated timeline (section 11, D-10..D-13); three new completed
courses on the Education page; the visible font swap on page change removed (preload + metric-matched fallback,
D-12).

## 1. Sitemap
```
/                         302 -> /en/  (.htaccess on the host, scripts/serve.mjs locally)
/index.html               fallback if a host ignores the redirect: short English page, link + meta refresh to en/,
                          plain links to kk/ and ru/ (each named in its own language)
├── /en/                  Home        name, lead, freelance text, [Request a project] [GitHub], cards to the pages
│   ├── /en/education/    Education   KBTU, School No. 264 (Kyzylorda); six completed courses (#courses)
│   ├── /en/journey/      Journey     school -> Inofest 2nd place -> KBTU -> freelance -> Synyp.kz -> plans
│   ├── /en/projects/     Projects    Synyp.kz (text only) + features; work on order + [Request a project]
│   ├── /en/life/         Life        hobbies (running, video games, coding); outside study
│   └── /en/contact/      Contact     GitHub link; project-request form (#request)
├── /kk/ ... /kk/contact/ the same six pages in Kazakh
├── /ru/ ... /ru/contact/ the same six pages in Russian
└── /404.html             404 page: English first, then Kazakh and Russian, links to /en/, /kk/, /ru/

Every page: header (name -> home, KK | RU | EN -> same page in that language, page links, menu button < 960 px),
<main>, footer (privacy statement, built note, GitHub, back to top = #top on <body>).
```
Page slugs are the same in every language, so the language switch only changes the first folder. Mermaid version:
`diagrams/sitemap.mmd`.

## 2. Low-fidelity wireframes

### Desktop (>= 960 px), Home
```
+--------------------------------------------------------------------------+
| Shakhar Yernur                                         ( KK  RU [EN] )   |  header (white, sticky),
| [Home]  Education  Journey  Projects  Life  Contact                      |  current page = teal pill
+--------------------------------------------------------------------------+
|                                                    (light grey page)     |
|  ──                                                                      |  short teal bar
|  Shakhar Yernur                                     (h1, Montserrat 700) |
|  I study Information Systems at KBTU, ...                                |
|  I build websites and mobile apps on order.                              |
|  ( Request a project )  ( GitHub )                  teal / outline pills |
|                                                                          |
|  Explore the site                                                        |
|  +-------------------+ +-------------------+ +-------------------+       |  white cards, thin border,
|  | Education ->      | | Journey ->        | | Projects ->       |       |  soft shadow, 14 px radius
|  | KBTU, School ...  | | My path in order  | | Synyp.kz and ...  |       |
|  +-------------------+ +-------------------+ +-------------------+       |
|  +-------------------+ +-------------------+                             |
|  | Life ->           | | Contact ->        |                             |
|  +-------------------+ +-------------------+                             |
+--------------------------------------------------------------------------+
| Privacy: ...   Built by a small Node.js script ...   GitHub  Back to top |  footer (white)
+--------------------------------------------------------------------------+
```

### Desktop, Journey (inner page)
```
| header as above, [Journey] is the current page                           |
|  ──                                                                      |
|  My path                                                                 |
|  From school to today and beyond, in order.                              |
|  o  +--------------------------------------------------------------+     |  mint-teal-lavender line,
|  |  | (done) School No. 264, Kyzylorda                             |     |  haloed dots; one frosted card per
|  |  +--------------------------------------------------------------+     |  step; "done / now / next"
|  o  | (done) 2nd place at Inofest ...                              |     |  as small pills
|  o  | (now)  KBTU ... | (now) Freelance | (now) Synyp.kz           |     |
|  o  | (next) Next: a master's degree abroad                        |     |
```

### Mobile (< 960 px, designed for 320-375 px)
```
+------------------------------+
| Шахар Ернұр  (KK RU EN) [≡]  |  sticky header; [≡] opens the page links
+------------------------------+  (below 26rem the button shows only the icon;
| Басты бет  (current, teal)   |   its label stays the accessible name)
| Білім                        |
| Жолым  ...                   |  <- only while the menu is open
+------------------------------+
| ──                           |
| Шахар Ернұр                  |
| lead text                    |
| ( Жоба сұрау )               |
| ( GitHub )                   |
| +--------------------------+ |
| | Білім ->                 | |  cards in one column
| +--------------------------+ |
| footer                       |
+------------------------------+
```
Without JavaScript the page links are always shown under the name (wrapped), the menu button stays hidden and the
header is not sticky, so it never covers the page.

## 3. Architecture
Static site generated at build time ("build-time i18n").

```
src/content/kk.json ┐
src/content/ru.json ├─> scripts/build.mjs ───────────────> dist/<lang>/index.html          (home)
src/content/en.json ┤   reads files, writes dist/,         dist/<lang>/<page>/index.html   (5 pages)
src/template.html   ┤   copies assets                      dist/index.html  (English fallback for "/")
src/pages/*.html    ┘     │  calls                         dist/404.html
                          v                                dist/.htaccess   (HTTPS, / -> /en/, headers)
                        scripts/lib/render.mjs
                        pure: PAGES, key check, escaping, render, header nav, language switch,
                        hreflang per page, root page, 404, .htaccess
src/assets/ (css/main.css, fonts/*.woff2 + OFL-Montserrat.txt, js/site.js, js/request-form.js) ──copied──> dist/assets/
dist/ ──(FTP / File Manager)──> InfinityFree subdomain over HTTPS
```
- **Build script** (`scripts/build.mjs`): file-system work only. Reads the layout `src/template.html`, the six page
  bodies `src/pages/<id>.html` and the three content files, calls the render functions, writes `dist/` (deleted and
  recreated each build; 18 language pages + root + 404 + `.htaccess`) and copies `src/assets/`. A missing content
  or page file, broken JSON or a missing/empty key stops the build with exit code 1 before `dist/` is touched; an
  unreplaced `{{placeholder}}` in a rendered page also stops it with exit code 1.
- **Render library** (`scripts/lib/render.mjs`): pure functions, no file access: `LANGUAGES`, `DEFAULT_LANG` (en),
  `PAGES` (id + slug), `escapeHtml`, `flattenKeys`, `lookup`, `checkKeys` (every key exists and is non-empty in all
  languages), `render`, `pageById`, `rootPrefix`, `pageLinks`, `alternateLinks` (per page; x-default = English),
  `languageSwitch` (same page in each language), `siteNav` (all pages, `aria-current="page"`), `languagePage`
  (page body inside the layout), `rootPage`, `notFoundPage`, the CSP and the `HTACCESS` text.
- **Templates**: `src/template.html` is the layout (head, skip link, header, `<main>`, footer) with `{{key}}`
  (escaped content) and `{{@name}}` (build-generated HTML/paths) placeholders; the page body is inserted as
  `{{@main}}`. `src/pages/<id>.html` holds each page body. One layout for all pages and languages, so the header,
  footer and metadata are identical everywhere.
- **CSS** (`src/assets/css/main.css`): light theme tokens (CSS custom properties), the nine `@font-face` rules and
  the three local `"Montserrat Fallback"` faces, the decorated background, one-time / hover animations (all off with
  `prefers-reduced-motion`), mobile-first media queries.
- **Font** (`src/assets/fonts/`): Montserrat WOFF2, latin / cyrillic / cyrillic-ext x 400 / 600 / 700, with
  `OFL-Montserrat.txt`.
- **JS** (optional, the content is readable with JS off):
  - `src/assets/js/site.js`: mobile menu toggle; the language switch also keeps a `#fragment` (e.g. `#request`).
  - `src/assets/js/request-form.js`: form validation with localized messages (read from `data-*` attributes
    written by the build) and the pre-filled GitHub issue link. Loaded on every page, it only acts on the contact
    page where the form exists.
- **Local preview** (`scripts/serve.mjs`): small static server for `dist/`, redirects `/` to `/en/` like the
  `.htaccess` (not deployed).
- **Tests**: `node --test` (`tests/*.test.mjs`) for the render functions, the build CLI, the built output, the font
  set-up and the absence of the old terminal look; Playwright with Google Chrome and Playwright's Chromium
  (`tests/e2e/site.e2e.mjs`) for browser behaviour, the font really used and the light design.

Mermaid diagrams: `diagrams/components.mmd` (build and runtime components), `diagrams/sitemap.mmd` (pages and
links), `diagrams/sequence-language-and-request.mmd` (visit, navigation, language switch, request).

## 4. Page / component structure
```
<html lang="xx">
  <head>  charset UTF-8, viewport, CSP <meta>, title + description of the page, color-scheme light,
          hreflang alternates of this page (with SITE_URL), font preloads of this language (iteration 4),
          main.css, site.js, request-form.js
  <body id="top" data-page="<id>">
    SkipLink (#content)
    Header (.site-header, sticky with JS)
      Bar: Logo (name -> home of this language) · LanguageSwitch (KK | RU | EN -> same page) · MenuButton
      PageNav (#site-nav): Home, Education, Journey, Projects, Life, Contact (current: aria-current="page")
    <main id="content">
      home:      Hero (h1 name, lead, freelance, buttons) · Cards "explore the site" (links to the 5 pages)
      education: Intro (h1) · cards KBTU, School (h2) · Courses (#courses, h2 + intro + 3 cards h3; mathematics
                 intro + 3 cards h3 with one sentence each: Calculus, Discrete Mathematics, Linear Algebra)
      journey:   Intro (h1) · Timeline (ordered list, 6 cards h2 with done/now/next tag)
      projects:  Intro (h1) · Synyp.kz card (h2, features h3 + list) · Work on order card (h2, button)
      life:      Intro (h1) · Hobbies card (h2, list) · Outside study card (h2)
      contact:   Intro (h1, GitHub card) · RequestForm (#request, h2): fallback notice, fields,
                 ErrorMessage per field, public-issue warning, StatusMessage (aria-live)
    Footer: PrivacyStatement · built note · GitHub link · back to top
```

## 5. Navigation
- Header on every page with links to all six pages; the current page link has `aria-current="page"` and a soft teal
  background. Desktop (>= 960 px): two rows (name + language switch; page links). Smaller: a menu button
  (`aria-expanded`, `aria-controls="site-nav"`) opens the page links under the bar; Esc closes it and returns focus.
- Any page is at most 2 actions away (desktop 1 click; mobile menu + link). The home page cards and the "Request a
  project" buttons (home, projects) are extra ways in.
- The name (logo) always leads to the home page of the current language.

## 6. Language-switching mechanism
- Each language is a separate pre-rendered folder with the same page slugs: `/kk/journey/`, `/ru/journey/`,
  `/en/journey/`.
- The header switch contains normal links to the same page in each language
  (`<a href="../../ru/journey/" hreflang="ru" lang="ru">RU</a>`); the current language is marked with
  `aria-current="true"`. It works without JavaScript.
- `site.js` additionally keeps a `#fragment` (only `#request` exists as a target): `/en/contact/#request` ->
  `/ru/contact/#request`.
- `<link rel="alternate" hreflang>` tags per page (kk, ru, en and x-default = English) when `SITE_URL` is set;
  `<html lang>` set per folder.
- English is the default: `/` redirects to `/en/` (`.htaccess`: `RewriteRule ^$ https://%{HTTP_HOST}/en/
  [L,R=302]` after the HTTPS rule; `scripts/serve.mjs` the same locally). `dist/index.html` is the fallback if the
  redirect is ignored: an English page with `<meta http-equiv="refresh" content="0; url=en/">` (no script, allowed
  by the CSP), a visible link to `en/` and links to `kk/` (Қазақша) and `ru/` (Русский) marked with their `lang`.
- `/404.html` shows the 404 text in English first, then Kazakh and Russian, with a link to each language's home.
- Checked in iteration 4: a page never shows another language first. Every language page is complete HTML in its
  own language before any script runs, header links and the language switch open the target page directly (no
  redirect, no intermediate page), and nothing is translated at runtime (E-26 records the first state of every new
  document).

## 7. Storage approach
- No database, no server storage; the site itself sets no cookies (the free host may set a technical security cookie).
- Content is stored in version-controlled JSON files (one per language) in the repository; GitHub is the backup.
- Form input stays in the browser only and is not saved.
- Optional (Could): `localStorage` remembers the last chosen language. Not implemented: the site uses no storage.

## 8. Design decisions and trade-offs
| # | Decision | Alternatives | Why | Trade-off |
|---|---|---|---|---|
| D-01 | Build-time translation into `/kk/ /ru/ /en/` folders | Runtime JSON loading with JS | Works without JS, correct `lang` and metadata per URL, fast; a page never shows another language first | Needs a build step; a text change requires rebuild and re-upload |
| D-02 | **(changed in run 6)** Six separate pages per language (Home, Education, Journey, Projects, Life, Contact) from one layout + page bodies | One long page per language (runs 1-5) | Owner feedback: no one-page landing; each topic gets its own URL, title and description; shorter pages on mobile | More files (18 pages); header navigation and the language switch must point to the same page in every language (tested: U-29, U-32, E-02, E-03) |
| D-03 | No framework, hand-written CSS and small JS | Bootstrap / Tailwind / React | Tiny pages, nothing to audit, no unused code, I can explain every line | More CSS to write myself, no ready components |
| D-04 | Form without server delivery (validated in the browser) | PHP mail, third-party form service | InfinityFree free plan has no mail sending; third-party services would receive visitor data | Requests are not delivered automatically; visitor has to send the text via GitHub |
| D-05 | **(changed in run 6)** Light, clean, minimalist theme: `#f6f7f9` page, white cards and header, dark grey `#1f2933` text, ONE teal accent `#0f766e` (darker `#115e59` for text on tints), thin `#e3e7ec` borders, soft shadows, 14 px radius, pill buttons | Dark "terminal / build log" theme (runs 1-5) | Owner feedback: no dark background, no coding look; minimal, smart, modern (context.md style wish) | Teal on white must stay >= 4.5:1 (5.5:1, checked by E-13); white surfaces need borders to separate cards |
| D-06 | **(new in run 6)** Montserrat, self-hosted: latin, cyrillic, cyrillic-ext subsets in 400/600/700 (about 98 KB), `unicode-range` per subset, `font-display: swap`, CSP `font-src 'self'` | Google Fonts CDN; system fonts | Owner's font choice; no third-party request (privacy, CSP stays strict); all Kazakh letters covered (ә ғ қ ң ө ү һ in cyrillic-ext, і ұ in cyrillic) | Font download on the first visit (measured: English pages about 62 KB = latin 400/600/700 + the 600 weight of cyrillic and cyrillic-ext for the language names in the switch; Kazakh pages all nine files, about 98 KB); text shows in the fallback font for a moment (swap; since iteration 4 metric-matched and preloaded, so nothing jumps: D-12) |
| D-07 | **(new in run 6)** `/` opens English: server redirect + English fallback page with meta refresh | Language chooser page (runs 3-5) | Owner feedback: English is the default, no chooser start page | Kazakh / Russian visitors need one click on KK / RU (visible in every header) |
| D-08 | **(new in run 6)** Header with two rows on desktop (name + language switch; page links) and a menu button below 960 px | One row with name, links and switch | DOM order = visual order (name, languages, menu, page links), so keyboard focus order matches what is seen; six links + three languages fit at 960 px in kk/ru/en | The sticky header is about 108 px high on desktop (`scroll-padding-top` keeps focused elements below it, E-12) |
| D-09 | **(new in run 6, changed in iteration 4)** Own visual language: geometric sans-serif (Montserrat), light page, teal accent, rounded cards; no paper or notebook look, ink colours, hand-drawn doodles or handwriting font; build-time i18n, English default, journey timeline and request form | Keep the dark theme | The owner wants a light, calm look; the assignment requires an original site, so design, texts and code are written for this site only | The decoration must stay subtle so that the minimal, readable look and the contrast are kept (D-10) |
| D-10 | **(new in iteration 4)** Decorated background drawn by CSS only: five large blurred radial gradients in mint / sky blue / pale lavender (`--tint-*`) and a few thin teal / lavender rings and dots, as `body::before` / `body::after` behind the content | Background images or SVG files; an animated gradient | No image request, nothing to licence, a few hundred bytes; the tints are so light that every text colour keeps >= 4.5:1 even where two shapes overlap (U-36 computes it, E-25 measures the real pixels) | Large gradients cost some paint time on very old phones; the shapes are static (they do not drift), so the page stays calm |
| D-11 | **(new in iteration 4)** Gentle motion only once or on hover / focus: entrance fade/rise (<= 0.7 s, staggered, all finished about 1.6 s after load), the hero bar and the timeline line draw themselves once, hover lift of cards / buttons (3 px / 2 px), header underline that grows on hover / focus; only `opacity` and `transform` are animated; `animation-fill-mode: backwards`, so the final state is the normal style; `prefers-reduced-motion: reduce` turns every animation and transition off | Looping or scroll-driven animations; JS reveal on scroll (IntersectionObserver) | Nothing moves for more than 5 s (WCAG 2.2.2) and nothing needs a pause button; no layout shift; works without JS; content is visible even if animations never run | Elements further down the page have already finished their entrance when the visitor scrolls there (no scroll reveal) |
| D-12 | **(new in iteration 4)** Font swap without a jump: each page preloads exactly the Montserrat files its language uses (`<link rel="preload" as="font" type="font/woff2" crossorigin>`, `FONT_PRELOADS` in `render.mjs`) and the font stack has a local, metric-matched `"Montserrat Fallback"` (local Arial / Arial Bold, ten faces: per weight one for all characters with `size-adjust` 115.0 / 108.5 / 110.3 %, plus own widths for the Kazakh letters (123.6 / 117.1 / 120.4 %), the space (94.3 / 99.3 / 101.9 %) and, in 400, basic Cyrillic (113.8 %); all with Montserrat's ascent 0.968, descent 0.251, line gap 0 after scaling). Measured in Chrome over all site texts and tuned so that paragraphs keep their line breaks at 320-1280 px | `font-display: block` or `optional`; inline the fonts as base64 | Fonts start downloading with the HTML; while they load the text already has Montserrat's size and line height, so the swap no longer changes line breaks (E-26: h1 and first paragraph move at most 3 px) | Preloads cost the bytes up front even if a page could start without them; systems without Arial skip the fallback faces and use the normal stack; a text change can, rarely, move a line break in the fallback (E-26 would show it). `site.js` now runs in the `<head>` without `defer`, so the collapsed mobile menu is in the first frame (no header jump, E-24 CLS) |
| D-13 | **(new in iteration 4)** Frosted cards and header: semi-transparent white (`rgba(255,255,255,0.72)`, header 0.78) with a thin light border, an inner highlight and `backdrop-filter: blur()` on the sticky header (only where supported) | Opaque white cards (run 6) | The soft background shows through a little, which makes the page feel lighter; contrast is computed on the worst mix | Without `backdrop-filter` the header is simply almost white |

## 9. Reused components and licenses
| Component | Version / source | License | Where |
|---|---|---|---|
| Montserrat font (Copyright 2011 The Montserrat Project Authors) | Fontsource `@fontsource/montserrat` 5.0.19, files `montserrat-{latin,cyrillic,cyrillic-ext}-{400,600,700}-normal.woff2`, unchanged | SIL Open Font License 1.1 (`src/assets/fonts/OFL-Montserrat.txt`, shipped next to the fonts) | `src/assets/fonts/`, `@font-face` rules in `main.css` (run 6) |

No other third-party code, CSS framework, icons or images are reused in the website (the menu icon is drawn with
CSS). Development-only tools (not shipped in `dist/`): Node.js (MIT) and Playwright (Apache-2.0) for tests; Google
Chrome (installed locally) and Playwright's bundled Chromium as test browsers.

## 10. Project-request delivery (implemented)
- A valid project request reaches the owner as a GitHub issue: after validation the form on the Contact page opens
  a pre-filled public issue at `https://github.com/yernur-sh/yernur-site/issues/new` in a new tab and shows a
  localized confirmation with the same link. The site stores nothing; the text goes to GitHub only inside that link.

## Diagrams
- `diagrams/sitemap.mmd` — sitemap: root redirect, six pages per language, header links and language switch (run 6).
- `diagrams/sequence-language-and-request.mmd` — sequence diagram (default English, page navigation, language
  switch to the same page, project request).
- `diagrams/components.mmd` — component diagram (build and runtime).

## 11. Visual style and animation rules (iteration 4)
- **Colours**: page `#f6f7f9`; text `#1f2933`; secondary text `#4b5866`; ONE accent teal `#0f766e` (darker
  `#115e59` for links and text on tints). Soft tints for decoration only: mint `rgba(170,234,210,.8)`, sky blue
  `rgba(184,218,250,.8)`, pale lavender `rgba(218,209,252,.8)`. No dark background anywhere.
- **Background**: blurred light colour shapes ("aurora") and thin geometric rings, drawn with CSS gradients on
  `body::before` / `body::after`; they scroll with the page and never move on their own (one fade-in at load).
  Hidden in forced-colours mode.
- **Surfaces**: frosted semi-transparent cards, header and footer; 14 px radius; thin light border; soft shadow.
- **Journey timeline**: a mint -> teal -> lavender line that draws itself once from the top, dots with a soft halo
  (filled for "now", lavender for "next"), cards that rise in one after another.
- **Education**: the three mathematics course cards have a pale lavender wash at the top.
- **Animation rules** (checked by U-35, E-24): every animation runs once and ends within 5 s of loading (in fact
  about 1.6 s); nothing loops or alternates; only `opacity` and `transform` change (no layout shift, CLS <= 0.01);
  hover / focus transitions last at most 0.5 s; with `prefers-reduced-motion: reduce` every animation and
  transition is off and hover does not move anything; without JavaScript and without animations the page looks the
  same in its final state.
- **Contrast** (U-36, E-25): text keeps >= 4.5:1 (3:1 large text) on the worst point of the decorated background.
- **Not used**: paper or notebook look, ink colours, hand-drawn doodles, handwriting fonts, images from the
  internet, libraries, CDNs.
