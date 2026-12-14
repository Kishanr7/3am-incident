// Runs before the theme, game and analytics on every landing page.
(() => {
  const hash = location.hash;
  if (!hash.startsWith('#carry=')) return;
  const limit = 200 * 1024; // UTF-8 bytes of the entire JSON object
  const legacy = 'tai.v1', prefix = 'tai.v1.case.';
  const isSave = key => key === legacy || key.startsWith(prefix);
  let route = '';

  function notify(message) {
    document.addEventListener('DOMContentLoaded', () => {
      const notice = document.createElement('aside');
      notice.id = 'transferNotice';
      notice.className = 'wrap';
      notice.setAttribute('role', 'alert');
      const text = document.createElement('p');
      text.textContent = message;
      const close = document.createElement('button');
      close.type = 'button';
      close.className = 'btn';
      close.textContent = 'Dismiss';
      close.onclick = () => notice.remove();
      notice.append(text, close);
      document.body.prepend(notice);
    }, { once: true });
  }

  // Invalid records neither reserve the destination nor displace good cases.
  function usableSave(key, value) {
    let rec;
    try { rec = JSON.parse(value); } catch { return null; }
    if (key !== legacy) return TAI.validCase(key.slice(prefix.length), rec) ? value : null;
    if (!rec || !rec.cases || typeof rec.cases !== 'object' || Array.isArray(rec.cases)) return null;
    const entries = Object.entries(rec.cases);
    const valid = entries.filter(([id, c]) => TAI.validCase(id, c));
    if (!valid.length) return null;
    if (valid.length === entries.length) return value;
    return JSON.stringify({ ...rec, cases: Object.fromEntries(valid) });
  }

  function decode() {
    const encoded = hash.slice(7);
    if (encoded.length > Math.ceil(limit / 3) * 4 || !/^[\w-]+={0,2}$/.test(encoded)) return;
    const raw = atob(encoded.replace(/-/g, '+').replace(/_/g, '/'));
    if (raw.length >= limit) return;
    const bytes = Uint8Array.from(raw, ch => ch.charCodeAt(0));
    const data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    if (!data || typeof data !== 'object' || Array.isArray(data)) return;
    return data;
  }

  const previous = new Map();
  try {
    let data;
    try { data = decode(); } catch { return; }
    if (!data) return;
    // Restore only local game routes, even when a newer save wins or storage is blocked.
    if (typeof data.route === 'string' &&
        /^#\/(?:practice\/\d{1,3}|daily\/\d{4}-\d\d-\d\d)(?:\?vs=\d{1,3}\.\d{1,2})?$/.test(data.route)) {
      route = data.route;
    }
    if (Object.keys(localStorage).some(key => isSave(key) && usableSave(key, localStorage.getItem(key)))) return;

    let skipped = false;
    for (const [key, value] of Object.entries(data)) {
      if (!key.startsWith('tai.') || typeof value !== 'string') continue;
      const next = isSave(key) ? usableSave(key, value) : value;
      if (next !== value) skipped = true;
      if (next === null) continue;
      const before = localStorage.getItem(key);
      localStorage.setItem(key, next);
      previous.set(key, before);
    }
    if (skipped) notify('Some saved cases were unreadable and could not be transferred. The original data is still on the old site.');
  } catch {
    // Only undo completed writes. A failed setItem did not change that key.
    let incomplete = false;
    for (const [key, value] of [...previous].reverse()) {
      try {
        if (value === null) localStorage.removeItem(key);
        else localStorage.setItem(key, value);
      } catch { incomplete = true; }
    }
    notify(incomplete
      ? 'The transfer stopped and some cases may be missing. Your original save is still on the old site.'
      : 'Your save could not be transferred. Allow site storage or free up space, then reopen the old address in this browser to retry.');
  } finally {
    history.replaceState(history.state, '', location.href.split('#')[0] + route);
  }
})();
