// Maya speaks up at 08:45 and once 9:00 has passed. Usage: node deadline-test.js [baseUrl] [setup]
// Her lines are worked out from the clock: a reload never repeats or loses one, they are not steps (no query, no time, not in
// the share text), take no focus and are announced politely. The wrong-report cost is named only where it applies.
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
async function open(p, hash) {
  await p.goto(base + '?visit=' + (++visit) + hash); // a full load each time
  await p.waitForFunction(() => window.__tai && window.__tai.state && document.getElementById('send'));
}
const report = (p, right) => p.evaluate((ok) => {
  const c = window.__tai.state.c;
  for (const q of c.questions) { const o = q.options.find((x) => !!x.correct === ok); document.querySelector(`input[name="${q.id}"][value="${o.id}"]`).click(); }
  document.getElementById('send').click();
}, right);
const clock = (p) => p.textContent('#clock').then((t) => t.replace(/[^\d:]/g, ''));
// Everything said after the opening messages, in order: ['Byte', '08:20'], ['Maya', '08:45', text]…
const said = (p) => p.evaluate(() => [...document.querySelectorAll('#chat .msg')].slice(window.__tai.state.c.intro.length).map((m) => {
  const n = m.querySelector('.name'), [who, at] = n.textContent.split(' · ');
  return who === 'Byte' ? [who, at] : [who, at, m.querySelector('.bubble').textContent.slice(n.textContent.length)];
}));
const maya = async (p) => (await said(p)).filter((x) => x[0].startsWith('Maya')).map((x) => x.slice(1));

async function run(browser, options) {
  const ctx = await browser.newContext({ ...options, serviceWorkers: 'block' });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const tap = (s) => (options.hasTouch ? p.tap(s) : p.click(s));
  const spend = async (n) => { for (let i = 0; i < n; i++) { await p.fill('#ownSql', 'SELECT 1'); await tap('#runOwn'); } }; // 5 minutes each
  const UP_TO = 'It’s 08:45. A wrong report now would take us right up to the 9:00 meeting. Be sure before you send it.';
  const LATE = 'The meeting has started without the number. I still need it, so take the time to get it right.';

  // Check 08:20, wrong 08:35, query 08:40: nothing yet. Hint 08:45: Maya, after Byte.
  await open(p, '#/practice/1');
  assert.equal(await p.getAttribute('#chat', 'aria-live'), 'polite');
  await tap('#picks .qc >> nth=0'); await report(p, false); await spend(1);
  assert.deepEqual(await maya(p), []);
  await p.focus('#hintBtn'); await p.keyboard.press('Enter');
  assert.equal(await clock(p), '08:45');
  const chat = [['Byte', '08:45'], ['Maya, CFO', '08:45', UP_TO]];
  const name = await p.evaluate(() => document.querySelector('#maya-due .name').textContent.split(' · ')[0]); chat[1][0] = name;
  assert.deepEqual(await said(p), chat);
  assert.equal(await p.evaluate(() => document.activeElement.id), 'hintBtn', 'focus stays');
  assert.equal(await p.locator('dialog[open], .toast').filter({ hasText: '9:00' }).count(), 0);
  assert.equal(await p.evaluate(() => window.__tai.state.rec.timeline.length), 3, 'not a step');
  const phone = options.viewport.width < 1100;
  assert.equal(await p.locator('#dueNote').isVisible(), phone, 'the reminder waits by Send where the channel is off screen');
  if (phone) assert.equal(await p.textContent('#dueNote'), 'Maya: ' + UP_TO);
  // Asking Byte again before running that check: the same hint, free, not a step.
  await tap('#hintBtn');
  assert.equal(await clock(p), '08:45'); assert.deepEqual(await said(p), chat);
  await p.reload(); await p.waitForSelector('#send', { state: 'attached' });
  assert.deepEqual(await said(p), chat, 'a reload repeats and loses nothing');

  // A wrong report takes the clock to 09:00: still on time. The next step is late.
  await report(p, false);
  assert.equal(await clock(p), '09:00'); assert.equal((await maya(p)).length, 1);
  assert.match(await p.textContent('#dueNote'), /^Maya: It’s 09:00\. A wrong report now would make us late/, 'the reminder by Send follows the clock');
  await tap('#picks .qc >> nth=1');
  assert.deepEqual((await maya(p))[1], ['09:05', LATE]);
  assert.equal(await p.textContent('#dueNote'), 'Maya: ' + LATE);
  await p.evaluate(() => { const S = window.__tai.state, id = S.c.chain.find((x) => !S.rec.timeline.some((e) => e.id === x && e.t === 'card')); document.querySelector(`#picks [data-id="${id}"]`).click(); });
  await tap('#hintBtn'); chat.push([name, '09:05', LATE], ['Byte', '09:15']);
  await p.reload(); await p.waitForSelector('#send', { state: 'attached' });
  assert.deepEqual(await said(p), chat);
  await report(p, true);
  assert.match(await p.textContent('#shareText'), /\?vs=75\.4\.[a-z]XSHX[a-z][a-z]H$/);
  assert.deepEqual(await said(p), chat);

  // A wrong report jumps past 08:45: from 08:50 on, one more really is late.
  await open(p, '#/practice/2');
  await spend(4); await report(p, false);
  assert.deepEqual(await maya(p), [['08:50', 'It’s 08:50. A wrong report now would make us late for the 9:00 meeting. Be sure before you send it.']]);

  // Closed at 08:40: practising afterwards never brings Maya back.
  await open(p, '#/practice/6');
  await spend(5); await report(p, true); await spend(5);
  assert.deepEqual(await maya(p), []);
  await p.reload(); await p.waitForSelector('.win');
  assert.deepEqual(await maya(p), []);

  // A daily from before the rule: the reminder doesn't mention a cost it doesn't have.
  await open(p, '#/daily/2026-11-17');
  await spend(6);
  assert.deepEqual(await maya(p), [['08:45', 'It’s 08:45, and I’m in the meeting at 9:00. Send me what you have as soon as you’re sure.']]);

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
