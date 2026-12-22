const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const root = path.join(__dirname, '..');

test('web TV bottom menu bar (#tvbar) has Fire TV parity buttons and orange focus styling', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const appEnd = html.indexOf('</div>\n<div id="details"');
  const tvbarIdx = html.indexOf('id="tvbar"');
  assert.ok(tvbarIdx > 0 && (appEnd < 0 || tvbarIdx < appEnd), '#tvbar should live inside #app for TV spatial navigation');
  for (const act of ['home', 'search', 'mute', 'settings', 'update']) {
    assert.match(html, new RegExp('data-tvbar="' + act + '"'), 'missing tvbar action ' + act);
  }
  const css = fs.readFileSync(path.join(root, 'style.css'), 'utf8');
  assert.match(css, /body\.tv #tvbar/);
  assert.match(css, /body\.tv #tvbar \.tvb:focus[\s\S]*border-color:#ff9c00/);
  assert.match(css, /body\.tv\.at-home #tvbar \.tvb-home\{display:none\}/);
  assert.match(css, /body\.tv:not\(\.at-home\) #tvbar \.tvb-update\{display:none\}/);
  const srcApp = fs.readFileSync(path.join(root, 'src/app.js'), 'utf8');
  assert.match(srcApp, /function initTvBar\(/);
  assert.match(srcApp, /function openTvSettings\(/);
  assert.match(srcApp, /#tvbar \.tvb,#tvsettings \.tvs-btn/);
});

test('Tizen 5.5 intro freeze guard skips old-Tizen video and adds mid-playback freeze watchdog + wall-clock cap', () => {
  const srcApp = fs.readFileSync(path.join(root, 'src/app.js'), 'utf8');
  assert.match(srcApp, /isOldTizen/);
  assert.match(srcApp, /skipOldTizenVid/);
  assert.match(srcApp, /getVideoPlaybackQuality/);
  assert.match(srcApp, /webkitDecodedFrameCount/);
  assert.match(srcApp, /vidWatch=setInterval/);
  assert.match(srcApp, /vidHard=setTimeout\(\(\)=>end\(false\)/);
  assert.match(srcApp, /if\(elapsed>=tEnd\+1\.5\)return end\(false\)/);
});

test('Tizen 5.5 performance guards disable background video decoders, idle rAF ticker, and heavy focus shadows', () => {
  const srcApp = fs.readFileSync(path.join(root, 'src/app.js'), 'utf8');
  assert.match(srcApp, /if\(isTizenEnv\(\)\)\{document\.body\.classList\.add\('tizen'\)/);
  assert.match(srcApp, /tier-low','tier-lite'/);
  const srcClips = fs.readFileSync(path.join(root, 'src/clips.js'), 'utf8');
  assert.match(srcClips, /if\(tizen\(\)\)return false;/);
  assert.match(srcClips, /if\(atlasOn\|\|tizen\(\)\)return 0;/);
  const srcTicker = fs.readFileSync(path.join(root, 'src/ticker.js'), 'utf8');
  assert.match(srcTicker, /if\(!useCssTicker\(\)\)raf=requestAnimationFrame\(step\)/);
  const bridge = fs.readFileSync(path.join(root, 'tizen-bridge.js'), 'utf8');
  assert.match(bridge, /clearInterval\(readyTimer\)/);
  const css = fs.readFileSync(path.join(root, 'style.css'), 'utf8');
  assert.match(css, /body\.tizen \*,body\.tizen \*:before,body\.tizen \*:after\{transition:none!important/);
});

test('tizen shell.js update dialog traps focus from #site and handles Left/Right/Up/Down/Enter/Back', () => {
  const shellJs = fs.readFileSync(path.join(root, 'tizen/app/js/shell.js'), 'utf8');
  assert.match(shellJs, /k === 37 || k === 38 || k === 39 || k === 40/);
  assert.match(shellJs, /site\.tabIndex = -1/);
  assert.match(shellJs, /site\.blur\(\)/);
  assert.match(shellJs, /site\.removeAttribute\('tabindex'\)/);
  assert.match(shellJs, /window\.focus\(\)/);
  assert.match(shellJs, /k === 10009/);
  assert.match(shellJs, /tizenRecord\(remote\)/);
});

test('kodi-apk.yml keeps FEFC.wgt synced with NEXT_BUILD and attach-tizen validates manifest', () => {
  const yml = fs.readFileSync(path.join(root, '.github/workflows/kodi-apk.yml'), 'utf8');
  assert.match(yml, /build_tizen_wgt\.py --out dist\/FEFC\.wgt --build "\$NEXT_BUILD"/);
  assert.match(yml, /fefc_release_manifest\.py attach-tizen --manifest version\.json --wgt dist\/FEFC\.wgt/);
  assert.match(yml, /put kodi\/FEFC\.wgt dist\/FEFC\.wgt application\/widget/);

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fefc-wgt-sync-'));
  try {
    const out = spawnSync('python3', ['-c', `
import json, sys
sys.path.insert(0, 'tools')
import build_tizen_wgt as t, fefc_release_manifest as m
label = open('kodi-src/fefc-version.txt', encoding='utf-8').read().strip()
wgt = ${JSON.stringify(path.join(tmp, 'FEFC.wgt'))}
man = ${JSON.stringify(path.join(tmp, 'version.json'))}
t.build(wgt, 99)
base = m.android_manifest('21.3', 99, label, 'abc', 'aa', 10, 'bb', 11, [{'version': label}], '2026-12-22T00:00:00Z')
open(man, 'w', encoding='utf-8').write(json.dumps(base))
assert m.attach_tizen(['attach-tizen', '--manifest', man, '--wgt', wgt]) == 0
doc = json.load(open(man, encoding='utf-8'))
assert doc['build'] == 99
assert doc['platforms']['tizen']['build'] == 99
assert doc['platforms']['tizen']['version'] == label
print('ok')
`], { encoding: 'utf8', cwd: root });
    assert.equal(out.status, 0, out.stderr || out.stdout);
    assert.match(out.stdout, /ok/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
