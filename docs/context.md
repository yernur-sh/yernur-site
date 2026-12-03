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
The twin brother's site is a light, multi-page "sketchbook" site (warm paper and ink, blue ink, hand-drawn SVG
decorations, notebook grid) with runtime JSON translations. Owner decision after the review of the deployed site
(run 6): this site is also light and multi-page, but it must not use any of the twin's ideas. It differs in:
clean minimalist look (white / very light grey, dark grey text, one teal accent, simple cards with thin borders,
soft shadows and rounded corners, Montserrat), no paper texture, ink colours, grid or hand-drawn decorations;
languages pre-rendered by a small Node build script into /kk/, /ru/, /en/ folders (no JavaScript needed to read
content, no runtime JSON), English as the default language at "/", a chronological journey page and a
project-request form. The earlier dark "terminal / build log" one-page design was removed at the owner's request.

## Technical constraints
- Output is static HTML in dist/ (InfinityFree free plan; no PHP, no database, no e-mail sending).
- No runtime dependencies or frameworks. Node.js (built-in modules only) for the build script and unit tests;
  Playwright + local Google Chrome for browser tests.
- Repository: https://github.com/yernur-sh/yernur-site (created and pushed by the owner).
