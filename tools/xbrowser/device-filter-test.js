// A typo must fail each command before it launches a browser or reports a pass.
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const scripts = ['deadline', 'free-errors', 'keyboard', 'missing-file', 'phone-bar', 'race', 'wrong-report'].map(name => name + '-test.js');
for (const file of [...scripts, 'xtest.js']) {
  const r = spawnSync(process.execPath, [path.join(__dirname, file), 'http://localhost:8767/site/', 'Windwos'], { encoding: 'utf8', timeout: 15000 });
  assert.equal(r.status, 1, file + ': ' + (r.error || r.stdout));
  assert.match(r.stderr, /No setups matched "Windwos".*Windows/, file);
  assert.doesNotMatch(r.stdout, /PASS/, file);
}
console.log('PASS  all 8 runners reject unknown device names');
