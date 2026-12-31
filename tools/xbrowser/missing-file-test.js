// A game file that doesn't download. Usage: node missing-file-test.js [baseUrl] [setup]
// Fails each file in turn. The game says so in one plain message, and Try again brings back the very case that was asked for.
// stats.js is the exception: ad blockers stop it, and the game plays on.
const assert = require('node:assert/strict');
const { chromium, webkit, firefox, devices } = require('playwright');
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
  for (const f of ['app.css', 'save-format.js', 'engine.js', 'tables.js', 'cast.js', 'app.js', 'sql-wasm.js', 'sql-wasm.wasm']) {
    broken = f; await go(CASE); await stuck(f);
    await again(); await stuck(f + ', still missing after Try again');
    broken = ''; await again(); right = right || await opened(); assert.equal(right[1], 4); assert.deepEqual(await opened(), right, f + ': another case after Try again');
    assert.ok(p.url().endsWith(CASE), 'Try again lost the case or the friend’s time: ' + p.url());
  }

  // 2. An error page, an empty file and a file cut short are no better than no file.
  for (const [what, answer] of [['503', (r) => r.fulfill({ status: 503, body: 'no' })], ['empty', (r) => r.fulfill({ contentType: 'text/javascript', body: '' })], ['cut short', (r) => r.fulfill({ contentType: 'text/javascript', body: '(function () { const a = 1;' })]])
    for (const f of ['app.js', 'sql-wasm.wasm']) { broken = f; how = answer; await go(CASE); await stuck(f + ' ' + what); }
  how = (r) => r.abort();

  // 3. A link that moves a save says so when it can't be read; stats.js is not needed to play.
  broken = 'carry.js'; await go('#carry=e30'); await stuck('carry.js with a save to move');
  await go(CASE); assert.deepEqual(await opened(), right, 'carry.js, nothing to move');
  broken = 'stats.js'; await go(CASE); assert.deepEqual(await opened(), right, 'stats.js');
  await ctx.close();
}

(async () => {
  let failed = 0;
  for (const [name, engine, options] of profiles.filter(([n]) => !process.argv[3] || n === process.argv[3])) {
    const browser = await engine.launch();
    try { await run(browser, options); console.log('PASS  ' + name); } catch (e) { failed++; console.log('FAIL  ' + name + '\n   - ' + e.stack.split('\n').slice(0, 40).join('\n')); }
    await browser.close();
  }
  console.log(failed ? `${failed} setups failed` : 'ALL SETUPS PASS');
  process.exit(failed ? 1 : 0);
})();
