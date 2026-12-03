# yernur-site

Personal website of Shakhar Yernur (KBTU, Information Systems) in Kazakh, Russian and English.
KBTU Software Engineering, TSIS #01 "Vibe-Coded Personal Website".

- One long page per language: `/kk/`, `/ru/`, `/en/` (dark "terminal / build log" theme, chronological timeline).
- Languages are pre-rendered at build time by a small Node.js script, so the content is readable without JavaScript.
- No frameworks, no dependencies, no web fonts, no CDNs; the site itself sets no cookies and uses no trackers or
  analytics (the free host may add its own technical security cookie).

## Requirements
Node.js 20 or newer. Nothing to install for the build and the unit tests (`npm install` is not needed).
The browser tests need Playwright, which is not a project dependency (see below).

## Commands
```sh
npm run build   # render src/ into dist/ (local build: no hreflang links)
SITE_URL=https://example.infinityfreeapp.com npm run build:deploy   # deploy build, fails without SITE_URL
npm run serve   # preview dist/ at http://127.0.0.1:8080/  (PORT=3000 npm run serve to change)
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
src/template.html             one semantic page template with {{placeholders}}
src/assets/css/main.css       theme and layout (mobile-first)
src/assets/js/site.js         mobile menu + language switch keeps the current #section (optional)
src/assets/js/request-form.js project-request form: validation + pre-filled GitHub issue (optional)
scripts/build.mjs             build: reads src/, writes dist/, copies assets (file-system work only)
scripts/lib/render.mjs        pure render functions: key check, HTML escaping, template render, language
                              switch, root chooser, 404 page, .htaccess text
scripts/serve.mjs             local static server for dist/
docs/                         requirements, design, privacy, testing, diagrams
tests/                        unit tests (*.test.mjs) and browser tests (e2e/site.e2e.mjs)
dist/                         build output (git-ignored), upload this folder to the host
```

## Build output
```
dist/index.html      language chooser: three labelled links, texts in kk/ru/en, no automatic redirect
dist/kk|ru|en/       language pages with correct <html lang>, title, description, hreflang links
dist/404.html        translated 404 page (all three languages)
dist/.htaccess       force HTTPS, security headers (CSP, nosniff, Referrer-Policy, HSTS), UTF-8, custom 404
dist/assets/         CSS and JS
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

## License
MIT, see `LICENSE`.
