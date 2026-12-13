# Cross-browser tests

Runs the real game in the three browser engines that matter, at real device sizes, with touch where the device has it.

**Rule: every test run covers all platforms: Windows, Mac, Android and iPhone (plus iPad and a 320 px phone where it applies).** That includes feature tests, not only the full run. After each deploy, run the tests again against the live URL. Report results per platform, and say what could not be tested (real devices, Firefox on this PC, the native share sheet).

| Platform | Setups |
| --- | --- |
| Windows | Chrome 1366×768, Edge 1920×1080 |
| Mac | Safari engine (WebKit) 1440×900, Chrome 1280×800 |
| iPhone | iPhone SE, 13 mini, 15 Pro Max, a 320-px-wide small phone (WebKit, touch) |
| Android | Pixel 7, Galaxy S9+ at 320 px (Chrome, touch) |
| iPad | iPad Mini landscape (WebKit, touch) |

For every setup: first visit (no pop-up, Start on the first screen, easy warm-up link on medium/hard days), the tour from "How it works", today's case by real taps (a check, Byte, own SQL, a wrong report then a right one, copy result), home page (sideways scroll, theme switch, practice levels, stats, streak code in and out, Escape), **all 107 cases with every check opened**, case 1, offline. Text boxes must be 16 px or larger on touch screens (iPhone zooms otherwise). Also checks the daily case in five time zones.

```bash
cd tools/xbrowser
npm init -y && npm i -D playwright@1.61.1 && npx playwright install webkit chromium
python -m http.server 8767 --directory ../..      # in another terminal
node xtest.js http://localhost:8767/site/          # about 10 minutes; screenshots in shots/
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
node progress-test.js http://localhost:8767/site/ # cross-tab saves, legacy and imported progress, listed cases, long headlines and invalid dates on 6 setups
node stats-test.js                                 # visit counts (GoatCounter stubbed, never real), privacy page, 404, CSP from site/_headers, SEO files; 8 setups. Pass a deploy-preview or live URL to test there
node perf-test.js https://3am-incident-kish.netlify.app/  # page speed like Lighthouse mobile (Pixel 7, 4x CPU, slow 4G): FCP, LCP, CLS, KB; first and repeat visit
node responsive-test.js http://localhost:8767/site/ [--shots] # every screen at 26 sizes (280 px to 4K, short landscape) in Chrome + 8 in WebKit: no sideways scroll, nothing off screen, 32 px+ tap targets on touch, nothing under the bottom bar
```

On a Netlify deploy preview, preload `no-netlify-toolbar.js` (`node -r ./no-netlify-toolbar.js xtest.js https://deploy-preview-N--3am-incident-kish.netlify.app/`): previews add a "Collaborate" toolbar that covers the bottom bar on phones, so taps time out. The live site has no toolbar.

On the live site, preload `no-goatcounter.js` (`node -r ./no-goatcounter.js xtest.js https://3am-incident-kish.netlify.app/`) so test runs never send visit counts. Without it, GoatCounter's script loads and its requests show up as console errors and cancelled requests. `stats-test.js` stubs the counter itself.

Limits: WebKit here is Playwright's build of Safari's engine on Windows, not Safari on a real iPhone or Mac. Playwright's own offline switch blocks the service worker in WebKit, so offline is tested by stopping the server instead. Firefox's test build does not start on this PC (missing Windows runtime); Firefox was checked by feature review only.
