# yernur-site

Personal website of Shakhar Yernur (KBTU, Information Systems) in Kazakh, Russian and English.
KBTU Software Engineering, TSIS #01 "Vibe-Coded Personal Website".

- Six pages in each language: Home, Education, Journey, Projects, Life and Contact, at `/<lang>/`,
  `/<lang>/education/`, `/<lang>/journey/`, `/<lang>/projects/`, `/<lang>/life/`, `/<lang>/contact/` for
  `kk`, `ru` and `en`. English is the default: `/` opens `/en/`.
- Light, calm design: very light grey page with a soft "aurora" of blurred mint, sky-blue and pale-lavender shapes
  and a few thin rings (CSS only, no images), frosted semi-transparent cards, dark grey text, one teal accent,
  rounded corners, the Montserrat font (self-hosted).
- Gentle animations: content fades and rises in once when a page opens (all done after about 1.6 s), the Journey
  timeline line draws itself once, cards and buttons lift slightly on hover, header links get a growing underline on
  hover / focus. Nothing loops; with "reduce motion" switched on in the system every animation and transition is
  off; the page is complete without JavaScript and without animations.
- No font jump between pages: each page preloads the Montserrat files of its language, and a metric-matched local
  fallback face keeps line breaks the same while the font loads.
- Header on every page: links to all six pages (the current one has `aria-current="page"`), a KK | RU | EN switch
  that opens the same page in the other language, and a menu button on small screens.
- Languages are pre-rendered at build time by a small Node.js script, so the content is readable without JavaScript.
- No frameworks, no dependencies, no CDNs, no requests to other hosts (the font files are served by the site
  itself); the site itself sets no cookies and uses no trackers or analytics (the free host may add its own
  technical security cookie).

## Requirements
Node.js 20 or newer. Nothing to install for the build and the unit tests (`npm install` is not needed).
The browser tests need Playwright, which is not a project dependency (see below).

## Commands
```sh
npm run build   # render src/ into dist/ (local build: no hreflang links)
SITE_URL=https://example.infinityfreeapp.com npm run build:deploy   # deploy build, fails without SITE_URL
npm run serve   # preview dist/ at http://127.0.0.1:8080/ ("/" redirects to /en/; PORT=3000 npm run serve to change)
npm test        # unit tests: node --test tests/*.test.mjs
npm run test:e2e  # build, then browser tests (Playwright, see tests/e2e/site.e2e.mjs for variables)
```
`hreflang` alternate links are written only when `SITE_URL` is set, and then as absolute URLs (search engines
ignore relative ones). Always upload a `build:deploy` build. The unit tests build into a temporary folder, so
`npm test` never overwrites `dist/`.

### Browser tests and Playwright
`tests/e2e/site.e2e.mjs` loads Playwright like this:
- `PLAYWRIGHT_MODULE` set: that module is imported, e.g. a Playwright copy outside this project:
  `PLAYWRIGHT_MODULE=/path/to/node_modules/playwright/index.mjs npm run test:e2e`
- not set: the normal `playwright` package is imported, e.g. after `npm install --no-save playwright`.

Other variables: `BASE_URL` (test a deployed copy instead of the local server), `SHOT_DIR` (screenshots, default
`tests/output/`, git-ignored), `BROWSERS=chrome,chromium`, `CHROMIUM_PATH`.

## Structure
```
src/content/{kk,ru,en}.json   every visible string, per language (identical key structure)
src/template.html             page layout: head, skip link, header (name, KK|RU|EN, menu button, page links),
                              <main>, footer; the page body goes into {{@main}}
src/pages/<page>.html         body of each page: home, education, journey, projects, life, contact
src/assets/css/main.css       light theme, decorated background, animations (off with reduced motion), layout
                              (mobile-first), the @font-face rules and the metric-matched fallback faces
src/assets/fonts/             Montserrat WOFF2 files (latin, cyrillic, cyrillic-ext x 400/600/700) and
                              OFL-Montserrat.txt (SIL Open Font License 1.1)
src/assets/js/site.js         mobile menu + language switch keeps a #fragment such as #request (optional)
src/assets/js/request-form.js project-request form: validation + pre-filled GitHub issue (optional)
scripts/build.mjs             build: reads src/, writes dist/, copies assets (file-system work only)
scripts/lib/render.mjs        pure render functions: key check, HTML escaping, template render, page list,
                              header navigation, language switch, font preloads, root page, 404 page, .htaccess text
scripts/serve.mjs             local static server for dist/ ("/" -> "/en/" like the .htaccess)
docs/                         requirements, design, privacy, testing, diagrams
tests/                        unit tests (*.test.mjs) and browser tests (e2e/site.e2e.mjs)
dist/                         build output (git-ignored), upload this folder to the host
```

## Build output
```
dist/index.html                fallback for "/" if a host ignores the redirect: short English page with a link and
                               a meta refresh to en/, plus links to kk/ and ru/
dist/kk|ru|en/index.html       home page of each language
dist/kk|ru|en/<page>/index.html education, journey, projects, life, contact: correct <html lang>, own title and
                               description, hreflang links to the same page in the other languages (with SITE_URL)
dist/404.html                  404 page: English first, then Kazakh and Russian
dist/.htaccess                 force HTTPS, "/" -> "/en/", security headers (CSP, nosniff, Referrer-Policy, HSTS),
                               UTF-8, font/woff2 type, custom 404
dist/assets/                   CSS, JS and fonts
```

## Project-request form
The visitor fills name (or nickname), project type and a short description. After validation in the browser,
the form opens a pre-filled **public** issue at `https://github.com/yernur-sh/yernur-site/issues/new`; the visitor
reviews and submits it on GitHub. The site itself stores nothing and has no server of its own; the typed text
goes only to GitHub, inside the address of the issue link that opens (so it reaches GitHub even if the visitor
never submits the issue). The form says this, and a warning next to the button says the request will be public
and must not contain personal data.

## Deployment
Run `SITE_URL=https://<subdomain> npm run build:deploy`, then upload the contents of `dist/` (including
`.htaccess`) to `htdocs/` on the InfinityFree subdomain. Every page also carries the Content-Security-Policy as a
`<meta>` tag, in case the host ignores the `.htaccess` headers.

## Font
The site uses **Montserrat** (Copyright 2011 The Montserrat Project Authors), taken from the Fontsource package
`@fontsource/montserrat` 5.0.19 and licensed under the **SIL Open Font License 1.1**. Only the latin, cyrillic and
cyrillic-ext subsets in weights 400, 600 and 700 are shipped (`src/assets/fonts/`, about 98 KB together); the
licence text is next to them as `OFL-Montserrat.txt`. The files are served by the site itself: no Google Fonts or
other CDN request, and the CSP allows fonts only from the site (`font-src 'self'`). The `@font-face` rules in
`main.css` use the subsets' `unicode-range` and `font-display: swap`, so a page loads only the subsets it needs.
The Kazakh letters ә ғ қ ң ө ү һ are in cyrillic-ext, і and ұ in cyrillic.

Every page preloads exactly the files its language uses (`<link rel="preload" as="font" type="font/woff2"
crossorigin>`; Latin on all pages, Cyrillic on Russian and Kazakh pages, Cyrillic-ext on Kazakh pages, list
`FONT_PRELOADS` in `scripts/lib/render.mjs`). While Montserrat loads, the text uses `"Montserrat Fallback"`: the
local Arial with `size-adjust`, `ascent-override`, `descent-override` and `line-gap-override` set to Montserrat's
measurements, so the swap does not move the text.

## License
Code and texts: MIT, see `LICENSE`. Font: SIL Open Font License 1.1, see `src/assets/fonts/OFL-Montserrat.txt`.
