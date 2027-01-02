// Match the documented device names and xtest's partial profile labels.
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const selectProfiles = require('./select-profiles');

const profiles = [['Windows', 'Chrome 1366'], ['Windows', 'Edge 1920'], ['Mac', 'Safari (WebKit) 1440']];
assert.deepEqual(selectProfiles(profiles), profiles);
assert.deepEqual(selectProfiles(profiles, 'Windows'), profiles.slice(0, 2));
assert.deepEqual(selectProfiles(profiles, 'webkit', { matchLabels: true }), [profiles[2]]);

// A blank argument is different from omitting the filter. A single space
// used to match every xtest label while skipping the time-zone checks.
const scripts = ['deadline', 'free-errors', 'keyboard', 'missing-file', 'phone-bar', 'race', 'wrong-report'].map(name => name + '-test.js');
for (const file of [...scripts, 'xtest.js']) {
  for (const filter of ['Windwos', '', ' ']) {
    const r = spawnSync(process.execPath, [path.join(__dirname, file), 'http://localhost:8767/site/', filter], { encoding: 'utf8', timeout: 15000 });
    const what = file + ' ' + JSON.stringify(filter);
    assert.equal(r.status, 1, what + ': ' + (r.error || r.stdout));
    assert.ok(r.stderr.includes('No setups matched ' + JSON.stringify(filter) + '. Available: Windows'), what);
    assert.doesNotMatch(r.stdout, /PASS/, what);
  }
}
console.log('PASS  valid selections and all 8 runners rejecting unknown, empty and whitespace-only filters');
