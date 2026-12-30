// Run locally with node progress-test.js http://localhost:8767/site/
const assert = require('node:assert/strict');
const { chromium, webkit, devices } = require('playwright');
const base = process.argv[2] || 'http://localhost:8767/site/';
const profiles = [
  ['Windows', chromium, { viewport: { width: 1366, height: 768 } }],
  ['Mac', webkit, { viewport: { width: 1440, height: 900 } }],
  ['Android', chromium, devices['Pixel 7']],
  ['iPhone', webkit, devices['iPhone SE']],
  ['iPad', webkit, devices['iPad Mini landscape']],
  ['Small phone', webkit, { ...devices['iPhone SE'], viewport: { width: 320, height: 568 } }],
];

async function checkCarry(browser, options) {
  const p = await browser.newPage({ ...options, serviceWorkers: 'block' });
  const encode = data => Buffer.from(JSON.stringify(data)).toString('base64url');
  const record = { timeline: [], reports: [true], picks: {}, solved: true, imported: true };
  const notes = { marks: {}, pins: [], text: '₹45 · café 🐾' };
  const data = {
    'tai.v1': JSON.stringify({ cases: { p1: record } }),
    'tai.v1.case.p2': JSON.stringify({ ...record, notes }),
    'tai.theme': 'dark', 'tai.toured': '1', 'tai.notesPos': '{"x":42}', 'tai.noInstall': '1',
  };
  let n = 0;
  async function visit(payload) {
    const url = base + '?visit=' + (++n); // force a document load, not just a hash change
    await p.goto(url + '#carry=' + payload);
    await p.waitForSelector('#howBtn');
    assert.equal(p.url(), url);
    return p.evaluate(() => ({ ...localStorage }));
  }
  assert.deepEqual(await visit(encode({ ...data, other: 'ignored', 'tai.bad': 1, 'tai.obj': {} })), data);
  assert.deepEqual(await p.evaluate(() => [document.documentElement.dataset.theme,
    TAI.store.get('p1').solved, TAI.store.get('p2').notes]), ['dark', true, notes]);
  for (const key of ['tai.v1', 'tai.v1.case.p2']) {
    await p.evaluate(([k, v]) => { localStorage.clear(); localStorage.setItem(k, v); }, [key, data[key]]);
    assert.deepEqual(await visit(encode({ ...data, [key]: 'broken' })), { [key]: data[key] });
  }
  await p.evaluate(() => localStorage.clear());
  for (const bad of ['!', 'ew', encode([]), encode({ 'tai.a': 'a'.repeat(102400), 'tai.b': 'b'.repeat(102400) })]) {
    assert.deepEqual(await visit(bad), {});
  }
  assert.deepEqual(await visit(encode({ 'tai.v1.case.p1': '{', 'tai.v1': '{}' })), {});
  assert.match(await p.innerText('#transferNotice'), /unreadable/);
  await p.click('#transferNotice button');
  assert.equal(await p.locator('#transferNotice').count(), 0);
  // Old imports could leave invalid keys behind. A valid retry must still work.
  await p.evaluate(() => {
    localStorage.setItem('tai.v1', '{"cases":{}}');
    localStorage.setItem('tai.v1.case.p2', '{');
  });
  assert.deepEqual(await visit(encode(data)), data);
  await p.evaluate(() => localStorage.clear());
  const mixed = JSON.stringify({ cases: { p1: record, p2: {} } });
  assert.deepEqual(await visit(encode({ 'tai.v1': mixed })), { 'tai.v1': data['tai.v1'] });

  await p.evaluate(() => { localStorage.clear(); localStorage.setItem('tai.theme', 'light'); });
  await p.addInitScript(() => {
    if (location.search !== '?quota') return;
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'tai.notesPos') throw new DOMException('Storage full', 'QuotaExceededError');
      return set.call(this, key, value);
    };
  });
  await p.goto(base + '?quota#carry=' + encode(data));
  assert.match(await p.innerText('#transferNotice'), /reopen the old address/);
  assert.equal(p.url(), base + '?quota');
  assert.deepEqual(await p.evaluate(() => ({ ...localStorage })), { 'tai.theme': 'light' });
  assert.deepEqual(await visit(encode(data)), data);

  // Restore the destination even if this browser already has saved cases.
  for (const route of ['#/practice/7?vs=35.1', '#/daily/2026-11-30?vs=35.1']) {
    const url = base + '?shared=' + (++n);
    await p.goto(url + '#carry=' + encode({ route, 'tai.theme': 'light' }));
    await p.waitForSelector('#ownSql', { state: 'attached' });
    assert.equal(p.url(), url + route);
    assert.deepEqual(await p.evaluate(() => [window.__tai.state.vs, localStorage.getItem('tai.theme')]), [{ at: 35, n: 1, code: '' }, 'dark']);
  }
  await p.evaluate(() => localStorage.clear());
  assert.deepEqual(await visit(encode({ route: 'https://example.invalid/' })), {});

  // Neither restoring the feed, showing history nor comparing a new result should run saved SQL.
  const sql = 'SELECT 123 AS original';
  const saved = { picks: {}, reports: [], timeline: [{ t: 'sql', sql, approved: true }] };
  await visit(encode({ 'tai.v1.case.p7': JSON.stringify(saved), 'tai.toured': '1' }));
  await p.evaluate(text => {
    const queryAll = TAI.queryAll;
    window.savedRuns = 0;
    TAI.queryAll = (...args) => { if (args[1] === text) window.savedRuns++; return queryAll(...args); };
    location.hash = '#/practice/7';
  }, sql);
  await p.waitForSelector('[data-run-saved]');
  assert.equal(await p.textContent('#e0 pre.sql'), sql);
  assert.equal(await p.evaluate(() => window.savedRuns), 0);
  await p.evaluate(() => { document.querySelector('details.own').open = true; });
  await p.fill('#ownSql', 'SELECT 2');
  await p.click('#runOwn');
  await p.click('[data-show="0"]');
  assert.equal(await p.evaluate(() => window.savedRuns), 0);
  const clock = await p.textContent('#clock');
  await p.click('[data-run-saved]');
  assert.equal(await p.evaluate(() => window.savedRuns), 1);
  assert.equal(await p.textContent('#clock'), clock);
  assert.equal(await p.locator('#e0 .qres').count(), 1);
  await p.reload();
  await p.waitForSelector('#e0 [data-run-saved]', { state: 'attached' });
  assert.equal(await p.locator('#e0 .qres').count(), 0);
  await p.close();
}

async function check(browser, options) {
  const ctx = await browser.newContext({ ...options, timezoneId: 'Asia/Kolkata' });
  const day = '2026-11-30'; // This long headline used to push Start entirely below a 568 px screen.
  async function tab() {
    const p = await ctx.newPage();
    await p.clock.setFixedTime(new Date(day + 'T06:00:00Z'));
    await p.goto(base);
    await p.waitForSelector('#howBtn');
    return p;
  }
  const a = await tab();
  await a.evaluate(() => document.fonts.ready);
  const start = await a.locator('.hero .primary').boundingBox();
  assert.ok(start.y + start.height <= a.viewportSize().height, 'Start below fold');
  const total = await a.evaluate(() => ['easy', 'medium', 'hard'].flatMap(TAI.levelCases).length);
  assert.equal(total, 122);
  assert.match(await a.innerText('#practice + p'), new RegExp('^' + total + ' more cases'));
  // The line says what each level's own hint says, on an easy, a medium and a hard day.
  for (const [iso, hint, said] of [['2026-12-01', /write one short query/, /one short query on easy and medium/], ['2026-12-02', /write one short query/, /one short query on easy and medium/], ['2026-12-04', /write your own SQL/, /more of your own SQL on hard/]]) {
    await a.clock.setFixedTime(new Date(iso + 'T06:00:00Z')); await a.reload(); await a.waitForSelector('#howBtn');
    assert.match(await a.innerText('.hero .lvl'), hint); assert.match(await a.innerText('#practice + p'), said);
  }
  await a.clock.setFixedTime(new Date(day + 'T06:00:00Z')); await a.reload(); await a.waitForSelector('#howBtn');

  // Start with a real legacy save, including a retired practice case.
  await a.evaluate(() => {
    const retired = Array.from({ length: TAI.PRACTICE_COUNT }, (_, i) => i + 1).find(n => !TAI.listed(n));
    const record = { timeline: [], reports: [true], picks: {}, solved: true, solvedAt: 30, queries: 1 };
    localStorage.setItem('tai.v1', JSON.stringify({ cases: { ['p' + retired]: record, p2: record } }));
  });
  await a.reload();
  await a.click('#statsBtn');
  assert.match(await a.innerText('dialog'), /Practice cases solved:\s*1\s*\/\s*122/);
  await a.keyboard.press('Escape');
  const b = await tab();
  await b.click('.hero .primary');
  await b.waitForSelector('#picks');
  await a.click('.hero .primary');
  await a.waitForSelector('#send');
  await a.evaluate(() => {
    for (const q of window.__tai.state.c.questions) {
      const answer = q.options.find(o => o.correct);
      document.querySelector('input[name="' + q.id + '"][value="' + answer.id + '"]').click();
    }
    document.getElementById('send').click();
  });
  await a.waitForSelector('#copy');
  assert.match(await a.textContent('#shareText'), /\?vs=\d+\.\d+/);
  const code = await a.evaluate(() => TAI.store.exportCode());
  // Even if another tab had the very same case open, it cannot undo a solve.
  await b.waitForFunction(d => TAI.store.get(d)?.solved, day);
  await b.click('#picks .qc');
  await b.waitForSelector('.toast');
  await b.goto(base + '#/practice/1');
  await b.waitForFunction(() => window.__tai.state?.practice === 1); // only the # changed: the old case stays up for a moment
  await b.click('#picks .qc');
  await a.reload();
  await a.waitForSelector('#copy');
  assert.equal(await a.evaluate(c => TAI.store.importCode(c), code), 0);
  assert.match(await a.textContent('#shareText'), /\?vs=\d+\.\d+/);
  assert.deepEqual(await a.evaluate(d => [TAI.store.get(d).solved, TAI.store.get('p1').timeline.length,
    TAI.store.get('p2').solved, TAI.streaks(d).current], day), [true, 1, true, 1]);

  // A code carries completion only. Keep local evidence, notes and attempts.
  await b.close();
  await a.evaluate(d => {
    TAI.store.reset();
    TAI.store.put(d, { timeline: [{ t: 'sql', sql: 'SELECT 1' }], reports: [false], picks: { saved: 'x' },
      notes: { text: 'Keep this', marks: {}, pins: [0] }, solved: false });
  }, day);
  await a.goto(base);
  await a.click('#statsBtn');
  await a.fill('#imp', code);
  await a.click('#impBtn');
  await a.keyboard.press('Escape');
  await a.goto(base + '#/daily/' + day + '?vs=5.3');
  await a.waitForSelector('#copy');
  await a.reload();
  await a.waitForSelector('#copy');
  const record = await a.evaluate(d => TAI.store.get(d), day);
  assert.equal(record.timeline[0].sql, 'SELECT 1');
  assert.equal(record.notes.text, 'Keep this');
  assert.deepEqual(record.notes.pins, [0]);
  assert.deepEqual(record.reports, [false]);
  assert.equal(record.picks.saved, 'x');
  assert.equal(await a.evaluate(c => TAI.store.importCode(c), code), 0);
  assert.match(await a.innerText('.win'), /Imported from a streak code/);
  assert.doesNotMatch(await a.textContent('.win'), /NaN|undefined|\?vs=|before 9:00|beat your time/i);
  assert.equal(await a.locator('.vsres').count(), 0);

  await a.goto(base + '#/daily/2026-11-31');
  await a.waitForSelector('#howBtn');
  assert.equal(new URL(a.url()).hash, '');
  assert.deepEqual(await a.evaluate(() => {
    TAI.store.reset();
    return [TAI.util.validDay('2028-02-29'), TAI.util.validDay('2027-02-29'),
      TAI.store.importCode('TAI1-' + btoa('p1.202611311').replace(/=+$/, '')),
      TAI.store.get('p1'), TAI.store.importCode(TAI.store.exportCode())];
  }), [true, false, -1, null, 0]);
}

(async () => {
  for (const [label, engine, options] of profiles) {
    const browser = await engine.launch();
    try { await checkCarry(browser, options); await check(browser, options); console.log('PASS', label); }
    catch (err) { process.exitCode = 1; console.error('FAIL', label, err); }
    finally { await browser.close(); }
  }
})();
