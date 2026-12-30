// The bottom bar on phones. Usage: node phone-bar-test.js [baseUrl] [setup]
// Byte's paw is drawn, so it is clear in both themes and never depends on a device's emoji.
const assert = require('node:assert/strict');
const { chromium, webkit, firefox, devices } = require('playwright');
const base = process.argv[2] || 'http://localhost:8767/site/';
const D = (n) => { const d = { ...devices[n] }; delete d.defaultBrowserType; return d; };
const profiles = [
  ['Windows', chromium, { viewport: { width: 1366, height: 768 } }],
  ['Mac', webkit, { viewport: { width: 1440, height: 900 } }],
  ['Android', chromium, D('Pixel 7')],
  ['iPhone', webkit, D('iPhone SE')],
  ['Firefox', firefox, { viewport: { width: 1366, height: 768 } }],
];
let visit = 0;

async function run(browser, options) {
  const ctx = await browser.newContext({ ...options, serviceWorkers: 'block', reducedMotion: 'reduce' }); // no colour fades: a button is read as it ends up
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const size = (width, height) => p.setViewportSize({ width, height });
  const open = async (hash) => {
    await p.goto(base + '?visit=' + (++visit) + hash); // a full load each time
    await p.waitForFunction(() => window.__tai && window.__tai.state && document.getElementById('report').innerHTML);
    await p.evaluate(() => document.fonts.ready);
  };
  // A drawing in the theme's own colours, at every width.
  await open('#/practice/1');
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

  assert.deepEqual(errs, []);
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
