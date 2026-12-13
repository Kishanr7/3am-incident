// Runs before the theme, game and analytics on every landing page.
(() => {
  const hash = location.hash;
  if (!hash.startsWith('#carry=')) return;
  const limit = 200 * 1024; // UTF-8 bytes of the entire JSON object
  const previous = new Map();
  try {
    // Recent players can have per-case records without the legacy key.
    if (localStorage.getItem('tai.v1') !== null ||
        Object.keys(localStorage).some(key => key.startsWith('tai.v1.case.'))) return;

    const encoded = hash.slice(7);
    if (encoded.length > Math.ceil(limit / 3) * 4 || !/^[\w-]+={0,2}$/.test(encoded)) return;
    const raw = atob(encoded.replace(/-/g, '+').replace(/_/g, '/'));
    if (raw.length >= limit) return;
    const bytes = Uint8Array.from(raw, ch => ch.charCodeAt(0));
    const data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    if (!data || typeof data !== 'object' || Array.isArray(data)) return;

    for (const [key, value] of Object.entries(data)) {
      if (!key.startsWith('tai.') || typeof value !== 'string') continue;
      previous.set(key, localStorage.getItem(key));
      localStorage.setItem(key, value);
    }
  } catch {
    // A partial import must not block a retry from the old site.
    for (const [key, value] of previous) {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    }
  } finally {
    // Discard the fragment even for invalid data or an existing save.
    history.replaceState(history.state, '', location.href.split('#')[0]);
  }
})();
