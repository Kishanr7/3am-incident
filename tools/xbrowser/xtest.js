// Cross-browser test for 3 a.m. Incident. Usage: node xtest.js [baseUrl] [onlyProfile]
const { chromium, webkit, firefox, devices } = require('playwright');
const fs = require('fs');
const path = require('path');

const BASE = process.argv[2] || 'http://localhost:8767/site/';
const selectProfiles = require('./select-profiles');
const ONLY = process.argv[3];
const OUT = path.join(__dirname, 'shots');
fs.mkdirSync(OUT, { recursive: true });

const D = (name) => { const d = { ...devices[name] }; delete d.defaultBrowserType; return d; };
const PROFILES = [
  // platform, label, engine, context options
  ['Windows', 'Chrome 1366', chromium, { viewport: { width: 1366, height: 768 } }],
  ['Windows', 'Edge 1920', chromium, { viewport: { width: 1920, height: 1080 } }, { channel: 'msedge' }],
  ['Mac', 'Safari (WebKit) 1440', webkit, { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }],
  ['Mac', 'Chrome 1280', chromium, { viewport: { width: 1280, height: 800 } }],
  ['iPhone', 'iPhone SE (375)', webkit, D('iPhone SE')],
  ['iPhone', 'iPhone 13 mini', webkit, D('iPhone 13 Mini')],
  ['iPhone', 'iPhone 15 Pro Max', webkit, D('iPhone 15 Pro Max')],
  ['iPhone', 'Small phone 320 (WebKit)', webkit, { ...D('iPhone SE'), viewport: { width: 320, height: 568 } }],
  ['Android', 'Pixel 7 (Chrome)', chromium, D('Pixel 7')],
  ['Android', 'Galaxy S9+ (Chrome, 320)', chromium, D('Galaxy S9+')],
  ['iPad', 'iPad Mini landscape', webkit, D('iPad Mini landscape')],
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];

// A stalled Playwright transport can keep Node alive even after a rejected
// timeout promise. Bound each close and never report a stalled profile as green.
async function closeWithTimeout(resource, label) {
  const timer = setTimeout(() => {
    console.error('FAIL  ' + label + ' did not close within 20 seconds');
    process.exit(1);
  }, 20000);
  try { await resource.close(); } finally { clearTimeout(timer); }
}

async function closeContext(ctx, label) {
  try {
    for (const page of ctx.pages()) await closeWithTimeout(page, label + ' page');
  } finally {
    await closeWithTimeout(ctx, label + ' context');
  }
}

async function playAll(page) {
  // Every daily of this week + every practice case. Opens every check so every table is drawn.
  const routes = await page.evaluate(() => {
    TAI.store.reset();
    const routes = [];
    for (let i = 6; i >= 0; i--) { const d = TAI.util.addDays(TAI.util.todayISO(), -i); if (d >= TAI.EPOCH) routes.push('#/daily/' + d); }
    for (let n = 1; n <= TAI.PRACTICE_COUNT; n++) routes.push('#/practice/' + n);
    return routes;
  });
  const fails = [];
  let widest = 0;
  // Keep one browser session, but give each case its own evaluation. In a single
  // long WebKit evaluation the answer callback reused an earlier case's number.
  for (const route of routes) {
    const result = await page.evaluate(async (r) => {
      const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const fails = [];
      const [, kind, id] = r.split('/');
      const key = kind === 'practice' ? 'p' + id : id;
      location.hash = r;
      let st;
      for (let k = 0; k < 200; k++) {
        await sleep(25);
        const current = window.__tai.state;
        if (current && current.key === key && document.getElementById('picks')) {
          st = current;
          break;
        }
      }
      if (!st) return { fails: [r + ' did not open'], width: 0 };
      const c = st.c;
      let guard = 0;
      while (guard++ < 30) {
        const b = [...document.querySelectorAll('#picks .qc')].find((x) => !x.disabled && !x.classList.contains('used') && !x.dataset.tested);
        if (!b) break; b.dataset.tested = '1'; b.click(); await sleep(5);
      }
      const h1 = document.querySelector('.case-head h1').textContent;
      if (h1.split(c.co.name).length > 2) fails.push(r + ' repeated company in title');
      // wrong answer first, then right
      const answer = (q, right, number) => {
        const ty = document.getElementById('ans_' + q.id);
        if (ty) {
          ty.value = number;
          ty.dispatchEvent(new Event('input', { bubbles: true }));
          return;
        }
        const o = q.options.find((x) => (right ? x.correct : !x.correct));
        document.querySelector(`#report input[name="${q.id}"][value="${o.id}"]`).click();
      };
      for (const q of c.questions) answer(q, false, '1');
      document.getElementById('send').click(); await sleep(5);
      if (st.rec.solved) fails.push(r + ' solved with wrong answers');
      if (!document.querySelector('.why')) fails.push(r + ' no explanation for wrong answer');
      const number = c.typed ? String(c.answerQ.value) : '';
      for (const q of c.questions) answer(q, true, number);
      if (c.typed) {
        const entered = document.getElementById('ans_number')?.value;
        const picked = st.rec.picks.number;
        if (entered !== number || picked !== number) {
          fails.push(`${r} before send: expected ${number}, input ${entered}, recorded ${picked}`);
        }
      }
      document.getElementById('send').click(); await sleep(5);
      if (!st.rec.solved) fails.push(r + ' not solved with right answers; rejected ' + Object.keys(st.rec.lastWrong || {}).join(', '));
      const w = document.documentElement.scrollWidth;
      if (w > innerWidth + 1) fails.push(r + ' sideways scroll ' + w + '>' + innerWidth);
      // anything sticking out of the page
      const out = [...document.querySelectorAll('.wrap *')].filter((e) => { const b = e.getBoundingClientRect(); return b.width && b.right > innerWidth + 1 && !e.closest('.tbl'); });
      if (out.length) fails.push(r + ' element past edge: ' + (out[0].className || out[0].tagName));
      return { fails, width: w };
    }, route);
    fails.push(...result.fails);
    widest = Math.max(widest, result.width);
  }
  await page.evaluate(() => { location.hash = '#/'; });
  return { n: routes.length, fails, widest };
}

async function runProfile([platform, label, engine, ctxOpts, launchOpts]) {
  const res = { platform, label, engine: engine.name(), bugs: [], notes: [] };
  let browser;
  try { browser = await engine.launch(launchOpts || {}); } catch (e) { res.bugs.push('LAUNCH FAILED: ' + e.message.split('\n')[0]); return res; }
  const ctx = await browser.newContext({ ...ctxOpts, locale: 'en-IN', timezoneId: 'Asia/Kolkata', serviceWorkers: 'allow' });
  const tracing = process.env.XTEST_TRACE === '1';
  if (tracing) await ctx.tracing.start({ screenshots: true, snapshots: true, sources: true });
  if (engine === chromium) await ctx.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('requestfailed', (r) => { if (!/favicon/.test(r.url())) errors.push('request failed: ' + r.url() + ' ' + (r.failure() && r.failure().errorText)); });
  const slug = label.replace(/[^a-z0-9]+/gi, '-').toLowerCase();
  const shot = (n) => page.screenshot({ path: path.join(OUT, `${slug}-${n}.png`) }).catch(() => {});
  const touch = !!ctxOpts.hasTouch;
  const tap = (sel) => (touch ? page.tap(sel) : page.click(sel));
  try {
    // 1. First visit: no pop-up; Start is on the first screen; "How it works" opens the tour
    await page.goto(BASE + '#/', { waitUntil: 'load' });
    await page.waitForSelector('#howBtn', { timeout: 15000 });
    await page.evaluate(() => document.fonts && document.fonts.ready); await sleep(1000);
    if (await page.locator('dialog.tour[open]').count()) res.bugs.push('tour popped up by itself on first visit');
    { const sb = await page.locator('.hero a.btn.primary').boundingBox().catch(() => null); const v0 = page.viewportSize();
      if (!sb || sb.y + sb.height > v0.height) res.bugs.push('Start button not on the first screen: ' + JSON.stringify(sb) + ' vs ' + v0.height); }
    { const lv = await page.evaluate(() => { const l = document.querySelector('.hero .lvl'); return l ? l.className.replace(/.*lvl-/, '') : ''; });
      const w = await page.evaluate(() => document.querySelector('.hero .warm a')?.getAttribute('href'));
      if (lv && lv !== 'easy' && !/^#\/practice\/\d+$/.test(w || '')) res.bugs.push('no easy warm-up link for a new player on a ' + lv + ' day');
      if ((!lv || lv === 'easy') && w) res.bugs.push('warm-up link shown on an easy day'); }
    await shot('0-first-visit');
    await tap('#howBtn');
    await page.waitForSelector('dialog.tour[open]', { timeout: 8000 }).catch(() => res.bugs.push('How it works did not open the tour'));
    await sleep(300); await shot('1-tour');
    const tourBox = await page.locator('dialog.tour').boundingBox().catch(() => null);
    const vp = page.viewportSize();
    if (tourBox && (tourBox.x < 0 || tourBox.x + tourBox.width > vp.width + 1 || tourBox.y < 0 || tourBox.y + tourBox.height > vp.height + 1)) res.bugs.push(`tour box outside screen ${JSON.stringify(tourBox)} vs ${vp.width}x${vp.height}`);
    for (let i = 0; i < 2; i++) await tap('#tNext');
    const lastLabel = await page.textContent('#tNext');
    if (!/Play today/.test(lastLabel)) res.bugs.push('tour last button label: ' + lastLabel);
    await tap('#tNext');
    await page.waitForSelector('#picks', { timeout: 15000 }).catch(() => res.bugs.push('tour finish did not open today\'s case'));
    await sleep(300); await shot('3-case');

    // 2. Real taps in today's case: a check, Byte, own SQL, wrong report, right report, share
    const pickCount = await page.locator('#picks .qc').count();
    if (!pickCount) res.bugs.push('no check buttons in today\'s case');
    await tap('#picks .qc >> nth=0'); await sleep(200);
    if (!(await page.locator('#feed .tbl, #feed table, #feed .card').count())) res.bugs.push('tapping a check showed no result');
    const byte = page.locator('button:has-text("Byte")').first();
    if (await byte.count()) { await (touch ? byte.tap() : byte.click()); await sleep(200); }
    // own SQL
    // Medium cases open the SQL box by themselves; clicking its summary then would close it.
    if (!(await page.locator('details.own').first().evaluate((d) => d.open))) await page.locator('details.own summary').first().click();
    const ta = page.locator('#ownSql');
    const fs16 = await ta.evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
    if (touch && fs16 < 16) res.bugs.push(`SQL box text is ${fs16}px: iPhone Safari zooms the page when it is tapped`);
    await ta.fill('SELECT 1 AS one, 2 AS two;');
    const runBtn = page.locator('details.own button').first();
    await (touch ? runBtn.tap() : runBtn.click()); await sleep(300);
    const own = await page.evaluate(() => document.getElementById('feed').innerText);
    if (!/one/.test(own)) res.bugs.push('own SQL query did not show a result');
    await ta.fill('SELEC nonsense'); await (touch ? runBtn.tap() : runBtn.click()); await sleep(200);
    // report
    const reportBtn = page.locator('.bar >> text=Report').first();
    await (touch ? reportBtn.tap() : reportBtn.click()); await sleep(400);
    await shot('4-report');
    const ok = await page.evaluate(() => {
      const c = window.__tai.state.c;
      for (const q of c.questions) {
        const typed = document.getElementById('ans_' + q.id); // medium and hard: the last answer is a typed number
        if (typed) { typed.value = String(c.answerQ.value); typed.dispatchEvent(new Event('input', { bubbles: true })); continue; }
        const o = q.options.find((x) => x.correct); document.querySelector(`input[name="${q.id}"][value="${o.id}"]`).closest('label').click();
      }
      const hl = getComputedStyle(document.querySelector('.opt input:checked').closest('.opt')).borderColor;
      const plain = getComputedStyle(document.querySelector('.opt input:not(:checked)').closest('.opt')).borderColor;
      return { hl, plain };
    });
    if (ok.hl === ok.plain) res.bugs.push('chosen answer is not highlighted');
    await tap('#send'); await sleep(500);
    if (!(await page.evaluate(() => window.__tai.state.rec.solved))) res.bugs.push('could not solve today\'s case by tapping');
    await shot('5-solved');
    const copy = page.locator('#copy');
    if (await copy.count()) { await (touch ? copy.tap() : copy.click()); await sleep(300); }
    // bottom bar must not cover content: background must be opaque-ish
    const barBg = await page.evaluate(() => { const b = document.querySelector('.bar'); return b ? getComputedStyle(b).backgroundColor : 'none'; });
    if (/rgba\(0, 0, 0, 0\)|transparent/.test(barBg)) res.bugs.push('bottom bar has no background: text shows through it');

    // 3. Home: overflow, theme, practice, stats, streak code
    await page.goto(BASE + '#/'); await page.waitForSelector('#howBtn');
    if (await page.locator('dialog.tour[open]').count()) res.bugs.push('tour shown again after it was finished');
    await shot('2-home');
    const homeW = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (homeW > 1) res.bugs.push('home sideways scroll by ' + homeW + 'px');
    const small = await page.evaluate(() => [...document.querySelectorAll('a,button,summary')].filter((e) => { const b = e.getBoundingClientRect(); return b.width && b.height && b.height < 32 && getComputedStyle(e).display !== 'inline'; }).map((e) => (e.id || e.className || e.tagName) + ':' + Math.round(e.getBoundingClientRect().height)).slice(0, 5));
    if (touch && small.length) res.notes.push('small tap targets: ' + small.join(', '));
    const th0 = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    await tap('#themeBtn'); await sleep(200);
    const th1 = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    if (th0 === th1) res.bugs.push('theme switch did not change colours');
    await shot('2b-home-other-theme');
    await tap('#themeBtn');
    await tap('.tab[data-l="hard"]'); await sleep(200);
    const nHard = await page.evaluate(() => TAI.levelCases('hard').length); if ((await page.locator('.lcase').count()) !== nHard) res.bugs.push('hard level did not show ' + nHard + ' cases');
    // Web fonts arrive late on the live site and can shift the layout under a tap: wait for them, and retry once.
    await page.evaluate(() => document.fonts && document.fonts.ready.then(() => true));
    await page.evaluate(() => {
      window.__tapLog = [];
      const L = (e) => { const t = e.target; const x = e.clientX || (e.changedTouches && e.changedTouches[0] && e.changedTouches[0].clientX) || 0; const y = e.clientY || (e.changedTouches && e.changedTouches[0] && e.changedTouches[0].clientY) || 0; window.__tapLog.push(`${e.type}:${t && t.tagName}${t && typeof t.className === 'string' && t.className ? '.' + t.className.split(' ')[0] : ''}@${Math.round(x)},${Math.round(y)} sy=${Math.round(scrollY)}`); };
      for (const k of ['touchstart', 'touchend', 'pointerdown', 'click']) document.addEventListener(k, L, true);
      window.addEventListener('click', (e) => window.__tapLog.push('after handlers: defaultPrevented=' + e.defaultPrevented + ' trusted=' + e.isTrusted + ' button=' + e.button + ' cancelable=' + e.cancelable + ' detail=' + e.detail), false);
      window.addEventListener('hashchange', () => window.__tapLog.push('hash ' + location.hash));
      const r = document.querySelector('.lcase').getBoundingClientRect(); window.__tapLog.push(`tile ${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)} sy=${Math.round(scrollY)} vh=${innerHeight} vvh=${window.visualViewport ? Math.round(visualViewport.height) + '/' + Math.round(visualViewport.offsetTop) : '-'}`);
    });
    await tap('.lcase >> nth=0');
    if (!(await page.waitForSelector('#picks', { timeout: 6000 }).catch(() => null))) {
      const diag = await page.evaluate(async () => {
        const a = document.querySelector('.lcase'); const st = getComputedStyle(a);
        const d = { href: a.getAttribute('href'), pe: st.pointerEvents, dialog: !!document.querySelector('dialog[open]'), ready: document.readyState, hash: location.hash, sel: String(getSelection()).slice(0, 30), active: document.activeElement && (document.activeElement.id || document.activeElement.className) };
        a.click(); await new Promise((r) => setTimeout(r, 400)); d.afterJsClick = location.hash;
        return d;
      }).catch((e) => 'eval failed ' + e.message);
      res.notes.push('practice tile needed a second tap. events: ' + (await page.evaluate(() => (window.__tapLog || []).join(' | ')).catch(() => '?')) + ' | state: ' + JSON.stringify(diag));
      if (!(await page.locator('#picks').count())) await tap('.lcase >> nth=0');
    }
    await page.waitForSelector('#picks', { timeout: 20000 }).catch(async () => res.bugs.push('practice case did not open: ' + JSON.stringify(await page.evaluate(() => ({ hash: location.hash, tiles: document.querySelectorAll('.lcase').length, text: document.body.innerText.slice(0, 80) })).catch(() => 'page gone'))));
    await page.goto(BASE + '#/'); await page.waitForSelector('#statsBtn');
    await tap('#statsBtn'); await page.waitForSelector('dialog[open]').catch(() => res.bugs.push('stats did not open'));
    const codeIn = page.locator('#imp');
    const fsIn = await codeIn.evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
    if (touch && fsIn < 16) res.bugs.push(`streak-code box text is ${fsIn}px: iPhone Safari zooms when tapped`);
    const code = await page.evaluate(() => TAI.store.exportCode());
    await codeIn.fill(code); await tap('#impBtn'); await sleep(100);
    const note = await page.textContent('#impNote');
    if (!/Nothing new|Added/.test(note)) res.bugs.push('streak code import says: ' + note);
    await codeIn.fill('garbage'); await tap('#impBtn');
    if (!/doesn/.test(await page.textContent('#impNote'))) res.bugs.push('bad streak code not rejected');
    await page.keyboard.press('Escape'); await sleep(200);
    if (await page.locator('dialog[open]').count()) res.bugs.push('Escape did not close stats');

    // 4. Every case, every check
    const all = await playAll(page);
    res.cases = all.n;
    for (const f of all.fails) res.bugs.push(f);

    // playAll ends with a hash navigation. Verify the returning home screen's
    // photo before the next document replaces it and cancels its request.
    const photo = await page.locator('.hero .tower').evaluate(async img => {
      await img.decode();
      const expected = matchMedia('(max-width:740px)').matches ? 'tower-mobile.webp' : 'tower.webp';
      const url = new URL(img.currentSrc);
      return url.pathname.endsWith('/' + expected) && url.searchParams.get('v') ? null : img.currentSrc;
    });
    if (photo !== null) res.bugs.push('wrong or unversioned tower photo: ' + photo);

    // 5. Case 1 (full SQL console)
    await page.goto(BASE + 'case-1/');
    await page.waitForFunction(() => document.querySelector('#sql, textarea'), null, { timeout: 15000 }).catch(() => res.bugs.push('case 1 did not load'));
    await sleep(1500);
    const c1 = await page.evaluate(() => ({ w: document.documentElement.scrollWidth - innerWidth, fs: (() => { const t = document.querySelector('textarea'); return t ? parseFloat(getComputedStyle(t).fontSize) : 99; })() }));
    if (c1.w > 1) res.bugs.push('case 1 sideways scroll by ' + c1.w + 'px');
    if (touch && c1.fs < 16) res.bugs.push(`case 1 SQL box text is ${c1.fs}px: iPhone zooms when tapped`);
    await shot('6-case1');

    // 6. Offline after first visit (installed-app behaviour)
    await page.goto(BASE + '#/'); await sleep(2500);
    const swOk = await page.evaluate(() => navigator.serviceWorker && navigator.serviceWorker.controller ? 'controlled' : (navigator.serviceWorker ? 'registered-not-controlling' : 'no-sw'));
    res.notes.push('service worker: ' + swOk);
    if (swOk === 'controlled' && engine === webkit) res.notes.push('offline: see server-off test (Playwright WebKit offline mode blocks the service worker)');
    else if (swOk === 'controlled') {
      await ctx.setOffline(true);
      try {
        await page.reload({ waitUntil: 'load' });
        await page.evaluate(() => { location.hash = '#/practice/3'; });
        await page.waitForSelector('#picks', { timeout: 10000 });
        res.notes.push('offline: works');
      } catch (e) { res.bugs.push('offline play failed: ' + e.message.split('\n')[0]); }
      await ctx.setOffline(false);
    }
  } catch (e) {
    res.bugs.push('TEST STOPPED: ' + e.message.split('\n')[0]);
    await shot('error');
  }
  const uniq = [...new Set(errors)].filter((e) => !/net::ERR_INTERNET_DISCONNECTED|offline|Failed to load resource.*(internet|offline)/i.test(e));
  for (const e of uniq.slice(0, 8)) res.bugs.push(e);
  if (tracing || res.bugs.length) console.log('Before cleanup', JSON.stringify(res));
  try {
    if (tracing) await ctx.tracing.stop({ path: path.join(OUT, slug + '-trace.zip') });
  } finally {
    try { await closeContext(ctx, label); }
    finally { await closeWithTimeout(browser, label + ' browser'); }
  }
  return res;
}

async function tzCheck() {
  // Same day everywhere? The daily case follows the player's local date; check no errors at odd time zones and near midnight.
  const out = [];
  const browser = await chromium.launch();
  for (const tz of ['America/Los_Angeles', 'Pacific/Auckland', 'Asia/Kolkata', 'Pacific/Kiritimati', 'Pacific/Pago_Pago']) {
    const ctx = await browser.newContext({ timezoneId: tz, viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage(); const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    await page.goto(BASE + '#/'); await page.waitForSelector('#howBtn');
    const r = await page.evaluate(() => ({ today: TAI.util.todayISO(), title: document.getElementById('todayTitle').textContent, no: TAI.caseFor(TAI.util.todayISO()).no }));
    out.push({ tz, ...r, errs });
    await closeContext(ctx, tz);
  }
  await closeWithTimeout(browser, 'time zone browser');
  return out;
}

(async () => {
  const t0 = Date.now();
  for (const p of selectProfiles(PROFILES, ONLY, { matchLabels: true })) {
    const r = await runProfile(p);
    results.push(r);
    console.log(`${r.bugs.length ? 'FAIL' : 'PASS'}  ${r.platform.padEnd(8)} ${r.label.padEnd(28)} cases:${r.cases || 0}  ${r.notes.join(' | ')}`);
    for (const b of r.bugs) console.log('      - ' + b);
    if (r.bugs.length) { process.exitCode = 1; break; }
  }
  if (!ONLY && !process.exitCode) {
    const tz = await tzCheck();
    console.log('TIMEZONES');
    for (const z of tz) {
      console.log('  ', z.tz.padEnd(20), z.today, '#' + z.no, z.errs.length ? 'ERR ' + z.errs.join(';') : 'ok');
      if (z.errs.length) process.exitCode = 1;
    }
    results.push({ tz });
  }
  fs.writeFileSync(path.join(__dirname, 'results.json'), JSON.stringify(results, null, 2));
  console.log('done in', Math.round((Date.now() - t0) / 1000), 's');
})();
