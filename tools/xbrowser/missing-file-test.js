// A game file that doesn't download. Usage: node missing-file-test.js [baseUrl] [setup]
// Fails each file in turn. The game says so in one plain message and no case opens, because without a case file the same
// date would quietly be another case. Try again brings back the very case that was asked for. stats.js is the exception:
// ad blockers stop it, and the game plays on. The service worker never stores a failed download.
const assert = require('node:assert/strict');
const { chromium, webkit, firefox, devices } = require('playwright');
const selectProfiles = require('./select-profiles');
const base = process.argv[2] || 'http://localhost:8767/site/';
const D = (n) => { const d = { ...devices[n] }; delete d.defaultBrowserType; return d; };
const profiles = [
  ['Windows', chromium, { viewport: { width: 1366, height: 768 } }],
  ['Mac', webkit, { viewport: { width: 1440, height: 900 } }],
  ['Android', chromium, D('Pixel 7')],
  ['iPhone', webkit, D('iPhone SE')],
  ['iPad', webkit, D('iPad Mini landscape')],
  ['Small phone', webkit, { ...D('iPhone SE'), viewport: { width: 320, height: 568 } }],
  ['Firefox', firefox, { viewport: { width: 1366, height: 768 } }],
];
const SAYS = 'Part of the game didn’t load. Check your connection.';
const CASE = '#/practice/76?vs=55.4.abXSHd';
let visit = 0;

async function run(browser, options) {
  const ctx = await browser.newContext({ ...options, serviceWorkers: 'block' });
  const p = await ctx.newPage(); const press = (s) => (options.hasTouch ? p.tap(s) : p.click(s));
  await p.clock.setFixedTime(new Date('2026-12-31T10:00:00'));
  let broken = '', how = (r) => r.abort();
  await p.route((u) => !!broken && u.pathname.endsWith('/' + broken), (r) => how(r));
  const go = (hash) => p.goto(base + '?visit=' + (++visit) + hash); // a full load each time
  const stuck = async (what) => {
    await p.locator('[role=alert]').waitFor({ timeout: 8000 }).catch(() => { throw new Error('no message: ' + what); });
    assert.equal((await p.innerText('#app')).replace(/\s+/g, ' ').trim(), SAYS + ' Try again', what);
  };
  const again = async () => { await p.evaluate(() => { window.old = true; }); await press('text=Try again'); await p.waitForFunction(() => !window.old && document.readyState === 'complete'); };
  const opened = () => p.waitForFunction(() => document.getElementById('send')).then(() => p.evaluate(() => [window.__tai.state.c.teaser, window.__tai.state.c.questions.length]));
  // 1. Every file, one at a time. The styles go first, before anything has loaded them: Firefox can still have them in memory
  // from an earlier load, and then the game rightly plays on.
  let right;
  for (const f of ['app.css', 'save-format.js', 'engine.js', 'cases.js', 'cases2.js', 'cases3.js', 'fixes.js', 'tables.js', 'cast.js', 'app.js', 'sql-wasm.js', 'sql-wasm.wasm']) {
    broken = f; await go(CASE); await stuck(f);
    await again(); await stuck(f + ', still missing after Try again');
    broken = ''; await again(); right = right || await opened(); assert.equal(right[1], 4); assert.deepEqual(await opened(), right, f + ': another case after Try again');
    assert.ok(p.url().endsWith(CASE), 'Try again lost the case or the friend’s time: ' + p.url());
  }

  // 2. Without a file that decides the cases, no daily opens and the home page names none.
  for (const f of ['cases.js', 'cases2.js', 'cases3.js', 'fixes.js']) for (const hash of ['', '#/daily/2026-12-31']) { broken = f; await go(hash); await stuck(f + ' on ' + (hash || 'the home page')); }

  // 3. An error page, an empty file and a file cut short are no better than no file.
  for (const [what, answer] of [['503', (r) => r.fulfill({ status: 503, body: 'no' })], ['empty', (r) => r.fulfill({ contentType: 'text/javascript', body: '' })], ['cut short', (r) => r.fulfill({ contentType: 'text/javascript', body: '(function () { const a = 1;' })]])
    for (const f of ['cases2.js', 'app.js', 'sql-wasm.wasm']) { broken = f; how = answer; await go(CASE); await stuck(f + ' ' + what); }
  how = (r) => r.abort();

  // 4. A link that moves a save says so when it can't be read; stats.js is not needed to play.
  broken = 'carry.js'; await go('#carry=e30'); await stuck('carry.js with a save to move');
  await go(CASE); assert.deepEqual(await opened(), right, 'carry.js, nothing to move');
  broken = 'stats.js'; await go(CASE); assert.deepEqual(await opened(), right, 'stats.js');
  await ctx.close();
}

// Chromium lets a test answer the worker's own requests. A failed file is never stored, and the good copy stays.
async function worker(browser) {
  const ctx = await browser.newContext(); const p = await ctx.newPage(); let status = 200;
  await ctx.route((u) => status !== 200 && u.pathname.endsWith('/cases2.js'), (r) => (status ? r.fulfill({ status, contentType: 'text/javascript', body: 'BROKEN' }) : r.abort()));
  const stored = () => p.evaluate(async () => { const out = []; for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) if (r.url.endsWith('/cases2.js')) out.push((await (await caches.match(r)).text()).includes('TEMPLATES.push')); return out; });
  // First visit with the file failing: nothing stored.
  status = 503; await p.goto(base); await p.locator('[role=alert]').waitFor(); assert.deepEqual(await stored(), []);
  status = 200; await p.click('text=Try again'); await p.waitForSelector('#howBtn');
  await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await p.waitForFunction(() => !!navigator.serviceWorker.controller);
  assert.deepEqual(await stored(), [true]);
  for (status of [404, 503]) { await p.reload(); await p.locator('[role=alert]').waitFor(); assert.deepEqual(await stored(), [true], 'a ' + status + ' replaced the good copy'); }
  status = 0; await p.goto(base + '?offline' + CASE); await p.waitForSelector('#send', { state: 'attached' }); // no answer at all: the stored copy plays
  await ctx.close();
}

(async () => {
  let failed = 0;
  for (const [name, engine, options] of selectProfiles(profiles, process.argv[3])) {
    const browser = await engine.launch();
    try { await run(browser, options); if (name === 'Windows') await worker(browser); console.log('PASS  ' + name); } catch (e) { failed++; console.log('FAIL  ' + name + '\n   - ' + e.stack.split('\n').slice(0, 40).join('\n')); }
    await browser.close();
  }
  console.log(failed ? `${failed} setups failed` : 'ALL SETUPS PASS');
  process.exit(failed ? 1 : 0);
})();
