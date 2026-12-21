const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
const core = JSON.parse(sw.match(/const CORE = (\[[\s\S]*?\]);/)[1].replace(/'/g, '"').replace(/,\s*\]/, ']'));

test('service worker sprema sve skripte stranice, a svaka navedena datoteka postoji', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);
  assert.ok(scripts.length > 10);
  for (const s of scripts.concat(['js/svijet.js', 'css/style.css', 'manifest.webmanifest'])) assert.ok(core.includes(s), `${s} nije u CORE`);
  for (const f of core) if (f !== './') assert.ok(fs.existsSync(path.join(root, f)), `${f} ne postoji`);
});
