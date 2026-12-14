// Exercise the static handover script without contacting either host.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = name => fs.readFileSync(path.join(__dirname, '../netlify-handover', name), 'utf8');
const html = read('index.html');
assert.equal(read('404.html'), html);
const destination = html.match(/id="continue" href="([^"]+)"/)[1];
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];

function go(hash, save) {
  const link = { href: destination }, message = {};
  const keys = Object.keys(save);
  let to;
  vm.runInNewContext(script, {
    location: { pathname: '/', search: '?source=friend', hash, replace: url => { to = new URL(url); } },
    localStorage: { length: keys.length, key: i => keys[i], getItem: k => save[k] },
    document: { getElementById: id => id === 'continue' ? link : message },
    URL, TextEncoder, btoa,
  });
  return { to, link, message };
}

for (const route of ['#/practice/7?vs=35.1', '#/daily/2026-12-13', '#/daily/2026-12-13?vs=30.2']) {
  assert.equal(go(route, {}).to.hash, route);
  const { to } = go(route, { 'tai.theme': 'dark', other: 'skip' });
  assert.equal(to.origin + to.pathname + to.search, 'https://3am.kishanr7.com/?source=friend');
  assert.match(to.hash, /^#carry=[\w-]+$/);
  assert.deepEqual(JSON.parse(Buffer.from(to.hash.slice(7), 'base64url')), { 'tai.theme': 'dark', route });
  const large = go(route, { 'tai.large': 'x'.repeat(204800) });
  assert.equal(large.to, undefined);
  assert.match(large.message.textContent, /too large/);
  assert.equal(new URL(large.link.href).hash, route);
}
assert.equal(go('#carry=ignore', {}).to.hash, '');
console.log('PASS handover links, fallback, filtering and 404 parity');
