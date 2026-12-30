// The handover and the game must agree on which saves are playable.
(() => {
  const TAI = window.TAI = window.TAI || {};
  TAI.PRACTICE_COUNT = 136;
  TAI.validDay = iso => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
    const [y, m, d] = iso.split('-').map(Number);
    const day = new Date(Date.UTC(y, m - 1, d));
    return day.getUTCFullYear() === y && day.getUTCMonth() === m - 1 && day.getUTCDate() === d;
  };
  const object = value => value && typeof value === 'object' && !Array.isArray(value);
  TAI.validCase = (id, rec) => {
    if (!TAI.validDay(id) && !(/^p[1-9]\d*$/.test(id) && Number(id.slice(1)) <= TAI.PRACTICE_COUNT)) return false;
    if (!object(rec) || !Array.isArray(rec.timeline) || !Array.isArray(rec.reports) || !object(rec.picks)) return false;
    if (rec.timeline.some(e => !object(e) || (e.t === 'sql' && typeof e.sql !== 'string'))) return false;
    if (rec.queries != null && !Number.isSafeInteger(rec.queries)) return false;
    if (rec.lost != null && !(Array.isArray(rec.lost) && rec.lost.every(x => Array.isArray(x) && x.length === 2 &&
        x.every(v => Number.isSafeInteger(v) && v >= 0)))) return false;
    const n = rec.notes;
    if (n && (typeof n.text !== 'string' || !Array.isArray(n.pins) || !n.pins.every(Number.isSafeInteger) ||
        !object(n.marks) || !Object.values(n.marks).every(mark => ['', 'yes', 'no'].includes(mark)))) return false;
    return true;
  };
})();
