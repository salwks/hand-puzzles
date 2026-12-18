// Fill in the public-site settings: AdSense publisher id, ad unit ids, contact email.
//   node tools/set-site.mjs --adsense ca-pub-1234567890123456 --slot-hub 1111111111 --slot-guide 2222222222 --email me@example.com
// Writes app/site-config.js, ads.txt and the <meta name="google-adsense-account"> tag on every page.
import fs from 'fs';
import path from 'path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, arr) => (a.startsWith('--') ? [...acc, [a.slice(2), arr[i + 1]]] : acc), []));
const cfgPath = path.join(root, 'app/site-config.js');
let cfg = fs.readFileSync(cfgPath, 'utf8');
const set = (re, val) => { cfg = cfg.replace(re, (m, a, b) => `${a}${val}${b}`); };
if (args.adsense) {
  if (!/^ca-pub-\d{10,20}$/.test(args.adsense)) throw new Error('AdSense id looks like ca-pub-1234567890123456');
  set(/(adsenseClient: ')[^']*(')/, args.adsense);
  const pub = args.adsense.replace(/^ca-/, '');
  fs.writeFileSync(path.join(root, 'ads.txt'), `google.com, ${pub}, DIRECT, f08c47fec0942fa0\n`);
  for (const f of fs.readdirSync(root).filter((x) => x.endsWith('.html'))) {
    const p = path.join(root, f);
    let h = fs.readFileSync(p, 'utf8').replace(/\s*<meta name="google-adsense-account"[^>]*>/, '');
    h = h.replace(/(<meta name="viewport"[^>]*>)/, `$1\n  <meta name="google-adsense-account" content="${args.adsense}">`);
    fs.writeFileSync(p, h);
  }
}
if (args['slot-hub']) set(/(hub: ')[^']*(')/, args['slot-hub']);
if (args['slot-guide']) set(/(guide: ')[^']*(')/, args['slot-guide']);
if (args.email) set(/(contactEmail: ')[^']*(')/, args.email);
fs.writeFileSync(cfgPath, cfg);
console.log('updated app/site-config.js' + (args.adsense ? ', ads.txt and the verification tag on every page' : ''));
