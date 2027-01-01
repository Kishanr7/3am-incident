/* 3 a.m. Incident: home page and the daily case player. */
(function () {
  'use strict';
  const TAI = window.TAI;
  // Every file of the game must be here, or it would get stuck or mislead. Otherwise it doesn't start, and index.html says so.
  // (carry.js always removes a #carry= link. stats.js may be missing: ad blockers stop it.)
  if (!TAI || !TAI.util || !TAI.casesReady() || !TAI.validCase || !TAI.TABLE_INFO || !TAI.CAST || location.hash.startsWith('#carry=') ||
    !getComputedStyle(document.documentElement).getPropertyValue('--bg')) return;
  const U = TAI.util;
  const CAST = TAI.CAST;
  const app = document.getElementById('app');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const av = (who, cls) => `<span class="av ${cls || ''}">${CAST[who].svg}</span>`;
  // Shared control icons on the home screen and in the case player.
  const icon = (path) => `<svg class="symbol" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
  const MOON = icon('M21 14a9 9 0 0 1-11-11A9.5 9.5 0 1 0 21 14ZM17 1l.8 3.2L21 5l-3.2.8L17 9l-.8-3.2L13 5l3.2-.8Z');
  const ARROW = icon('M4 12h16m-7-7 7 7-7 7');
  const LOCK = icon('M6 10h12a1 1 0 0 1 1 1v9H5v-9a1 1 0 0 1 1-1ZM8 10V7a4 4 0 0 1 8 0v3m-4 4v2');
  const PAW = icon('M12 11.4c2.7 0 5.2 2.5 5.2 5 0 1.8-1.3 2.7-2.8 2.7-1 0-1.5-.4-2.4-.4s-1.4.4-2.4.4c-1.5 0-2.8-.9-2.8-2.7 0-2.5 2.5-5 5.2-5ZM3 10.7a1.6 2.1 0 1 0 3.2 0 1.6 2.1 0 1 0-3.2 0ZM7.2 6a1.7 2.3 0 1 0 3.4 0 1.7 2.3 0 1 0-3.4 0ZM13.4 6a1.7 2.3 0 1 0 3.4 0 1.7 2.3 0 1 0-3.4 0ZM17.8 10.7a1.6 2.1 0 1 0 3.2 0 1.6 2.1 0 1 0-3.2 0Z');
  const signal = (level) => `<svg class="symbol signal" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path opacity=".28" d="M4 19v-5M11 19V9M18 19V4"/><path d="M4 19v-5${level !== 'easy' ? 'M11 19V9' : ''}${level === 'hard' ? 'M18 19V4' : ''}"/></svg>`;
  const START_MIN = 15, STEP_MIN = 5, MEETING_MIN = 60, DUE_MIN = 45; // 08:15 start, 5 minutes per action, meeting at 09:00, Maya's reminder at 08:45

  // Light/dark: follows the device until the player picks one; the choice is remembered on this device.
  function isDark() { const t = document.documentElement.dataset.theme; return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches; }
  function themeIcon() {
    return isDark() ? icon('M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5') : MOON;
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('#themeBtn'); if (!b) return;
    const next = isDark() ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('tai.theme', next); } catch (err) { /* remembered for this visit only */ }
    b.innerHTML = themeIcon();
  });

  // The home screen only needs the case generator. Share a single engine
  // request across rapid case changes and allow retry after a failed load.
  let sqlReady;
  function loadSql() {
    if (sqlReady) return sqlReady;
    sqlReady = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.onload = resolve;
      script.onerror = () => reject(new Error('sql.js not loaded'));
      script.src = TAI.SQL_CDN + 'sql-wasm.js';
      document.head.appendChild(script);
    }).then(() => fetch(TAI.SQL_CDN + 'sql-wasm.wasm')) // fetched here: sql.js never says when its own download fails
      .then((r) => { if (!r.ok) throw new Error('sql-wasm.wasm not loaded'); return r.arrayBuffer(); })
      .then((wasmBinary) => window.initSqlJs({ wasmBinary }))
      .catch((err) => { sqlReady = null; throw err; });
    return sqlReady;
  }
  function toast(text) {
    const el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); el.textContent = text;
    document.body.appendChild(el); setTimeout(() => el.remove(), 1800);
  }
  const today = () => U.todayISO();
  const newRec = () => ({ timeline: [], reports: [], picks: {}, solved: false });

  // ---------------- install as an app ----------------
  let installEvt = null;
  // An install prompt can arrive mid-animation or after a player has focused a control.
  function updateInstallTip() {
    const tip = document.getElementById('homeInstall');
    if (tip) tip.innerHTML = installCard('home');
  }
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; updateInstallTip(); });
  window.addEventListener('appinstalled', () => { installEvt = null; updateInstallTip(); });
  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  // Offered on phones and tablets only (desktop browsers have their own install icon), and on the
  // home page only after a first solved case. Dismissing it hides it on this device.
  const touchDevice = () => matchMedia('(pointer: coarse)').matches;
  const anySolved = () => Object.values(TAI.store.all()).some((r) => r && r.solved);
  const solvedCount = () => Object.values(TAI.store.all()).filter((r) => r && r.solved).length;
  function installCard(where) {
    if (standalone() || !touchDevice()) return '';
    let off = false; try { off = localStorage.getItem('tai.noInstall') === '1'; } catch (e) { /* show */ }
    if (off || (where === 'home' && !anySolved())) return '';
    const x = where === 'home' ? '<button class="pill" id="installX" type="button" aria-label="Hide this tip">✕</button>' : '';
    if (installEvt) return `<div class="install">📲 <span>Add it to your home screen: one tap a day, works offline.</span><button class="btn" id="installBtn" type="button">Install</button>${x}</div>`;
    if (isIOS()) return `<div class="install">📲 <span>Add it to your home screen: in Safari tap <b>Share</b> <span aria-hidden="true">⬆️</span> then <b>Add to Home Screen</b>.</span>${x}</div>`;
    return '';
  }
  document.addEventListener('click', (e) => {
    if (!(e.target.closest && e.target.closest('#installX'))) return;
    try { localStorage.setItem('tai.noInstall', '1'); } catch (err) { /* hidden for this visit */ }
    const card = e.target.closest('.install'); if (card) card.remove();
  });
  document.addEventListener('click', (e) => {
    if (!(e.target.closest && e.target.closest('#installBtn')) || !installEvt) return;
    installEvt.prompt(); installEvt.userChoice.finally(() => { installEvt = null; updateInstallTip(); });
  });


  // ---------------- pattern deck ----------------
  // One card per failure pattern. Locked until you solve that type once; levels up at 3 and 7 solves.
  let deckInfo = null;
  function patternInfo() {
    if (deckInfo) return deckInfo;
    deckInfo = TAI.TEMPLATES.filter((tpl) => TAI.RETIRED.indexOf(tpl.id) < 0).map((tpl) => { const c = TAI.caseFor(TAI.EPOCH, { tpl, salt: 'deck' }); return { id: tpl.id, name: c.lesson.name, what: c.lesson.what, spot: c.lesson.spot }; });
    return deckInfo;
  }
  const PATTERN_ICON = { late: '⏰', fanout: '🪞', drift: '🧬', units: '💯', status: '🏷️', tz: '🌍', backfill: '♻️', nowhere: '✂️', email: '📨', purge: '🗑️', bill: '💸' };
  function patternCounts() {
    const counts = {}; const all = TAI.store.all();
    for (const k of Object.keys(all)) {
      const r = all[k]; if (!r || !r.solved) continue;
      const m = /^p(\d+)$/.exec(k); const tpl = m ? TAI.practiceMeta(Number(m[1])).tpl : /^\d{4}-\d\d-\d\d$/.test(k) ? TAI.meta(k).tpl : null;
      if (tpl) counts[tpl.id] = (counts[tpl.id] || 0) + 1;
    }
    return counts;
  }
  function deckHtml() {
    const counts = patternCounts(); const info = patternInfo();
    const got = info.filter((p) => counts[p.id]).length;
    const tiles = info.map((p) => {
      const n = counts[p.id] || 0; const stars = n >= 7 ? 3 : n >= 3 ? 2 : n >= 1 ? 1 : 0;
      return n ? `<button class="pcard s${stars}" type="button" data-pattern="${p.id}" aria-label="${esc(p.name)}: solved ${n} times. Show tips."><span class="pic" aria-hidden="true">${PATTERN_ICON[p.id] || '🔎'}</span><b>${esc(p.name)}</b><span class="pst" aria-hidden="true">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</span><span class="pn">${n} solved</span></button>`
        : `<div class="pcard locked">${LOCK}<b>Locked</b><span class="pn">Solve a new kind of case</span></div>`;
    }).join('');
    return `<div class="deck-title"><h2>Pattern deck</h2><span class="deck-count">${got} of ${info.length}</span></div>
      <p class="small muted">Each new kind of case unlocks a pattern. Earn stars at 1, 3 and 7 solves.</p>
      <div class="deck">${tiles}</div>`;
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-pattern]'); if (!b || typeof HTMLDialogElement !== 'function') return;
    const p = patternInfo().find((x) => x.id === b.dataset.pattern); if (!p) return;
    const dlg = document.createElement('dialog');
    dlg.innerHTML = `<h2 style="margin-top:0">${PATTERN_ICON[p.id] || ''} ${esc(p.name)}</h2><p>${esc(p.what)}</p><h3 style="font-size:1rem">How to spot it</h3><ul>${p.spot.map((x) => `<li>${esc(x)}</li>`).join('')}</ul><form method="dialog" class="row"><button class="btn primary">Close</button></form>`;
    document.body.appendChild(dlg); dlg.addEventListener('close', () => dlg.remove()); dlg.showModal();
  });

  let openLevel = ''; // which practice level is unfolded (this visit only)
  // A friend's result from a shared link: finish time, query count and (from v1.19.0) their steps as letters (see runCode).
  // Never their SQL or answers.
  let challenge = null;
  function readChallenge() {
    const q = location.hash.match(/\?vs=(\d{1,3})\.(\d{1,2})(?:\.([A-Za-z]*))?$/);
    if (!q) return null;
    const at = Number(q[1]), n = Number(q[2]);
    return at >= 0 && at <= 600 && n <= 60 ? { at, n, code: q[3] || '' } : null;
  }
  // ---------------- home ----------------
  // A line under "This week" when Byte covered a missed day, so a streak that skips a day makes sense.
  function coverLine(st, days) {
    const mine = st.covered.filter((d) => days.indexOf(d) >= 0); if (!mine.length) return '';
    const next = st.coverReady ? 'Byte can cover one more missed day if you need it.' : `Next cover ready on ${U.fmtDay(U.addDays(st.lastCover, 7))}.`;
    return `<p class="small cover">🐾 You missed ${mine.map(U.fmtDay).join(' and ')}, so Byte covered it and your streak kept going. Byte covers one missed day in any 7. ${next}</p>`;
  }
  // Change only the practice list. Preserve scroll, keyboard focus and the tab transition.
  function showLevel(level) {
    openLevel = level;
    const list = document.getElementById('lib');
    document.querySelectorAll('.tab').forEach((b) => b.setAttribute('aria-expanded', String(b.dataset.l === level)));
    list.hidden = !level;
    list.setAttribute('aria-label', level ? LEVEL_NAME[level] + ' practice cases' : 'Practice cases');
    list.innerHTML = level ? TAI.levelCases(level).map((n) => {
      const pm = TAI.practiceMeta(n);
      const r = TAI.store.get('p' + n);
      const state = r && r.solved ? 'solved' : r && r.timeline.length ? 'started' : '';
      return `<a class="lcase ${state}" href="#/practice/${n}" aria-label="Practice ${n}, ${esc(pm.co.name)}${state ? ', ' + state : ''}"><b>${n}</b><span>${esc(pm.co.name)}</span><span class="st">${state === 'solved' ? '✓' : state === 'started' ? '•' : ''}</span></a>`;
    }).join('') : '';
  }

  function renderHome() {
    document.title = '3 a.m. Incident: a daily data mystery';
    const t = today();
    const st = TAI.streaks(t);
    const c = TAI.dailyCase(t);
    const rec = TAI.store.get(t);
    const status = rec && rec.solved ? 'solved' : rec && rec.timeline.length ? 'started' : 'new';
    const btn = status === 'solved' ? 'See your result' : status === 'started' ? 'Continue investigating' : 'Start investigating';
    const days = []; for (let i = 6; i >= 0; i--) { const d = U.addDays(t, -i); if (d >= TAI.EPOCH) days.push(d); }
    const week = days.map((d) => {
      const r = TAI.store.get(d); const solved = r && r.solved && r.solvedOn === d;
      const late = r && r.solved && !solved; const covered = st.covered.indexOf(d) >= 0;
      const m = TAI.meta(d);
      const mark = solved ? '✓' : covered ? '🐾' : late ? '✓' : r && r.timeline.length ? '•' : '';
      const note = solved ? ', solved' : covered ? ', missed, covered by Byte so your streak continued' : late ? ', solved later (does not count for the streak)' : '';
      return `<a class="day ${solved ? 'solved' : ''} ${covered ? 'covered' : ''} ${late ? 'late' : ''}" href="#/daily/${d}"${d === t ? ' aria-current="date"' : ''} aria-label="${d === t ? 'Today, ' : ''}Daily #${m.no}, ${U.fmtDay(d)}, ${m.co.name}${note}"${covered ? ' title="Missed, but Byte covered it: your streak kept going"' : ''}>
        <span>${d === t ? 'Today' : U.fmtDay(d).slice(0, 3)}</span><b>#${m.no}</b><span class="st">${mark}</span></a>`;
    }).join('');
    const done = { easy: 0, medium: 0, hard: 0 };
    for (let n = 1; n <= TAI.PRACTICE_COUNT; n++) { const r = TAI.store.get('p' + n); if (r && r.solved && TAI.listed(n)) done[TAI.practiceMeta(n).level]++; }
    const cast = ['maya', 'sam', 'nia', 'theo', 'byte', 'gus', 'vendor'].map((k) => `<div class="card person">${av(k)}<div><b>${CAST[k].name}</b><div class="role">${CAST[k].role}</div></div><p>${esc(CAST[k].blurb)}</p></div>`).join('');
    const caseNo = TAI.meta(t).no;
    const [level, time, task] = c.level ? levelHint(c) : [];
    const firstVisit = !app.classList.contains('home');
    app.classList.add('home');
    app.innerHTML = `
      <section class="night hero" aria-labelledby="todayTitle"${firstVisit ? ' data-enter' : ''}>
        <picture>
          <source media="(max-width:740px)" srcset="assets/photos/tower-mobile.webp?v=54">
          <img class="tower" src="assets/photos/tower.webp?v=54" width="2021" height="778" fetchpriority="high" alt="">
        </picture>
        <div class="wrap">
          <header class="top">
            <a class="logo" href="./" data-home>${MOON}<span>3 a.m. Incident<span class="genre">A daily data mystery</span></span></a>
            <div class="game-tools" role="group" aria-label="Game controls">
              <button class="how" id="howBtn" type="button" aria-label="How it works">${icon('M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM9 9a3 3 0 1 1 5 2.2c-1 .8-2 1-2 2.8m0 3v.1')}<span>How it works</span></button>
              <button class="theme" id="themeBtn" aria-label="Switch light or dark mode">${themeIcon()}</button>
              <button id="statsBtn" aria-label="Your stats. Current streak ${st.current}${st.covered.length ? ', including ' + st.covered.length + ' missed ' + (st.covered.length === 1 ? 'day' : 'days') + ' covered by Byte' : ''}" title="Your stats${st.covered.length ? ' · Byte covered ' + st.covered.map(U.fmtDay).join(', ') : ' and streak'}">
                ${icon('M4 20V10h4v10zm6 0V4h4v16zm6 0v-7h4v7z')}<span class="stats-label">Stats</span>
                <span class="streak">${icon('M12 2c1 6-4 6-3 11-2-1-3-3-3-4-4 6-1 13 6 13 8 0 12-11 0-20Z')}<span class="sr">🔥 </span>${st.current}${st.covered.length ? '<span class="cov" aria-hidden="true">🐾</span>' : ''}</span>
              </button>
            </div>
          </header>

          <div class="dispatch-body">
            <div class="briefing">
              <div class="dispatch"><span>Today’s case #${caseNo}</span><time datetime="${t}">${U.fmtDay(t)}</time></div>
              <h1 id="todayTitle">${esc(c.teaser)}</h1>
              <p class="who">${av(c.reporter)}<span>Check the data for ${esc(CAST[c.reporter].name)} before the 9:00 meeting.</span></p>
              ${level ? `<p class="lvl lvl-${c.level}"><span>${signal(c.level)}${level}</span> <span>${icon('M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 6v6l4 2')}${time}</span> <span>${task}</span></p>` : ''}
              <a class="btn primary" href="#/daily/${t}">${btn}${ARROW}</a>
              ${warmupHtml(c, status)}
              ${status === 'solved' ? nextDailyHtml() : ''}
            </div>
          </div>
        </div>
      </section>

      <section aria-label="Case library">
        <div class="wrap library">
          <div class="hmain">
            <h2>This week’s cases</h2>
            <nav class="week" aria-label="This week’s daily cases">${week}</nav>
            ${coverLine(st, days)}
            <p class="small muted">Missed a day? You can still play it. Only today’s case adds to your streak.</p>
            <div id="homeInstall">${installCard('home')}</div>
          </div>

          <div class="hside">
            <h2 id="practice">Practice cases</h2>
            <p class="small muted">${st.practiceTotal} more cases. You write one short query on easy and medium, and more of your own SQL on hard.</p>
            <div class="tabs" role="group" aria-label="Difficulty">${['easy', 'medium', 'hard'].map((l) => `<button class="tab" data-l="${l}" aria-expanded="false" aria-controls="lib">
              <span class="difficulty">${signal(l)}${LEVEL_NAME[l]}</span>
              <span class="muted">${done[l]}/${TAI.levelCases(l).length}</span>${icon('m6 9 6 6 6-6')}
            </button>`).join('')}</div>
            <nav class="lib" id="lib" hidden></nav>
          </div>
          <div class="hfoot">
            ${deckHtml()}
            <details class="crew">
              <summary>Meet the crew ${icon('m6 9 6 6 6-6')}</summary>
              <div class="cast">${cast}</div>
            </details>
          </div>
        </div>
      </section>
      <footer>
        <div class="wrap">
          <div class="wordmark" data-moment="giant-type-pass" aria-hidden="true">3 a.m. Incident</div>
          <div class="credits">
            <div>
              <p>The companies and data are made up. Your progress stays on this device.</p>
              <p>Made by Kishan · no account, no cookies</p>
            </div>
            <nav aria-label="About the game"><a href="privacy/">Privacy</a><a href="https://github.com/Kishanr7/3am-incident" rel="noopener">Code on GitHub</a></nav>
          </div>
        </div>
      </footer>`;
    document.getElementById('statsBtn').onclick = () => showStats();
    startCountdown();
    showLevel(openLevel);
    document.querySelectorAll('.tab').forEach((b) => {
      b.onclick = () => showLevel(openLevel === b.dataset.l ? '' : b.dataset.l);
    });
  }

  // Someone who has never solved a case and lands on a medium or hard day gets one quiet link to an easy case first.
  function warmupHtml(c, status) {
    if (status !== 'new' || !c.level || c.level === 'easy') return '';
    if (Object.values(TAI.store.all()).some((r) => r && r.solved)) return '';
    const n = TAI.levelCases('easy')[0]; if (!n) return '';
    return `<p class="small warm">New here? Today is ${LEVEL_NAME[c.level].toLowerCase()}. <a href="#/practice/${n}" data-count="warmup-easy-clicked">Warm up with an easy case first (about 5 min)</a></p>`;
  }

  function showStats() {
    const st = TAI.streaks(today());
    if (typeof HTMLDialogElement !== 'function') { toast('Streak: ' + st.current + ' · best ' + st.best); return; }
    const dlg = document.createElement('dialog');
    dlg.innerHTML = `<h2 style="margin-top:0">Your stats</h2>
      <div class="stats"><div><b>${st.played}</b><span>played</span></div><div><b>${st.solved}</b><span>solved</span></div><div><b>${st.current}</b><span>streak</span></div><div><b>${st.best}</b><span>best</span></div></div>
      <p class="small" style="margin:0 0 8px">Practice cases solved: <b>${st.practiceSolved}</b> / ${st.practiceTotal}</p>
      <p class="small" style="margin:0 0 8px">🛡️ <b>Streak protection:</b> Byte covers one missed day a week. ${st.coverReady ? 'Ready if you need it.' : `Used for ${U.fmtDay(st.lastCover)}; ready again on ${U.fmtDay(U.addDays(st.lastCover, 7))}.`}</p>
      <p class="small muted">No account needed: your streak lives in this browser. To keep it on another phone or laptop, copy your streak code there.</p>
      <div class="row"><button class="btn" id="exp" type="button">Copy streak code</button></div>
      <label class="small" for="imp" style="display:block;margin-top:12px;font-weight:600">Got a code from another device?</label>
      <div class="row" style="margin-top:4px"><input id="imp" class="codein" placeholder="TAI1-…" autocomplete="off" spellcheck="false"><button class="btn" id="impBtn" type="button">Add</button></div>
      <p class="small muted" id="impNote" role="status"></p>
      <form method="dialog" class="row"><button class="btn primary">Close</button></form>`;
    document.body.appendChild(dlg); dlg.addEventListener('close', () => { dlg.remove(); if (!S) renderHome(); }); dlg.showModal();
    dlg.querySelector('#exp').onclick = () => {
      const code = TAI.store.exportCode();
      (navigator.clipboard ? navigator.clipboard.writeText(code) : Promise.reject()).then(() => toast('Code copied'), () => { dlg.querySelector('#imp').value = code; dlg.querySelector('#imp').select(); toast('Select and copy the code'); });
    };
    dlg.querySelector('#impBtn').onclick = () => {
      const n = TAI.store.importCode(dlg.querySelector('#imp').value);
      dlg.querySelector('#impNote').textContent = n < 0 ? 'That doesn’t look like a streak code.' : n === 0 ? 'Nothing new in that code.' : 'Added ' + n + (n === 1 ? ' solved case.' : ' solved cases.');
    };
  }

  // ---------------- case ----------------
  let S = null; // { c, db, rec, iso }

  function save() {
    const current = TAI.store.get(S.key);
    if (current && current !== S.rec) {
      toast('This case changed in another tab. Reopen it to continue from the saved result.');
      return;
    }
    TAI.store.put(S.key, S.rec);
  }
  const actions = () => S.rec.timeline.length;
  // Minutes lost to wrong reports sent by step k (rec.lost holds [timeline length, minutes] per charged report).
  const lost = (k) => (S.rec.lost || []).reduce((sum, [at, min]) => (at <= k ? sum + min : sum), 0);
  function clockMin() { return START_MIN + STEP_MIN * actions() + lost(actions()); }
  const stepMin = (i) => START_MIN + STEP_MIN * (i + 1) + lost(i); // when timeline entry i happened
  function clockText(m) { const h = 8 + Math.floor(m / 60), mm = m % 60; return U.pad(h) + ':' + U.pad(mm); }

  const LEVEL_NAME = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };
  function levelHint(c) {
    const n = c.questions.length;
    if (c.level === 'easy') return ['Easy', 'about 5 min', c.askFind ? 'pick the answers, write one short query' : 'no SQL needed'];
    if (c.level === 'medium') return ['Medium', 'about 10 min', n <= 2 ? 'type the real number, write one short query' : '3 questions, write one short query'];
    return ['Hard', '15–20 min', (n <= 2 ? 'some checks missing' : '4 questions') + ', write your own SQL (a laptop helps)'];
  }
  function openCase(kind, id) {
    const t = today();
    if (kind === 'daily' && (!U.validDay(id) || id < TAI.EPOCH || id > t)) { goHome(true); return; }
    if (kind === 'practice' && !(id >= 1 && id <= TAI.PRACTICE_COUNT)) { goHome(true); return; }
    app.classList.remove('home');
    app.innerHTML = '<div class="wrap"><div class="loading" role="status">Waking up the warehouse…</div></div>';
    const token = openCase.token;
    loadSql().then((SQL) => {
      if (token !== openCase.token) return; // the player navigated away while loading
      const c = kind === 'daily' ? TAI.dailyCase(id) : TAI.practiceCase(id);
      const db = TAI.buildDb(SQL, c);
      const key = kind === 'daily' ? id : 'p' + id;
      const label = kind === 'daily' ? `Daily #${c.no}${c.level ? ' · ' + LEVEL_NAME[c.level] : ''}` : `Practice #${id} · ${LEVEL_NAME[c.level]}`;
      S = { c, db, key, iso: kind === 'daily' ? id : null, daily: kind === 'daily', practice: kind === 'practice' ? id : null, label, rec: TAI.store.get(key) || newRec(), vs: challenge };
      renderCase();
    }).catch(() => {
      if (token !== openCase.token) return;
      window.taiStuck();
    });
  }

  function tableHtml(r, cap) {
    if (!r.columns.length) return '<p class="small muted">No rows.</p>';
    if (cap && !r.values.length) return `<p class="small muted">No rows. (Columns: ${r.columns.map(esc).join(', ')})</p>`;
    const isNum = r.columns.map((_, j) => r.values.length > 0 && r.values.every((row) => row[j] === null || typeof row[j] === 'number'));
    const long = r.values.some((row) => row.some((v) => typeof v === 'string' && v.length > 26));
    const stack = r.columns.length >= 4 || long; // on phones, wide results become one card per row
    const head = r.columns.map((c, j) => `<th scope="col"${isNum[j] ? ' class="n"' : ''}>${esc(c)}</th>`).join('');
    const body = r.values.map((row, k) => `<tr${cap && k >= cap ? ' class="xrow"' : ''}>` + row.map((v, j) => {
      const lab = ` data-label="${esc(r.columns[j])}"`;
      if (v === null) return `<td class="null"${lab}>NULL</td>`;
      if (typeof v === 'number') return `<td class="n"${lab}>${Number.isInteger(v) ? v : (Math.round(v * 100) / 100).toFixed(2)}</td>`;
      return `<td${String(v).length > 26 ? ' class="long"' : ''}${lab}>${esc(v)}</td>`;
    }).join('') + '</tr>').join('');
    const hidden = cap && r.values.length > cap;
    return `<div class="${cap ? 'qtbl' : ''}"><div class="tbl" tabindex="0" role="region" aria-label="Query result"><table class="res${stack ? ' stack' : ''}"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>` +
      (hidden ? `<button type="button" class="pill showall" data-more>Show all ${r.values.length} rows</button>` : '') +
      (r.total > r.values.length ? `<p class="more">Showing ${r.values.length} of ${r.total} rows.</p>` : '') + (cap ? '</div>' : '');
  }

  // A saved timeline can name a check this level no longer offers (levels got harder on 23 Nov 2026):
  // find it in the full case so old progress still shows.
  function cardById(id) {
    const own = S.c.cards.find((x) => x.id === id); if (own) return own;
    if (!S.raw) { const m = S.practice && TAI.practiceMeta(S.practice); S.raw = m ? TAI.caseFor(m.iso, { tpl: m.tpl, co: m.co, salt: 'practice-' + S.practice }) : TAI.caseFor(S.iso); }
    return S.raw.cards.find((x) => x.id === id) || null;
  }
  const cardOk = (e) => e.t === 'sql' || !!cardById(e.id);
  // v1.16.0 saves do not distinguish imported SQL from locally typed queries.
  // Only an explicit Run in this page can authorize a timeline entry.
  const ranQueries = new WeakSet();
  const savedRun = entry => ranQueries.has(entry) ? ownRun(entry.sql) : null;
  function entryHtml(e, i) {
    const c = S.c;
    if (e.t === 'card') {
      const card = cardById(e.id);
      if (!card) return '';
      let res; try { res = tableHtml(TAI.query(S.db, card.sql, 30)); } catch (err) { res = `<p class="err">${esc(err.message)}</p>`; }
      const voice = card.voice ? `<div class="voice">${av(card.voice.who)}<p><b>${esc(CAST[card.voice.who].name)}:</b> ${esc(card.voice.text)}</p></div>` : '';
      return `<article class="entry" id="e${i}" tabindex="-1"><button class="pin" type="button" data-pin="${i}" aria-pressed="${pinned(i)}" aria-label="Pin to case notes">📌</button><span class="kind">${esc(card.kind)} · ${clockText(stepMin(i))}</span><h3>${esc(card.title)}</h3>
        <details><summary>Show SQL</summary><pre class="sql">${esc(card.sql)}</pre></details>${res}${voice}</article>`;
    }
    if (e.t === 'sql') {
      const at = clockText(stepMin(i));
      // One line per query; tap it to see the result. Only one is open at a time (the latest result is under Run).
      const run = savedRun(e);
      const result = run ? verdictHtml(run, at) + (run.err ? '' : resultsHtml(run)) + ownTips(e, i, run)
        : `<p class="small muted">Review this saved query before running it. It costs no extra game time.</p>
           <button type="button" class="btn" data-run-saved="${i}">Run saved query</button>`;
      return `<article class="entry qrun" id="e${i}" data-q="${i}" tabindex="-1"><button class="pin" type="button" data-pin="${i}" aria-pressed="${pinned(i)}" aria-label="Pin to case notes">📌</button><span class="kind">Your query · ${at}</span>
        <pre class="sql">${esc(e.sql)}</pre>${result}</article>`;
    }
    if (e.t === 'hint') {
      const card = e.id && cardById(e.id);
      const text = card ? `*walks across your keyboard and sits on “${card.title}”* Mrrp.` : '*curls up on the report form* Mrrp. (You’ve seen enough. Tell Maya.)';
      return `<div class="msg byte" id="e${i}" tabindex="-1">${av('byte')}<div class="bubble"><span class="name">Byte · ${clockText(stepMin(i))}</span>${esc(text)}</div></div>`;
    }
    return '';
  }

  // Case title: lead with the company once. "Brewly’s revenue…" becomes "Brewly: Revenue…"; a teaser that already
  // names the company anywhere is used as it is.
  function caseTitle(c) {
    const t = c.teaser, n = c.co.name;
    if (t.startsWith(n + '’s ')) return n + ': ' + t.slice(n.length + 3).replace(/^./, (x) => x.toUpperCase());
    return t.includes(n) ? t : n + ': ' + t;
  }
  // One line in the job box: which tables feed the number in the alert (tables only, never the cause).
  function flowHtml(c) {
    const f = (TAI.LINEAGE || {})[c.tpl.id]; if (!f) return '';
    return `<p class="flow small"><b>Where the number comes from:</b> ${esc(f).replace(/`([^`]+)`/g, '<code>$1</code>')}</p>`;
  }
  function renderCase() {
    S.active = null;
    const { c, rec } = S;
    document.title = `${S.label} · 3 a.m. Incident`;
    // Alerts fire at 03:12; people start messaging at 08:10, two minutes apart, in the order shown.
    let chatMin = 10;
    const intro = c.intro.map((m) => {
      const at = m.who === 'alert' ? '03:12' : '08:' + U.pad((chatMin += 2) - 2);
      return `<div class="msg ${m.who === 'alert' ? 'alert' : ''}">${av(m.who)}<div class="bubble"><span class="name">${esc(CAST[m.who].name)} · ${at}</span>${esc(m.text)}</div></div>`;
    }).join('');
    const info = (TAI.TABLE_INFO || {})[c.tpl.id] || {};
    const tablesHtml = '<dl class="tlist">' + c.tables.map((tb) => `<dt><code>${tb.name}</code></dt><dd>${esc(info[tb.name] || '')}<br><span class="cols">${tb.cols.map((x) => x[0]).join(', ')}</span></dd>`).join('') + '</dl>';
    const schema = c.tables.map((tb) => `<b>${tb.name}</b>(${tb.cols.map((x) => x[0]).join(', ')})`).join('<br>');
    app.innerHTML = `
      <div class="wrap case">
        <div class="chead">
        <div class="top"><a class="back" href="./" data-home aria-label="Home">←</a><a class="logo" href="./" data-home>${MOON}<span>3 a.m. Incident</span></a><button class="pill theme" id="themeBtn" aria-label="Switch light or dark mode">${themeIcon()}</button></div>
        <div class="case-head"><span class="kicker">${esc(S.label)}${S.daily ? ' · ' + U.fmtDay(c.date) : ''}</span><h1>${esc(caseTitle(c))}</h1></div>
        ${S.vs ? `<p class="scene small vs">🏁 A friend closed this case by <b>${clockText(S.vs.at)}</b> with ${S.vs.n} ${S.vs.n === 1 ? 'query' : 'queries'}. Can you beat that?${friendRun() ? ' Close it to see both investigations side by side.' : ''}</p>` : ''}
        </div>
        <details class="brief" id="brief" ${rec.timeline.length ? '' : 'open'}><summary><b>Your job before 9:00</b><span class="bsum"> · ${c.questions.length} questions${c.level ? ' · ' + LEVEL_NAME[c.level] : ''} · tap to see them</span></summary><ol>${c.questions.map((q) => `<li>${esc(JOB_LINE[q.id] || q.prompt)}</li>`).join('')}</ol>${flowHtml(c)}<p class="small muted">Answer ${c.questions.length === 2 ? 'both' : 'all ' + c.questions.length} in the <b>Report</b>. Each check you run costs 5 minutes${TAI.wrongCost(c) ? `, a wrong report ${TAI.wrongCost(c)}` : ''}.</p>${c.hardNote ? `<p class="lvlnote"><b>${esc(c.hardNote)}</b></p>` : ''}</details>
        <aside class="chatcol" aria-labelledby="chatTitle"><h2 class="ptitle" id="chatTitle">#incident · ${esc(c.co.name)}</h2><div class="chat" id="chat" aria-live="polite">${intro}</div></aside>
        <section class="main viewer" id="viewer" aria-label="Your SQL and the result">
          <div class="console">
            <details class="card own" open>
              <summary>Write your own SQL <span class="dbtag">SQLite</span></summary>
              ${c.askFind && c.answerQ ? '<p class="small" style="margin:6px 0 0">Write a query to find ' + esc(c.answerQ.what) + ', then give it in the Report. Copy text exactly as the data shows it: <code>\'Abc\'</code> and <code>\'abc\'</code> are different values.</p>' : ''}
              <div class="ctools"><details class="schemaf"><summary>Tables and columns</summary><div class="schema">${schema}</div></details>
              ${dialectHtml()}</div>
              <label class="sr" for="ownSql">Your SQL</label>
              <textarea id="ownSql" spellcheck="false" autocapitalize="off" autocorrect="off" placeholder="SELECT * FROM ${c.tables[0].name} LIMIT 5;"></textarea>
              <div class="row" style="margin-top:8px"><button class="btn" id="runOwn">Run (Ctrl+Enter)</button><span class="small muted">${TAI.freeErrors(c) ? 'One query. Errors before it runs are free.' : 'SQLite. Counts as one query.'}</span></div>
              <div class="ownout" id="ownOut" role="status" aria-live="polite"></div>
            </details>
          </div>
          <p class="vempty" id="vempty">Tap a check, or run your SQL: the result shows here, one at a time. What you already ran stays in the list of checks, where you can show it again for free.</p>
          <div class="feed" id="feed" aria-live="polite"></div>
        </section>

        <section id="investigate" class="side">
          <h2>What do you want to check?</h2>
          <div class="picks" id="picks"></div>
          <div class="qhist" id="qhist" hidden></div>
          <details class="card tables" style="margin-top:10px"><summary>🗂️ What’s in the database (${c.tables.length} tables, SQLite)</summary>${tablesHtml}</details>
        </section>


        <section class="report" id="report" aria-labelledby="reportTitle"></section>
      </div>
      <div class="bar cbar"><div class="wrap">
        <span class="pill clock" id="clock"></span><span class="pill" id="qn"></span>
        <button class="btn sp" id="notesBtn" aria-expanded="false" aria-controls="notes" aria-label="Case notes">📝<span class="lbl"> Notes</span><span class="nbadge" id="notesN" hidden></span></button>
        <button class="btn" id="hintBtn" aria-label="Ask Byte for a hint (costs 5 minutes)">${PAW}<span class="lbl"> Byte</span></button>
        <a class="btn" href="#investigate" id="toChecks">Checks</a>
        <a class="btn primary" href="#report" id="toReport">Report</a>
      </div></div>
      <aside class="notes" id="notes" hidden aria-labelledby="notesTitle">
        <div class="nhead" id="notesHead"><button class="ngrip" id="notesGrip" type="button" aria-label="Move notes: drag, or use the arrow keys">⠿</button><h2 id="notesTitle">📝 Case notes</h2><span class="small muted nfree">free · no time cost</span><button class="pill" id="notesMin" type="button" aria-label="Minimize notes to the Notes button" title="Minimize to the Notes button">–</button></div>
        <div class="nbody" id="notesBody"></div>
      </aside>`;

    const feed = document.getElementById('feed');
    feed.innerHTML = rec.timeline.map((e, i) => (e.t === 'hint' ? '' : entryHtml(e, i))).join('');
    feed.addEventListener('click', event => {
      const button = event.target.closest('[data-run-saved]');
      if (!button) return;
      const i = Number(button.dataset.runSaved), entry = rec.timeline[i];
      if (i !== S.active || entry?.t !== 'sql') return;
      ranQueries.add(entry);
      button.closest('.entry').outerHTML = entryHtml(entry, i);
      setActive(i);
      document.getElementById('e' + i).focus({ preventScroll: true });
    });
    const due = deadlineLines(), dueAt = (i) => due.filter((d) => d.at === i).map(deadlineHtml).join('');
    document.getElementById('chat').insertAdjacentHTML('beforeend', dueAt(-1) + rec.timeline.map((e, i) => (e.t === 'hint' ? entryHtml(e, i) : '') + dueAt(i)).join(''));
    let last = null; rec.timeline.forEach((e, i) => { if (e.t !== 'hint' && cardOk(e)) last = i; });
    setActive(last);
    renderPicks(); renderReport(); updateBar(); updateNotesBtn();
    document.getElementById('runOwn').onclick = runOwn;
    document.getElementById('ownSql').addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); runOwn(); } });
    document.getElementById('hintBtn').onclick = hint;
    document.querySelectorAll('.cbar a').forEach((a) => { a.onclick = (e) => { e.preventDefault(); jump(a.hash.slice(1)); }; });
    window.scrollTo(0, 0);
  }

  // ---------------- tips under the player's own SQL ----------------
  // ---------------- other SQL dialects ----------------
  // The game runs SQLite. Players often write PostgreSQL, MySQL or Spark SQL: show the SQLite way when a query fails
  // on another dialect's syntax, and always for the two that run but quietly give a wrong answer.
  const DIALECT = [
    // [pattern, only when the query failed?, tip]
    [/::\s*[a-z]/i, true, '<code>x::date</code> is PostgreSQL. In SQLite write <code>DATE(x)</code> (and <code>CAST(x AS REAL)</code> for numbers).'],
    [/\bILIKE\b/i, true, 'SQLite has no <code>ILIKE</code>. Its <code>LIKE</code> already ignores upper and lower case: <code>x LIKE \'%abc%\'</code>.'],
    [/\bDATE_TRUNC\s*\(/i, true, '<code>DATE_TRUNC</code> → <code>DATE(x)</code> for the day, <code>DATE(x, \'start of month\')</code> for the month, <code>strftime(\'%Y-%m-%d %H:00\', x)</code> for the hour.'],
    [/\bEXTRACT\s*\(|\b(HOUR|MINUTE|DAY|DAYOFWEEK|MONTH|YEAR)\s*\(/i, true, 'Parts of a date: <code>strftime(\'%H\', x)</code> is the hour (<code>%Y</code> year, <code>%m</code> month, <code>%d</code> day, <code>%w</code> weekday, 0 = Sunday). Wrap it in <code>CAST(… AS INTEGER)</code> to compare with numbers.'],
    [/\bINTERVAL\b|\bDATE_?(SUB|ADD)\s*\(/i, true, 'Date maths: <code>DATE(x, \'-1 day\')</code>, <code>DATETIME(x, \'+5 hours\')</code>.'],
    [/\bDATEDIFF\s*\(/i, true, 'Days between two dates: <code>julianday(b) - julianday(a)</code>.'],
    [/\b(TO_CHAR|DATE_FORMAT|FORMAT_DATE)\s*\(/i, true, 'Formatting dates: <code>strftime(\'%Y-%m-%d\', x)</code>.'],
    [/\b(TO_DATE|STR_TO_DATE|TO_TIMESTAMP)\s*\(/i, true, 'Dates here are text like <code>\'2026-01-10 14:05:00\'</code>, so they compare and sort as they are. <code>DATE(x)</code> gives the day.'],
    [/\bSELECT\s+TOP\s+\d+/i, true, 'SQLite puts the row limit at the end: <code>… LIMIT 10</code>.'],
    [/\bCAST\s*\([^)]*\bAS\s+(DATE|TIMESTAMP|DATETIME)\b/i, false, '<code>CAST(x AS DATE)</code> doesn’t make a date in SQLite: it gives a number like 2026. Use <code>DATE(x)</code>.'],
    [/\bCURRENT_(DATE|TIMESTAMP)\b|\b(NOW|GETDATE|SYSDATE|CURDATE)\s*\(/i, false, '<code>CURRENT_DATE</code> and <code>NOW()</code> are today’s real date, not the day in this case. Type the date instead, like <code>\'{DAY}\'</code>.'],
  ];
  function dialectTips(sql, run) {
    const failed = !run || !!run.err; const code = sql.replace(/'(?:[^']|'')*'/g, "''"); // ignore text inside quotes
    return DIALECT.filter(([re, onlyErr]) => (failed || !onlyErr) && re.test(code)).map(([, , tip]) => '🐾 ' + tip.replace('{DAY}', S.c.D)); // the incident day
  }
  const DIALECT_ROWS = [
    ['The day of a timestamp', '<code>x::date</code>, <code>DATE_TRUNC(\'day\', x)</code>, <code>to_date(x)</code>', '<code>DATE(x)</code>'],
    ['The hour', '<code>EXTRACT(HOUR FROM x)</code>, <code>HOUR(x)</code>', '<code>strftime(\'%H\', x)</code>'],
    ['One day earlier', '<code>x - INTERVAL \'1 day\'</code>, <code>DATE_SUB(x, INTERVAL 1 DAY)</code>', '<code>DATE(x, \'-1 day\')</code>'],
    ['Days between', '<code>DATEDIFF(b, a)</code>', '<code>julianday(b) - julianday(a)</code>'],
    ['Case-insensitive match', '<code>ILIKE</code>', '<code>LIKE</code> (already ignores case)'],
    ['A field from JSON', '<code>payload->>\'country\'</code>, <code>get_json_object(…)</code>', '<code>payload ->> \'$.country\'</code> or <code>json_extract(payload, \'$.country\')</code>'],
    ['First 10 rows', '<code>SELECT TOP 10 …</code>', '<code>… LIMIT 10</code>'],
    ['Division with decimals', '<code>5 / 2</code> is 2.5 in MySQL', '<code>5 * 1.0 / 2</code> (<code>5 / 2</code> is 2)'],
  ];
  function dialectHtml() {
    return `<details class="dialect"><summary>Coming from PostgreSQL, MySQL or Spark?</summary><p class="small" style="margin:6px 0">This is SQLite. Most SQL works as you know it; these are the usual differences. Dates are text like <code>'2026-01-10 14:05:00'</code>.</p>
      <div class="tbl"><table class="res dlt"><thead><tr><th scope="col">To get</th><th scope="col">Elsewhere</th><th scope="col">SQLite</th></tr></thead><tbody>${DIALECT_ROWS.map((r) => `<tr><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td></tr>`).join('')}</tbody></table></div></details>`;
  }

  // SQLite compares text exactly, so 'pebble pay' never matches 'Pebble Pay'. Point that out, and say when a
  // query returns exactly what an earlier one did (the edit made no difference).
  let valueIndex = null;
  function textValues() {
    if (valueIndex && valueIndex.c === S.c) return valueIndex;
    const exact = new Set(), lower = new Map();
    for (const tb of S.c.tables) for (const row of tb.rows) for (const v of row) {
      if (typeof v !== 'string' || v.length > 60) continue;
      exact.add(v); const k = v.toLowerCase(); if (!lower.has(k)) lower.set(k, v);
    }
    valueIndex = { c: S.c, exact, lower }; return valueIndex;
  }
  function caseTraps(sql) {
    const { exact, lower } = textValues(); const out = []; const seen = new Set();
    const re = /'((?:[^']|'')*)'/g; let m;
    while ((m = re.exec(sql))) {
      const lit = m[1].replace(/''/g, "'");
      if (!lit || seen.has(lit) || exact.has(lit) || /[%_]/.test(lit) || /\bLIKE\s*$/i.test(sql.slice(0, m.index))) continue; // LIKE ignores case
      seen.add(lit); const real = lower.get(lit.toLowerCase());
      if (real) out.push([lit, real]);
    }
    return out;
  }
  function resultKey(run) { return run && !run.err ? JSON.stringify(run.list.map((r) => [r.columns, r.values, r.total])) : null; }
  // A player's query, every statement in it. Cached: the feed asks again on every render.
  const runCache = new Map();
  function ownRun(sql) {
    const k = S.c.no + '|' + (S.c.practice || '') + '|' + sql; if (runCache.has(k)) return runCache.get(k);
    let run; try { run = { list: TAI.queryAll(S.db, sql, 50) }; } catch (x) { run = { err: x.message, list: [] }; }
    if (runCache.size > 200) runCache.clear(); runCache.set(k, run); return run;
  }
  const oneLine = (sql, n) => { const t = sql.replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n) + '…' : t; };
  const runHit = (run) => run.list.some((r) => r.values.some((row) => row.some((v) => TAI.matchesAnswer(S.c, v))));
  // Results of a query: one table per statement (headed by the statement when there are several), first 10 rows shown.
  function resultsHtml(run) {
    if (run.err) return `<p class="err">${esc(run.err)}</p>`;
    if (!run.list.length) return '<p class="small muted">It ran. Nothing to show: no statement returned a table.</p>';
    const many = run.list.length > 1;
    return run.list.map((r) => `<div class="qres">${many ? `<p class="stmt"><code>${esc(oneLine(r.sql, 80))}</code></p>` : ''}${tableHtml(r, 10)}</div>`).join('') +
      (run.list.more ? `<p class="more">${run.list.more} more ${run.list.more === 1 ? 'statement' : 'statements'} ran but ${run.list.more === 1 ? 'is' : 'are'} not shown. Run them on their own to see them.</p>` : '');
  }
  function ownTips(e, i, run) {
    const tips = dialectTips(e.sql, run).concat(caseTraps(e.sql).map(([lit, real]) => `🐾 No row says <code>'${esc(lit)}'</code> exactly. The data says <code>'${esc(real)}'</code>. With <code>=</code>, text matches are case-sensitive, so that part of your query matched nothing.`));
    const key = resultKey(run);
    if (key) {
      for (let j = i - 1; j >= 0; j--) {
        const p = S.rec.timeline[j]; if (!p || p.t !== 'sql' || p.sql.trim() === e.sql.trim()) continue;
        if (resultKey(savedRun(p)) === key) { tips.push(`Same result as your query at ${clockText(stepMin(j))}, so this change made no difference.`); break; }
      }
    }
    return tipsHtml(tips);
  }
  const tipsHtml = (tips) => (tips.length ? `<div class="tips">${tips.map((t) => `<p>${t}</p>`).join('')}</div>` : '');

  // One run of your SQL shows its result only, on every level. Whether the number is right is
  // judged in the Report (and by the bonus query once solved), never under Run (Kishan, v1.14.0).
  function verdictHtml(run, at) {
    const rows = run.list.some((r) => r.values.length);
    return run.err ? `<p class="verdict bad">❌ SQL error: ${esc(run.err)}</p>`
      : `<p class="verdict">Ran at ${at}. ${rows ? 'The result is below.' : 'It returned no rows.'}</p>`;
  }
  function ran(id) { return S.rec.timeline.some((e) => e.t === 'card' && e.id === id); }
  function pawTarget() { const h = S.rec.timeline.filter((e) => e.t === 'hint' && e.id); const last = h[h.length - 1]; return last && !ran(last.id) ? last.id : null; }

  // Redraw a list and leave the keyboard where it was: the item that had the focus gets it back, and nothing scrolls.
  function redraw(box, html, key) {
    const at = box.contains(document.activeElement) && document.activeElement.getAttribute(key);
    box.innerHTML = html;
    const again = at && box.querySelector(`[${key}="${at}"]`); if (again) again.focus({ preventScroll: true });
  }
  function renderPicks() {
    const paw = pawTarget();
    const feed = document.getElementById('feed'); if (feed && feed.parentNode.id === 'picks') feedHome(feed); // rebuilt below
    redraw(document.getElementById('picks'), S.c.cards.map((card) => {
      const done = ran(card.id);
      const showing = done && S.active != null && (S.rec.timeline[S.active] || {}).id === card.id && S.rec.timeline[S.active].t === 'card';
      return `<button class="qc ${done ? 'done' : ''} ${showing ? 'showing' : ''} ${paw === card.id ? 'paw' : ''}" data-id="${card.id}" ${done ? `aria-pressed="${showing}" title="Checked: tap to show it again (free)"` : ''}><span class="kind">${esc(card.kind)}</span><span class="t">${esc(card.title)}</span></button>`;
    }).join(''), 'data-id');
    document.querySelectorAll('.qc').forEach((b) => { b.onclick = () => runCard(b.dataset.id); });
    placeFeed();
  }
  /* Phones: a check's result opens right under the check you tapped, so you read it where you tapped and the next
     check is just below; your own query's result stays under Run. Wider screens keep the one result under your SQL. */
  const phone = () => matchMedia('(max-width: 959px)').matches;
  const feedHome = (feed) => document.getElementById('vempty').after(feed);
  function placeFeed() {
    const feed = document.getElementById('feed'); if (!feed || !S) return;
    const e = S.active != null && S.rec.timeline[S.active];
    const spot = phone() && e && e.t === 'card' && document.querySelector(`#picks .qc[data-id="${e.id}"]`);
    if (spot) { if (spot.nextElementSibling !== feed) spot.after(feed); } else if (feed.parentNode.id === 'picks') feedHome(feed);
  }
  matchMedia('(max-width: 959px)').addEventListener('change', () => placeFeed());

  /* The middle shows ONE result, under your SQL: whatever you ran last, or what you pick again on the right (a
     checked check, or a line in Your queries). The page never grows with old results.
     reveal: make sure the result is on screen, moving the page as little as possible (on phones it opens under
     the tapped check). Your own Run never reveals: the page stays still and the result sits right under the button. */
  function setActive(i, reveal) {
    S.active = i;
    document.querySelectorAll('#feed .entry').forEach((el) => el.classList.toggle('active', el.id === 'e' + i));
    const empty = document.getElementById('vempty'); if (empty) empty.hidden = i != null;
    renderPicks(); renderHist();
    const el = i == null ? null : document.getElementById('e' + i);
    if (reveal && el) revealEl(el, el.closest('#picks') && el.closest('#feed').previousElementSibling);
  }
  // Bring el on screen, moving as little as possible. With a head (the check it opened under, on phones), the page
  // never scrolls that check off the top: it stays in view with as much of the result under it as fits.
  function revealEl(el, head) {
    const r = el.getBoundingClientRect(), bar = (document.querySelector('.bar') || { offsetHeight: 0 }).offsetHeight, room = innerHeight - bar - 8;
    const t = head ? head.getBoundingClientRect().top : r.top;
    const by = t < 8 ? t - 8 : r.bottom > room ? Math.min(r.bottom - room, t - 8) : 0;
    if (by) window.scrollBy({ top: by, behavior: 'smooth' });
  }
  // Your queries, in the right column: one line each; tap one to show its result again.
  function renderHist() {
    const box = document.getElementById('qhist'); if (!box) return;
    const qs = S.rec.timeline.map((e, i) => ({ e, i })).filter((x) => x.e.t === 'sql');
    box.hidden = !qs.length;
    redraw(box, qs.length ? `<h3>Your queries (${qs.length})</h3><ol>${qs.map(({ e, i }) => { const run = savedRun(e); const meta = !run ? 'saved' : run.err ? 'error' : run.list.map((r) => r.total + (r.total === 1 ? ' row' : ' rows')).join(', ') || 'no result';
      return `<li><button type="button" class="qh${S.active === i ? ' on' : ''}" data-show="${i}" aria-pressed="${S.active === i}"><code>${esc(oneLine(e.sql, 70))}</code><span class="qmeta">${clockText(stepMin(i))} · ${esc(meta)}</span></button></li>`; }).join('')}</ol>` : '', 'data-show');
  }
  // Adds a step: a check or a query becomes the one result shown under your SQL; a hint goes to the chat. Queries run
  // from a box (stay = an element in that box) keep the page where it is; checks move it only to show the whole result.
  function push(e, stay) {
    if (e.t === 'sql') ranQueries.add(e);
    if (S.rec.solved) e.after = true;
    S.rec.timeline.push(e); save();
    const i = S.rec.timeline.length - 1;
    if (!S.rec.solved && window.taiCount) {
      const isHint = e.t === 'hint';
      if (S.rec.timeline.findIndex((step) => (step.t === 'hint') === isHint) === i) {
        taiCount((isHint ? 'first-hint-' : 'first-step-') + (S.daily ? 'daily' : 'practice'));
      }
    }
    const y0 = stay && stay.getBoundingClientRect().top;
    // Phones: the check you tapped stays under your thumb while the job box folds; its result opens right below it.
    const tapped = !stay && e.t === 'card' && phone() && document.querySelector(`#picks .qc[data-id="${e.id}"]`);
    const ya = tapped && tapped.getBoundingClientRect().top;
    const brief = document.getElementById('brief'); if (brief && brief.open && !stay) brief.open = false;
    document.getElementById(e.t === 'hint' ? 'chat' : 'feed').insertAdjacentHTML('beforeend', entryHtml(e, i));
    const el = document.getElementById('e' + i);
    if (e.t === 'hint') showInChat(el);
    else setActive(i, !stay && !tapped);
    if (stay) keepAt(stay, y0);
    if (tapped) { const b = document.querySelector(`#picks .qc[data-id="${e.id}"]`); if (b) keepAt(b, ya); revealEl(el, b); }
    updateBar();
    return i;
  }
  // Scroll so that el is back at viewport position y0 (browsers without scroll anchoring move it when the feed grows).
  // On wide screens the checks panel is sticky and scrolls by itself, so whatever the page can't correct, the panel does.
  function keepAt(el, y0) {
    const off = () => el.getBoundingClientRect().top - y0;
    const box = el.closest('.side');
    if (box && box.scrollHeight > box.clientHeight && Math.abs(off()) > 0.5) box.scrollTop += off();
    if (Math.abs(off()) > 0.5) window.scrollTo({ top: window.scrollY + off(), behavior: 'instant' });
  }
  // Byte speaks in the incident channel. On wide screens the channel scrolls by itself; on phones the page goes to him.
  function showInChat(el) {
    const col = el.closest('.chatcol');
    if (col && getComputedStyle(col).position === 'sticky') col.scrollTop = col.scrollHeight;
    else el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  function runCard(id) {
    if (ran(id)) { setActive(S.rec.timeline.findIndex((e) => e.t === 'card' && e.id === id), true); return; }
    push({ t: 'card', id }); renderPicks();
  }
  function runOwn() {
    const ta = document.getElementById('ownSql'); const sql = ta.value.trim();
    if (!sql) { ta.focus(); return; }
    const out = document.getElementById('ownOut'), btn = document.getElementById('runOwn'), y0 = btn.getBoundingClientRect().top;
    // The result of this attempt, right under the Run button; no right/wrong on any level.
    const free = TAI.freeErrors(S.c), err = free && TAI.cantStart(S.db, sql);
    let verdict;
    if (err) { // no step. The tips come from the wording alone: a tip about the data would be a free look at it
      verdict = verdictHtml({ err, list: [] }) + '<p class="small muted">It never ran, so it cost no time.</p>' + tipsHtml(dialectTips(sql));
    } else {
      const i = push({ t: 'sql', sql }, btn), run = ownRun(sql);
      verdict = verdictHtml(run, clockText(stepMin(i))) + (free && run.err ? '<p class="small muted">It failed after it started, so it counts as a query.</p>' : '');
    }
    out.style.minHeight = out.querySelector('.bad') ? '' : out.offsetHeight + 'px'; // only shrinks after an error, so a panel scrolled to its end can't jump
    out.innerHTML = verdict;
    keepAt(btn, y0);
    if (!err && checkStar(sql) && S.rec.solved) { const rp = document.getElementById('report'), y1 = rp.getBoundingClientRect().top; rp.style.minHeight = rp.offsetHeight + 'px'; renderReport(); keepAt(document.getElementById('report'), y1); }
  }
  function hint() {
    const next = S.c.chain.find((id) => !ran(id));
    // Asking again before running that check gets the same hint, so it costs nothing.
    const same = S.rec.timeline.findIndex((e) => e.t === 'hint' && (e.id || null) === (next || null));
    if (same >= 0) { showInChat(document.getElementById('e' + same)); toast('Byte hasn’t moved. Same hint, no time lost.'); return; }
    push({ t: 'hint', id: next || null }); renderPicks();
  }
  // Maya speaks up when the clock first reaches 08:45, and again once 9:00 has passed. Worked out from the saved steps,
  // never stored, so a reload can't repeat or lose a line. at = the step it follows.
  const LATE_LINE = 'The meeting has started without the number. I still need it, so take the time to get it right.';
  function dueLine(t) {
    const cost = TAI.wrongCost(S.c);
    return `It’s ${clockText(t)}` + (cost ? `. A wrong report now would ${t + cost > MEETING_MIN ? 'make us late for the 9:00 meeting' : 'take us right up to the 9:00 meeting'}. Be sure before you send it.`
      : ', and I’m in the meeting at 9:00. Send me what you have as soon as you’re sure.');
  }
  function deadlineLines() {
    const out = []; let t = START_MIN;
    const tick = (min, at) => {
      const was = t; t += min;
      if (was < DUE_MIN && t >= DUE_MIN) out.push({ id: 'due', at, t, text: dueLine(t) });
      if (was <= MEETING_MIN && t > MEETING_MIN) out.push({ id: 'late', at, t, text: LATE_LINE });
    };
    const steps = S.rec.timeline.filter((e) => !e.after);
    for (let i = 0; i <= steps.length; i++) {
      for (const [at, min] of S.rec.lost || []) if (at === i) tick(min, i - 1);
      if (i < steps.length) tick(STEP_MIN, i);
    }
    return out;
  }
  const deadlineHtml = (d) => `<div class="msg" id="maya-${d.id}">${av('maya')}<div class="bubble"><span class="name">${esc(CAST.maya.name)} · ${clockText(d.t)}</span>${d.text}</div></div>`;
  function sayDeadline() {
    if (S.rec.solved) return;
    const chat = document.getElementById('chat');
    for (const d of deadlineLines()) if (!document.getElementById('maya-' + d.id)) {
      chat.insertAdjacentHTML('beforeend', deadlineHtml(d));
      const col = chat.closest('.chatcol'); if (getComputedStyle(col).position === 'sticky') col.scrollTop = col.scrollHeight;
    }
    // Phones: the channel is far above, so a reminder also waits by the Send button, true for the clock right now.
    const m = clockMin(), note = document.getElementById('dueNote');
    if (note) note.textContent = m < DUE_MIN ? '' : 'Maya: ' + (m > MEETING_MIN ? LATE_LINE : dueLine(m));
  }
  // The bar's jumps take the keyboard along: the next Tab is the first control of that part.
  function jump(id) {
    const box = document.getElementById(id), h = box.querySelector('h2');
    box.scrollIntoView({ behavior: 'smooth', block: 'start' });
    h.tabIndex = -1; h.focus({ preventScroll: true });
  }
  function updateBar() {
    sayDeadline();
    const m = clockMin(); const el = document.getElementById('clock');
    el.innerHTML = '<span class="ci">🕗 </span>' + clockText(m); el.classList.toggle('late', m > MEETING_MIN);
    el.setAttribute('aria-label', 'Time ' + clockText(m) + (m > MEETING_MIN ? ', late for the 9:00 meeting' : ', meeting at 9:00'));
    const q = S.rec.timeline.filter((e) => e.t !== 'hint').length;
    const qn = document.getElementById('qn'); qn.innerHTML = `<span aria-hidden="true" class="qi">🔎 </span>${q}<span class="lbl">${q === 1 ? ' query' : ' queries'}</span>`;
    qn.setAttribute('aria-label', q + (q === 1 ? ' query' : ' queries'));
    document.querySelector('.cbar').classList.toggle('fresh', !q && !S.rec.solved); // phones: Checks is the filled button until the first step
  }


  // ---------------- case notes ----------------
  // A drawer for keeping track: mark each possible answer as ruled out or likely, pin results, jot numbers.
  // Saved with the case on this device. Opening it never costs game time.
  function notes() { if (!S.rec.notes) S.rec.notes = { marks: {}, pins: [], text: '' }; return S.rec.notes; }
  const pinned = (i) => !!(S && S.rec.notes && S.rec.notes.pins.includes(i));
  const MARK_NEXT = { '': 'no', no: 'yes', yes: '' };
  const MARK_LABEL = { '': 'not marked', no: 'ruled out', yes: 'likely' };
  function notesCount() { const n = S.rec.notes; if (!n) return 0; return Object.values(n.marks).filter(Boolean).length + n.pins.length + (n.text.trim() ? 1 : 0); }
  function updateNotesBtn() { const b = document.getElementById('notesN'); if (b) { const k = notesCount(); b.textContent = k ? k : ''; b.hidden = !k; } }
  function entryTitle(i) {
    const e = S.rec.timeline[i]; if (!e) return '';
    if (e.t === 'card') { const card = cardById(e.id); return card ? card.title : 'Check'; }
    if (e.t === 'sql') return 'Your query: ' + e.sql.replace(/\s+/g, ' ').slice(0, 48) + (e.sql.length > 48 ? '…' : '');
    return '';
  }
  function renderNotes() {
    const n = notes(); const box = document.getElementById('notesBody'); if (!box) return;
    const grid = S.c.questions.filter((q) => !isTyped(q)).map((q) => `<fieldset class="ng"><legend>${esc(q.prompt)}</legend>${q.options.map((o) => {
      const m = n.marks[o.id] || '';
      return `<button type="button" class="nrow m-${m || 'none'}" data-mark="${o.id}" aria-label="${esc(o.text.replace(/`/g, ''))}: ${MARK_LABEL[m]}. Tap to change."><span class="nbox" aria-hidden="true">${m === 'yes' ? '✓' : m === 'no' ? '✕' : ''}</span><span class="ntext">${codeText(o.text)}</span></button>`;
    }).join('')}</fieldset>`).join('');
    const pins = n.pins.filter((i) => S.rec.timeline[i]).map((i) => `<li><button type="button" class="link" data-goto="${i}">${esc(entryTitle(i))}</button><button type="button" class="unpin" data-unpin="${i}" aria-label="Unpin">✕</button></li>`).join('');
    box.innerHTML = `<p class="small muted nhelp">Tap an answer to mark it: ✕ ruled out, ✓ likely, then clear.</p>${grid}
      <h3>📌 Pinned evidence</h3>${pins ? `<ul class="npins">${pins}</ul>` : '<p class="small muted">Tap 📌 on any result to keep it here.</p>'}
      <h3><label for="notesText">✏️ Scratchpad</label></h3>
      <textarea id="notesText" rows="4" placeholder="Numbers, hunches, anything…">${esc(n.text)}</textarea>`;
    box.querySelector('#notesText').addEventListener('input', (e) => { notes().text = e.target.value; save(); updateNotesBtn(); });
    updateNotesBtn();
  }
  // Minimizing shrinks the notes into the Notes button; opening grows them back out of it, where they were.
  function notesFly(p, b, closing) {
    if (!p.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
    const r = p.getBoundingClientRect(), t = b.getBoundingClientRect();
    const dx = t.left + t.width / 2 - (r.left + r.width / 2), dy = t.top + t.height / 2 - (r.top + r.height / 2);
    const small = { transform: `translate(${dx}px, ${dy}px) scale(.08)`, opacity: 0 }, full = { transform: 'none', opacity: 1 };
    return p.animate(closing ? [full, small] : [small, full], { duration: 220, easing: closing ? 'ease-in' : 'ease-out' });
  }
  function setNotesOpen(open) {
    const p = document.getElementById('notes'), b = document.getElementById('notesBtn'); if (!p) return;
    b.setAttribute('aria-expanded', String(open));
    if (open) {
      if (p._fly) { p._fly.cancel(); p._fly = null; }
      p.hidden = false; renderNotes(); placeNotes(); notesFly(p, b, false);
      document.getElementById('notesMin').focus({ preventScroll: true });
    } else {
      if (p.hidden) return;
      const a = notesFly(p, b, true); p._fly = a;
      const done = () => { if (p._fly !== a) return; p._fly = null; p.hidden = true; b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); };
      if (a) a.onfinish = done; else done();
      b.focus({ preventScroll: true });
    }
  }
  // On wider screens the notes can be dragged anywhere by the title bar (or moved with the arrow keys
  // on the ⠿ handle) and resized. The position is remembered on this device.
  const floating = () => matchMedia('(min-width: 900px)').matches;
  const NOTES_POS = 'tai.notesPos';
  const lsGet = (k) => { try { return localStorage.getItem(k); } catch (err) { return null; } };
  const lsSet = (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (err) { /* private mode */ } };
  function moveNotesTo(x, y) {
    const p = document.getElementById('notes'); const r = p.getBoundingClientRect();
    const barH = (document.querySelector('.bar') || { offsetHeight: 0 }).offsetHeight;
    const nx = Math.max(8, Math.min(x, innerWidth - r.width - 8)), ny = Math.max(8, Math.min(y, innerHeight - Math.min(r.height, 60) - barH));
    Object.assign(p.style, { left: nx + 'px', top: ny + 'px', right: 'auto', bottom: 'auto' });
    return [nx, ny];
  }
  function placeNotes() {
    const p = document.getElementById('notes'); if (!p) return;
    const bar = document.querySelector('.bar'); if (bar) document.documentElement.style.setProperty('--barh', bar.offsetHeight + 'px');
    if (!floating()) { Object.assign(p.style, { left: '', top: '', right: '', bottom: '', width: '', height: '' }); return; }
    let pos = null; try { pos = JSON.parse(lsGet(NOTES_POS)); } catch (err) { pos = null; }
    if (pos && isFinite(pos.x) && isFinite(pos.y)) moveNotesTo(pos.x, pos.y);
    else Object.assign(p.style, { left: '', top: '', right: '', bottom: '' });
  }
  addEventListener('resize', () => { const p = document.getElementById('notes'); if (p && !p.hidden) placeNotes(); });
  document.addEventListener('pointerdown', (e) => {
    const head = e.target.closest && e.target.closest('#notesHead'); if (!head || e.button > 0) return;
    if (!floating()) return;
    if (e.target.closest('button') && !e.target.closest('#notesGrip')) return;
    const p = document.getElementById('notes'); const r = p.getBoundingClientRect();
    const dx = e.clientX - r.left, dy = e.clientY - r.top; let moved = false;
    head.setPointerCapture(e.pointerId); p.classList.add('dragging'); e.preventDefault();
    const mv = (ev) => { moved = true; moveNotesTo(ev.clientX - dx, ev.clientY - dy); };
    const up = () => {
      head.removeEventListener('pointermove', mv); head.removeEventListener('pointerup', up); head.removeEventListener('pointercancel', up);
      p.classList.remove('dragging');
      if (moved) { const q = p.getBoundingClientRect(); lsSet(NOTES_POS, JSON.stringify({ x: Math.round(q.left), y: Math.round(q.top) })); }
    };
    head.addEventListener('pointermove', mv); head.addEventListener('pointerup', up); head.addEventListener('pointercancel', up);
  });
  document.addEventListener('keydown', (e) => {
    if (!e.target.closest || !e.target.closest('#notesGrip') || !floating()) return;
    const step = e.shiftKey ? 60 : 20; const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key]; if (!d) return;
    e.preventDefault(); const r = document.getElementById('notes').getBoundingClientRect();
    const [x, y] = moveNotesTo(r.left + d[0], r.top + d[1]); lsSet(NOTES_POS, JSON.stringify({ x: Math.round(x), y: Math.round(y) }));
  });
  document.addEventListener('click', (e) => {
    if (!S || !e.target.closest) return;
    const t = e.target;
    if (t.closest('#notesBtn')) { const p = document.getElementById('notes'); setNotesOpen(p.hidden || !!p._fly); return; }
    if (t.closest('#notesMin')) { setNotesOpen(false); return; }
    const mk = t.closest('[data-mark]');
    if (mk) { const n = notes(); const id = mk.dataset.mark; n.marks[id] = MARK_NEXT[n.marks[id] || '']; save(); renderNotes(); renderReportMarks(); const again = document.querySelector(`[data-mark="${id}"]`); if (again) again.focus(); return; }
    const pin = t.closest('[data-pin]');
    if (pin) { const n = notes(); const i = Number(pin.dataset.pin); const k = n.pins.indexOf(i); if (k < 0) n.pins.push(i); else n.pins.splice(k, 1); save(); pin.setAttribute('aria-pressed', String(k < 0)); updateNotesBtn(); if (!document.getElementById('notes').hidden) renderNotes(); toast(k < 0 ? 'Pinned to notes' : 'Unpinned'); return; }
    const un = t.closest('[data-unpin]');
    if (un) { const n = notes(); const i = Number(un.dataset.unpin); n.pins = n.pins.filter((x) => x !== i); save(); const pb = document.querySelector(`[data-pin="${i}"]`); if (pb) pb.setAttribute('aria-pressed', 'false'); renderNotes(); return; }
    const sh = t.closest('[data-show]');
    if (sh) { setActive(Number(sh.dataset.show), true); return; }
    const more = t.closest('[data-more]');
    if (more) { const box = more.closest('.qtbl'); if (box) { box.classList.add('all'); more.remove(); } return; }
    const go = t.closest('[data-goto]');
    if (go) { const i = Number(go.dataset.goto); if (!floating()) setNotesOpen(false); if (document.getElementById('e' + i)) setActive(i, true); }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && S && !document.querySelector('dialog[open]')) { const p = document.getElementById('notes'); if (p && !p.hidden) setNotesOpen(false); } });
  // Answers ruled out in the notes look ruled out in the report too (the player can still pick them).
  function renderReportMarks() {
    const m = (S.rec.notes && S.rec.notes.marks) || {};
    document.querySelectorAll('#report .opt input').forEach((inp) => { const l = inp.closest('.opt'); l.classList.toggle('ruled', m[inp.value] === 'no'); l.classList.toggle('likely', m[inp.value] === 'yes'); });
  }


  // ---------------- typed numbers, Byte hints, bonus star ----------------
  const numQ = () => S.c.questions.find((q) => q.id === 'number');
  // The job box lists every question in the report, in order. The number question is listed as it is asked.
  const JOB_LINE = { cause: 'Find out what caused it.', fix: 'Pick what stops it happening again.', where: 'Find the step where the numbers first went wrong.' };
  const isTyped = (q) => S.c.typed && q === numQ();
  const parseNum = (s) => { const x = Number(String(s || '').replace(/[$,\s]/g, '')); return String(s || '').trim() && isFinite(x) ? x : NaN; };
  // Any number in a query result that matches the real one earns the star.
  function checkStar(sql) {
    if (S.rec.star || !S.c.answerQ) return false;
    const run = ownRun(sql); if (!run.err && runHit(run)) { S.rec.star = true; save(); return true; }
    return false;
  }
  function typedWhy(q) {
    const x = parseNum(S.rec.picks[q.id]);
    const near = q.options.find((o) => !o.correct && Math.abs(parseNum(o.text) - x) < (S.c.answerQ.money ? 1 : 0.5));
    const tries = S.rec.numWrong || 0;
    let text = near ? near.why : 'That’s not the number I get. Count it straight from the raw data, not the dashboard.';
    if (isNaN(x)) text = 'I need a number, like 1234 or $1,234.56.';
    const all = byteHints(), shown = all.slice(0, Math.max(0, tries - 1));
    const worked = shown.length ? `<div class="worked"><b>🐾 Byte paws at your screen. ${shown.length === 1 ? 'A hint' : 'Hints'}, not the answer:</b><ol>${shown.map((h) => `<li>${h.sql ? `${esc(h.lead)}<pre class="sql">${esc(h.sql)}</pre>` : codeText(h)}</li>`).join('')}</ol>`
      + `<span class="small muted">${shown.length < all.length ? 'Still stuck after your next try? Byte has one more hint.' : `That’s all Byte has. Write the query in the SQL box, then type what it returns.`}</span></div>` : '';
    return `<div class="why">${av('maya')}${esc(text)}</div>${worked}`;
  }
  // From the second wrong number, Byte helps one step per wrong try: where to look, then what the key piece is.
  // Never a query, not even its shape, and no ____: players write their own SQL on every level.
  function byteHints() {
    const a = S.c.answerQ;
    return [a.look, TAI.hardNudge(a.nudge)];
  }
  const codeText = (s) => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>'); // `name` in hint text is a table or column

  // ---------------- report ----------------
  function renderReport() {
    const { c, rec } = S;
    const box = document.getElementById('report');
    if (rec.solved) { renderSolved(box); const tr = document.getElementById('toReport'); if (tr) tr.textContent = 'Result'; return; }
    const last = rec.lastWrong || {};
    const qs = c.questions.map((q) => {
      if (isTyped(q)) {
        const v = rec.picks[q.id] || '';
        return `<fieldset><legend><label for="ans_${q.id}">${esc(q.prompt)}</label></legend>
          <input class="numin ${last[q.id] ? 'wrong' : ''}" id="ans_${q.id}" data-q="${q.id}" inputmode="decimal" autocomplete="off" placeholder="${c.answerQ.money ? 'e.g. $12,345.67' : 'e.g. 1234'}" value="${esc(v)}">
          <p class="small muted" style="margin:4px 0 0">Type the number. ${c.answerQ.money ? 'Within a dollar is fine.' : 'It has to be exact.'}</p>
          ${last[q.id] ? typedWhy(q) : ''}</fieldset>`;
      }
      const opts = q.options.map((o) => {
        const checked = rec.picks[q.id] === o.id;
        const wrong = checked && last[q.id];
        return `<label class="opt ${wrong ? 'wrong' : ''}"><input type="radio" name="${q.id}" value="${o.id}" ${checked ? 'checked' : ''}><span>${codeText(o.text)}</span></label>` +
          (wrong ? `<div class="why">${av('maya')}${codeText(o.why)}</div>` : '');
      }).join('');
      return `<fieldset><legend>${esc(q.prompt)}</legend>${opts}</fieldset>`;
    }).join('');
    box.innerHTML = `<h2 id="reportTitle">Report to Maya</h2>
      <div class="card">${qs}<p class="small duenote" id="dueNote"></p><div class="row"><button class="btn primary" id="send">Send report</button><span class="small muted" id="sendNote">${sendNote(rec)}</span></div></div>`;
    const mark = () => box.querySelectorAll('.opt').forEach((l) => l.classList.toggle('on', l.querySelector('input').checked));
    box.querySelectorAll('input[type=radio]').forEach((inp) => { inp.onchange = () => { S.rec.picks[inp.name] = inp.value; save(); mark(); }; });
    box.querySelectorAll('input.numin').forEach((inp) => { inp.oninput = () => { S.rec.picks[inp.dataset.q] = inp.value; save(); };
      // The focus stays here after a wrong number, so a second Enter on that same number is a slip, not another report.
      inp.onkeydown = (e) => { if (e.key === 'Enter' && !(inp.classList.contains('wrong') && inp.value === inp.defaultValue)) sendReport(e); }; });
    mark(); sayDeadline();
    document.getElementById('send').onclick = sendReport;
    renderReportMarks();
  }

  function sendNote(rec) {
    const cost = TAI.wrongCost(S.c);
    return (rec.reports.length ? 'Reports sent: ' + rec.reports.length + (cost ? '.' : '') : 'Pick one answer for each.') +
      (cost ? ` A wrong report costs ${cost} minutes.` : '');
  }

  function sendReport(e) {
    const { c, rec } = S;
    const missing = c.questions.filter((q) => !rec.picks[q.id]);
    if (missing.length) { document.getElementById('sendNote').textContent = 'Answer every question first.'; return; }
    // Not a number: ask again. Nothing is graded, so it costs nothing and tells nothing about the other answers.
    const unread = c.questions.find((q) => isTyped(q) && isNaN(parseNum(rec.picks[q.id])));
    if (unread) { rec.lastWrong = { [unread.id]: true }; save(); renderReport(); document.getElementById('ans_' + unread.id).focus(); return; }
    const wrong = {};
    for (const q of c.questions) {
      if (isTyped(q)) { if (!TAI.matchesAnswer(c, parseNum(rec.picks[q.id]))) { wrong[q.id] = true; rec.numWrong = (rec.numWrong || 0) + 1; } continue; }
      const o = q.options.find((x) => x.id === rec.picks[q.id]); if (!o.correct) wrong[q.id] = true;
    }
    const ok = !Object.keys(wrong).length;
    rec.reports.push(ok); rec.lastWrong = wrong;
    const cost = TAI.wrongCost(c);
    if (!ok && cost) rec.lost = (rec.lost || []).concat([[actions(), cost]]);
    if (ok) {
      rec.solved = true; rec.solvedOn = today(); rec.solvedAt = clockMin();
      rec.queries = rec.timeline.filter((e) => e.t !== 'hint').length;
      if (window.taiCount) taiCount('solved-' + (S.daily ? 'daily' : 'practice') + '-' + (c.level || 'classic'));
    }
    save(); renderReport(); updateBar();
    // Show the report from its top, or from the first wrong question when that one would be off the screen.
    const box = document.getElementById('report'), bad = box.querySelector('.opt.wrong input, .numin.wrong'), q = bad && bad.closest('fieldset');
    const fits = !q || q.getBoundingClientRect().bottom - box.getBoundingClientRect().top <= innerHeight - document.querySelector('.bar').offsetHeight;
    (fits ? box : q).scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (ok) return;
    // Sent with the keyboard, go on at the first wrong answer. Sent with a tap or a click, at the question around it: there
    // the arrow keys and Space still scroll, and a phone doesn't open its keyboard over Maya's reply. Never at Send: a
    // second Enter would send the same report again.
    q.tabIndex = -1;
    (e.detail || (touchDevice() && bad.matches('.numin')) ? q : bad).focus({ preventScroll: true });
    toast('Maya: “That doesn’t add up. Try again.”');
  }

  const hasTime = (rec) => !rec.imported && Number.isFinite(rec.solvedAt);
  function shareText() {
    const { c, rec } = S;
    if (!hasTime(rec)) return `🕒 3 a.m. Incident · ${S.label}\nCase closed ✓`;
    const grid = rec.timeline.filter((e) => !e.after).map((e) => {
      if (e.t === 'hint') return '🐾';
      if (e.t === 'sql') return '🟪';
      const card = cardById(e.id); return card && card.key ? '🟦' : '⬜';
    }).join('') + (rec.star ? '⭐' : '') || '—';
    const reports = rec.reports.map((x) => (x ? '✅' : '❌')).join('');
    const late = rec.solvedAt > MEETING_MIN;
    const st = TAI.streaks(today());
    const daily = S.daily && rec.solvedOn === S.iso;
    const route = S.daily ? '#/daily/' + S.iso : '#/practice/' + S.practice;
    const code = runCode(rec);
    const url = /^https?:/.test(location.protocol) ? '\nBeat my time: ' + location.origin + location.pathname + route + '?vs=' + rec.solvedAt + '.' + rec.queries + (code && code.length <= 60 ? '.' + code : '') : '';
    return `🕒 3 a.m. Incident · ${S.label}\n${grid}\nReport ${reports} · ${clockText(rec.solvedAt)}${late ? ', late' : ', on time'}` +
      (daily && st.current > 1 ? `\n🔥 ${st.current}-day streak${st.covered.length ? ` (🐾 ${st.covered.length} covered)` : ''}` : '') + url;
  }

  function renderSolved(box) {
    const { c, rec } = S;
    const timed = hasTime(rec);
    const L = c.lesson; const late = rec.solvedAt > MEETING_MIN;
    const daily = S.daily && rec.solvedOn === S.iso;
    const st = TAI.streaks(today());
    let nx = S.practice ? S.practice + 1 : 0; while (nx && nx <= TAI.PRACTICE_COUNT && !TAI.listed(nx)) nx++;
    const next = nx && nx <= TAI.PRACTICE_COUNT ? `<a class="btn" href="#/practice/${nx}">Next case →</a>` : '';
    box.innerHTML = `<h2 id="reportTitle" class="sr">Case closed</h2>
      <div class="card win">
        <div class="msg">${av(c.closing.who)}<div class="bubble"><span class="name">${CAST[c.closing.who].name}${timed ? ' · ' + clockText(rec.solvedAt) : ''}</span>${esc(c.closing.text)}</div></div>
        <h2 class="closed">${!timed ? '✓ Case closed' : late ? '✓ Case closed, a little late' : '✓ Case closed before 9:00'}</h2>
        ${timed ? `<div class="stats">
          <div><b>${clockText(rec.solvedAt)}</b><span>closed at</span></div>
          <div><b>${rec.queries}</b><span>${rec.queries === 1 ? 'query' : 'queries'}</span></div>
          <div><b>${rec.reports.length}</b><span>${rec.reports.length === 1 ? 'report' : 'reports'}</span></div>
          ${daily ? `<div><b>🔥 ${st.current}</b><span>day streak${st.covered.length ? ' · 🐾 ' + st.covered.length + ' covered' : ''}</span></div>` : ''}
        </div>` : '<p class="small muted">Imported from a streak code. Finish time and query counts aren’t included.</p>'}
        <p class="small muted" style="margin:0">${daily ? '' : S.practice ? 'Practice case: it doesn’t count towards your streak.' : 'Archive case: streaks only count on the day.'}</p>
        ${timed ? vsResult() : ''}
        <div class="row">${canShare() ? '<button class="btn primary" id="shareBtn" type="button">Share</button><button class="btn" id="copy" type="button">Copy</button>' : '<button class="btn primary" id="copy" type="button">Copy result</button>'}${next}<a class="btn" href="./" data-home>Home</a></div>
        <details class="sharebox"><summary>What you’ll share</summary>
          <div class="share" id="shareText">${esc(shareText())}</div>
          ${timed ? `<p class="small muted" style="margin:6px 0 0">Each square is one step: 🟦 a key check · ⬜ another check · 🟪 your own SQL · 🐾 a hint from Byte${rec.star ? ' · ⭐ proved with SQL' : ''}. Your friend gets a link to beat your time. Once they close the case, they see which checks you ran and when, never your SQL.</p>` : ''}
        </details>
        ${nextDailyHtml()}
        ${solvedCount() <= 2 ? installCard('solved') : ''}
      </div>
      ${timed ? raceHtml() : ''}
      ${starCard()}
      <div class="card lesson" style="margin-top:12px">
        <span class="kind small muted" style="font-weight:700;text-transform:uppercase;letter-spacing:.06em">The pattern</span>
        <h3>${esc(L.name)}</h3>
        <p style="margin:0">${esc(L.what)}</p>
        <h4>How to spot it</h4><ul>${L.spot.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
        <h4>How to stop it happening again</h4><ul>${L.prevent.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
        ${L.seen ? `<h4>Seen at real jobs</h4><p style="margin:0" class="small">${esc(L.seen)}</p>` : ''}
      </div>
      <div class="card small" style="margin-top:12px">
        <span class="muted">Feedback helps more than anything: what was confusing, too easy, or unrealistic? <a href="https://github.com/Kishanr7/3am-incident/issues/new" rel="noopener" target="_blank">Tell us on GitHub</a>, or reply where you found the link.</span>
      </div>`;
    document.getElementById('copy').onclick = () => {
      const text = shareText();
      (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(() => toast('Copied'), () => {
        const r = document.createRange(); r.selectNodeContents(document.getElementById('shareText'));
        const bx = document.querySelector('.sharebox'); if (bx) bx.open = true; const s = getSelection(); s.removeAllRanges(); s.addRange(r); toast('Selected. Press Ctrl+C to copy.');
      });
    };
    const sb = document.getElementById('shareBtn');
    if (sb) sb.onclick = () => navigator.share({ text: shareText() }).catch(() => { /* closed the share sheet */ });
    startCountdown();
    (sb || document.getElementById('copy')).focus({ preventScroll: true });
  }
  const canShare = () => typeof navigator.share === 'function' && matchMedia('(pointer: coarse)').matches;
  function starCard() {
    const a = S.c.answerQ; if (!a) return '';
    if (S.rec.star) return '<div class="card star done" style="margin-top:12px">⭐ <b>Proved with SQL.</b> <span class="muted">You wrote a query that returns the real number.</span></div>';
    return `<div class="card star" style="margin-top:12px"><b>⭐ Bonus: prove it with SQL</b>
      <p class="small" style="margin:4px 0 8px">Write one query that returns ${esc(a.what)}. Get it right for a ⭐ in your result.</p>
      <label class="sr" for="starSql">Bonus query</label><textarea id="starSql" spellcheck="false" autocapitalize="off" autocorrect="off" placeholder="SELECT …"></textarea>
      <div class="row" style="margin-top:8px"><button class="btn primary" id="starRun" type="button">Run</button><span class="small muted" id="starNote" role="status"></span></div></div>`;
  }
  document.addEventListener('click', (e) => {
    if (!S || !(e.target.closest && e.target.closest('#starRun'))) return;
    const ta = document.getElementById('starSql'); const sql = ta.value.trim();
    if (!sql) { ta.focus(); return; }
    const run = ownRun(sql); if (run.err) { document.getElementById('starNote').textContent = 'SQL error: ' + run.err; return; }
    const rp = document.getElementById('report');
    push({ t: 'sql', sql }, rp); const y1 = rp.getBoundingClientRect().top;
    if (checkStar(sql)) { rp.style.minHeight = rp.offsetHeight + 'px'; renderReport(); keepAt(document.getElementById('report'), y1); toast('⭐ Proved it'); } // the shorter ⭐ card must not shorten the page under you
    else document.getElementById('starNote').textContent = run.list.some((r) => r.values.length) ? 'It ran, but none of its numbers is the real one. Try again.' : 'It ran, but returned no rows.';
  });
  function vsResult() {
    const v = S.vs, rec = S.rec; if (!v) return '';
    const me = [rec.solvedAt, rec.queries], them = [v.at, v.n];
    const win = me[0] < them[0] || (me[0] === them[0] && me[1] < them[1]);
    const tie = me[0] === them[0] && me[1] === them[1];
    const gap = Math.abs(me[0] - them[0]);
    const text = tie ? 'Dead heat with your friend: same time, same number of queries.'
      : win ? (me[0] < them[0] ? `You beat your friend by ${gap} minutes. 🎉` : 'Same time as your friend, but fewer queries. You win. 🎉')
      : (me[0] > them[0] ? `Your friend was ${gap} minutes faster. Rematch tomorrow?` : 'Same time, but your friend used fewer queries.');
    return `<p class="vsres ${win ? 'won' : ''}">🏁 ${text} <span class="muted">(You: ${clockText(me[0])}, ${me[1]} q · Friend: ${clockText(them[0])}, ${them[1]} q)</span></p>`;
  }
  // ---------------- the race: investigations replayed on the case clock ----------------
  // A finished run as letters, for the share link: a–z a check (its place in this case's list), Z a check no longer
  // listed, S own SQL, H a hint, X a wrong report that cost time.
  function runCode(rec) {
    const steps = rec.timeline.filter((e) => !e.after);
    const wrongAt = (i) => 'X'.repeat((rec.lost || []).filter(([at]) => at === i).length);
    return steps.map((e, i) => {
      const k = S.c.cards.findIndex((x) => x.id === e.id);
      return wrongAt(i) + (e.t === 'sql' ? 'S' : e.t === 'hint' ? 'H' : k < 0 ? 'Z' : String.fromCharCode(97 + k));
    }).join('') + wrongAt(steps.length);
  }
  // The steps with their times, or null when they don't add up to the finish time and query count (an old or edited link).
  function readRun(code, end, queries) {
    const other = { S: ['sql', 'Own SQL'], H: ['hint', 'Hint from Byte'], X: ['wrong', 'Wrong report'], Z: ['check', 'A check'] };
    let t = START_MIN, n = 0; const steps = [];
    for (const ch of code) {
      const card = ch >= 'a' && S.c.cards[ch.charCodeAt(0) - 97];
      const [kind, text] = card ? [card.key ? 'key' : 'check', card.title] : other[ch] || [];
      if (!kind) return null;
      const min = ch === 'X' ? TAI.WRONG_MIN : STEP_MIN;
      steps.push({ kind, text, from: t, min, at: t += min });
      if (ch !== 'H' && ch !== 'X') n++;
    }
    return t === end && n === queries ? { steps, end } : null;
  }
  const friendRun = () => S.vs && readRun(S.vs.code, S.vs.at, S.vs.n);
  // No friend to race: every key check in list order, then one query of your own if the case asks for one.
  // It is a thorough route, not the shortest one.
  function bookRun() {
    const keys = S.c.cards.map((x, k) => (x.key ? String.fromCharCode(97 + k) : '')).join('');
    const code = keys + (S.c.askFind || S.c.typed ? 'S' : '');
    return readRun(code, START_MIN + STEP_MIN * code.length, code.length);
  }
  function bookLine(me, book) {
    const cause = S.c.questions[0].options.find((o) => o.correct);
    if (!S.rec.queries) return `You reported without running a check. The key checks would have shown you why: ${codeText(cause.text)}`;
    const gap = me.end - book.end;
    return `By the book means every key check${book.steps.some((s) => s.kind === 'sql') ? ', then one query of your own' : ''}. That closes at ${clockText(book.end)}, ${gap ? `${Math.abs(gap)} minutes ${gap > 0 ? 'before' : 'after'} you` : 'the same time as you'}.`;
  }
  function raceHtml() {
    const me = readRun(runCode(S.rec), S.rec.solvedAt, S.rec.queries), friend = friendRun();
    if (!me) return '';
    const book = friend ? null : bookRun();
    const runs = [['You', me], friend ? ['Friend', friend] : ['By the book', book]];
    const labels = { key: 'Key check', check: 'Other check', sql: 'Own SQL', hint: 'Hint from Byte', wrong: 'Wrong report' };
    const used = new Set(runs.flatMap(([, r]) => r.steps.map(s => s.kind)));
    const legend = Object.entries(labels).filter(([kind]) => used.has(kind))
      .map(([kind, label]) => `<li class="step"><i class="${kind}" aria-hidden="true"></i>${label}</li>`).join('');
    const span = Math.max(MEETING_MIN, ...runs.map(([, r]) => r.end)) - START_MIN, pct = (m) => (m / span * 100).toFixed(2) + '%';
    const lane = ([who, r]) => `<div class="lane"><span><b>${who}</b> ${clockText(r.end)}</span><div class="track" style="--nine:${pct(MEETING_MIN - START_MIN)}">${r.steps.map((s) => `<i class="${s.kind}" style="width:${pct(s.min)};--t:${(s.from - START_MIN) / span}"></i>`).join('')}<i class="fin" style="--t:${(r.end - START_MIN) / span}">🏁</i></div></div>`;
    const times = [...new Set(runs.flatMap(([, r]) => r.steps.map((s) => s.at).concat(r.end)))].sort((a, b) => a - b);
    const cell = (r, t) => `<td>${r.steps.filter((s) => s.at === t).map((s) => `<span class="step"><i class="${s.kind}" aria-hidden="true"></i><span>${esc(s.text)}${s.kind === 'wrong' ? ` (+${s.min} min)` : ''}</span></span>`).join('')}${r.end === t ? '<b>✓ Case closed</b>' : ''}</td>`;
    return `<section class="card race" aria-labelledby="raceTitle"><div class="racehead"><h3 id="raceTitle">${friend ? 'How you both got there' : 'How you got there'}</h3><button class="pill" id="replay" type="button">Replay</button></div>${book || !S.rec.queries ? `<p class="small">${bookLine(me, book)}</p>` : ''}
      <div id="lanes" aria-hidden="true">${runs.map(lane).join('')}<div class="hours"><span>08:15</span><span style="left:${pct(MEETING_MIN - START_MIN)}">09:00</span></div></div>
      ${legend ? `<ul class="race-key" aria-label="Investigation key">${legend}</ul>` : ''}
      <details ${friend ? 'open' : ''}><summary>Step by step</summary><table><thead><tr><th scope="col">Time</th>${runs.map(([who]) => `<th scope="col">${who}</th>`).join('')}</tr></thead><tbody>${times.map((t) => `<tr><th scope="row">${clockText(t)}</th>${runs.map(([, r]) => cell(r, t)).join('')}</tr>`).join('')}</tbody></table></details></section>`;
  }
  document.addEventListener('click', (e) => {
    if (!(e.target.closest && e.target.closest('#replay'))) return;
    const lanes = document.getElementById('lanes'); lanes.replaceWith(lanes.cloneNode(true)); // new elements start their animation again
  });
  // When today's daily is solved: count down to local midnight, when the next one unlocks.
  // When it isn't: point to it instead (shown on practice and past-day screens).
  function nextDailyHtml() {
    const day = today(); const r = TAI.store.get(day);
    if (r && r.solved) return `<p class="countdown small" role="timer" aria-live="off">Next daily case in <b data-countdown="${day}">--:--:--</b></p>`;
    if (S && S.daily && S.iso === day) return '';
    return `<p class="countdown small"><a href="#/daily/${day}">Today’s case is waiting →</a></p>`;
  }
  let countdownTimer = null;
  function startCountdown() {
    clearInterval(countdownTimer);
    const tick = () => {
      const els = document.querySelectorAll('[data-countdown]'); if (!els.length) { clearInterval(countdownTimer); return; }
      const now = new Date(); const mid = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      const s = Math.max(0, Math.ceil((mid - now) / 1000));
      els.forEach((el) => {
        // Past midnight: the next day's case is out. Link to that day explicitly, never the one just solved.
        if (s === 0 || today() !== el.dataset.countdown) { el.parentElement.innerHTML = `<a href="#/daily/${U.addDays(el.dataset.countdown, 1)}">Today’s new case is out →</a>`; return; }
        el.textContent = U.pad(Math.floor(s / 3600)) + ':' + U.pad(Math.floor(s / 60) % 60) + ':' + U.pad(s % 60);
      });
    };
    tick(); countdownTimer = setInterval(tick, 1000);
  }


  // ---------------- first-visit tour ----------------
  // Three short screens, opened only from "How it works" on the home page. From v1.15.0 it no longer pops up on a
  // first visit: it covered "Start investigating" before a newcomer had seen the game.
  function showTour() {
    if (document.querySelector('dialog.tour[open]')) return;
    if (typeof HTMLDialogElement !== 'function') return; // iOS < 15.4: no pop-up support
    const steps = [
      { art: `<div class="tmock"><div class="msg alert">${av('alert')}<div class="bubble"><span class="name">#data-alerts · 03:12</span>Orders: −35% vs normal. All jobs: SUCCESS.</div></div><div class="msg">${av('maya')}<div class="bubble"><span class="name">Maya · 08:10</span>Is this real, or is the dashboard lying?</div></div></div>`,
        title: 'Something looks wrong', text: 'Each morning a number on the dashboard looks off, and your boss Maya wants to know why before the 9:00 meeting.' },
      { art: `<div class="tmock"><div class="tpick"><span>Logs</span>When did each source’s data arrive?</div><div class="tpick"><span>Raw data</span>Orders for yesterday, by source</div><div class="tclock">🕗 Each check: +5 min · 📝 Notes keep track · 🐾 Byte hints</div></div>`,
        title: 'Tap to check the data', text: 'Pick what to look at. Each check runs a real SQL query on a small, made-up SQLite database. You can write your own SQL too.' },
      { art: `<div class="tmock"><div class="topt">The iOS data arrived late, after the nightly job ran</div><div class="topt on">✓ Real orders: 674</div><div class="tclock">🔥 New case every day · keep your streak</div></div>`,
        title: 'Tell Maya what happened', text: 'Answer what caused it and the real number (medium and hard days ask a little more). Get it right before 9:00. A new case comes every day, plus ' + TAI.PRACTICE_COUNT + ' practice cases.' },
    ];
    const onCase = () => /^#\/(daily|practice)\//.test(location.hash); // a case link, even while it loads
    const dlg = document.createElement('dialog');
    dlg.className = 'tour';
    dlg.setAttribute('aria-label', 'How 3 a.m. Incident works');
    let i = 0;
    const finish = () => { try { localStorage.setItem('tai.toured', '1'); } catch (e) { /* shown again next visit */ } if (dlg.open) dlg.close(); dlg.remove(); };
    function draw() {
      const s = steps[i], last = i === steps.length - 1;
      dlg.innerHTML = `<div class="tart">${s.art}</div>
        <p class="tstep">${i + 1} of ${steps.length}</p>
        <h2>${s.title}</h2><p>${s.text}</p>
        <div class="tdots" aria-hidden="true">${steps.map((_, j) => `<span class="${j === i ? 'on' : ''}"></span>`).join('')}</div>
        <div class="row tnav">
          ${i ? '<button class="btn" id="tBack" type="button">Back</button>' : '<button class="btn link" id="tSkip" type="button">Skip</button>'}
          <button class="btn primary" id="tNext" type="button">${last ? (onCase() ? 'Start' : 'Play today’s case') : 'Next'}</button>
        </div>`;
      const b = dlg.querySelector('#tBack'), k = dlg.querySelector('#tSkip');
      if (b) b.onclick = () => { i--; draw(); };
      if (k) k.onclick = finish;
      dlg.querySelector('#tNext').onclick = () => {
        if (!last) { i++; draw(); return; }
        finish();
        if (!onCase()) location.hash = '#/daily/' + today();
      };
      dlg.querySelector('#tNext').focus();
    }
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); finish(); }); // Esc key
    dlg.addEventListener('close', finish);
    document.body.appendChild(dlg); draw(); dlg.showModal(); dlg.querySelector('#tNext').focus();
  }
  document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('#howBtn')) showTour(); });

  // ---------------- router ----------------
  /* The home page's address has no #: https://…/ rather than https://…/#/. Old links with #/ still work and are
     tidied on arrival. Cases keep their #/daily/… and #/practice/… addresses, so links already shared still open. */
  const homeUrl = () => location.pathname + location.search;
  function goHome(replace) { if (location.hash) history[replace ? 'replaceState' : 'pushState'](null, '', homeUrl()); route(); }
  function route() {
    if (location.hash === '#/' || location.hash === '#') history.replaceState(null, '', homeUrl());
    if (S && S.db) { S.db.close(); S = null; }
    openCase.token = (openCase.token || 0) + 1;
    const m = location.hash.match(/^#\/daily\/(\d{4}-\d{2}-\d{2})(?:\?|$)/);
    const p = location.hash.match(/^#\/practice\/(\d{1,3})(?:\?|$)/);
    challenge = readChallenge();
    if (m) openCase('daily', m[1]);
    else if (p) openCase('practice', Number(p[1]));
    else renderHome();
  }
  window.addEventListener('hashchange', route);
  // Back or Forward to the home page (no #, so no hashchange fires)
  window.addEventListener('popstate', () => { if (!location.hash && (S || !document.getElementById('howBtn'))) route(); });
  // In-app links (#/...) navigate here instead of relying on the browser's default link action: in WebKit tests a tap
  // on a practice tile sometimes delivered the click but never changed the address. New-tab clicks keep the default.
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // no button check: a tap's click can report a non-zero button in WebKit
    const home = e.target.closest && e.target.closest('a[data-home]'); if (home && !home.target) { e.preventDefault(); goHome(); return; }
    const a = e.target.closest && e.target.closest('a[href^="#/"]'); if (!a || a.target) return;
    e.preventDefault();
    const h = a.getAttribute('href'); if (location.hash !== h) location.hash = h;
  });
  route();
  window.__tai = { get state() { return S; } };
  // Installable app + offline play (iPhone: Share > Add to Home Screen; Android: Install app).
  if ('serviceWorker' in navigator && /^https?:/.test(location.protocol)) {
    window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => { /* still playable online */ }); });
  }
})();
