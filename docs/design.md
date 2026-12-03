# T3. Software design

## 1. Sitemap
```
/                      language chooser (kk | ru | en), every text in all three languages, no automatic redirect
├── /kk/index.html     one long page in Kazakh
├── /ru/index.html     one long page in Russian
├── /en/index.html     one long page in English
└── /404.html          404 page, text in all three languages

Sections inside every language page, in page order (same anchors in all languages; 7 nav links):
#about      $ whoami              intro: name, KBTU, Information Systems, freelance
#education  $ cat education.txt   KBTU, School No. 264 (Kyzylorda)
#timeline   $ git log --reverse   school -> Inofest 2nd place -> KBTU -> freelance -> Synyp.kz -> plans (last item)
#courses    $ ls courses/         OOP, Computer Networks, Principles of Programming
#projects   $ ls projects/        Synyp.kz (text only), freelance work
#life       $ cat hobbies.txt     running, video games, coding; hiking, nature with family
#contact    $ cat contact.txt     GitHub link
  #request  $ ./request.sh        project-request form (inside #contact, not a nav link)
Footer: privacy statement, GitHub link, "back to top" (#top = <body>)
```
Plans have no own section: they are the last timeline item ("next"). The `$ command` text comes from the `cmd.*`
keys (same in all languages).
Section headings look like shell commands, but the real heading text is localized and readable by screen readers
(the `$ command` prefix is decorative, `aria-hidden="true"`).

## 2. Low-fidelity wireframes

### Desktop (>= 960 px)
```
+--------------------------------------------------------------------------+
| ~/yernur  [skip to content]                         [ KK | RU | EN ]       |  header (sticky)
+------------------+-------------------------------------------------------+
| NAV (sticky)     |  $ whoami                                             |
| ./about          |  # Shakhar Yernur                                     |
| ./education      |  KBTU · Information Systems · apps & websites on order |
| ./timeline       |  [ request a project ]  [ GitHub ]                    |
| ./courses        |-------------------------------------------------------|
| ./projects       |  $ git log --reverse                                  |
| ./life           |  o  School No. 264, Kyzylorda                         |
| ./contact        |  |                                                    |
|                  |  o  Inofest, 2nd place (with twin brother)            |
|                  |  |                                                    |
|                  |  o  KBTU, Information Systems                         |
|                  |  o  Freelance: mobile apps and websites               |
|                  |  o  Synyp.kz                                          |
|                  |  o  Next: master's abroad                             |
|                  |-------------------------------------------------------|
|                  |  $ ./request.sh                                       |
|                  |  name    [______________]                             |
|                  |  type    [ website  v ]                               |
|                  |  details [______________]                             |
|                  |  [ submit ]   error text here                         |
+------------------+-------------------------------------------------------+
| footer: GitHub · privacy statement · built with Node, no trackers        |
+--------------------------------------------------------------------------+
```

### Mobile (< 960 px, designed for 360-375 px)
```
+------------------------------+
| ~/yernur   [KK|RU|EN]  [≡]   |  sticky header, ≡ opens nav
+------------------------------+
| $ whoami                     |
| # Shakhar Yernur             |
| KBTU · Information Systems   |
| [request a project]          |
| [GitHub]                     |
|------------------------------|
| $ git log                    |
| o School No. 264             |
| o Inofest, 2nd place         |
| o KBTU                       |
| o ...                        |
|------------------------------|
| $ ./request.sh               |
| name    [__________]         |
| type    [________ v]         |
| details [__________]         |
| [ submit ]                   |
|------------------------------|
| footer: GitHub · privacy     |
+------------------------------+
```

## 3. Architecture
Static site generated at build time ("build-time i18n").

```
src/content/kk.json ┐
src/content/ru.json ├─> scripts/build.mjs ─────────────> dist/kk/index.html
src/content/en.json ┤   reads files, writes dist/,       dist/ru/index.html
src/template.html   ┘   copies assets                    dist/en/index.html
                          │  calls                       dist/index.html   (language chooser)
                          v                              dist/404.html
                        scripts/lib/render.mjs           dist/.htaccess
                        pure: key check, escaping,
                        render, switch, chooser, 404
src/assets/ (css/main.css, js/site.js, js/request-form.js) ──copied──> dist/assets/
dist/ ──(FTP / File Manager)──> InfinityFree subdomain over HTTPS
```
- **Build script** (`scripts/build.mjs`): file-system work only. Reads `src/template.html` and the three content
  files, calls the render functions, writes `dist/` (deleted and recreated each build) and copies `src/assets/`.
  A missing content file, broken JSON or a missing/empty key stops the build with exit code 1 before `dist/` is
  touched; an unreplaced `{{placeholder}}` in a rendered page also stops it with exit code 1.
- **Render library** (`scripts/lib/render.mjs`): pure functions, no file access: `LANGUAGES`, `escapeHtml`,
  `flattenKeys`, `lookup`, `checkKeys` (every key exists and is non-empty in all languages), `render`,
  `alternateLinks`, `languageSwitch`, `languagePage`, `rootPage`, `notFoundPage` and the `HTACCESS` text.
- **Template** (`src/template.html`): semantic layout with `{{key}}` (escaped content) and `{{@name}}`
  (build-generated HTML) placeholders; one template for all languages, so the structure is identical.
- **CSS** (`src/assets/css/main.css`): dark theme, CSS custom properties, mobile-first media queries.
- **JS** (optional, the content is readable with JS off):
  - `src/assets/js/site.js`: mobile menu toggle; the language switch keeps the current `#section`.
  - `src/assets/js/request-form.js`: form validation with localized messages (read from `data-*` attributes
    written by the build) and the pre-filled GitHub issue link.
- **Local preview** (`scripts/serve.mjs`): small static server for `dist/` (not deployed).
- **Tests**: `node --test` (`tests/*.test.mjs`) for the render functions, the build CLI and the built output;
  Playwright with Google Chrome and Playwright's Chromium (`tests/e2e/site.e2e.mjs`) for browser behaviour.

## 4. Page / component structure
```
<html lang="xx">
  <head>  charset UTF-8, viewport, title, meta description, hreflang alternates, CSS, site.js, request-form.js
  <body id="top">
    SkipLink
    Header: Logo (~/yernur) · LanguageSwitch (KK | RU | EN) · MenuButton (shown with JS below 960 px)
    SideNav (#site-nav): links to the 7 section anchors
    <main id="content">
      Section about | education | timeline (ordered list) | courses | projects | life | contact
        contact > RequestForm (#request): fallback notice, fields, ErrorMessage per field, warning,
                                          StatusMessage (aria-live)
    Footer: PrivacyStatement · built note · GitHub link · back to top
```

## 5. Navigation
- Sticky side navigation on desktop, collapsible menu (button with `aria-expanded`) on mobile.
- All navigation is in-page anchors, so every section is at most 2 actions away (open menu, tap link).
- Current section highlighting (Could, Iteration 2) is not implemented; without JS the links still work.

## 6. Language-switching mechanism
- Each language is a separate pre-rendered folder: `/kk/`, `/ru/`, `/en/`.
- The header switch contains normal links `<a href="../ru/" hreflang="ru" lang="ru">RU</a>`; the current language
  is marked with `aria-current="true"`.
- To keep the visitor's place, a tiny script adds the current `location.hash` to the switch link on click
  (`/en/#projects` -> `/ru/#projects`). Anchors are identical in all languages. Without JS the switch still opens
  the top of the other language.
- `<link rel="alternate" hreflang>` tags in each head; `<html lang>` set per folder (`kk`, `ru`, `en`).
- Root `/` is a small language-chooser page, not a redirect: the heading, the "choose a language" line and one
  short description per link are shown in all three languages (each with its own `lang`), and the three links
  are labelled in their own language (Қазақша, Русский, English). Every language page keeps the header switch.
- `/404.html` shows the 404 text in all three languages with a link to each language page.

## 7. Storage approach
- No database, no server storage; the site itself sets no cookies (the free host may set a technical security cookie).
- Content is stored in version-controlled JSON files (one per language) in the repository; GitHub is the backup.
- Form input stays in the browser only and is not saved.
- Optional (Could): `localStorage` remembers the last chosen language on the root page. Not implemented: the site
  uses no storage.

## 8. Design decisions and trade-offs
| # | Decision | Alternatives | Why | Trade-off |
|---|---|---|---|---|
| D-01 | Build-time translation into `/kk/ /ru/ /en/` folders | Runtime JSON loading with JS (the twin's approach) | Works without JS, correct `lang` and metadata per URL, fast, clearly different from the twin's site | Needs a build step; a text change requires rebuild and re-upload |
| D-02 | One long page per language with timeline | Multi-page site | Short content, simple navigation, easy language switch with anchors, differs from the twin | Long scroll on mobile; mitigated by sticky menu and skip link |
| D-03 | No framework, hand-written CSS and small JS | Bootstrap / Tailwind / React | Tiny pages, nothing to audit, no unused code, I can explain every line | More CSS to write myself, no ready components |
| D-04 | Form without server delivery (validated in the browser) | PHP mail, third-party form service | InfinityFree free plan has no mail sending; third-party services would receive visitor data | Requests are not delivered automatically; visitor has to send the text via GitHub |
| D-05 | Dark terminal theme | Light theme | Owner's wish (minimal, smart, modern) and twin rule | Must check contrast carefully (NFR-03) |

## 9. Reused components and licenses
None. No third-party code, CSS framework, fonts, icons or images are reused in the website.
Development-only tools (not shipped in `dist/`): Node.js (MIT) and Playwright (Apache-2.0) for tests; Google Chrome
(installed locally) and Playwright's bundled Chromium as test browsers.

## 10. Project-request delivery (implemented)
- A valid project request reaches the owner as a GitHub issue: after validation the form opens a pre-filled public
  issue at `https://github.com/yernur-sh/yernur-site/issues/new` in a new tab and shows a localized confirmation
  with the same link. The site stores nothing; the text goes to GitHub only inside that link.

## Diagrams
- `diagrams/sequence-language-and-request.mmd` — sequence diagram (language switch + project request).
- `diagrams/components.mmd` — component diagram (build and runtime).
