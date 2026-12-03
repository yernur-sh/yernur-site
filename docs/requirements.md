# T1. Requirements baseline and Agile plan

Project: personal website of Shakhar Yernur (KBTU, TSIS #01 "Vibe-Coded Personal Website").
Source of facts: `docs/context.md`. Nothing outside that file is published.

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
In scope:
- One long page per language (`/kk/`, `/ru/`, `/en/`) with sections: intro, education, courses, timeline
  (school -> Inofest -> KBTU -> freelance -> Synyp.kz -> plans), hobbies and outside study, projects,
  project-request form, contact / professional links, privacy statement.
- Root `/` page that lets the visitor choose a language.
- Language switch on every page, keeping the current section.
- Dark "terminal / build log" theme, minimal, modern.
- Small Node.js build (`scripts/build.mjs` for file work, `scripts/lib/render.mjs` for pure rendering) that renders
  the three languages from `src/content/{kk,ru,en}.json` and `src/template.html` into static HTML in `dist/`.
- Unit tests (Node built-in test runner) and browser tests (Playwright + local Chrome and Playwright's Chromium),
  at least 12 tests total.
- Deployment to an InfinityFree free subdomain over HTTPS.

## 4. Constraints
- Hosting: InfinityFree free plan; static files only (no PHP, no database, no e-mail sending used).
- No runtime frameworks or libraries; Node built-in modules only for build and unit tests.
- Content must be readable without JavaScript.
- Only facts from `docs/context.md`; no invented achievements, links, numbers or people.
- Twin rule: must look and work differently from my twin brother's light, multi-page, runtime-JSON site.
- Deadline: 06 December 2026, 23:59.
- Do not buy hosting, domain or subscriptions.

## 5. Risks
| ID | Risk | Mitigation |
|---|---|---|
| R-01 | Site looks similar to the twin brother's site -> both fail | Different theme (dark terminal), single long page, build-time i18n, different sections and form. |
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
| FR-02 | Every page has a visible language switch; switching keeps the visitor on the same section (anchor). |
| FR-03 | The root page `/` offers a clear choice of the three languages. |
| FR-04 | The page shows an introduction: name, KBTU, major Information Systems, freelance work. |
| FR-05 | The page shows education: KBTU (Information Systems) and School No. 264, Kyzylorda. |
| FR-06 | The page lists completed courses (OOP, Computer Networks, Principles of Programming) with the owner's own description: together they taught networking and code structure (no per-course claims). |
| FR-07 | The page shows a chronological timeline including the Inofest 2nd place (with twin brother), studies, freelance and Synyp.kz. |
| FR-08 | The page shows hobbies (running, video games, coding) and outside study (hiking, nature with family). |
| FR-09 | The page shows the Synyp.kz project with its features; the name is plain text, not a link. |
| FR-10 | The page shows future plans (master's degree abroad, career growth). |
| FR-11 | The page provides a project-request form (name, project type, short description) with client-side validation and localized error messages. A valid request opens a pre-filled public GitHub issue (`https://github.com/yernur-sh/yernur-site/issues/new`) in a new tab; the visitor reviews and submits it on GitHub. A description of up to 1000 characters (also Cyrillic) is passed in full. |
| FR-12 | The page provides a professional link to GitHub (`https://github.com/yernur-sh`) and a short privacy statement. |
| FR-13 | A sticky in-page navigation lets the visitor jump to each section. |

## 8. Non-functional requirements
| ID | Category | Requirement |
|---|---|---|
| NFR-01 | Responsiveness | Layout works without horizontal scroll from 320 px to 1920 px width; navigation collapses on mobile. |
| NFR-02 | Usability | Any section is reachable in at most 2 actions (click/tap) from the top of the page; language switch visible in header. |
| NFR-03 | Accessibility | Semantic HTML (header, nav, main, section, footer), one `h1`, labelled form fields, keyboard navigation with visible focus, skip link, text contrast at least 4.5:1, focused elements not hidden by the sticky header, no endless animation (WCAG 2.2 AA). |
| NFR-04 | Privacy | No phone, address, e-mail, grades, IDs, photos, prize amount or third-party names (except twin) on the site; the site itself sets no cookies and uses no trackers or analytics (the free host may set its own technical security cookie). |
| NFR-05 | Security | Site served only over HTTPS; security headers (Content-Security-Policy, X-Content-Type-Options, Referrer-Policy, HSTS) in `.htaccess` and the CSP also as `<meta>`; no secrets or absolute local paths in the repository; form input never inserted as HTML; external links use `rel="noopener noreferrer"`. |
| NFR-06 | Performance | Each language page under 100 KB (HTML+CSS+JS, no images); no external requests for fonts or scripts. |
| NFR-07 | Maintainability | Content lives in one file per language, separated from templates and CSS; one build command; tests run with one command; README and AGENTS.md describe it. |
| NFR-08 | Compatibility / encoding | UTF-8 everywhere; Kazakh letters (ә, ғ, қ, ң, ө, ұ, ү, һ, і) render correctly in current Chrome, Firefox, Safari and mobile browsers. |

## 9. User stories and acceptance criteria

**US-01** As a Kazakh-speaking visitor, I want to read the whole site in Kazakh so that I understand it fully.
- AC-01: Given I open `/kk/`, When the page loads, Then `<html lang="kk">` is set and all headings, navigation, buttons and form messages are in Kazakh.
- AC-02: Given the build runs, When a translation key is missing in any language, Then the build fails with an error.

**US-02** As a visitor, I want to switch language from anywhere so that I do not get lost.
- AC-03: Given I am on `/en/#projects`, When I choose "RU" in the header, Then `/ru/#projects` opens at the same section.
- AC-04: Given I open `/`, When the page loads, Then I see three clearly labelled language links.

**US-03** As a mobile visitor, I want the page to fit my phone so that I can read without zooming.
- AC-05: Given a 375 px wide screen, When I open any language page, Then there is no horizontal scroll and the menu opens with one tap.

**US-04** As a keyboard or screen-reader user, I want accessible navigation so that I can use the site without a mouse.
- AC-06: Given I press Tab on page load, When focus moves, Then a "skip to content" link appears first and every interactive element shows a visible focus.
- AC-07: Given an automated accessibility check, When it runs on each language page, Then there are no critical violations.

**US-05** As a potential client, I want to send a project request so that I can order an app or website without needing a phone number.
- AC-08: Given the form is empty, When I press Submit, Then localized error messages appear next to the invalid fields and nothing is sent.
- AC-09: Given all fields are valid, When I press Submit, Then a pre-filled public GitHub issue opens in a new tab and I see a localized confirmation with the same link, so I can review and submit the issue on GitHub.

**US-06** As the teacher, I want to see truthful education, courses, achievements and plans so that I can grade the required content.
- AC-10: Given I open any language page, When I read it, Then KBTU, Information Systems, School No. 264 (Kyzylorda), the three courses, Inofest 2nd place, hobbies and plans are present.
- AC-11: Given the built HTML, When a test scans it, Then it contains no forbidden data (phone pattern, e-mail address, prize amount, "lorem", "TODO").

**US-07** As a visitor, I want to see the owner's projects and professional links so that I can check his skills.
- AC-12: Given I open the projects section, When I read it, Then Synyp.kz and its features are described and its name is not a clickable link.
- AC-13: Given I click the GitHub link, When it opens, Then it goes to `https://github.com/yernur-sh` in a new tab with `rel="noopener noreferrer"`.

**US-08** As a privacy-aware visitor, I want to know what data the site collects so that I can trust it.
- AC-14: Given I open any language page, When I scroll to the footer, Then a short privacy statement says the site itself sets no cookies and uses no trackers or analytics, the free host may set a technical security cookie, and the site does not store form data.

## 10. Prioritized backlog (MoSCoW) and iterations

### Iteration 1 — first working version (target: Checkpoint #03 prototype)
| Item | Covers | Priority |
|---|---|---|
| Content files kk / ru / en from `context.md` | FR-01, FR-04..FR-10 | Must |
| Node build script -> `dist/kk`, `dist/ru`, `dist/en`, root chooser (no redirect) | FR-01, FR-03, NFR-07 | Must |
| Semantic page template with sections + sticky nav | FR-13, NFR-03 | Must |
| Header language switch keeping anchor | FR-02 | Must |
| Dark terminal theme, responsive CSS | NFR-01 | Must |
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

### Change log after supervision checkpoints
| Checkpoint | Date | Changes |
|---|---|---|
| #01 Requirements approval | (fill in) | (fill in) |
| #02 Design approval | (fill in) | (fill in) |
| #03 Prototype review | (fill in) | (fill in) |
| #04 Quality review | (fill in) | (fill in) |
