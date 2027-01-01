// The bottom bar on phones. Usage: node phone-bar-test.js [baseUrl] [setup]
// As a case opens, the first check is on screen or one tap on "Checks" away, upright and sideways. The bar is one row
// from 300 to 959 px, whatever it has to show. Byte's paw is drawn, so it is clear in both themes and never depends on a
// device's emoji. From 960 px the bar has what it always had.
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
  ['Firefox', firefox, { viewport: { width: 1366, height: 768 } }],
];
const PHONES = [[360, 640], [375, 667], [390, 844], [412, 839]];
let visit = 0;

async function run(browser, options) {
  const ctx = await browser.newContext({ ...options, serviceWorkers: 'block', reducedMotion: 'reduce' }); // no colour fades: a button is read as it ends up
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const press = (s) => (options.hasTouch ? p.tap(s) : p.click(s));
  const size = (width, height) => p.setViewportSize({ width, height });
  const open = async (hash) => {
    await p.goto(base + '?visit=' + (++visit) + hash); // a full load each time
    await p.waitForFunction(() => window.__tai && window.__tai.state && document.getElementById('report').innerHTML);
    await p.evaluate(() => document.fonts.ready);
  };
  const settled = async () => { let y = -1; for (let same = 0; same < 4;) { const now = await p.evaluate(() => scrollY); same = now === y ? same + 1 : 0; y = now; await p.waitForTimeout(60); } };
  const bar = () => p.evaluate(() => {
    const items = [...document.querySelectorAll('.cbar .wrap > *')].filter((x) => x.offsetWidth), box = items.map((x) => x.getBoundingClientRect());
    const accent = getComputedStyle(document.getElementById('send') || document.querySelector('.win .btn.primary')).backgroundColor;
    return { ids: items.map((x) => x.id), rows: new Set(box.map((r) => Math.round(r.top + r.height / 2))).size, left: Math.min(...box.map((r) => r.left)), right: innerWidth - Math.max(...box.map((r) => r.right)),
      low: Math.min(...items.filter((x) => x.matches('a,button')).map((x) => x.offsetHeight)), sideways: document.documentElement.scrollWidth - innerWidth, filled: items.filter((x) => x.matches('a') && getComputedStyle(x).backgroundColor === accent).map((x) => x.textContent) };
  });
  const firstCheck = () => p.evaluate(() => { const r = document.querySelector('#picks .qc').getBoundingClientRect(); return r.top >= 0 && r.bottom <= document.querySelector('.cbar').getBoundingClientRect().top; });

  // 1. The first check is on screen or one tap away: new, in progress, a hard case, and with a friend's challenge on top.
  await size(390, 844); await open('#/practice/1'); await p.evaluate(() => TAI.store.reset());
  const hard = await p.evaluate(() => TAI.levelCases('hard')[0]);
  await p.evaluate(() => TAI.store.put('p2', { timeline: [{ t: 'card', id: TAI.practiceCase(2).cards[1].id }], reports: [], picks: {}, solved: false }));
  for (const [w, h] of PHONES.concat(PHONES.map(([a, b]) => [b, a]))) for (const hash of ['#/practice/1?vs=55.4.abXSHd', '#/practice/2', '#/practice/' + hard]) {
    await size(w, h); await open(hash); const what = `${w}x${h} ${hash}`;
    if (await firstCheck()) continue;
    const b = await p.locator('#toChecks').boundingBox();
    assert.ok(b && b.y >= 0 && b.y + b.height <= h && b.x >= 0 && b.x + b.width <= w, 'Checks is not on the first screen: ' + what);
    assert.equal((await p.textContent('#toChecks')).trim(), 'Checks');
    await press('#toChecks'); await settled();
    assert.ok(await firstCheck(), 'one tap did not bring the first check on screen: ' + what);
  }

  // 2. Checks is the filled button until the first step, then Report, then Result.
  await size(390, 844); await open('#/practice/1');
  assert.deepEqual((await bar()).filled, ['Checks']);
  await press('#picks .qc >> nth=0'); assert.deepEqual((await bar()).filled, ['Report']);
  await p.evaluate(() => { for (const q of window.__tai.state.c.questions) document.querySelector(`input[name="${q.id}"][value="${q.options.find((o) => o.correct).id}"]`).click(); document.getElementById('send').click(); });
  assert.deepEqual((await bar()).filled, ['Result']);

  // 3. One row at every phone width, also late, with many queries and a notes count.
  await p.evaluate(() => TAI.store.put('p3', { timeline: Array.from({ length: 22 }, () => ({ t: 'sql', sql: 'SELECT 1' })), reports: [], picks: {}, solved: false, notes: { marks: { a: 'yes', b: 'no', c: 'no' }, pins: [], text: 'x' } }));
  for (const hash of ['#/practice/2', '#/practice/3']) {
    await open(hash);
    for (const w of [300, 320, 340, 359, 360, 375, 390, 400, 401, 412, 430, 440, 441, 480, 481, 540, 568, 640, 641, 667, 740, 844, 959]) {
      await size(w, w > 500 ? 390 : 800); const b = await bar(), what = `${w}px ${hash} ${JSON.stringify(b)}`;
      assert.equal(b.rows, 1, what); assert.ok(b.left >= 0 && b.right >= 0 && b.sideways <= 1, what); assert.ok(b.low >= 40, 'small buttons: ' + what);
      assert.deepEqual(b.ids.filter((x) => x !== 'qn'), ['clock', 'notesBtn', 'hintBtn', 'toChecks', 'toReport'], what);
    }
  }

  // 4. Byte's paw: a drawing in the theme's own colours, at every width.
  for (const theme of ['light', 'dark']) for (const w of [320, 360, 400, 440, 700, 1366]) {
    await size(w, 800); await p.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
    const { ratio, icon, text } = await p.evaluate(() => {
      const btn = document.getElementById('hintBtn'), svg = btn.querySelector('svg'), light = (c) => { const [r, g, b] = c.match(/[\d.]+/g).map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      if (!svg) return { ratio: 0, icon: 0, text: btn.textContent };
      const [a, b] = [light(getComputedStyle(svg).fill), light(getComputedStyle(btn).backgroundColor)].sort((x, y) => y - x);
      return { ratio: (a + 0.05) / (b + 0.05), icon: svg.getBoundingClientRect().width, text: btn.textContent };
    });
    assert.ok(ratio >= 4.5 && icon >= 18, `Byte's paw in the ${theme} theme at ${w}px: contrast ${ratio.toFixed(1)}, ${icon}px wide`);
    assert.doesNotMatch(text, /\p{Extended_Pictographic}/u, 'an emoji again: its colours depend on the device');
  }

  // 5. Wider than a phone: the bar as it was, and no Checks button, because the checks are beside the case.
  await p.evaluate(() => TAI.store.reset());
  for (const w of [960, 1100, 1366, 1920]) {
    await size(w, 768); await open('#/practice/1'); const b = await bar();
    assert.deepEqual([b.ids, b.filled, b.rows], [['clock', 'qn', 'notesBtn', 'hintBtn', 'toReport'], ['Report'], 1], w + 'px');
    assert.match(await p.innerText('.cbar'), /0\s+queries[^]*Notes[^]*Byte[^]*Report/); assert.ok(await firstCheck(), w + 'px');
  }
  // A previous check stays legible when a different result is showing.
  await size(390, 844); await open('#/practice/1');
  await press('#picks .qc >> nth=0'); await press('#picks .qc >> nth=1');
  for (const theme of ['light', 'dark']) {
    const ratios = await p.evaluate((t) => {
      document.documentElement.dataset.theme = t;
      const card = document.querySelector('.qc.done:not(.showing)');
      const style = getComputedStyle(card);
      const light = (c) => {
        const [r, g, b] = c.match(/[\d.]+/g).map(Number).map(v => v / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
        return .2126 * r + .7152 * g + .0722 * b;
      };
      return ['.kind', '.t'].map(selector => {
        const [lo, hi] = [light(style.backgroundColor), light(getComputedStyle(card.querySelector(selector)).color)].sort((a, b) => a - b);
        return Number(style.opacity) === 1 ? (hi + .05) / (lo + .05) : 0;
      });
    }, theme);
    assert.ok(ratios.every(r => r >= 4.5), theme + ' checked text faded or low contrast: ' + ratios);
  }

  // A repeated hint creates a real toast. It can use both halves of a narrow screen.
  await press('#hintBtn');
  for (const w of [320, 390]) {
    await size(w, 800);
    const box = await p.evaluate(() => {
      document.getElementById('hintBtn').click();
      const r = document.querySelector('.toast').getBoundingClientRect();
      return [r.left, r.width, innerWidth - r.right];
    });
    assert.ok(box[0] >= 12 && box[2] >= 12 && box[1] > w * .65, 'toast at ' + w + 'px: ' + box);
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
