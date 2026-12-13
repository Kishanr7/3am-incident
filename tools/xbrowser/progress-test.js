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
  await a.goto(base + '#/daily/2026-11-31');
  await a.waitForSelector('#howBtn');
  assert.equal(new URL(a.url()).hash, '');
}

(async () => {
  for (const [label, engine, options] of profiles) {
    const browser = await engine.launch();
    try { await check(browser, options); console.log('PASS', label); }
    catch (err) { process.exitCode = 1; console.error('FAIL', label, err); }
    finally { await browser.close(); }
  }
})();
