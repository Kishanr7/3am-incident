// A wrong report costs 15 minutes, so guessing no longer beats checking. Usage: node wrong-report-test.js [baseUrl] [setup]
// On 6 setups, with a fake clock on Mon 4 Jan 2027: guesses an easy daily and an easy practice case with no checks
// (every wrong report adds 15 minutes, said before the first one); a daily from before TAI.WRONG_FROM, an old save in
// progress and a solved save keep their times; the new save field is validated and carried to the new address.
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
const at = (m) => String(8 + Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');

async function open(p, hash) {
  await p.evaluate((h) => { location.hash = h; }, hash);
  await p.waitForFunction((h) => { // the address changes before the case does, so wait for the case itself
    const s = window.__tai && window.__tai.state;
    return s && h === (s.daily ? '#/daily/' + s.iso : '#/practice/' + s.practice) && document.getElementById('send');
  }, hash);
}
const clock = (p) => p.textContent('#clock').then((t) => t.replace(/[^\d:]/g, ''));

// Picks the first option everywhere, then moves only the answers marked wrong, the way a guesser would.
async function guess(p, tap, perWrong) {
  const ids = await p.evaluate(() => window.__tai.state.c.questions.map((q) => q.id));
  const pick = Object.fromEntries(ids.map((id) => [id, 0]));
  assert.match(await p.textContent('#sendNote'), perWrong ? new RegExp(`wrong report costs ${perWrong} minutes`) : /^Pick one answer for each\.$/);
  for (let n = 1; n <= 20; n++) {
    await p.evaluate((pk) => { const c = window.__tai.state.c; for (const q of c.questions) document.querySelector(`input[name="${q.id}"][value="${q.options[pk[q.id]].id}"]`).click(); }, pick);
    await tap('#send');
    const r = await p.evaluate(() => { const rec = window.__tai.state.rec; return { solved: rec.solved, wrong: Object.keys(rec.lastWrong || {}), solvedAt: rec.solvedAt }; });
    if (r.solved) return { reports: n, solvedAt: r.solvedAt };
    assert.equal(await clock(p), at(15 + perWrong * n), `clock after wrong report ${n}`);
    for (const id of r.wrong) pick[id]++;
  }
  throw new Error('not solved in 20 reports');
}

async function run(browser, options) {
  const ctx = await browser.newContext({ ...options, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { try { localStorage.setItem('tai.toured', '1'); } catch (e) { /* private mode */ } });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const tap = (s) => (options.hasTouch ? p.tap(s) : p.click(s));
  await p.clock.install({ time: new Date('2027-01-04T10:00:00') });
  await p.goto(base); await p.waitForSelector('#howBtn');
  await p.evaluate(() => TAI.store.reset());

  // 1. Today's easy daily, guessed with no checks: 15 minutes per wrong report.
  await open(p, '#/daily/2027-01-04');
  assert.equal(await p.evaluate(() => window.__tai.state.c.level), 'easy');
  let g = await guess(p, tap, 15);
  assert.equal(g.solvedAt, 15 + 15 * (g.reports - 1));
  assert.equal(await p.evaluate(() => window.__tai.state.rec.timeline.length), 0);
  const result = await p.innerText('#report');
  assert.ok(result.includes(at(g.solvedAt)), 'solved screen shows ' + at(g.solvedAt));

  // 2. An easy practice case follows the rule at once.
  const n = await p.evaluate(() => TAI.levelCases('easy')[2]);
  await open(p, '#/practice/' + n);
  g = await guess(p, tap, 15);
  assert.equal(g.solvedAt, 15 + 15 * (g.reports - 1));

  // 3. A daily from before WRONG_FROM never changes: wrong reports cost nothing.
  await open(p, '#/daily/2027-01-03');
  assert.equal(await p.evaluate(() => window.__tai.state.c.level), 'easy');
  g = await guess(p, tap, 0);
  assert.equal(g.solvedAt, 15);
  assert.equal(await p.evaluate(() => window.__tai.state.rec.lost), undefined);

  // 4. A save in progress from before the update: its old wrong reports are not charged; new ones are.
  const m = await p.evaluate(() => TAI.levelCases('easy')[3]);
  const card = await p.evaluate((x) => TAI.practiceCase(x).cards[0].id, m);
  await p.evaluate(([x, id]) => TAI.store.put('p' + x, { timeline: [{ t: 'card', id }], reports: [false, false], picks: {}, solved: false }), [m, card]);
  await open(p, '#/practice/' + m);
  assert.equal(await clock(p), '08:20');
  assert.match(await p.textContent('#sendNote'), /^Reports sent: 2\. A wrong report costs 15 minutes\.$/);
  await p.evaluate(() => { const c = window.__tai.state.c; for (const q of c.questions) { const o = q.options.find((x) => !x.correct); document.querySelector(`input[name="${q.id}"][value="${o.id}"]`).click(); } });
  await tap('#send');
  assert.equal(await clock(p), '08:35');
  assert.deepEqual(await p.evaluate(() => window.__tai.state.rec.lost), [[1, 15]]);
  assert.match(await p.textContent('#sendNote'), /^Reports sent: 3\. A wrong report costs 15 minutes\.$/);
  await tap('#hintBtn');
  assert.equal(await clock(p), '08:40');
  await p.reload(); await p.waitForSelector('#send');
  assert.equal(await clock(p), '08:40');
  assert.match(await p.textContent('#e0 .kind'), /08:20/, 'the check before the wrong report keeps its time');
  assert.match(await p.textContent('#e1 .name'), /08:40/, 'the hint after it agrees with the clock');

  // 4b. Something that isn't a number is not a report: no cost, and the other answers are not graded.
  const md = await p.evaluate(() => TAI.levelCases('medium')[1]);
  await open(p, '#/practice/' + md);
  await p.evaluate(() => { const c = window.__tai.state.c; for (const q of c.questions) { const o = q.options.find((x) => !x.correct); const el = document.querySelector(`input[name="${q.id}"][value="${o.id}"]`); if (el) el.click(); } });
  for (const bad of ['  ', 'abc']) {
    await p.fill('input.numin', bad); await tap('#send');
    await p.locator('#report').getByText('I need a number').waitFor({ timeout: 5000 });
    assert.equal(await p.locator('#report .opt.wrong').count(), 0);
    assert.equal(await clock(p), '08:15');
  }
  assert.equal(await p.evaluate(() => window.__tai.state.rec.reports.length), 0);
  await p.fill('input.numin', '1'); await tap('#send');
  assert.equal(await clock(p), '08:30');

  // 5. A solved save keeps its time.
  const s = await p.evaluate(() => TAI.levelCases('easy')[4]);
  await p.evaluate((x) => TAI.store.put('p' + x, { timeline: [], reports: [false, false, true], picks: {}, solved: true, solvedOn: '2026-12-01', solvedAt: 15, queries: 0 }), s);
  await p.evaluate((x) => { location.hash = '#/practice/' + x; }, s);
  await p.waitForFunction((x) => String(window.__tai.state.practice) === String(x) && /closed at/.test(document.getElementById('report').innerText), s);
  assert.ok((await p.innerText('#report')).includes('08:15'));
  assert.equal(await p.evaluate(() => window.__tai.state.rec.solvedAt), 15);

  // 6. The new field is validated, and a carry link transfers it.
  assert.deepEqual(await p.evaluate(() => [[[1, 15]], [[1, 15], [3, 15]], [], 'x', [[1]], [[-1, 15]], [[1, 1.5]], [1, 15]].map((lost) =>
    TAI.validCase('p1', { timeline: [], reports: [], picks: {}, lost }))), [true, true, true, false, false, false, false, false]);
  const rec = JSON.stringify({ timeline: [], reports: [false], picks: {}, solved: false, lost: [[0, 15]] });
  await p.evaluate(() => localStorage.clear());
  await p.goto(base + '?carry=1#carry=' + Buffer.from(JSON.stringify({ 'tai.v1.case.p1': rec })).toString('base64url'));
  await p.waitForSelector('#howBtn');
  assert.equal(await p.evaluate(() => localStorage.getItem('tai.v1.case.p1')), rec);

  const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert.ok(wide <= 1, 'page scrolls sideways by ' + wide);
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
