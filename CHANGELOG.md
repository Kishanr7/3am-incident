# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/): a new case type, level rule or screen is a minor version; a fix is a patch.
Each release also bumps the offline cache version in `site/sw.js` (`tai-vN`), so returning players get the new files.

## [Unreleased]

### Fixed
- The privacy page and README now describe the visit counts collected by GoatCounter and no longer say the site measures page performance.

## [1.19.3] - 2027-01-02: Improve case readability and reject invalid test filters

### Fixed
- Completed checks stay readable in both themes. Brief messages can use the available phone width.
- The solved screen labels the colours in both timelines without opening the step list.
- Browser tests now stop with a list of valid setups when a device name is blank or matches nothing.

## [1.19.2] - 2026-12-31: Say so when part of the game is missing

### Fixed
- A case only opens when every file that decides the cases has loaded. If one of them failed to download, the game used to play on and quietly deal another case for the same date, or leave out questions.
- When any of the game's files doesn't load, one plain message says so. It used to say "Loading…" or "Waking up the warehouse…" for ever, or blame the SQL engine for another file.
- Try again reloads the same page, so the case and a friend's time are kept. It used to go to the home page.
- The offline cache is now `tai-v58`. Which case a date or a practice number gives has not changed.

## [1.19.1] - 2026-12-30: Fixes from a design review

### Fixed
- A typo no longer costs time. A query that can't start (a syntax error, an unknown table or column, a statement SQLite refuses) is free and counted nowhere: not on the clock, in the query count, in Your queries, in the share text or in the race. The error and the tips for other SQL dialects show under Run. This replaces the rule recorded in 1.4.2, where every attempt counted as one query and cost 5 minutes, SQL errors included.
- A query that starts and then fails still costs 5 minutes. One built to fail on a wrong guess would otherwise test answers for free.
- Dailies follow the new rule from 11 January 2027 (`TAI.FREE_ERRORS_FROM`); earlier ones never change. Practice cases follow it at once. Saved steps, solved times and old links keep what they had.
- Keyboard players keep their place. After a check, or a line in Your queries, the focus stays on it and the next check is still the next one. A wrong report sent with the keyboard lands on the first wrong answer, and a second Enter on the same wrong number doesn't send it again. Report in the bottom bar takes the focus along.
- The home page said that only hard practice cases ask for SQL. All of them do: one short query on easy and medium, more of your own on hard.
- Byte's button was nearly invisible on phones in dark mode. The paw is now drawn in the theme's own colours instead of the device's emoji.
- On phones the checks start below the first screen, and the bottom bar only jumped to the report. It now has Checks next to Report, and Checks is the filled button until your first step. Up to 480 px wide it takes the place of the query count, which the result still shows.
- The bottom bar stays on one row on every phone. Between 441 and 520 px it used to wrap onto two.
- The offline cache is now `tai-v57`.

## [1.19.0] - 2026-12-30: Race an investigation, and a deadline with a voice

### Added
- The solved screen replays your investigation on the 08:15 to 09:00 clock: each check, query, hint and wrong report is a block as wide as the time it took, with a step-by-step list underneath.
- Challenge links now carry your steps, so a friend who closes the same case sees both investigations side by side. Links never include your SQL or your answers, and nothing about the steps is shown before the case is closed.
- Without a friend's link, the second lane is "By the book": every key check, then one query of your own if the case asks for one. Close a case without running a check and it tells you what the checks would have shown.
- Maya writes in the incident channel when the clock first reaches 08:45, and again once 9:00 has passed. Below 1100 px the reminder also waits by the Send button. It costs no time and isn't a step.
- Byte's hints and Maya's reminders are announced to screen readers.
- Asking Byte again before following the hint repeats it for free. It used to cost another 5 minutes for the same words.
- Older links still work and show the time and query count as before. The replay respects reduced-motion settings.
- The offline cache is now `tai-v56`.

## [1.18.0] - 2026-12-30: Wrong reports cost time

### Changed
- A wrong report now adds 15 minutes to the clock on every level, so guessing no longer beats checking the data. The cost is shown next to Send.
- Dailies follow the rule from 4 January 2027 (`TAI.WRONG_FROM`); earlier ones never change. Practice cases follow it at once.
- Typing something that isn’t a number asks again. It costs nothing, no longer counts towards Byte’s hints, and the other answers are not graded.
- Wrong reports sent before this version are not charged, and solved cases keep their times.
- The offline cache is now `tai-v55`. `engine.js` and `save-format.js` carry a `?v=` suffix, so a returning browser cannot pair the new game with an old cached engine.

## [1.17.2] - 2026-12-15: Refresh cached artwork

### Fixed
- Returning players get the new skyline, styling and footer on the next online page load, even if the browser cached the previous files for four hours.
- The offline cache now refreshes from the network during installation. Saved progress stays on the device. The cache version is `tai-v54`.

## [1.17.1] - 2026-12-15: Softer night lighting

### Changed
- Replaced the bright rooftop lights with a softly lit office skyline and matching footer artwork.
- The new artwork blends into the background on phones and stays darker behind the case text. The smaller home screen images are available offline with cache `tai-v53`.

## [1.17.0] - 2026-12-15: Night Shift

### Changed
- Today’s mystery and its start button now come first. The home screen features night photography, clearer weekly and practice controls, and animations that respect reduced-motion settings.
- The home screen opens without waiting for the SQL engine. Phones download smaller photographs.
- Fonts and photos are available offline. Larger screens can use the smaller photos when offline. The offline cache is now `tai-v52`.

### Fixed
- The WebKit test runner now handles each case separately so an answer from an earlier case cannot cause a false failure.

## [1.16.1] - 2026-12-14: Restore saved games and keep shared case links

### Fixed
- Transfers skip unreadable cases and show a notice if a save could not be restored. Valid progress already in this browser stays protected.
- Shared daily cases, practice cases and time challenges open at the intended destination after a transfer.
- Saved SQL stays visible and runs only on request after a reload. Running a saved query costs no extra game time.
- Cloudflare Web Analytics can load and report page performance alongside GoatCounter. The offline cache is now `tai-v50`.

## [1.16.0] - 2026-12-13: Move to Cloudflare Pages and preserve player progress

### Changed
- The game, shared links, search metadata and visit counter now use https://3am.kishanr7.com.
- The new site imports progress and preferences from the old address in the same browser. Existing progress
  takes priority. Transfers must be under 200 KB, and the browser removes the transfer link fragment on arrival.
- Cloudflare Pages serves a one-year HSTS header. The offline cache is now `tai-v49`.

## [1.15.2] - 2026-12-13: Save progress across tabs and preserve streak history

### Fixed
- Each case now saves separately, so playing in another tab can’t erase a different case. Existing saves still load.
- Streak imports keep local checks, queries, notes and attempts. Imported results omit times, scores and challenge links that the code doesn’t carry.
- Start investigating stays on the first screen on short phones, including days with long headlines.
- Home and Stats count the 122 listed practice cases. Previously published links to retired cases still work.
- The first hint and the first check or SQL query are counted separately.
- Daily links and streak imports reject impossible calendar dates.

## [1.15.1] - 2026-12-04: Docs match the game again

### Fixed
- README: the difficulty paragraph no longer says Run tells you when your query returns the real number. Since
  1.14.0 Run only shows the output, and only the Report judges.
- README: the second screenshot (`docs/investigating.png`) is retaken. The old one still showed the fill-in query box
  ("Replace ___ with the right value") that 1.12.0 removed.
- The sitemap gives the home page's real last change (3 Dec).
- CHANGELOG: compare links for 1.14.0, 1.15.0 and this release.

## [1.15.0] - 2026-12-03: Home page goes straight to play

### Changed
- The "How it works" tour no longer pops up on a first visit. It covered "Start investigating" before a newcomer
  had seen the game, and it took three taps to get past. It still opens from "How it works" on the home page.
- The home page and link previews no longer promise "a 5-minute puzzle": only easy days take about 5 minutes.
  Each day's card already says how long that case takes.
- On phones the three small tiles ("Spot the odd number", "Tap to check the data", "Say what went wrong") are
  hidden: they repeat the sentence above them, and without them "Start investigating" fits on the first screen
  even on a 568-px-tall phone. Laptops and tablets keep them.

### Added
- On a medium or hard day, someone who has never solved a case sees one line under "Start investigating":
  "New here? Today is medium. Warm up with an easy case first (about 5 min)", linking to the first easy practice case.
- Three more visit-count events, so we can see where new players stop: the first check or query in a case
  (`first-step-daily`, `first-step-practice`), "How it works" opened, and the warm-up link tapped. The privacy
  page lists them. Still no cookies and nothing personal.

### Tests
- `xtest.js`: no pop-up on a first visit, "Start investigating" on the first screen, the warm-up link on medium
  and hard days only, and the tour opened from "How it works".
- `stats-test.js`: the new events are counted.

## [1.14.0] - 2026-12-03: Run shows the result only

### Changed
- Running your own SQL now only shows the result, on every level. Easy and medium cases no longer say
  "✅ That returns the real number" or "❌ It ran, but that is not the real number yet" under Run: finding the
  number is the puzzle, and the Report is where it is judged. A query that returns no rows says so plainly.
- The line above the SQL box now says "Write a query to find …, then give it in the Report".
- Old daily and practice cases get the same change, including queries already saved in their evidence.
- The ⭐ bonus is unchanged: a query that returns the real number still earns it, and the bonus box on the
  solved screen still says whether your query proves it.

### Tests
- Self-test: no case may set the old pass/fail flag, and easy/medium must name the number to find.
- `runinplace-test.js` and `step3-test.js`: Run shows no ✅/❌ on easy, medium or hard, and the result table
  appears right under Run.

## [1.13.1] - 2026-12-02: Case file #1 hidden for now

### Changed
- Case file #1 (*The Missing Revenue*) is hidden: no link from the home page, the solved screen, the 404 page or the
  sitemap, and search engines are asked not to index it. It is an older, separate page that still pre-fills a
  starting query and does not have the daily layout or the phone order, so it no longer matched the rest of the
  game. Old links still open it. It comes back once it uses the same layout and rules as the daily cases.
- The offline cache no longer stores Case file #1.

### Tests
- `stats-test.js`: the sitemap lists home and privacy only, Case file #1 is `noindex`, and the home page doesn't
  link to it.

## [1.13.0] - 2026-12-01: Phones in the order you work

### Changed
- On phones (and windows narrower than 960 px) a case reads top to bottom in the order you work: your job, the
  incident channel, the checks, the tables, your own SQL, then the report. The checks used to sit below the SQL box,
  about 2.4 screens down on an iPhone 13; now they start right after the channel.
- On phones a check's result opens right under the check you tapped, one at a time. Before, the result appeared
  above the list and each tap moved the page about 400 px up, so you scrolled back down for the next check. The
  tapped check stays in view with its result under it, also on a 320 × 568 phone. Your own query's result stays
  under Run. Laptops are unchanged.

### Tests
- New `phone-order-test.js` (8 setups): the order on phones, each result right under its check and on screen,
  showing a check again is free, your query's result under Run, laptops keep the result under the SQL.
  `sqltips-test.js`: on narrow screens the checks come before your SQL.

## [1.12.0] - 2026-12-01: Write your own query

### Changed
- Easy and medium no longer hand you a finished query with a ____ to fill in. Every level has an empty
  "Write your own SQL" box: you work out the query yourself. On easy and medium the box says what to find, and the
  line under Run still says whether your query returns the real number (✅ or ❌); hard shows the result as it is.
- The ⭐ bonus box starts empty on easy too.
- Byte's last hint says what the key piece is on every level, never a ____.
- This applies to every case, earlier dailies included; their stories, data and answers are unchanged.

### Tests
- `selftest.html`: no case has a fill-in query; easy and medium say pass or fail. `step3-test.js` and
  `hints-test.js`: the SQL and bonus boxes are empty, no hint mentions a ____, the right query gets ✅.

## [1.11.1] - 2026-11-30: A clean home address

### Changed
- The home page’s address no longer ends in `#/`: the logo, the back arrow and the Home button go to
  `https://3am-incident-kish.netlify.app/`, and old links with `#/` are tidied when they open. Cases keep their
  `#/daily/…` and `#/practice/…` addresses, so links already shared still work. Back and Forward work as before.
- Search engines: the home page, Case #1 and the privacy page say they may be indexed with a large preview image and
  full snippets (`<meta name="robots">`).

### Tests
- `home-url-test.js`: the home address has no #, old #/ links are tidied, the logo, back arrow, Back and Forward
  work, a future daily falls back home (Chrome, WebKit, iPhone).

## [1.11.0] - 2026-11-30: One result at a time

### Changed
- The middle of a case is Case #1's console: your SQL on top and, right under Run, one result: whatever you ran last,
  a check or your own query. Results no longer pile up in a feed that pushes the page down. Measured on the live
  build before this change, each check scrolled the page 300–875 px to its result and the page grew about 300 px
  per check; now checks after the first move the page 0 px at 1366×768, 1440×900, 1920×1080 and on an iPad, and
  the page stays the same length (the first check may move it once so the whole result is on screen).
- Everything already run lives in the right column: a checked check shows its result again when tapped (free), and
  "Your queries" lists your own queries, one line each; tap one to show its result again. The pass or fail line for
  your query stays under Run, so the page doesn't move when you run it.
- The job box folds to one line ("Your job before 9:00 · 3 questions · Medium") after your first check or query.
  The SQL box's two help folds (tables and columns, other SQL dialects) share one line.
- Byte's hints appear in the incident channel on the left, where the team talks.
- A long result scrolls inside its card on laptops, so the whole card fits on the screen.
- The first-visit tour no longer says "No typing needed" (medium and hard ask you to type the number) or "Choose the
  cause and the real number" (medium and hard ask more since v1.10.0).

### Tests
- `runinplace-test.js`: the result sits right under Run. `sqltips-test.js`: one result shown at a time, Your
  queries lists every query and shows the one you tap. `notes-test.js`: tapping a checked check shows its result
  again without costing a query.

## [1.10.0] - 2026-11-29: The Case #1 frame, and questions by level

### Changed
- The daily and practice case page uses Case #1's frame on screens 1100 px and wider: the incident channel on the
  left (a compact panel with everyone's faces, sticky, scrolls on its own), your job, the SQL console, the evidence and
  the report in the middle, and the checks and the table guide on the right. The chat no longer takes most of the
  page, and the SQL box is no longer squeezed into the side column. 960–1099 px keeps two columns; phones keep one
  column, in the same order of work.
- The number of questions follows the level, from Daily #22 (Mon 30 Nov 2026) and in practice: easy 2 (what caused
  it, the real number), medium 3 (+ what stops it happening again), hard 4 (+ where along the data flow the numbers
  first went wrong). Every type has its own options: the real fix, a one-day patch, an alert that only notices
  afterwards and a fix for a cause that didn't happen; and for hard, the right step and three that only look guilty.
  Maya explains every wrong pick. Daily #1–#21 keep their two questions, and no case's data or other answers change.
- The job box lists every question in the report; the line under today's case says how many questions it has.

### Tests
- `selftest.html`: the questions per level, option lengths for the new questions, every `name` in an option is a
  real table or column, option ids unique across questions. 1136 cases pass.
- `sqltips-test.js`: from 1100 px the incident channel sits left of the evidence, and the frame width matches.

## [1.9.4] - 2026-11-29: Real screenshots

### Changed
- The link preview image (`og.png`, shown when the link is shared and at the top of the README) is now a real
  screenshot of a case (Daily #18), not a drawn mock-up. Its alt text describes the screenshot.
- README: a second real screenshot (`docs/investigating.png`) shows a check's result and the report.

## [1.9.3] - 2026-11-28: Feedback for everyone

### Fixed
- The solved screen asked for feedback with "Tell the person who sent you the link", which made sense for friends but
  not for players arriving from a post. It now links to a new GitHub issue ("Tell us on GitHub"), or says to reply
  where they found the link.

### Changed
- README: the preview image at the top; Byte's hints described as they work since v1.9.0 (it used to say Byte shows the
  full query); case time by level; the cast listed once.

### Tests
- `step2-test.js`: the solved screen has the GitHub feedback link and no longer mentions "the person who sent you".

## [1.9.2] - 2026-11-28: No answer in the explanations

### Fixed
- Picking some wrong causes showed an explanation that stated the real number, so the second question was answered for
  you. *The Late Partition* (three explanations), *The Vanishing Sign-ups* and *The Rewritten Week* now describe the
  evidence without the number (for example "the raw orders table holds about a normal day's orders"). Found while
  playing the launch-day dailies #22, #23 and #29.
- *The Rewritten Week* said "last week's numbers", but the rewritten days can fall earlier in the same week. It now
  says "the past week".

### Tests
- Self-test: no wrong cause's explanation may state the real number. Answers, options and data are unchanged in all
  1,148 cases.

## [1.9.1] - 2026-11-28: No query shape in Byte's hints

### Changed
- Hard cases no longer get the "shape of the query" hint (the answer query with one piece left as ____): it gave away
  nearly the whole query. Hard now gets two hints like medium: where to look, then what the key piece is. Since hard
  has no fill-in query, that last hint says "The key piece is…" instead of talking about a ____.

## [1.9.0] - 2026-11-28: Byte hints, never the answer

### Changed
- After two wrong numbers (medium and hard), Byte no longer puts the full answer query on screen. Each further wrong
  number unlocks one more hint instead: first where to look (which tables and columns, what to filter or compare),
  then on hard the shape of the query with its key piece left as ____, then a clue to what goes in the ____. Medium
  already has that shape in its SQL box, so it gets two hints. Byte never shows a query that runs.
- The hints are written per case type from the case's own tables, columns and dates, so they hold for every daily
  and practice case. Answers, options and story text are unchanged in all 1,100 cases checked.

### Fixed
- The fill-in query left the missing piece visible when it appears twice (the wrong-prices case uses the same
  timestamp in two places). Both places are now ____.

### Tests
- Self-test: every case has both hints; they contain no SQL, never give away the missing piece and only name real
  tables and columns; the fill-in query never shows the missing piece.
- `tools/xbrowser/hints-test.js`: four wrong numbers on a medium and a hard case on all 11 setups.

## [1.8.2] - 2026-11-27: Shorter search description

### Fixed
- The home page's search description is 138 characters instead of 181, so Bing (limit 160) and Google show it whole.
  The longer text stays for link previews (Open Graph, Twitter).

## [1.8.1] - 2026-11-27: Google Search Console ownership

### Added
- `site/google5911b0789f211ac9.html`, the file Google Search Console checks to confirm who owns the site, so the
  sitemap can be submitted and pages indexed. Keep it: removing it un-verifies the site.

## [1.8.0] - 2026-11-27: Speaks your SQL dialect

### Added
- The query box says it is SQLite, and a "Coming from PostgreSQL, MySQL or Spark?" fold shows the usual differences
  (the day or hour of a timestamp, date maths, days between dates, case-insensitive matching, JSON fields, row limits,
  division).
- When a query fails because of another dialect's syntax (`x::date`, `DATE_TRUNC`, `EXTRACT`, `INTERVAL`, `ILIKE`,
  `TOP 10`, `DATEDIFF`, `TO_CHAR` …), Byte shows the SQLite way under Run. Two that run but give a wrong answer are
  always flagged: `CAST(x AS DATE)` (a number like 2026 in SQLite) and `CURRENT_DATE` / `NOW()` (today's real date,
  not the case's).

### Fixed
- The "text matches are case-sensitive" tip no longer appears for `LIKE`, which ignores case in SQLite.

### Changed
- Tests: `tools/xbrowser/no-goatcounter.js`, preloaded for runs against the live site, so test runs never send
  visit counts (an empty counter script plus GoatCounter's own `skipgc` opt-out, which also covers WebKit pages
  controlled by the service worker).

## [1.7.0] - 2026-11-27: Visit counts, search engines and launch polish

### Added
- Cookie-free visit counts with [GoatCounter](https://www.goatcounter.com) (`site/assets/stats.js`): one count per
  screen (home, `/daily/<date>`, `/practice/<n>`, `/case-1/`, `/privacy/`) and a few events (case solved by type
  and level, Copy or Share pressed, a "beat my time" link opened). No cookies, nothing stored on the device, no
  personal data, so no consent banner. Counts only on the live site (not localhost or deploy previews), skips
  Do Not Track and Global Privacy Control, never cached by the service worker, and fails silently when blocked or
  offline.
- A privacy page (`/privacy/`) saying what is counted and what stays on the device, linked from the home footer and
  case file #1.
- A 404 page, `favicon.ico` and `favicon.svg` (search results need a real favicon file).
- Search engines: JSON-LD (`WebSite` + `VideoGame`) on the home page and case file #1; canonical URL, Open Graph and
  Twitter tags on case file #1; a short static intro on the home page that the game replaces when it starts, so
  crawlers that don't run JavaScript still read what the game is; a better `<noscript>` text; `lastmod` and the
  privacy page in `sitemap.xml`; `lang` in the manifest; a marked spot for Search Console / Bing verification tags.
- Security headers: a Content-Security-Policy that lists every outside host (cdnjs, jsDelivr, GoatCounter), plus
  X-Frame-Options, Permissions-Policy and Cross-Origin-Opener-Policy.
- Test: `tools/xbrowser/stats-test.js` (8 setups) checks every count and event with a stub counter, no count under
  Global Privacy Control, no CSP violations, the SQL engine starting under the CSP, the 404 page and the SEO files.

### Changed
- "No tracking" is now "no cookies" on the home footer, and case file #1 says "nothing you *type* leaves your
  browser", since page views are now counted.
- Case file #1's script moved from the page into `case-1/case.js`, so the CSP needs no `unsafe-inline` for scripts.
- Its title names the case: *Case #1: The Missing Revenue · 3 a.m. Incident*.

## [1.6.0] - 2026-11-27: One query result at a time

### Changed
- Your own queries no longer pile up full results in the evidence feed. Each one is a single line there (the query
  and its row count, for example "1 row, 25 rows"); tap it to see its result, and only one is open at a time. The
  latest result is always under the Run button. The Hide/Show buttons are gone: nothing needs hiding any more.
- Long results show the first 10 rows, with a "Show all N rows" button; then the table scrolls inside its own box.
- Ready-made checks are unchanged.

### Fixed
- Several statements in the box (for example two `SELECT`s) ran, but only the last result was shown. Each statement
  now gets its own result, headed by the statement (up to 5). One Run is still one query. The ⭐ and the fill-in
  pass/fail look at every result.

## [1.5.1] - 2026-11-27: The incident happens on the incident day

### Fixed
- In two case types the cause started the evening before the incident day, so the day before was partly wrong too
  and it was unclear which day the case is about (found by Kishan in Daily #19: the raw sign-ups for the day before
  didn't match the dashboard). *The Vanishing Sign-ups*: the broken app release now goes out just after midnight on
  the incident day (was 21:xx the evening before). *The Expensive Refresh*: the new tile is created that morning (was
  16–19:xx the evening before), and the usual cost is the average of the six days before. From Daily #28 (6 Dec,
  `TAI.SAME_DAY_FROM`) and in practice; Daily #1–#27 stay exactly as published.
- *The Vanishing Sign-ups* could, rarely, give the other app the same version number as the broken release, so its
  sign-ups were dropped all week. No published or practice case had it; new cases can't.

### Added
- Self-test: in those two types, nothing before the incident day is affected.

## [1.5.0] - 2026-11-26: Ten patterns, and where the number comes from

### Removed
- The cents case type (*The Hundredfold Day*) is retired: players found it confusing. From Daily #28 (Sun 6 Dec) the
  days cycle through the other ten types, starting where #28 would have been, so Daily #1–#27 stay exactly as they
  were. The two published cents dailies (#11 and #17) still open from the week and archive.
- Its 14 practice cases are no longer listed in the library (now 122 cases: 46 easy, 42 medium, 34 hard). Numbers
  were not changed, so saved progress still points at the same cases, and old links to them still open.
- The pattern deck has ten cards.

### Added
- "Where the number comes from" in the *Your job* box: the tables behind the wrong number, from the raw data to the
  dashboard, for example `orders` + `dim_customers` → `fct_orders` → `daily_revenue` (dashboard). It names tables
  only, never the cause. The self-test checks that every table it names exists in the case.

### Changed
- The Missing WHERE: the money question says how it is counted (what the items cost at their old prices, minus what
  customers paid).
- The easy note points to the 🧩 query "under the checks" instead of "on the right" (it is below on phones), and
  Byte's worked query says to run it in the SQL box under the checks.
- Tests: `tools/xbrowser/no-netlify-toolbar.js` lets the browser tests run on a Netlify deploy preview, whose
  review toolbar covers the bottom bar on phones.

## [1.4.2] - 2026-11-26: Run a query without losing your place

### Fixed
- Pressing Run on your own query (the fill-in "Finish the query" box, or "Write your own SQL") no longer jumps the page
  up to the evidence feed. The result shows right under the Run button, and the page stays where it was. On easy and
  medium, the fill-in query says pass or fail: "✅ That returns the real number" or "❌ not the real number yet". On hard
  it shows the result only, because finding the number is the job there. The query is still saved in your evidence,
  counts as one query and costs 5 minutes, as before.
- The ⭐ bonus query after a solved case keeps the page still too, also when the star is earned.

### Added
- `tools/xbrowser/runinplace-test.js`: runs the fill-in, a SQL error, a hard case's own query and the bonus query on
  10 setups (iPhone, Android, Windows, Mac, iPad) and fails if the Run button moves by more than 3 px.
- This changelog, a contributing guide ([CONTRIBUTING.md](CONTRIBUTING.md)) and the release process: a branch and pull
  request per change, merge commits, and a tag and GitHub release per version.

## [1.4.1] - 2026-11-24: Practice tiles open on the first tap

### Fixed
- In WebKit tests on a small iPhone, a tap on a practice tile sometimes reached the tile but never opened the case
  (about 1 run in 14). The tap's click reported a mouse button other than the main one, so the browser did not follow
  the link. The app now opens its own links (`#/…`) itself when they are clicked; opening a link in a new tab still
  works as before. The cross-browser test logs the events and page state if a tile ever needs a second tap.

## [1.4.0] - 2026-11-24: Every screen size

### Added
- A responsive check of every screen (home, dialogs, case, notes, report, solved screen, hard case, case file #1) at
  26 sizes from 280 px phones to 4K, plus short landscape, in Chrome and WebKit (`tools/xbrowser/responsive-test.js`).

### Changed
- Folds, checkboxes and buttons are about 40 px to tap on phones and tablets.
- On big monitors the page frame grows to 1320 px (from 1800 px wide) and to 1480 px with larger type (from 2300 px).
- Home: the pattern deck sits under the week, and the crew spans the full width, so the two columns stay balanced.

### Fixed
- Case file #1: the right root cause was the longest answer option. All options are now about the same length.

## [1.3.0] - 2026-11-23: Easy grows up, and one page frame

### Changed
- From Daily 24 Nov and in practice: easy cases no longer have a check that prints the real number. Easy gets the
  fill-in query (replace one ____) and two red herrings instead of one.
- The week is 3 easy, 2 medium, 2 hard: Sunday to Tuesday easy, Wednesday and Thursday medium, Friday and Saturday hard.
- Check titles no longer hint at the cause (for example "Is any order in fct_orders twice?" is now "fct_orders: rows
  and distinct orders").
- Home and case pages share one frame from 960 px: at most 1200 px wide, a main column and a 360 px side column.
  Home shows today's case and the week beside practice; the case page shows evidence beside the checks.
- The level note sits inside the "Your job" box.

## [1.2.0] - 2026-11-23: Laptop width and table guide

### Added
- "What's in the database": a fold beside the checks with one plain line on every table (what a row is, where it comes
  from). Row counts are not shown, because in one case type a row count is the answer.

### Changed
- The case page uses two columns from 960 px instead of 1100 px, so laptops at 125–150% scaling are no longer squeezed
  into the phone layout.

## [1.1.0] - 2026-11-22: Friends' feedback

### Added
- A "Your job before 9:00" box on every case listing the two questions the report asks.
- Case type "The Hundredfold Day" gets a viewable Pebble Pay API docs card: amounts are in cents.
- From Daily 23 Nov and in practice: medium hides one of the usual checks, hard hides three.

### Changed
- Every cause option names a concrete mechanism and all four are about the same length, so the answer can't be guessed
  from the wording. The self-test fails if the right one is clearly the longest.
- Openings read as a chain: the alert, a witness with a symptom that matches it, and the boss asking the two report
  questions, never hinting at the cause.
- Solved screen: the result first (time, queries, reports, streak), then the buttons; the share text and legend are
  folded away; the install tip shows only on the first two solves.

### Fixed
- Story lines that were not true for every generated case (for example "thousands of customers" when a case had 300).

## [1.0.0] - 2026-11-22: Public launch

### Added
- MIT licence.
- Search engines may index the site; link previews (title, description, image), `robots.txt` and `sitemap.xml`.

### Removed
- The pilot banner and the test-version notice.

## [0.4.0] - 2026-11-22: Notes, streak cover and story integrity

### Added
- Case notes can be minimized into the Notes button, and on wide screens dragged, resized and moved with arrow keys.
- When Byte covers a missed day, the week, the streak button and the share text say so.
- The self-test checks that every number a story states can be found in the data.

### Fixed
- Seven story claims that did not match the data in some cases (for example Daily #14 said 3,294 emails when the
  batches added up to 3,063).

## [0.3.0] - 2026-11-19: Production incidents

### Added
- Four case types about production incidents: The Missing WHERE, The Double Send, The Wrong Goodbye and The Expensive
  Refresh, with two new characters (Nia, Theo) and several versions of each dialogue line.
- Practice cases #101–136 for the new types.
- Tips on your own SQL (case-sensitive text, the same result as before), Hide/Show for your queries, and a two-column
  case page on wide screens.

## [0.2.0] - 2026-11-16: Engagement

### Added
- First-visit tour, case notes, weekly difficulty (typed numbers and a fill-in query on harder days), a bonus ⭐ for
  proving the number with SQL, beat-my-time links, a countdown to the next daily, Share, an install tip on phones,
  streak protection and the pattern deck.
- A repeatable cross-browser test covering Windows, Mac, Android, iPhone and iPad.

## [0.1.0] - 2026-11-15: Pilot

### Added
- Case file #1, The Missing Revenue, with a full SQL console.
- Daily cases from seven generated case types, a practice library of 100 cases, streaks, the cast, and an installable
  app that works offline.

[Unreleased]: https://github.com/Kishanr7/3am-incident/compare/v1.19.3...HEAD
[1.19.3]: https://github.com/Kishanr7/3am-incident/compare/bfea682a67caa857364224bc77e38f21eb4b32f1...v1.19.3
[1.17.2]: https://github.com/Kishanr7/3am-incident/compare/v1.17.1...v1.17.2
[1.17.1]: https://github.com/Kishanr7/3am-incident/compare/v1.17.0...v1.17.1
[1.17.0]: https://github.com/Kishanr7/3am-incident/compare/v1.16.1...v1.17.0
[1.16.1]: https://github.com/Kishanr7/3am-incident/compare/v1.16.0...v1.16.1
[1.16.0]: https://github.com/Kishanr7/3am-incident/compare/v1.15.2...v1.16.0
[1.15.2]: https://github.com/Kishanr7/3am-incident/compare/v1.15.1...v1.15.2
[1.15.1]: https://github.com/Kishanr7/3am-incident/compare/v1.15.0...v1.15.1
[1.15.0]: https://github.com/Kishanr7/3am-incident/compare/v1.14.0...v1.15.0
[1.14.0]: https://github.com/Kishanr7/3am-incident/compare/v1.13.1...v1.14.0
[1.13.1]: https://github.com/Kishanr7/3am-incident/compare/v1.13.0...v1.13.1
[1.13.0]: https://github.com/Kishanr7/3am-incident/compare/v1.12.0...v1.13.0
[1.12.0]: https://github.com/Kishanr7/3am-incident/compare/v1.11.1...v1.12.0
[1.11.1]: https://github.com/Kishanr7/3am-incident/compare/v1.11.0...v1.11.1
[1.11.0]: https://github.com/Kishanr7/3am-incident/compare/v1.10.0...v1.11.0
[1.10.0]: https://github.com/Kishanr7/3am-incident/compare/v1.9.4...v1.10.0
[1.9.4]: https://github.com/Kishanr7/3am-incident/compare/v1.9.3...v1.9.4
[1.9.3]: https://github.com/Kishanr7/3am-incident/compare/v1.9.2...v1.9.3
[1.9.2]: https://github.com/Kishanr7/3am-incident/compare/v1.9.1...v1.9.2
[1.9.1]: https://github.com/Kishanr7/3am-incident/compare/v1.9.0...v1.9.1
[1.9.0]: https://github.com/Kishanr7/3am-incident/compare/v1.8.2...v1.9.0
[1.8.2]: https://github.com/Kishanr7/3am-incident/compare/v1.8.1...v1.8.2
[1.8.1]: https://github.com/Kishanr7/3am-incident/compare/v1.8.0...v1.8.1
[1.8.0]: https://github.com/Kishanr7/3am-incident/compare/v1.7.0...v1.8.0
[1.7.0]: https://github.com/Kishanr7/3am-incident/compare/v1.6.0...v1.7.0
[1.6.0]: https://github.com/Kishanr7/3am-incident/compare/v1.5.1...v1.6.0
[1.5.1]: https://github.com/Kishanr7/3am-incident/compare/v1.5.0...v1.5.1
[1.5.0]: https://github.com/Kishanr7/3am-incident/compare/v1.4.2...v1.5.0
[1.4.2]: https://github.com/Kishanr7/3am-incident/compare/v1.4.1...v1.4.2
[1.4.1]: https://github.com/Kishanr7/3am-incident/compare/v1.4.0...v1.4.1
[1.4.0]: https://github.com/Kishanr7/3am-incident/compare/v1.3.0...v1.4.0
[1.3.0]: https://github.com/Kishanr7/3am-incident/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/Kishanr7/3am-incident/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/Kishanr7/3am-incident/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/Kishanr7/3am-incident/compare/v0.4.0...v1.0.0
[0.4.0]: https://github.com/Kishanr7/3am-incident/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/Kishanr7/3am-incident/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/Kishanr7/3am-incident/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/Kishanr7/3am-incident/releases/tag/v0.1.0
