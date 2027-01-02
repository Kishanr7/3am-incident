// Race your friend's investigation. Usage: node race-test.js [baseUrl] [setup]
// One player closes a case with checks, a wrong report, a hint and their own SQL, and shares the link. A friend opens it
// in a fresh browser: no steps are shown before they close the case, then both investigations sit side by side.
// Without a friend, the by-the-book route is the rival. Also: old and edited links, saves with uncharged wrong reports, keyboard, reduced motion, no sideways scroll.
const assert = require('node:assert/strict');
const path = require('path');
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
const SQL = "SELECT 'my private query' AS note";

async function player(browser, options, extra) {
  const ctx = await browser.newContext({ ...options, ...extra, serviceWorkers: 'block' });
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message));
  return p;
}
let visit = 0;
async function open(p, hash) {
  await p.goto(base + '?visit=' + (++visit) + hash); // a full load each time, as from a chat app
  await p.waitForFunction(() => window.__tai && window.__tai.state && document.getElementById('report'));
}
const report = (p, right) => p.evaluate((ok) => {
  const c = window.__tai.state.c;
  for (const q of c.questions) { const o = q.options.find((x) => !!x.correct === ok); document.querySelector(`input[name="${q.id}"][value="${o.id}"]`).click(); }
  document.getElementById('send').click();
}, right);
const rows = (p) => p.evaluate(() => [...document.querySelectorAll('.race tbody tr')].map((tr) => [...tr.children].map((x) => x.textContent.trim())));

// One player's column of the step list: [time, text] for the rows they have.
const column = (list, i) => list.filter((r) => r[i]).map((r) => [r[0], r[i]]);
const rival = (p) => p.textContent('.race thead th:nth-child(3)');

// The key explains exactly the colours in both lanes even with Step by step closed.
async function checkLegend(p) {
  const labels = { key: 'Key check', check: 'Other check', sql: 'Own SQL', hint: 'Hint from Byte', wrong: 'Wrong report' };
  const kinds = await p.locator('.track i:not(.fin)').evaluateAll(items => [...new Set(items.map(i => i.className))].sort());
  const entries = await p.locator('.race-key li').evaluateAll(items => items.map(li => [li.querySelector('i').className, li.innerText.trim()]).sort());
  assert.deepEqual(entries, kinds.map(kind => [kind, labels[kind]]));
  assert.equal(await p.locator('.race-key').isVisible(), kinds.length > 0);
}

async function run(browser, options, name) {
  // The first player: check, wrong report, hint, own SQL, solved = 08:15 + 5 + 15 + 5 + 5 = 08:45, 2 queries.
  const a = await player(browser, options);
  const tap = (p, s) => (options.hasTouch ? p.tap(s) : p.click(s));
  await open(a, '#/practice/1');
  const titles = await a.evaluate(() => window.__tai.state.c.cards.map((x) => x.title));
  const first = await a.evaluate(() => document.querySelector('#picks .qc').textContent);
  await tap(a, '#picks .qc >> nth=0'); await report(a, false);
  await tap(a, '#hintBtn'); await a.fill('#ownSql', SQL); await tap(a, '#runOwn'); await report(a, true);
  const k = titles.findIndex((t) => first.includes(t)); assert.ok(k >= 0);
  const code = String.fromCharCode(97 + k) + 'XHS';
  const mine = [['08:20', titles[k]], ['08:35', 'Wrong report (+15 min)'], ['08:40', 'Hint from Byte'], ['08:45', 'Own SQL✓ Case closed']];
  assert.deepEqual(column(await rows(a), 1), mine);
  // No friend: the rival is every key check in list order, then one own query. Never called the shortest or best way.
  const keys = await a.evaluate(() => window.__tai.state.c.cards.filter((x) => x.key).map((x) => x.title));
  assert.equal(await rival(a), 'By the book');
  assert.equal(await a.locator('.race details').evaluate(el => el.open), false);
  await checkLegend(a);
  assert.deepEqual(column(await rows(a), 2).map((r) => r[1]), [...keys, 'Own SQL✓ Case closed']);
  const bookEnd = 15 + 5 * (keys.length + 1), gap = 45 - bookEnd;
  assert.match(await a.textContent('.race > p'), new RegExp('closes at 08:' + bookEnd + ', ' + (gap ? Math.abs(gap) + ' minutes ' + (gap > 0 ? 'before' : 'after') + ' you' : 'the same time as you')));
  assert.doesNotMatch(await a.innerText('.race'), /shortest|fastest|best|perfect/i);
  const share = await a.textContent('#shareText');
  const hash = share.match(/Beat my time: \S+?(#\S+)/)[1];
  assert.equal(hash, '#/practice/1?vs=45.2.' + code);
  assert.ok(!/private|SELECT/i.test(share), 'the SQL is not shared');

  // The friend: nothing about the steps before closing the case.
  const f = await player(browser, options, { reducedMotion: 'reduce' });
  await open(f, hash);
  assert.match(await f.textContent('.vs'), /08:45 with 2 queries.*side by side/);
  assert.equal(await f.locator('.race').count(), 0);
  assert.ok(!(await f.innerText('#app')).includes('Wrong report ('));
  await tap(f, '#picks .qc >> nth=1'); await report(f, true);
  const got = await rows(f);
  assert.deepEqual(got.map((r) => [r[0], r[2]]), mine);
  assert.match(got[0][1], /✓ Case closed$/);
  assert.match(await f.textContent('.vsres'), /beat your friend by 25 minutes/);
  assert.equal(await f.locator('.lane').count(), 2);
  await checkLegend(f);
  assert.equal(await rival(f), 'Friend'); // a friend replaces the book
  assert.equal(await f.locator('.race > p').count(), 0);
  assert.equal(await f.evaluate(() => getComputedStyle(document.querySelector('.track i')).animationName), 'none');
  assert.equal(await f.locator('#replay').isVisible(), false);
  // Each block is as wide as the time it took, on one shared clock.
  const w = await f.evaluate(() => { const t = document.querySelectorAll('.track')[1]; const W = t.getBoundingClientRect().width; return [...t.querySelectorAll('i:not(.fin)')].map((x) => Math.round(x.getBoundingClientRect().width / W * 45)); });
  assert.deepEqual(w, [5, 15, 5, 5]);
  await f.locator('.race').screenshot({ path: path.join(__dirname, 'shots', `race-${name.replace(/ /g, '-').toLowerCase()}.png`) });

  // The first player opens the friend's link on the solved case: the race is there at once.
  const back = (await f.textContent('#shareText')).match(/Beat my time: \S+?(#\S+)/)[1];
  await open(a, back);
  assert.equal(await rival(a), 'Friend');
  assert.match(await a.textContent('.vsres'), /friend was 25 minutes faster/);

  // Old, cut-off and edited links: the time still counts, no race is made up.
  for (const [vs, banner] of [['45.2', 1], ['45.2.', 1], ['45.2.aX', 1], ['45.2.zzzz', 1], ['45.2.' + 'a'.repeat(300), 1], ['45.2.<b>', 0]]) {
    await open(a, '#/practice/1?vs=' + vs);
    assert.equal(await a.locator('.vsres').count(), banner, vs);
    assert.equal(await rival(a), 'By the book', vs);
  }

  // Keyboard: replay restarts the animation and keeps the focus; the step list opens with Enter.
  assert.equal(await a.evaluate(() => getComputedStyle(document.querySelector('.track i')).animationName), 'step-in');
  await a.evaluate(() => { window.__first = document.querySelector('.track i'); });
  await a.focus('#replay'); await a.keyboard.press('Enter');
  assert.deepEqual(await a.evaluate(() => [window.__first.isConnected, document.activeElement.id]), [false, 'replay']);
  await a.focus('.race summary'); await a.keyboard.press('Enter');
  assert.equal(await a.evaluate(() => document.querySelector('.race details').open), true);

  // A case solved before wrong reports cost time: they are not in the race, and the time is unchanged.
  await a.evaluate(() => { const id = window.__tai.state.c.cards[0].id; TAI.store.reset(); TAI.store.put('p1', { timeline: [{ t: 'card', id }], reports: [false, true], picks: {}, solved: true, solvedOn: '2026-12-01', solvedAt: 20, queries: 1 }); });
  await open(a, '#/practice/1');
  await checkLegend(a);
  assert.deepEqual(column(await rows(a), 1), [['08:20', titles[0] + '✓ Case closed']]);
  assert.match(await a.textContent('#shareText'), /\?vs=20\.1\.a$/);

  // A lucky guess is not praised: it says what the checks would have shown.
  await a.evaluate(() => TAI.store.reset());
  await open(a, '#/practice/1'); await report(a, true);
  const cause = await a.evaluate(() => window.__tai.state.c.questions[0].options.find((o) => o.correct).text);
  const lucky = await a.innerText('.race > p');
  assert.ok(lucky.startsWith('You reported without running a check.') && lucky.includes(cause.replace(/`/g, '')), lucky);
  assert.doesNotMatch(lucky, /beat|faster|minutes|🎉/);
  assert.match(await a.textContent('#shareText'), /\?vs=15\.0$/);
  await open(a, hash); // racing a friend, it still says so
  assert.equal(await rival(a), 'Friend');
  assert.equal(await a.innerText('.race > p'), lucky);
  // An early easy daily asks for no query, so its book has none.
  await open(a, '#/daily/2026-11-17'); await report(a, true);
  assert.ok(!column(await rows(a), 2).some((r) => r[1].includes('Own SQL')));

  for (const p of [a, f]) {
    const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert.ok(wide <= 1, 'page scrolls sideways by ' + wide);
    assert.deepEqual(p.errs, []);
  }
}

(async () => {
  require('fs').mkdirSync(path.join(__dirname, 'shots'), { recursive: true });
  let failed = 0;
  for (const [name, engine, options] of selectProfiles(profiles, process.argv[3])) {
    const browser = await engine.launch();
    try { await run(browser, options, name); console.log('PASS  ' + name); } catch (e) { failed++; console.log('FAIL  ' + name + '\n   - ' + e.stack.split('\n').slice(0, 40).join('\n')); }
    await browser.close();
  }
  console.log(failed ? `${failed} setups failed` : 'ALL SETUPS PASS');
  process.exit(failed ? 1 : 0);
})();
