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
  (together they taught networking and code structure), and (owner statement, 5 December 2026) Calculus, Discrete
  Mathematics and Linear Algebra, each with the owner's own sentence on how it helped in programming:
  - Calculus: taught me to think about change and limits step by step; it helps me reason about how much work a
    program does as the data grows.
  - Discrete Mathematics: logic, sets, graphs and counting; the base for conditions, loops, data structures and
    algorithms.
  - Linear Algebra: vectors and matrices; I use the same thinking for arrays, tables of data and screen coordinates.
  These six are the only courses; no other courses or per-course claims may be added.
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
except the twin brother Shakhar Yelnur (named with his consent, only for the joint Inofest result), any client names other than Synyp.kz, user data from Synyp.kz.

## Originality and design decisions (owner)
The assignment fails identical or very similar personal websites, so the design, texts and code are written for
this site only. Owner decisions: light, calm look (very light grey page, dark grey text, one teal accent, Montserrat;
since iteration 4, 5 December 2026, also a soft "aurora" background of blurred light mint / sky blue / pale
lavender shapes, thin geometric rings, frosted semi-transparent cards and gentle one-time or hover animations); no
paper or notebook look, ink colours, hand-drawn doodles or handwriting font; languages pre-rendered by a small Node
build script into /kk/, /ru/, /en/ folders (no JavaScript needed to read content), English as the default language
at "/", a chronological journey page and a project-request form. The earlier dark "terminal / build log" one-page
design was removed at the owner's request (run 6).

## Technical constraints
- Output is static HTML in dist/ (InfinityFree free plan; no PHP, no database, no e-mail sending).
- No runtime dependencies or frameworks. Node.js (built-in modules only) for the build script and unit tests;
  Playwright + local Google Chrome for browser tests.
- Repository: https://github.com/yernur-sh/yernur-site (created and pushed by the owner).
