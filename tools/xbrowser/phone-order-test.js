// Phone order of work: job → channel → checks → tables → your SQL → report. A check's result opens right under the
// check you tapped (one at a time); your own query's result stays under Run. Laptops keep the result under the SQL.
// Usage: node phone-order-test.js [baseUrl]
const { chromium, webkit, devices } = require('playwright');
const BASE = process.argv[2] || 'http://localhost:8767/site/';
const D = (n) => { const d = { ...devices[n] }; delete d.defaultBrowserType; return d; };

const SETUPS = [
  ['iPhone SE (WebKit)', webkit, D('iPhone SE')],
  ['Small phone 320 (WebKit)', webkit, { ...D('iPhone SE'), viewport: { width: 320, height: 568 } }],
  ['iPhone 15 Pro Max (WebKit)', webkit, D('iPhone 15 Pro Max')],
  ['Pixel 7 (Chrome)', chromium, D('Pixel 7')],
  ['Galaxy S9+ (Chrome)', chromium, { ...D('Galaxy S9+'), viewport: { width: 320, height: 658 } }],
  ['iPad Mini portrait (WebKit)', webkit, D('iPad Mini')],
  ['Windows Chrome', chromium, { viewport: { width: 1366, height: 768 } }],
  ['Mac Safari engine', webkit, { viewport: { width: 1440, height: 900 } }],
];
const CASES = ['practice/1', 'practice/80', 'practice/76']; // easy, medium, hard

(async () => {
  let fails = 0;
  for (const [label, eng, opts] of SETUPS) {
    const bugs = [];
    const b = await eng.launch(); const ctx = await b.newContext(opts);
    await ctx.addInitScript(() => localStorage.setItem('tai.toured', '1'));
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    const touch = !!opts.hasTouch; const tap = (s) => (touch ? p.tap(s) : p.click(s));
    try {
      await p.goto(BASE + '#/'); await p.waitForSelector('#howBtn'); await p.evaluate(() => TAI.store.reset());
      for (const route of CASES) {
        await p.goto(BASE + '#/' + route); await p.waitForFunction(() => window.__tai && window.__tai.state && document.getElementById('picks'));
        await p.waitForTimeout(300);
        const W = await p.evaluate(() => innerWidth), narrow = W < 960;
        const top = (s) => p.evaluate((x) => { const el = document.querySelector(x); return el ? el.getBoundingClientRect().top + scrollY : null; }, s);
        if (narrow) {
          const order = [['job', '#brief'], ['channel', '.chatcol'], ['checks', '#picks'], ['tables', '#investigate .tables'], ['your SQL', 'details.own'], ['report', '#report']];
          const ys = []; for (const [, s] of order) ys.push(await top(s));
          for (let k = 1; k < order.length; k++) if (!(ys[k] > ys[k - 1])) bugs.push(`${route}: ${order[k][0]} is not below ${order[k - 1][0]} (${Math.round(ys[k])} vs ${Math.round(ys[k - 1])})`);
        }
        // tap the first two checks: one result each time, right under the tapped check on phones
        for (const k of [0, 1]) {
          const id = await p.locator('#picks .qc').nth(k).getAttribute('data-id');
          await tap(`#picks .qc[data-id="${id}"]`); await p.waitForTimeout(700);
          if ((await p.locator('#feed .entry.active').count()) !== 1) bugs.push(`${route}: not exactly one result after check ${k + 1}`);
          const g = await p.evaluate((x) => { const a = document.querySelector('#feed .entry.active'), btn = document.querySelector(`#picks .qc[data-id="${x}"]`), own = document.querySelector('details.own');
            const r = a.getBoundingClientRect(), bb = btn.getBoundingClientRect();
            return { gap: r.top - bb.bottom, inPicks: !!a.closest('#picks'), belowSql: r.top >= own.getBoundingClientRect().bottom - 1, onScreen: r.top >= -2 && r.top < innerHeight, btnOn: bb.top >= -2 && bb.bottom <= innerHeight }; }, id);
          if (narrow) {
            if (!g.inPicks || g.gap < 0 || g.gap > 24) bugs.push(`${route}: result of check ${k + 1} is not right under it (gap ${Math.round(g.gap)}, inPicks ${g.inPicks})`);
            if (!g.onScreen || !g.btnOn) bugs.push(`${route}: check ${k + 1} or its result is off screen after the tap`);
          } else if (g.inPicks || !g.belowSql) bugs.push(`${route}: on a laptop the result should stay under your SQL`);
        }
        // show the first check again (free): it opens under that check
        const q0 = await p.textContent('#qn');
        await tap('#picks .qc >> nth=0'); await p.waitForTimeout(500);
        if ((await p.textContent('#qn')) !== q0) bugs.push(`${route}: showing a checked check again cost a query`);
        if (narrow && !(await p.evaluate(() => { const a = document.querySelector('#feed .entry.active'); return a && a.closest('#picks') && a.closest('#feed').previousElementSibling === document.querySelector('#picks .qc'); }))) bugs.push(`${route}: re-shown check is not under the first check`);
        // your own query: the result goes back under Run
        await p.fill('#ownSql', 'SELECT 1 AS one;'); await tap('#runOwn'); await p.waitForTimeout(500);
        const s = await p.evaluate(() => { const a = document.querySelector('#feed .entry.active'), run = document.getElementById('runOwn').getBoundingClientRect(); return a ? { inPicks: !!a.closest('#picks'), gap: a.getBoundingClientRect().top - run.bottom } : null; });
        if (!s || s.inPicks || s.gap < 0 || s.gap > 160) bugs.push(`${route}: your query's result is not under Run (${JSON.stringify(s)})`);
        if (await p.locator('#picks #feed').count()) bugs.push(`${route}: the result list was left among the checks`);
        if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) bugs.push(`${route}: sideways scroll`);
        if (narrow) await p.screenshot({ path: `shots/phoneorder-${label.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.png` });
      }
      await p.evaluate(() => TAI.store.reset());
    } catch (e) { bugs.push('STOPPED: ' + e.message.split('\n')[0]); }
    for (const e of errs) bugs.push('page error: ' + e);
    console.log((bugs.length ? 'FAIL ' : 'PASS ') + label + (bugs.length ? '\n  - ' + bugs.join('\n  - ') : ''));
    if (bugs.length) fails++;
    await b.close();
  }
  console.log(fails ? `${fails} setup(s) failed` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
