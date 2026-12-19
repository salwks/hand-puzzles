// Builds app/i18n/keys.json: every Korean string the public pages can show, from the code
// (tools/i18n-wrap.mjs --keys) and the static HTML (collected in the browser with the same block
// rule as app/i18n-apply.js, saved as logs/i18n_html.jsonl), with where each one comes from.
//   node tools/i18n-extract.mjs
import fs from 'fs';
import { execFileSync } from 'child_process';

const JS = ['main', 'penta', 'mj', 'gs', 'water', 'parking', 'match', 'orbit', 'slice', 'chop', 'shell', 'fx', 'mj-scene', 'hand', 'mj-logic', 'gs-logic', 'match-logic', 'orbit-logic', 'parking-db', 'site'].map((f) => `app/${f}.js`);
const keys = {};
const add = (k, src) => { (keys[k] ??= new Set()).add(src); };
for (const f of JS) {
  const out = execFileSync('node', ['tools/i18n-wrap.mjs', '--keys', f], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  for (const k of JSON.parse(out)) add(k, f.replace(/^app\//, ''));
}
const html = JSON.parse(fs.readFileSync('logs/i18n_html.jsonl', 'utf8').trim().split('\n').pop());
for (const [k, pages] of Object.entries(html)) for (const p of pages) add(k, p);
// pieces the value rules need on their own (see i18n-boot.js): month prefix of hwatu card names
add('{0}월', 'gs-logic.js');
const list = Object.entries(keys).map(([k, s]) => ({ k, from: [...s].sort() })).sort((a, b) => a.from[0].localeCompare(b.from[0]) || a.k.localeCompare(b.k));
fs.writeFileSync('app/i18n/keys.json', JSON.stringify(list, null, 1));
console.log(`${list.length} keys, ${list.reduce((a, x) => a + x.k.length, 0)} characters`);
