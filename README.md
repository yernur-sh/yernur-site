# yernur-site

Personal website of Shakhar Yernur (KBTU, Information Systems) in Kazakh, Russian and English.
KBTU Software Engineering, TSIS #01 "Vibe-Coded Personal Website".

- One long page per language: `/kk/`, `/ru/`, `/en/` (dark "terminal / build log" theme, chronological timeline).
- Languages are pre-rendered at build time by a small Node.js script, so the content is readable without JavaScript.
- No frameworks, no dependencies, no web fonts, no CDNs, no cookies, no trackers.

## Requirements
Node.js 20 or newer. Nothing to install (`npm install` is not needed).

## Commands
```sh
npm run build   # render src/ into dist/
npm run serve   # preview dist/ at http://127.0.0.1:8080/  (PORT=3000 npm run serve to change)
npm test        # unit tests: node --test tests/*.test.mjs
```
Optional: `SITE_URL=https://example.infinityfreeapp.com npm run build` writes absolute `hreflang` URLs.

## Structure
```
src/content/{kk,ru,en}.json   every visible string, per language (identical key structure)
src/template.html             one semantic page template with {{placeholders}}
src/assets/css/main.css       theme and layout (mobile-first)
src/assets/js/site.js         mobile menu + language switch keeps the current #section (optional)
src/assets/js/request-form.js project-request form: validation + pre-filled GitHub issue (optional)
scripts/build.mjs             build: key check, HTML escaping, render, copy assets
scripts/serve.mjs             local static server for dist/
docs/                         requirements, design, privacy, diagrams
dist/                         build output (git-ignored), upload this folder to the host
```

## Build output
```
dist/index.html      redirects to /kk/ (meta refresh) and links to all three languages
dist/kk|ru|en/       language pages with correct <html lang>, title, description, hreflang links
dist/404.html        translated 404 page (all three languages)
dist/.htaccess       force HTTPS, UTF-8, custom 404
dist/assets/         CSS and JS
```

## Project-request form
The visitor fills name (or nickname), project type and a short description. After validation in the browser,
the form opens a pre-filled **public** issue at `https://github.com/yernur-sh/yernur-site/issues/new`; the visitor
reviews and submits it on GitHub. The site itself stores and sends nothing. A warning next to the button says
the request will be public and must not contain personal data.

## Deployment
Upload the contents of `dist/` (including `.htaccess`) to `htdocs/` on the InfinityFree subdomain.

## License
MIT, see `LICENSE`.
