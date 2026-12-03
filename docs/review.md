# Agentic code review — my decisions

The review was done by an AI agent in Claude Code (model Claude Opus 5.5) with a review-only prompt (exchange E6 in
the AI evidence). I checked the important findings myself before deciding.

## My verification

| Finding | How I checked | What I saw |
|---|---|---|
| R-01 | `grep -rn "Content-Security\|Header " src scripts` | Nothing found: no CSP, no security headers. Confirmed. |
| R-03 | Node script: `buildIssueUrl` with a 1000-letter Kazakh description | URL 5222 characters, only **799 of 1000** letters kept. Confirmed. |
| R-04 | `grep -n infinite main.css` | `animation: blink 1.1s steps(1) infinite;` on line 220. Confirmed. |
| R-12 | Read kk.json line 94 | "Бағдарламалау негіздері" = "basics", not "principles". Confirmed. |
| R-05, R-06, R-07, R-08, R-10, R-11 | Read the quoted lines in CSS / template / render.mjs / tests | Code matches the review. |
| R-02, R-09 | Depend on the live host | To be checked after deployment. |
| X-01 (mine) | `grep -rl` for the local user name | Found in `tests/e2e/site.e2e.mjs` (absolute Playwright path). Not reported by the reviewer. |

## Decisions

| ID | Severity | Decision | Reason / what will be done |
|---|---|---|---|
| R-01 | Medium | **Accepted** | Security headers in `.htaccess` plus the same CSP as a `<meta>` tag (without `frame-ancestors`), unit test for both. |
| R-02 | Medium | **Corrected** | I cannot confirm the hosting cookie before deploy, so the text will say only what is true in both cases: the site itself sets no cookies and has no trackers; the free host may set a technical security cookie. |
| R-03 | Medium | **Accepted** | Option (a): raise the URL limit to 8000 so a 1000-character Cyrillic description is never cut; U-13 now asserts no truncation at the maximum length. |
| R-04 | Medium | **Accepted** | Cursor blinks 4 times and stops visible (WCAG 2.2.2). |
| R-05 | Medium | **Accepted** | `scroll-padding-top` on `html`; e2e check that the focused element is not under the header. NFR-03 changed to WCAG 2.2 AA. |
| R-06 | Low | **Accepted** | Decorative `./`, `error:`, `ok:` become visual only (`content: "..." / ""`). |
| R-07 | Low | **Accepted** | Logo accessible name starts with the visible text. |
| R-08 | Low | **Accepted** | Root page h1 parts get their own `lang`. |
| R-09 | Low | **Accepted** | One sentence in kk/ru/en that the text is passed to GitHub in the link; README wording fixed. |
| R-10 | Low | **Accepted** | Tests build into a temporary folder, the real `dist/` is not overwritten. |
| R-11 | Low | **Corrected** | Instead of making the build fail, the hreflang alternates are left out when `SITE_URL` is not set (relative ones are ignored by search engines anyway), and a `build:deploy` script requires `SITE_URL`. |
| R-12 | Low | **Accepted** | "Бағдарламалау принциптері"; Synyp.kz f1 in kk/ru follows the source ("daily lessons and the teacher"); course texts use only the owner's shared statement. The timeline order is left for the owner to confirm. |
| R-13 | Low | **Partly rejected** | `.gitignore` gets `tests/output/` (accepted). Moving the GitHub URLs into build constants is **rejected**: the links must stay in plain HTML for visitors without JavaScript, and the tests keep their own expected URLs on purpose so a wrong constant cannot make code and test agree with each other. |
| R-14 | Low | **Accepted** | privacy-ethics.md and requirements.md describe the implemented GitHub-issue flow. |
| X-01 | — | **Fix (found by me)** | Remove the local path with the user name; load Playwright from `PLAYWRIGHT_MODULE` or the `playwright` package. |

Summary: 11 accepted, 2 corrected, 1 partly rejected (the rejected part is the constants refactoring).
