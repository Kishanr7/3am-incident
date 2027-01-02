// The keyboard keeps its place. Usage: node keyboard-test.js [baseUrl] [setup]
// After a check, or a line in Your queries, the focus stays on it and the next check is still the next one. A wrong
// report lands on the first wrong answer, on screen, and pressing Enter again never sends the same report twice. The
// bar's jumps take the focus along. Sent with a click or a tap, nothing scrolls because of the focus, and it never lands
// where Space, the arrow keys or a phone's keyboard would get in the way.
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
let visit = 0;

async function run(browser, options) {
  const ctx = await browser.newContext({ ...options, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { // notes every focus() call that moves the page or the panel of checks
    const focus = HTMLElement.prototype.focus, at = () => [scrollY, (document.getElementById('investigate') || {}).scrollTop].join(); window.moved = [];
    HTMLElement.prototype.focus = function (o) { const from = at(); focus.call(this, o); if (at() !== from) window.moved.push(`${this.id || this.className || this.tagName}: ${from} -> ${at()}`); };
  });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const touch = !!options.hasTouch, press = (s) => (touch ? p.tap(s) : p.click(s));
  const open = async (hash, keep) => {
    await p.goto(base + '?visit=' + (++visit) + hash); // a full load each time
    await p.waitForFunction(() => window.__tai && window.__tai.state && document.getElementById('send'));
    if (!keep) { await p.evaluate(() => TAI.store.reset()); await open(hash, true); }
  };
  const key = async (on, k) => { await p.focus(on); await p.keyboard.press(k); };
  const at = () => p.evaluate(() => { const a = document.activeElement; return a.dataset.id || a.dataset.show || a.id || a.tagName; });
  const settled = async () => { let y = -1; for (let same = 0; same < 4;) { const now = await p.evaluate(() => scrollY); same = now === y ? same + 1 : 0; y = now; await p.waitForTimeout(60); } return y; };
  // Right answers everywhere except in the questions named; returns the first of them as it stands in the page.
  const answer = (wrong) => p.evaluate((w) => {
    const c = window.__tai.state.c;
    for (const q of c.questions) {
      const bad = w.includes(q.id), box = document.getElementById('ans_' + q.id);
      if (box) { box.value = bad ? '1' : String(c.answerQ.value); box.dispatchEvent(new Event('input')); continue; }
      const o = q.options.find((x) => !!x.correct !== bad); document.querySelector(`input[name="${q.id}"][value="${o.id}"]`).click();
    }
    return c.questions.find((q) => w.includes(q.id)).id;
  }, wrong);
  const landed = () => p.evaluate(() => {
    const a = document.activeElement, r = a.getBoundingClientRect(), bar = document.querySelector('.bar').getBoundingClientRect().top;
    return { on: a.name || (a.dataset.q || a.tagName), wrong: a.matches('.opt.wrong input:checked, .numin.wrong'), holds: !!a.querySelector('.opt.wrong, .numin.wrong'), seen: r.top >= -1 && r.top < bar, reports: window.__tai.state.rec.reports.length };
  });

  // 1. A check, shown again, and a line in Your queries: the focus stays, and Tab goes on to the next check.
  await open('#/practice/1');
  const ids = await p.$$eval('#picks .qc', (x) => x.map((b) => b.dataset.id));
  for (const k of ['Enter', 'Space', 'Enter']) { // run, then show again twice
    await key(`#picks .qc[data-id="${ids[1]}"]`, k);
    assert.equal(await at(), ids[1], 'after a check with ' + k);
  }
  let next = ''; for (let i = 0; i < 9 && !ids.includes(next); i++) { await p.keyboard.press('Tab'); next = await at(); } // on phones its result comes in between
  assert.equal(next, ids[2], 'the next check is the next one in Tab order');
  await p.fill('#ownSql', 'SELECT 1'); await key('#runOwn', 'Enter'); assert.equal(await at(), 'runOwn');
  await key('#qhist .qh', 'Enter'); assert.equal(await at(), '1', 'after a line in Your queries');

  // 2. A wrong report: on the first wrong answer and on screen, wherever it is. More Enters don't send it again.
  const medium = await p.evaluate(() => TAI.levelCases('medium')[1]), hard = await p.evaluate(() => TAI.levelCases('hard')[0]);
  for (const [n, wrong] of [[1, ['cause', 'number']], [1, ['number']], [medium, ['number', 'fix']], [medium, ['fix']], [hard, ['where', 'fix']], [hard, ['fix']]]) {
    await open('#/practice/' + n); const first = await answer(wrong);
    await key('#send', 'Enter'); await settled();
    const l = await landed(), what = `practice ${n}, wrong ${wrong}: ${JSON.stringify(l)}`;
    if (touch && first === 'number' && n !== 1) { // the question around the number box: the box would open the phone's keyboard over Maya's reply
      assert.ok(l.on === 'FIELDSET' && l.holds, what); await p.keyboard.press('Tab');
      assert.equal(await at(), 'ans_number'); await p.keyboard.press('Enter');
    } else { assert.equal(l.on, first, what); assert.ok(l.wrong, what); }
    assert.ok(l.seen, 'off screen: ' + what);
    await p.keyboard.press('Enter'); await p.keyboard.press('Enter');
    assert.equal((await landed()).reports, 1, 'Enter sent the same report again: ' + what);
  }
  // In the number box Enter sends, and after a new number it sends again.
  await open('#/practice/' + medium); await answer(['number']);
  await key('#ans_number', 'Enter'); await p.keyboard.press('Enter'); assert.equal((await landed()).reports, 1);
  await p.fill('#ans_number', '2'); await key('#ans_number', 'Enter'); assert.equal((await landed()).reports, 2);

  // 3. The focus itself never moves anything. A real smooth scroll has only just begun when the focus moves, but here it is
  // instant and would hide a jump, so it is held back.
  await open('#/practice/' + medium);
  const still = async (act, what) => {
    await p.evaluate(() => { window.moved = []; }); await act(); await settled();
    assert.deepEqual(await p.evaluate(() => window.moved), [], 'the focus moved the page: ' + what);
  };
  for (const k of [1, 3, 0]) await still(() => press(`#picks .qc >> nth=${k}`), 'a check');
  await p.evaluate(() => { Element.prototype.scrollIntoView = () => {}; });
  for (const w of ['number', 'cause', 'fix']) {
    await answer([w]); await still(() => press('#send'), 'a wrong report on ' + w);
    await answer([w]); await p.focus('#send'); await still(() => p.keyboard.press('Enter'), 'the same by keyboard');
  }
  for (const id of options.viewport.width < 960 ? ['toChecks', 'toReport'] : ['toReport']) { await p.evaluate(() => scrollTo(0, 0)); await still(() => press('#' + id), id); }
  await open('#/practice/1'); await press('#picks .qc >> nth=1');
  assert.equal(await p.evaluate(() => document.activeElement !== document.body && document.activeElement.matches(':focus-visible')), false, 'a focus ring after a click or a tap');
  await open('#/practice/' + medium); await answer(['number']); await press('#send'); await settled();
  assert.ok((await landed()).holds, 'the question with the wrong answer');
  const y0 = await p.evaluate(() => scrollY); await p.keyboard.press('ArrowUp'); await p.keyboard.press('Space'); await settled();
  assert.deepEqual([await p.inputValue('#ans_number'), (await landed()).reports], ['1', 1], 'a key changed the answer or sent it again');
  if (!touch) assert.notEqual(await p.evaluate(() => scrollY), y0, 'the arrow keys and Space still scroll');

  // 4. The bar's jumps: the next Tab is the first control of that part.
  await open('#/practice/1');
  await key('#toReport', 'Enter'); await settled(); await p.keyboard.press('Tab');
  assert.equal(await p.evaluate(() => document.activeElement.name), 'cause');
  if (options.viewport.width < 960) {
    await key('#toChecks', 'Enter'); await settled(); await p.keyboard.press('Tab');
    assert.equal(await at(), ids[0]);
  }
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
