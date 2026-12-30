// Weekly difficulty, typed numbers, an empty SQL box on every level, Byte’s hints after wrong numbers, bonus star. Usage: node step3-test.js [baseUrl]
const { chromium, webkit, devices } = require('playwright');
const path = require('path');
const BASE = process.argv[2] || 'http://localhost:8767/site/';
const D = (n) => { const d = { ...devices[n] }; delete d.defaultBrowserType; return d; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function engineChecks(page) {
  // Pure data checks, run inside the page.
  return page.evaluate(async () => {
    const out = { bugs: [], leaks: 0, cases: 0, levels: {} };
    const want = { '2026-11-16': null, '2026-11-17': 'easy', '2026-11-18': 'medium', '2026-11-19': 'medium', '2026-11-20': 'hard', '2026-11-21': 'hard', '2026-11-22': 'medium', '2026-11-23': 'easy', '2026-11-29': 'easy', '2026-12-02': 'medium', '2026-12-04': 'hard' };
    for (const [d, l] of Object.entries(want)) if (TAI.dailyLevel(d) !== l) out.bugs.push(`level for ${d}: ${TAI.dailyLevel(d)} (want ${l})`);
    const SQL = await initSqlJs({ locateFile: (f) => TAI.SQL_CDN + f });
    const jobs = [];
    for (let i = 0; i < 140; i++) jobs.push(() => TAI.dailyCase(TAI.util.addDays('2026-11-17', i)));
    for (let n = 1; n <= TAI.PRACTICE_COUNT; n++) jobs.push(() => TAI.practiceCase(n));
    for (const job of jobs) {
      const c = job(); out.cases++;
      const lvl = c.level || 'classic'; out.levels[lvl] = (out.levels[lvl] || 0) + 1;
      const db = TAI.buildDb(SQL, c);
      const v = TAI.query(db, c.answerQ.sql, 5).values[0][0];
      if (!TAI.matchesAnswer(c, v)) out.bugs.push(`${c.tpl.id} ${c.date}: answer SQL gives ${v}, want ${c.answerQ.value}`);
      if (c.typed) {
        if (c.answerQ.sql.replace(c.answerQ.blank, '____') === c.answerQ.sql) out.bugs.push(`${c.tpl.id}: blank not found in SQL`);
        for (const card of c.cards) {
          const r = TAI.query(db, card.sql, 200);
          if (r.values.some((row) => { const d = row.find((x) => typeof x === 'string' && /^\d{4}-\d\d-\d\d/.test(x)); return row.some((x) => typeof x === 'number' && TAI.matchesAnswer(c, x)) && !(d && d.slice(0, 10) !== c.D); })) { out.leaks++; if (out.leaks <= 5) out.bugs.push(`LEAK ${lvl} ${c.tpl.id} ${c.date}: "${card.title}" shows the answer ${c.answerQ.value}`); }
        }
      }
      db.close();
    }
    return out;
  });
}

const SETUPS = [
  ['iPhone SE (WebKit)', webkit, D('iPhone SE')],
  ['Pixel 7 (Chrome)', chromium, D('Pixel 7')],
  ['Windows Chrome', chromium, { viewport: { width: 1366, height: 768 } }],
  ['Mac Safari engine', webkit, { viewport: { width: 1440, height: 900 } }],
];

(async () => {
  let first = true;
  for (const [label, eng, opts] of SETUPS) {
    const bugs = []; const notes = [];
    const b = await eng.launch(); const ctx = await b.newContext(opts);
    await ctx.addInitScript(() => localStorage.setItem('tai.toured', '1'));
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    const touch = !!opts.hasTouch; const tap = (s) => (touch ? p.tap(s) : p.click(s));
    const slug = label.replace(/[^a-z0-9]+/gi, '-').toLowerCase();
    try {
      // Wednesday 18 Nov 2026, 09:00 local: the daily is medium.
      await p.clock.install({ time: new Date(2026, 10, 18, 9, 0, 0) });
      await p.goto(BASE + '#/'); await p.waitForSelector('#howBtn');
      if (await p.evaluate(() => typeof window.initSqlJs !== 'undefined')) bugs.push('SQL loaded before opening a case');
      const lvl = await p.textContent('.lvl').catch(() => '');
      if (!/^Medium/.test(lvl)) bugs.push('home level tag on Wednesday: ' + lvl);
      await p.screenshot({ path: path.join(__dirname, 'shots', `step3-${slug}-home.png`) });
      await tap('.hero .btn'); await p.waitForSelector('#picks');
      if (first) { const e = await engineChecks(p); for (const x of e.bugs) bugs.push(x); notes.push(`engine: ${e.cases} cases ${JSON.stringify(e.levels)}, leaks ${e.leaks}`); first = false; }
      const kicker = await p.textContent('.case-head .kicker');
      if (!/Medium/.test(kicker)) bugs.push('case label: ' + kicker);
      // the SQL box is open and empty: no query is handed over
      const ta = await p.inputValue('#ownSql');
      if (ta.trim()) bugs.push('medium SQL box is not empty: ' + ta.slice(0, 60));
      if (!(await p.locator('details.own[open]').count())) bugs.push('SQL box not open on medium');
      if (/____|Finish the query/.test(await p.textContent('details.own'))) bugs.push('SQL box still talks about a fill-in query');
      // running an empty box does nothing
      await tap('#runOwn'); await sleep(150);
      if (await p.locator('#feed .entry').count()) bugs.push('an empty query was run');
      // typed number input, no radio options for the number
      const numId = await p.evaluate(() => { const c = window.__tai.state.c; return c.questions.find((q) => q.id === 'number').id; });
      if (!(await p.locator('#ans_' + numId).count())) bugs.push('no typed number input');
      if (await p.locator(`input[type=radio][name="${numId}"]`).count()) bugs.push('number still has multiple choice');
      // notes grid leaves out the typed number
      await tap('#notesBtn'); await sleep(150);
      const rows = await p.locator('[data-mark]').count();
      if (rows !== 4) bugs.push('notes grid rows on medium: ' + rows + ' (want 4 causes)');
      await tap('#notesMin'); await p.waitForTimeout(400);
      // two wrong numbers -> worked example appears
      const pickCause = () => p.evaluate(() => { const c = window.__tai.state.c; for (const q of c.questions) { if (q.id === 'number' && c.typed) continue; const o = q.options.find((x) => x.correct); document.querySelector(`input[name="${q.id}"][value="${o.id}"]`).click(); } });
      await pickCause();
      await p.fill('#ans_' + numId, '12'); await tap('#send'); await sleep(200);
      if (!(await p.locator('.why').count())) bugs.push('no feedback on a wrong number');
      if (await p.locator('.worked').count()) bugs.push('worked example after only 1 wrong number');
      await p.fill('#ans_' + numId, 'abc'); await tap('#send'); await sleep(200);
      const why = await p.textContent('#report .why').catch(() => '');
      if (!/I need a number/.test(why)) bugs.push('non-number feedback: ' + why);
      if (await p.locator('.worked').count()) bugs.push('text that is not a number counted as a wrong report');
      await p.fill('#ans_' + numId, '13'); await tap('#send'); await sleep(200);
      if (!(await p.locator('.worked').count())) bugs.push('no hint from Byte after 2 wrong numbers');
      const workedText = await p.textContent('.worked').catch(() => '');
      if (await p.evaluate((t) => t.replace(/\s+/g, ' ').includes(window.__tai.state.c.answerQ.sql.replace(/\s+/g, ' ')), workedText)) bugs.push('Byte shows the full answer query');
      // write the right query and run -> result only (no ✅ under Run), star earned quietly before solving
      const filled = await p.evaluate(() => { const a = window.__tai.state.c.answerQ; return a.sql; });
      await p.fill('#ownSql', filled); await tap('#runOwn'); await sleep(300);
      if (!(await p.evaluate(() => window.__tai.state.rec.star))) bugs.push('correct query did not earn the star');
      if (/✅|❌|real number/.test(await p.textContent('#ownOut'))) bugs.push('Run says right or wrong on medium');
      // type the right number (money with $ and commas) -> solved
      const v = await p.evaluate(() => { const a = window.__tai.state.c.answerQ; return a.money ? '$' + a.value.toLocaleString('en-US', { minimumFractionDigits: 2 }) : String(a.value); });
      await p.fill('#ans_' + numId, v); await tap('#send'); await sleep(300);
      if (!(await p.evaluate(() => window.__tai.state.rec.solved))) bugs.push('right typed number not accepted: ' + v);
      const share = await p.textContent('#shareText').catch(() => '');
      if (!/⭐/.test(share)) bugs.push('share grid has no star');
      if (!(await p.locator('.star.done').count())) bugs.push('no "proved with SQL" card');
      await p.locator('#report').screenshot({ path: path.join(__dirname, 'shots', `step3-${slug}-solved.png`) }).catch(() => {});

      // Friday 20 Nov: hard daily, empty SQL box, two checks fewer
      const ctxH = await b.newContext(opts); await ctxH.addInitScript(() => localStorage.setItem('tai.toured', '1'));
      const h = await ctxH.newPage(); await h.clock.install({ time: new Date(2026, 10, 20, 9, 0, 0) });
      await h.goto(BASE + '#/daily/2026-11-20'); await h.waitForSelector('#picks');
      if (!/Hard/.test(await h.textContent('.case-head .kicker'))) bugs.push('Friday not hard');
      if ((await h.inputValue('#ownSql')) !== '') bugs.push('hard SQL box should start empty');
      if (!(await h.locator('.lvlnote').textContent()).includes('Hard case')) bugs.push('no hard-case note');
      await ctxH.close();

      // Levels v2 (from Mon 23 Nov): Wed 25 medium hides one check, Fri 27 hard hides three; the job brief lists both questions
      const ctxV = await b.newContext(opts); await ctxV.addInitScript(() => localStorage.setItem('tai.toured', '1'));
      const v2 = await ctxV.newPage(); v2.on('pageerror', (e) => errs.push(e.message)); await v2.clock.install({ time: new Date(2026, 10, 27, 9, 0, 0) });
      for (const [d, lvl, word, hidden] of [['2026-11-25', 'Medium', 'Medium case', 1], ['2026-11-27', 'Hard', 'three of the usual', 3]]) {
        await v2.goto(BASE + '#/daily/' + d); await v2.waitForFunction((x) => window.__tai.state && window.__tai.state.iso === x && document.getElementById('picks'), d);
        if (!new RegExp(lvl).test(await v2.textContent('.case-head .kicker'))) bugs.push(d + ' not ' + lvl);
        if (!(await v2.locator('.lvlnote').textContent()).includes(word)) bugs.push(d + ': no "' + word + '" note');
        const gone = await v2.evaluate(() => { const S = window.__tai.state; const raw = TAI.caseFor(S.iso); return raw.chain.filter((id) => !S.c.cards.some((x) => x.id === id)).length; });
        if (gone !== hidden && !(hidden === 3 && gone === 2)) bugs.push(`${d}: ${gone} checks hidden, want ${hidden}`);
        const li = await v2.locator('.brief li').allTextContents();
        const q = await v2.evaluate(() => { const c = window.__tai.state.c; return c.questions.find((q) => q.id === 'number').prompt; });
        if (li.length !== 2 || li[1] !== q) bugs.push(d + ': job brief wrong: ' + JSON.stringify(li));
      }
      // Progress saved under the old rules still shows a check this level no longer offers
      await v2.evaluate(() => { const n = TAI.levelCases('medium')[0]; const m = TAI.practiceMeta(n); const raw = TAI.caseFor(m.iso, { tpl: m.tpl, co: m.co, salt: 'practice-' + n }); const st = JSON.parse(localStorage.getItem('tai.v1') || '{"cases":{}}'); st.cases['p' + n] = { timeline: [{ t: 'card', id: raw.chain[0] }], reports: [], picks: {}, solved: false }; localStorage.setItem('tai.v1', JSON.stringify(st)); window.__oldN = n; });
      const oldN = await v2.evaluate(() => window.__oldN);
      await v2.goto(BASE + '#/practice/' + oldN); await v2.reload(); await v2.waitForFunction(() => window.__tai.state && document.getElementById('picks'));
      if ((await v2.locator('#feed .entry').count()) !== 1) bugs.push('old saved check not shown on practice ' + oldN);
      await ctxV.close();

      // Easy practice: multiple choice, an empty SQL box and bonus box, star via bonus
      await p.goto(BASE + '#/practice/2'); await p.waitForFunction(() => window.__tai.state && window.__tai.state.practice === 2 && document.getElementById('picks'));
      if (await p.locator('input.numin').count()) bugs.push('easy case has a typed number');
      await p.evaluate(() => { const c = window.__tai.state.c; for (const q of c.questions) { const o = q.options.find((x) => x.correct); document.querySelector(`input[name="${q.id}"][value="${o.id}"]`).click(); } document.getElementById('send').click(); });
      await sleep(250);
      if (!(await p.locator('#starSql').count())) bugs.push('no bonus card on easy');
      else {
        if ((await p.inputValue('#starSql')).trim()) bugs.push('easy bonus box is not empty');
        if ((await p.inputValue('#ownSql')).trim()) bugs.push('easy SQL box is not empty');
        await p.fill('#starSql', 'SELECT 1;'); await tap('#starRun'); await sleep(200);
        if (!/none of its numbers/.test(await p.textContent('#starNote'))) bugs.push('wrong bonus query message: ' + (await p.textContent('#starNote')));
        await p.fill('#starSql', await p.evaluate(() => window.__tai.state.c.answerQ.sql)); await tap('#starRun'); await sleep(300);
        if (!(await p.locator('.star.done').count())) bugs.push('bonus query did not earn the star');
      }
      if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) bugs.push('sideways scroll');
    } catch (e) { bugs.push('STOPPED: ' + e.message.split('\n')[0]); }
    for (const e of errs) bugs.push('page error: ' + e);
    if (bugs.length) process.exitCode = 1;
    console.log(`${bugs.length ? 'FAIL' : 'PASS'}  ${label}   ${notes.join(' | ')}`); for (const x of bugs) console.log('      - ' + x);
    await b.close();
  }
})();
