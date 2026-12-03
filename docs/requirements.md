# T1. Requirements baseline and Agile plan

Project: personal website of Shakhar Yernur (KBTU, TSIS #01 "Vibe-Coded Personal Website").
Source of facts: `docs/context.md`. Nothing outside that file is published.

Run 6 (owner review of the deployed site, 2026-12-03): the site was redesigned (light minimalist look, Montserrat,
six pages per language, English default). Requirements that changed keep their IDs and are marked
**(changed in run 6)**; new ones are marked **(new in run 6)**.

## 1. Target audience
- KBTU teacher and teaching assistants who grade TSIS #01.
- Classmates and other students who want to see my profile and projects.
- People who may order a mobile app or website from me (freelance clients).
- Future admission committees / employers (master's abroad, career).

## 2. User goals
| Audience | Goal |
|---|---|
| Teacher / TA | Quickly check that all required content exists in kk / ru / en and that the site is responsive and accessible. |
| Student / visitor | Read who I am, what I study, what I build, in their own language. |
| Potential client | See my projects (Synyp.kz) and send a project request without needing my phone or e-mail. |
| Employer / committee | Find GitHub and a short, truthful summary of education and plans. |

## 3. Scope
In scope (changed in run 6):
- Six pages per language (`/kk/`, `/ru/`, `/en/` and `/<lang>/education/`, `/journey/`, `/projects/`, `/life/`,
  `/contact/`): Home (name, lead, freelance text, buttons, cards to the other pages), Education (KBTU, school,
  courses), Journey (timeline: school -> Inofest -> KBTU -> freelance -> Synyp.kz -> plans), Projects (Synyp.kz as
  text, freelance work), Life (hobbies, outside study), Contact (GitHub link, project-request form); privacy
  statement in the footer of every page.
- `/` opens the English home page (English is the default language).
- Header on every page: links to all pages and a language switch to the same page in the other language.
- Light, clean, minimalist design with one teal accent and the self-hosted Montserrat font.
- Small Node.js build (`scripts/build.mjs` for file work, `scripts/lib/render.mjs` for pure rendering) that renders
  every page in the three languages from `src/content/{kk,ru,en}.json`, the layout `src/template.html` and the page
  bodies `src/pages/*.html` into static HTML in `dist/`.
- Unit tests (Node built-in test runner) and browser tests (Playwright + local Chrome and Playwright's Chromium),
  at least 12 tests total.
- Deployment to an InfinityFree free subdomain over HTTPS.

## 4. Constraints
- Hosting: InfinityFree free plan; static files only (no PHP, no database, no e-mail sending used).
- No runtime frameworks or libraries; Node built-in modules only for build and unit tests.
- Content must be readable without JavaScript.
- Only facts from `docs/context.md`; no invented achievements, links, numbers or people.
- Twin rule (changed in run 6): must look and work differently from my twin brother's site: none of its
  sketchbook ideas (warm paper and ink, blue ink, hand-drawn SVG decorations, notebook grid) and no runtime-JSON
  translations.
- Deadline: 06 December 2026, 23:59.
- Do not buy hosting, domain or subscriptions.

## 5. Risks
| ID | Risk | Mitigation |
|---|---|---|
| R-01 | Site looks similar to the twin brother's site -> both fail | Run 6: clean minimalist look (white / light grey, one teal accent, Montserrat, simple cards) with none of the twin's sketchbook ideas; build-time i18n, English default, journey page and request form. |
| R-02 | Bad or machine-like Kazakh / Russian translation | I review every string myself; test checks that no key is missing. |
| R-03 | Oversharing personal data | Content inventory with public / private / omitted classes (see `privacy-ethics.md`). |
| R-04 | InfinityFree limits (no mail, possible downtime, injected ads/scripts on free plan) | Form does not depend on a server; deployed-site checks after upload. |
| R-05 | AI assistant invents facts or adds placeholder text | Content only from context file; review step and test for forbidden words. |
| R-06 | Not enough time before deadline | Two short iterations, MoSCoW priorities. |

## 6. Exclusions
- No login / authentication (not implemented on purpose; nothing private is stored on the site).
- No photos (none supplied).
- No blog, CMS, database, analytics or cookies.
- No server-side e-mail sending.
- No live link to Synyp.kz until the owner confirms the URL (shown as text only).
- No extra languages beyond kk / ru / en.

## 7. Functional requirements
| ID | Requirement |
|---|---|
| FR-01 | The site provides complete Kazakh, Russian and English versions at `/kk/`, `/ru/`, `/en/`, including content, navigation, buttons, validation messages and page metadata (title, description, `lang`). |
| FR-02 | Every page has a visible language switch; switching opens the same page in the other language (and keeps the `#request` anchor on the contact page). **(changed in run 6)** |
| FR-03 | Opening `/` shows the English home page (English is the default language): a server redirect to `/en/`; if a host ignores it, `/index.html` is a short English page with a link and a meta refresh to `en/` (and plain links to `kk/` and `ru/`). The 404 page is English first. **(changed in run 6; was: a language chooser)** |
| FR-04 | The Home page shows an introduction: name, KBTU, major Information Systems, freelance work, buttons (request a project, GitHub) and short cards linking to the other pages. **(changed in run 6)** |
| FR-05 | The Education page shows KBTU (Information Systems) and School No. 264, Kyzylorda. **(changed in run 6)** |
| FR-06 | The Education page lists completed courses (OOP, Computer Networks, Principles of Programming) with the owner's own description: together they taught networking and code structure (no per-course claims). **(changed in run 6)** |
| FR-07 | The Journey page shows a chronological timeline including the Inofest 2nd place (with twin brother), studies, freelance and Synyp.kz, in the same order as before. **(changed in run 6)** |
| FR-08 | The Life page shows hobbies (running, video games, coding) and outside study (hiking, nature with family). **(changed in run 6)** |
| FR-09 | The Projects page shows the Synyp.kz project with its features (the name is plain text, not a link) and the freelance work. **(changed in run 6)** |
| FR-10 | The Journey page shows future plans (master's degree abroad, career growth) as its last item. **(changed in run 6)** |
| FR-11 | The Contact page provides a project-request form (name, project type, short description) with client-side validation and localized error messages. A valid request opens a pre-filled public GitHub issue (`https://github.com/yernur-sh/yernur-site/issues/new`) in a new tab; the visitor reviews and submits it on GitHub. A description of up to 1000 characters (also Cyrillic) is passed in full. |
| FR-12 | The Contact page provides a professional link to GitHub (`https://github.com/yernur-sh`); every page has a short privacy statement in the footer. **(changed in run 6)** |
| FR-13 | The header of every page has links to all six pages; the current page is marked with `aria-current="page"`; on small screens the links are behind a menu button. **(changed in run 6; was: sticky in-page navigation to sections)** |
| FR-14 | The site has six separate pages in each language (Home, Education, Journey, Projects, Life, Contact), all pre-rendered by the build with their own title and description. **(new in run 6)** |

## 8. Non-functional requirements
| ID | Category | Requirement |
|---|---|---|
| NFR-01 | Responsiveness | Layout works without horizontal scroll from 320 px to 1920 px width; navigation collapses on mobile. |
| NFR-02 | Usability | Any page is reachable from any other page in at most 2 actions (desktop: 1 click on the header link; mobile: menu button + link); language switch visible in the header. **(changed in run 6)** |
| NFR-03 | Accessibility | Semantic HTML (header, nav, main, section, footer), one `h1`, labelled form fields, keyboard navigation with visible focus, skip link, text contrast at least 4.5:1, focused elements not hidden by the sticky header, no endless animation (WCAG 2.2 AA). |
| NFR-04 | Privacy | No phone, address, e-mail, grades, IDs, photos, prize amount or third-party names (except twin) on the site; the site itself sets no cookies and uses no trackers or analytics (the free host may set its own technical security cookie). |
| NFR-05 | Security | Site served only over HTTPS; security headers (Content-Security-Policy with `font-src 'self'` since run 6, X-Content-Type-Options, Referrer-Policy, HSTS) in `.htaccess` and the CSP also as `<meta>`; no secrets or absolute local paths in the repository; form input never inserted as HTML; external links use `rel="noopener noreferrer"`. |
| NFR-06 | Performance | Each page under 100 KB (HTML+CSS+JS, no images); the font files together at most 110 KB; no external requests for fonts or scripts. **(changed in run 6: font budget added)** |
| NFR-07 | Maintainability | Content lives in one file per language, separated from templates and CSS; one build command; tests run with one command; README and AGENTS.md describe it. |
| NFR-08 | Compatibility / encoding | UTF-8 everywhere; Kazakh letters (ә, ғ, қ, ң, ө, ұ, ү, һ, і) render correctly in current Chrome, Firefox, Safari and mobile browsers. |
| NFR-09 | Typography | The site font is Montserrat (weights 400, 600, 700), self-hosted from `assets/fonts/` (latin, cyrillic and cyrillic-ext subsets with their `unicode-range`, `font-display: swap`, SIL OFL 1.1 licence shipped); Kazakh letters are drawn with Montserrat; no font request to another host. **(new in run 6)** |
| NFR-10 | Visual design | Light, clean, minimalist: white / very light grey background, dark grey text, one teal accent, generous whitespace, simple cards with thin borders or soft shadows, rounded corners. No terminal / coding elements (command lines, blinking cursor, prompt, monospace text, "./", "error:", "ok:"), no animation, nothing from the twin's sketchbook style. **(new in run 6)** |

## 9. User stories and acceptance criteria

**US-01** As a Kazakh-speaking visitor, I want to read the whole site in Kazakh so that I understand it fully.
- AC-01: Given I open `/kk/`, When the page loads, Then `<html lang="kk">` is set and all headings, navigation, buttons and form messages are in Kazakh.
- AC-02: Given the build runs, When a translation key is missing in any language, Then the build fails with an error.

**US-02** As a visitor, I want to switch language from anywhere so that I do not get lost.
- AC-03: Given I am on `/en/projects/`, When I choose "RU" in the header, Then `/ru/projects/` opens (the same page in Russian); from `/en/contact/#request` the switch opens `/ru/contact/#request` at the form. **(changed in run 6)**
- AC-04: Given I open `/`, When the page loads, Then I see the English home page (`/en/`), and the header offers KK, RU and EN; `/index.html` leads to `/en/` even without the server redirect. **(changed in run 6)**

**US-03** As a mobile visitor, I want the page to fit my phone so that I can read without zooming.
- AC-05: Given a 375 px wide screen, When I open any page in any language, Then there is no horizontal scroll and the menu opens with one tap. **(changed in run 6: every page)**

**US-04** As a keyboard or screen-reader user, I want accessible navigation so that I can use the site without a mouse.
- AC-06: Given I press Tab on page load, When focus moves, Then a "skip to content" link appears first and every interactive element shows a visible focus.
- AC-07: Given an automated accessibility check, When it runs on each language page, Then there are no critical violations.

**US-05** As a potential client, I want to send a project request so that I can order an app or website without needing a phone number.
- AC-08: Given the form is empty, When I press Submit, Then localized error messages appear next to the invalid fields and nothing is sent.
- AC-09: Given all fields are valid, When I press Submit, Then a pre-filled public GitHub issue opens in a new tab and I see a localized confirmation with the same link, so I can review and submit the issue on GitHub.

**US-06** As the teacher, I want to see truthful education, courses, achievements and plans so that I can grade the required content.
- AC-10: Given I open the pages of any language, When I read them, Then KBTU, Information Systems, School No. 264 (Kyzylorda) and the three courses (Education), Inofest 2nd place and plans (Journey) and hobbies (Life) are present. **(changed in run 6)**
- AC-11: Given the built HTML, When a test scans it, Then it contains no forbidden data (phone pattern, e-mail address, prize amount, "lorem", "TODO").

**US-07** As a visitor, I want to see the owner's projects and professional links so that I can check his skills.
- AC-12: Given I open the Projects page, When I read it, Then Synyp.kz and its features are described and its name is not a clickable link on any page. **(changed in run 6)**
- AC-13: Given I click the GitHub link, When it opens, Then it goes to `https://github.com/yernur-sh` in a new tab with `rel="noopener noreferrer"`.

**US-08** As a privacy-aware visitor, I want to know what data the site collects so that I can trust it.
- AC-14: Given I open any page, When I scroll to the footer, Then a short privacy statement says the site itself sets no cookies and uses no trackers or analytics, the free host may set a technical security cookie, and the site does not store form data.

## 10. Prioritized backlog (MoSCoW) and iterations

### Iteration 1 — first working version (target: Checkpoint #03 prototype)
| Item | Covers | Priority |
|---|---|---|
| Content files kk / ru / en from `context.md` | FR-01, FR-04..FR-10 | Must |
| Node build script -> `dist/kk`, `dist/ru`, `dist/en`, root chooser (no redirect) | FR-01, FR-03, NFR-07 | Must |
| Semantic page template with sections + sticky nav | FR-13, NFR-03 | Must |
| Header language switch keeping anchor | FR-02 | Must |
| Dark terminal theme, responsive CSS (replaced by the light theme in run 6) | NFR-01 | Must |
| GitHub link + privacy statement | FR-12, US-08 | Must |
| Project-request form with localized validation | FR-11 | Should |
| First deploy to InfinityFree over HTTPS | NFR-05 | Must |

### Iteration 2 — quality, tests, review fixes (target: Checkpoint #04 and #05)
| Item | Covers | Priority |
|---|---|---|
| Unit tests: missing keys, forbidden data, metadata per language | AC-02, AC-11 | Must |
| Playwright tests: switching, mobile layout, form, keyboard, links | AC-03..AC-08, AC-13 | Must |
| Accessibility check + contrast fixes | NFR-03 | Must |
| Agentic code review and fixes (3 accepted, 1 corrected, 1 rejected) | T7 | Must |
| Translation review by myself, manual test with one other person | FR-01, T6 | Must |
| Traceability table AC -> test -> result | T6 | Must |
| Deployed-site checks (HTTPS, UTF-8, assets) | NFR-05, NFR-08 | Must |
| Timeline reveal animation (respects `prefers-reduced-motion`) — not implemented | UX | Could |
| Remember chosen language on root page (localStorage) — not implemented | UX | Could |
| Extra languages, blog, login | — | Won't |

### Iteration 3 — owner feedback redesign (run 6)
| Item | Covers | Priority |
|---|---|---|
| Light minimalist theme, one teal accent, all terminal elements removed | NFR-10, R-01 | Must |
| Self-hosted Montserrat (latin, cyrillic, cyrillic-ext; 400/600/700; OFL licence; `font-src 'self'`) | NFR-09, NFR-05 | Must |
| `/` opens English (server redirect + fallback page), 404 English first | FR-03, AC-04 | Must |
| Six pages per language, header links with `aria-current="page"`, switch to the same page | FR-02, FR-13, FR-14, NFR-02 | Must |
| Tests updated / added for the new structure (U-29..U-32, E-22, E-23) | all of the above | Must |

### Change log after supervision checkpoints
| Checkpoint | Date | Changes |
|---|---|---|
| #01 Requirements approval | (fill in) | (fill in) |
| #02 Design approval | (fill in) | (fill in) |
| #03 Prototype review | (fill in) | (fill in) |
| #04 Quality review | (fill in) | (fill in) |
| Owner review of the deployed site | 2026-12-03 | Redesign (run 6): light minimalist look, Montserrat, six pages per language, English default; FR-02..FR-13, NFR-02, NFR-05, NFR-06, AC-03..AC-05, AC-10, AC-12, AC-14 changed; FR-14, NFR-09, NFR-10 new. |
