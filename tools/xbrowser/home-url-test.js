// Usage: node home-url-test.js [baseUrl]
// The home page has no # in its address; cases keep theirs; Back/Forward and old #/ links work.
const { chromium, webkit } = require('playwright');
const BASE = process.argv[2] || 'http://localhost:8767/site/';
(async () => { let fails = 0;
  for (const [n, eng, opt] of [['Chrome', chromium, {}], ['WebKit', webkit, {}], ['iPhone WebKit', webkit, { viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true }]]) {
    const b = await eng.launch(); const ctx = await b.newContext(opt); await ctx.addInitScript(() => localStorage.setItem('tai.toured', '1'));
    const p = await ctx.newPage(); const bugs = []; p.on('pageerror', (e) => bugs.push('pageerror ' + e.message));
    const home = () => p.waitForSelector('#howBtn', { timeout: 8000 }).then(() => true, () => false);
    const caseOn = () => p.waitForSelector('#picks', { timeout: 15000 }).then(() => true, () => false);
    const click = (s) => (opt.hasTouch ? p.tap(s) : p.click(s));
    await p.goto(BASE + '#/'); if (!(await home())) bugs.push('#/ did not show home'); if (p.url().includes('#')) bugs.push('old #/ link not tidied: ' + p.url());
    await click('.hero .btn'); if (!(await caseOn())) bugs.push('Play did not open the case'); if (!/#\/daily\//.test(p.url())) bugs.push('case address lost its #/daily: ' + p.url());
    if ((await p.getAttribute('.case .logo', 'href')) !== './') bugs.push('logo href is not ./');
    await click('.case .logo'); if (!(await home())) bugs.push('logo did not go home'); if (p.url().includes('#')) bugs.push('home address has #: ' + p.url());
    await p.goBack(); if (!(await caseOn())) bugs.push('Back did not return to the case'); if (!/#\/daily\//.test(p.url())) bugs.push('Back address: ' + p.url());
    await p.goForward(); if (!(await home())) bugs.push('Forward did not return home'); if (p.url().includes('#')) bugs.push('Forward address: ' + p.url());
    await p.goto(BASE + '#/practice/3'); await caseOn(); await click('.case .back'); if (!(await home())) bugs.push('back arrow did not go home');
    await p.goto(BASE + '#/daily/2099-01-01'); await p.waitForFunction(() => !location.hash, null, { timeout: 8000 }).catch(() => {}); if (!(await home())) bugs.push('future daily did not fall back home'); if (p.url().includes('#')) bugs.push('fallback address has #: ' + p.url());
    if (bugs.length) process.exitCode = 1;
    console.log((bugs.length ? 'FAIL ' : 'PASS ') + n + (bugs.length ? '\n  - ' + bugs.join('\n  - ') : '')); fails += bugs.length ? 1 : 0;
    await b.close(); }
  console.log(fails ? fails + ' failed' : 'ALL PASS'); })();
