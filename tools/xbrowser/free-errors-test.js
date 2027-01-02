// A query that can't start is free. Usage: node free-errors-test.js [baseUrl] [setup]
// A typo, an unknown table or column, or a statement SQLite refuses costs no time and is counted nowhere: clock, query
// count, Your queries, the save, the share text, the race. The error and the tips for other SQL dialects show under Run.
// A query that starts and then fails still costs, so one built to fail on a wrong guess can't test answers for free.
// Dailies before TAI.FREE_ERRORS_FROM, saved steps, solved times and old links keep what they had.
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
const FAILS = 'abs(-9223372036854775808)'; // starts fine, then "integer overflow"
let visit = 0;

async function run(browser, options) {
  const ctx = await browser.newContext({ ...options, serviceWorkers: 'block' });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.clock.install({ time: new Date('2027-01-11T10:00:00') }); // the day the rule starts for dailies
  const open = async (hash) => {
    await p.goto(base + '?visit=' + (++visit) + hash); // a full load each time
    await p.waitForFunction(() => window.__tai && window.__tai.state && document.getElementById('report').innerHTML);
  };
  const own = async (sql) => {
    await p.fill('#ownSql', sql); await (options.hasTouch ? p.tap('#runOwn') : p.click('#runOwn'));
    return p.evaluate(() => ({ clock: document.getElementById('clock').textContent.replace(/[^\d:]/g, ''), queries: parseInt(document.getElementById('qn').getAttribute('aria-label'), 10),
      steps: window.__tai.state.rec.timeline.length, listed: document.querySelectorAll('#qhist .qh').length, out: document.getElementById('ownOut').innerText }));
  };
  const count = (r) => [r.clock, r.queries, r.steps, r.listed];
  const solve = () => p.evaluate(() => {
    const c = window.__tai.state.c;
    for (const q of c.questions) { const o = q.options.find((x) => x.correct); document.querySelector(`input[name="${q.id}"][value="${o.id}"]`).click(); }
    document.getElementById('send').click();
  });

  // 1. Nothing that can't start costs anything, wherever the mistake is. Nothing is saved either.
  await open('#/practice/1');
  assert.match(await p.textContent('#runOwn + span'), /Errors before it runs are free/);
  for (const [sql, error] of [['SELEC 1', /syntax error/], ['SELECT nope FROM orders', /no such column: nope/], ['SELECT * FROM nope', /no such table: nope/],
    ['SELECT 1; SELEC 2', /syntax error/], ['SELECT 1;\n-- then\nSELECT nope FROM orders', /no such column/], ['DROP TABLE sqlite_master', /may not be dropped/],
    ['SELECT', /incomplete input/], ['-- only a note', /no statement to run/]]) {
    const r = await own(sql);
    assert.deepEqual(count(r), ['08:15', 0, 0, 0], sql);
    assert.match(r.out, error, sql); assert.match(r.out, /SQL error/, sql); assert.match(r.out, /cost no time/, sql);
  }
  assert.equal(await p.evaluate(() => localStorage.getItem('tai.v1.case.p1')), null);
  assert.equal(await p.locator('#feed .entry').count(), 0);
  assert.match((await own('SELECT created_at::date FROM orders')).out, /DATE\(x\)/, 'the tip for another dialect shows under Run');

  // 2. No free look at the data: a right and a wrong guess give the same free answer, and a tip never names a value.
  const [n, source] = await p.evaluate(() => { const v = TAI.query(window.__tai.state.db, 'SELECT COUNT(*), MIN(source) FROM orders').values[0]; return v; });
  const guess = (x, then) => `SELECT CASE WHEN (SELECT COUNT(*) FROM orders) = ${x} THEN 1 ELSE ${FAILS} END${then}`;
  const [right, wrong] = [await own(guess(n, '; SELECT typo')), await own(guess(n + 1, '; SELECT typo'))];
  assert.equal(right.out, wrong.out); assert.deepEqual(count(right), count(wrong)); assert.equal(wrong.clock, '08:15');
  assert.ok(!(await own(`SELEC '${source.toUpperCase()}'`)).out.includes(source), 'a free error says how a value is spelled in the data');

  // 3. A query that starts costs 5 minutes, also when it then fails. The step is saved before the query runs, so one that
  // hangs is not free after a reload.
  assert.deepEqual(count(await own(guess(n, ''))), ['08:20', 1, 1, 1]);
  let r = await own(guess(n + 1, ''));
  assert.deepEqual(count(r), ['08:25', 2, 2, 2]);
  assert.match(r.out, /integer overflow/); assert.match(r.out, /counts as a query/); assert.doesNotMatch(r.out, /no time/);
  assert.deepEqual(count(await own('-'.repeat(200) + '\nCREATE TEMP TABLE t(n); SELEC 1')), ['08:30', 3, 3, 3], 'the first statement had run'); // a banner of dashes must not freeze the page
  assert.deepEqual(count(await own('CREATE TEMP TABLE u AS SELECT 7 AS n; SELECT n FROM u')), ['08:35', 4, 4, 4]);
  assert.match(await p.innerText('#feed .entry.active table'), /7/, 'a statement may need a table made just before it');
  await p.evaluate(() => { const all = TAI.queryAll; TAI.queryAll = (...a) => { window.savedFirst = JSON.parse(localStorage.getItem('tai.v1.case.p1')).timeline.length; return all(...a); }; });
  await own('SELECT 2'); assert.equal(await p.evaluate(() => window.savedFirst), 5);

  // 4. Free errors are nowhere in the result: time, query count, share text and race.
  await p.evaluate(() => TAI.store.reset()); await open('#/practice/1');
  await own('SELEC 1'); await own('SELECT 1');
  const gap = await p.evaluate(() => { const o = document.getElementById('ownOut'); return o.getBoundingClientRect().bottom - o.lastElementChild.getBoundingClientRect().bottom; });
  assert.ok(gap <= 16, `the error left ${gap} px of empty space above the next result`);
  await own('SELECT * FROM nope'); await solve();
  const share = await p.textContent('#shareText');
  assert.match(share, /\n🟪\n/); assert.match(share, /\?vs=20\.1\.S$/);
  assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.race tbody tr')].map((t) => t.children[1].textContent).filter(Boolean)), ['Own SQL✓ Case closed']);
  assert.deepEqual(await p.evaluate(() => { const { solvedAt, queries } = window.__tai.state.rec; return [solvedAt, queries]; }), [20, 1]);

  // 5. Dailies: from the start date free, before it exactly as they were published.
  await open('#/daily/2027-01-11');
  assert.deepEqual(count(await own('SELEC 1')), ['08:15', 0, 0, 0]);
  await open('#/daily/2027-01-10');
  assert.doesNotMatch(await p.textContent('#runOwn + span'), /free/);
  r = await own('SELECT created_at::date FROM nope');
  assert.deepEqual(count(r), ['08:20', 1, 1, 1]); assert.match(r.out, /SQL error/); assert.doesNotMatch(r.out, /no time|counts as/);
  assert.match(await p.innerText('#feed .entry.active .tips'), /DATE\(x\)/);

  // 6. Steps already saved keep their cost, solved cases their time, and an old link its run.
  const failed = { t: 'sql', sql: 'SELEC 1' };
  await p.evaluate((e) => {
    TAI.store.put('p2', { timeline: [e], reports: [], picks: {}, solved: false });
    TAI.store.put('p6', { timeline: [e], reports: [true], picks: {}, solved: true, solvedOn: '2026-12-01', solvedAt: 20, queries: 1 });
  }, failed);
  await open('#/practice/2');
  assert.deepEqual(count(await own('SELEC 2')), ['08:20', 1, 1, 1]);
  await open('#/practice/6?vs=20.1.S');
  assert.match(await p.textContent('#shareText'), /\?vs=20\.1\.S$/);
  assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.race tbody tr')].map((t) => [...t.children].map((x) => x.textContent))), [['08:20', 'Own SQL✓ Case closed', 'Own SQL✓ Case closed']]);

  const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert.ok(wide <= 1, 'page scrolls sideways by ' + wide);
  assert.deepEqual(errs, []);
  await ctx.close();
}

(async () => {
  let failed = 0;
  for (const [name, engine, options] of selectProfiles(profiles, process.argv[3])) {
    const browser = await engine.launch();
    try { await run(browser, options); console.log('PASS  ' + name); } catch (e) { failed++; console.log('FAIL  ' + name + '\n   - ' + e.stack.split('\n').slice(0, 40).join('\n')); }
    await browser.close();
  }
  console.log(failed ? `${failed} setups failed` : 'ALL SETUPS PASS');
  process.exit(failed ? 1 : 0);
})();
