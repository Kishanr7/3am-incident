# Cross-browser tests

Runs the real game in the three browser engines that matter, at real device sizes, with touch where the device has it.

**Rule: every test run covers all platforms: Windows, Mac, Android and iPhone (plus iPad and a 320 px phone where it applies).** That includes feature tests, not only the full run. After each deploy, run the tests again against the live URL. Report results per platform, and say what could not be tested (real devices, the native share sheet).

| Platform | Setups |
| --- | --- |
| Windows | Chrome 1366×768, Edge 1920×1080 |
| Mac | Safari engine (WebKit) 1440×900, Chrome 1280×800 |
| iPhone | iPhone SE, 13 mini, 15 Pro Max, a 320-px-wide small phone (WebKit, touch) |
| Android | Pixel 7, Galaxy S9+ at 320 px (Chrome, touch) |
| iPad | iPad Mini landscape (WebKit, touch) |

For tests with an optional setup argument, omit it to run every setup or give an exact name after the URL, such as `Windows` or `"Small phone"`. `xtest.js` also accepts part of a profile label, ignoring case. A blank or unmatched name exits with an error and lists that script’s choices.

For every setup: first visit (no pop-up, Start on the first screen, easy warm-up link on medium/hard days), the tour from "How it works", today's case by real taps (a check, Byte, own SQL, a wrong report then a right one, copy result), home page (sideways scroll, theme switch, practice levels, stats, streak code in and out, Escape), **all 143 cases (7 daily and 136 practice) with every check opened**, case 1, offline. Text boxes must be 16 px or larger on touch screens (iPhone zooms otherwise). Also checks the daily case in five time zones.

```bash
cd tools/xbrowser
npm init -y && npm i -D playwright@1.61.1 && npx playwright install webkit chromium firefox
python -m http.server 8767 --directory ../..      # in another terminal
node device-filter-test.js                         # check valid selections and reject blank or unknown names in all eight runners
node xtest.js http://localhost:8767/site/          # about 10 minutes; screenshots in shots/
XTEST_TRACE=1 node xtest.js http://localhost:8767/site/ "Safari (WebKit) 1440" # profile trace in shots/, 20s per cleanup step
node offline-test.js                               # loads the site, switches the server off, plays a case
node notes-test.js http://localhost:8767/site/     # case notes drawer on 6 setups
node phone-order-test.js http://localhost:8767/site/ # phone order (job, channel, checks, tables, SQL, report), result under the tapped check, laptops unchanged, on 8 setups
node sqltips-test.js http://localhost:8767/site/   # own-SQL tips, several statements, 10-row cap, one result at a time, Your queries on the right, wide-screen layout on 9 setups
node newtypes-test.js http://localhost:8767/site/  # Daily #12–#22 on a fake clock: all 11 case types, new cast, 10-card deck, 8 setups
node notesmove-test.js http://localhost:8767/site/ # notes: minimize into the Notes button, reopen in place, drag, arrow keys, remembered position, 8 setups
node streakui-test.js http://localhost:8767/site/  # a missed day covered by Byte is shown on the week, the streak button and in words, 8 setups
node runinplace-test.js http://localhost:8767/site/ # Run on your own query or the bonus query keeps the page still; the result (never right/wrong) shows right under Run, 10 setups
node hints-test.js http://localhost:8767/site/   # four wrong numbers on a medium and a hard case: one more hint from Byte each time, never the full answer query, then the right number solves it; 11 setups
node home-url-test.js http://localhost:8767/site/ # the home address has no #; old #/ links tidied; logo, back arrow, Back/Forward; Chrome, WebKit, iPhone
node progress-test.js http://localhost:8767/site/ # carry links, retry and rollback, saved SQL, cross-tab saves, streak imports, listed cases, long headlines and dates on 6 setups
node wrong-report-test.js http://localhost:8767/site/ # a wrong report costs 15 minutes; dailies before the start date, old saves and solved times unchanged; carry links keep the cost; 7 setups with Firefox
node deadline-test.js http://localhost:8767/site/ # Maya at 08:45 and after 9:00: once each, kept over a reload, never a step, no focus change; 7 setups with Firefox, or name one
node free-errors-test.js http://localhost:8767/site/ # a query that can't start is free and counted nowhere, one that fails while running costs, no way to test answers for free; earlier dailies, saves and links unchanged; 7 setups with Firefox, or name one
node keyboard-test.js http://localhost:8767/site/ # focus after a check, a wrong report and the bar's jumps; nothing scrolls because of it with a mouse or by touch; 7 setups with Firefox, or name one
node phone-bar-test.js http://localhost:8767/site/ # the first check one tap away, upright and sideways; the bar on one row from 300 px; Byte's paw and completed checks clear in both themes, message width on phones; wide screens unchanged; 5 setups with Firefox, or name one
node missing-file-test.js http://localhost:8767/site/ # each game file failing in turn: one message, no case opens, Try again brings back the same case, the service worker stores no failed download; 7 setups with Firefox, or name one
node race-test.js http://localhost:8767/site/ # challenge links with steps: hidden until solved, both investigations side by side with a colour key, the by-the-book rival, old and edited links, keyboard, reduced motion; 7 setups with Firefox, or name one
node stats-test.js                                 # visit counts (GoatCounter stubbed, never real), privacy page, 404, CSP from site/_headers, SEO files; 8 setups. Pass a deploy-preview or live URL to test there
node perf-test.js https://3am.kishanr7.com/  # page speed like Lighthouse mobile (Pixel 7, 4x CPU, slow 4G): FCP, LCP, CLS, KB; first and repeat visit
node responsive-test.js http://localhost:8767/site/ [--shots] # every screen at 26 sizes (280 px to 4K, short landscape) in Chrome + 8 in WebKit: no sideways scroll, nothing off screen, 32 px+ tap targets on touch, nothing under the bottom bar
```

On the live site, preload `no-goatcounter.js` (`node -r ./no-goatcounter.js xtest.js https://3am.kishanr7.com/`) so test runs never send visit counts. Without it, GoatCounter's script loads and its requests show up as console errors and cancelled requests. `stats-test.js` stubs the counter itself.

Limits: WebKit here is Playwright's build of Safari's engine on Windows, not Safari on a real iPhone or Mac. Playwright's own offline switch blocks the service worker in WebKit, so offline is tested by stopping the server instead. Firefox (Playwright 1.61.1, firefox-1532) runs the wrong-report, race, deadline, free-errors, keyboard, phone-bar and missing-file tests; the older tests don't use it yet. It is desktop Firefox on Windows, not Firefox on a phone.
