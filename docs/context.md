# Project context — personal website of Shakhar Yernur

Single source of truth for the AI coding assistant (context engineering). Only the facts below may appear on
the site; nothing about the owner may be invented.

## Assignment
KBTU Software Engineering, TSIS #01 "Vibe-Coded Personal Website" (Lesson #14 PDF). Must have: original
personal website; Kazakh, Russian and English versions of all content, navigation, buttons, validation messages
and metadata; language switch available everywhere; responsive; semantic and accessible HTML; deployed on an
InfinityFree free subdomain over HTTPS; at least 12 executed tests; no login (not implemented on purpose).

## Verified facts supplied by the owner (public)
- Name: Shakhar Yernur (Kazakh: Шахар Ернұр, Russian: Шахар Ернур).
- University: KBTU (Kazakh-British Technical University), major Information Systems.
- Previous school: School No. 264, Kyzylorda.
- Completed courses named by the owner: Object-Oriented Programming, Computer Networks, Principles of Programming
  (they taught networking and code structure). No other courses may be added.
- Hobbies: running, video games, coding.
- Achievement: 2nd place at the "Inofest" innovation competition in Kyzylorda together with twin brother
  Shakhar Yelnur; cash prize (amount not published).
- Outside study: hiking in the mountains, time in nature with family.
- Freelance work: builds mobile apps and websites on order.
- Main project: Synyp.kz — a school platform where parents can follow daily lessons and the teacher, give and
  receive feedback with the teacher, get feedback from an integrated AI assistant, and have a confidential chat
  between parents and the teacher. The link is shown as text only until the owner confirms the live URL.
- Plans: master's degree abroad, then career growth.
- Professional link: GitHub https://github.com/yernur-sh
- Style wish: minimalism, smart, modern.

## Never publish
Phone, address, e-mail, grades, documents, IDs, photos (none supplied), prize amount, other people's names
except the twin brother, any client names other than Synyp.kz, user data from Synyp.kz.

## Twin rule
The twin brother's site is a light, multi-page "sketchbook" site with runtime JSON translations.
This site must look and work differently: dark "terminal / build log" theme, ONE long page per language with a
chronological timeline, languages pre-rendered by a small Node build script into /kk/, /ru/, /en/ folders
(no JavaScript needed to read content), and a project-request form.

## Technical constraints
- Output is static HTML in dist/ (InfinityFree free plan; no PHP, no database, no e-mail sending).
- No runtime dependencies or frameworks. Node.js (built-in modules only) for the build script and unit tests;
  Playwright + local Google Chrome for browser tests.
- Repository: https://github.com/yernur-sh/yernur-site (created and pushed by the owner).
