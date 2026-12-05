# T2. Content, privacy and ethics

All content comes from `docs/context.md` (facts given by the owner, Shakhar Yernur).
Kazakh, Russian and English versions contain the same blocks; translations are written by me and reviewed by me.

## 1. Content inventory (kk / ru / en)
| # | Block | kk | ru | en | Source | Owner | Class |
|---|---|---|---|---|---|---|---|
| 1 | Name | Шахар Ернұр | Шахар Ернур | Shakhar Yernur | Owner | Owner | Public |
| 2 | University and major: KBTU, Information Systems | yes | yes | yes | Owner | Owner | Public |
| 3 | Previous school: School No. 264, Kyzylorda | yes | yes | yes | Owner | Owner | Public |
| 4 | Completed courses: OOP, Computer Networks, Principles of Programming + the owner's shared statement (they taught networking and code structure); no per-course claims | yes | yes | yes | Owner | Owner | Public |
| 5 | Hobbies: running, video games, coding | yes | yes | yes | Owner | Owner | Public |
| 6 | Achievement: 2nd place, Inofest innovation competition, Kyzylorda, with twin brother Shakhar Yelnur | yes | yes | yes | Owner | Owner (brother named with his agreement, see open question) | Public |
| 7 | Prize: cash prize | "cash prize" only | same | same | Owner | Owner | Amount omitted |
| 8 | Outside study: hiking in the mountains, nature with family | yes | yes | yes | Owner | Owner | Public (no family names or photos) |
| 9 | Freelance: mobile apps and websites on order | yes | yes | yes | Owner | Owner | Public |
| 10 | Project Synyp.kz and its features | yes | yes | yes | Owner | Owner | Public, name as plain text |
| 11 | Plans: master's abroad, career growth | yes | yes | yes | Owner | Owner | Public |
| 12 | GitHub link `https://github.com/yernur-sh` | yes | yes | yes | Owner | Owner | Public |
| 13 | Navigation, buttons, form labels, validation messages, page title and description | yes | yes | yes | Written by me (AI-assisted, reviewed) | Owner | Public |
| 14 | Privacy statement | yes | yes | yes | Written by me | Owner | Public |
| 15 | Icons | — | — | — | None used (text / CSS only) | — | — |
| 16 | Photographs, certificates | — | — | — | None supplied | — | Omitted |
| 17 | Fonts | — | — | — | Montserrat (SIL OFL 1.1, Fontsource @fontsource/montserrat 5.0.19), self-hosted in `assets/fonts/` with its licence `OFL-Montserrat.txt`; no request to Google Fonts or any other host (run 6) | — | — |
| 18 | Phone, address, e-mail | — | — | — | — | Owner | Private / omitted |
| 19 | Grades, documents, IDs | — | — | — | — | Owner | Private / omitted |
| 20 | Synyp.kz user data, other client names, other people's names | — | — | — | — | Third parties | Omitted |

## 2. Risk assessment
| Risk | What could go wrong | Measure |
|---|---|---|
| Oversharing | Phone, e-mail, address, grades, family details or prize amount end up on the site or in the repo. | Only inventory blocks above are published; automated test scans built HTML for e-mail/phone patterns and forbidden words; no photos; family mentioned only in general. |
| Copyright | Copying text or design from sample sites or other people's sites, or using unlicensed fonts/icons. | Original text and CSS; the only third-party asset is the Montserrat font under the SIL Open Font License 1.1, shipped unchanged with its licence file (allowed by the OFL); sample sites studied only for ideas. |
| False claims | AI assistant invents courses, numbers, skills or links (e.g. a live Synyp.kz URL). | Only facts from `context.md`; review of every generated string; Synyp.kz not linked until the owner confirms the URL; prize amount never stated. |
| Bias in generated text | AI text exaggerates ("expert", "best"), uses stereotypes, or translations sound unnatural or change meaning between languages. | Neutral, factual wording; same structure in all three languages; I review kk and ru myself; no superlatives the facts do not support. |
| Account security | GitHub or InfinityFree account taken over, site defaced, secrets committed. | Strong unique passwords and 2FA on GitHub (and on InfinityFree if available); no passwords, FTP data or tokens in the repo or submission; `.gitignore` for local files; source backed up in GitHub. |
| Third-party data | Naming the twin brother or Synyp.kz parents/teachers. | Only the twin is named (allowed by context, permission confirmed by owner); no Synyp.kz user data. |
| Form data | Visitor's request is stored or leaked. | The site stores nothing and sets no cookies or analytics; form text is never inserted as HTML. The text is passed to GitHub only inside the issue link that opens (so GitHub receives it even if the visitor does not submit); the form says so and warns that the issue is public. |

## 3. Contact method
- **Professional link:** GitHub profile `https://github.com/yernur-sh` (already public, chosen by the owner).
- **Project-request form:** visitor fills name, project type and short description. Validation runs in the
  browser. Because InfinityFree free plan sends no e-mail and the site has no PHP or database, the form does not
  send data to any server of mine. Implemented delivery: after validation the form opens a pre-filled **public**
  issue at `https://github.com/yernur-sh/yernur-site/issues/new` in a new tab and shows a localized confirmation
  with the same link. The name, type and description travel to GitHub in that link's address; the visitor reviews
  the issue and decides on GitHub whether to submit it. A warning next to the button says the issue is public and
  must not contain personal data, and the form intro says that the text is passed to GitHub in the link.
- **Cookies:** the site itself sets no cookies and uses no trackers or analytics. The free host (InfinityFree) may
  set a technical security cookie on the first visit; the footer statement says so in all three languages. To be
  checked on the deployed site (fresh private window, DevTools -> Cookies, or `BASE_URL=... npm run test:e2e`).

Why this exposes no personal data: my phone, e-mail and address are never shown; the GitHub profile only contains
what I already made public; the site itself stores nothing about the visitor and sets no cookies.
