# T3. Software design

## 1. Sitemap
```
/                      language chooser (kk | ru | en)
├── /kk/index.html     one long page in Kazakh
├── /ru/index.html     one long page in Russian
└── /en/index.html     one long page in English

Sections inside every language page (same anchors in all languages):
#about      $ whoami          intro: name, KBTU, Information Systems, freelance
#education  $ cat education   KBTU, School No. 264 (Kyzylorda)
#courses    $ ls courses      OOP, Computer Networks, Principles of Programming
#timeline   $ git log         school -> Inofest 2nd place -> KBTU -> freelance -> Synyp.kz -> plans
#life       $ cat hobbies     running, video games, coding; hiking, nature with family
#projects   $ ls projects     Synyp.kz (text only)
#plans      $ cat plans       master's abroad, career growth
#request    $ ./request.sh    project-request form
#contact    $ cat contact     GitHub link + privacy statement (footer)
```
Section headings look like shell commands, but the real heading text is localized and readable by screen readers
(the `$ command` prefix is decorative, `aria-hidden="true"`).

## 2. Low-fidelity wireframes

### Desktop (>= 960 px)
```
+--------------------------------------------------------------------------+
| ~/yernur  [skip to content]                         [ KK | RU | EN ]       |  header (sticky)
+------------------+-------------------------------------------------------+
| NAV (sticky)     |  $ whoami                                             |
| > about          |  # Shakhar Yernur                                     |
|   education      |  KBTU · Information Systems · apps & websites on order |
|   courses        |  [ request a project ]  [ GitHub ]                    |
|   timeline       |-------------------------------------------------------|
|   life           |  $ git log --reverse                                  |
|   projects       |  o  School No. 264, Kyzylorda                         |
|   plans          |  |                                                    |
|   request        |  o  Inofest, 2nd place (with twin brother)            |
|   contact        |  |                                                    |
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
content/kk.json ┐
content/ru.json ├─> build.mjs (Node, built-in fs/path only) ─> dist/kk/index.html
content/en.json ┘        │   uses src/template.html            dist/ru/index.html
                         │   copies src/style.css, src/form.js  dist/en/index.html
                         └─> checks: same keys in all languages  dist/index.html (chooser)
                                                                 dist/assets/style.css, form.js
dist/ ──(FTP / File Manager)──> InfinityFree subdomain over HTTPS
```
- **Build script** (`build.mjs`): reads the three content files, verifies that every key exists in all languages
  (fails otherwise), escapes all text, fills the template, writes `dist/`.
- **Template** (`src/template.html`): semantic layout with placeholders; one template for all languages, so the
  structure is identical.
- **CSS** (`src/style.css`): dark theme, CSS custom properties, mobile-first media queries.
- **JS** (`src/form.js`, small, optional): mobile menu toggle, localized form validation messages (read from
  `data-*` attributes written by the build), form result. The content is readable with JS off.
- **Tests**: `node --test` for build output (keys, metadata, forbidden data); Playwright + local Chrome for
  browser behaviour.

## 4. Page / component structure
```
<html lang="xx">
  <head>  title, meta description, charset UTF-8, viewport, hreflang alternates
  <body>
    SkipLink
    Header: Logo (~/yernur) · LanguageSwitch · MenuButton (mobile)
    SideNav: links to section anchors
    <main id="content">
      Section about | education | courses | timeline (ordered list) | life | projects | plans
      RequestForm: fields, ErrorMessage per field, StatusMessage (aria-live)
    Footer: GitHub link · PrivacyStatement
```

## 5. Navigation
- Sticky side navigation on desktop, collapsible menu (button with `aria-expanded`) on mobile.
- All navigation is in-page anchors, so every section is at most 2 actions away (open menu, tap link).
- Current section can be highlighted (Could, Iteration 2); without JS the links still work.

## 6. Language-switching mechanism
- Each language is a separate pre-rendered folder: `/kk/`, `/ru/`, `/en/`.
- The header switch contains normal links `<a href="../ru/" hreflang="ru" lang="ru">RU</a>`; the current language
  is marked with `aria-current="true"`.
- To keep the visitor's place, a tiny script adds the current `location.hash` to the switch link on click
  (`/en/#projects` -> `/ru/#projects`). Anchors are identical in all languages. Without JS the switch still opens
  the top of the other language.
- `<link rel="alternate" hreflang>` tags in each head; `<html lang>` set per folder (`kk`, `ru`, `en`).
- Root `/` shows three language links (labels written in their own language).

## 7. Storage approach
- No database, no server storage, no cookies.
- Content is stored in version-controlled JSON files (one per language) in the repository; GitHub is the backup.
- Form input stays in the browser only and is not saved.
- Optional (Could): `localStorage` remembers the last chosen language on the root page; wrapped in try/catch,
  site works without it.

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
(installed locally) as test browser.

## 10. Open question
- How should a valid project request reach the owner? Current plan: show the request text to copy and a link to
  open a new issue on the public GitHub repository. Needs owner confirmation.

## Diagrams
- `diagrams/sequence-language-and-request.mmd` — sequence diagram (language switch + project request).
- `diagrams/components.mmd` — component diagram (build and runtime).
