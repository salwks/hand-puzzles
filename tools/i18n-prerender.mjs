// Pre-renders the public pages in English, Japanese and Chinese for search engines and fast first
// paint: <site>/en/*.html, /ja/, /zh/. Static text is translated with the same rule as
// app/i18n-apply.js (a "text block" by its whole innerHTML, else text node by text node, plus
// labels and meta content), using app/i18n/<lang>.js. The game code still uses t() at runtime.
// Each copy loads the shared code, art and sounds from the site root, and gets its own canonical
// and og:url, html lang, and page links that stay in the language.
//   node tools/i18n-prerender.mjs _site
import fs from 'fs';
import path from 'path';
import vm from 'vm';

const SITE = process.argv[2] || '_site';
const ORIGIN = 'https://games.serious-lab.com';
const LANGS = { en: 'en', ja: 'ja', zh: 'zh-Hans' };
const HANGUL = /[가-힣]/;
const INLINE = new Set(['b', 'strong', 'i', 'em', 'br', 'small', 'span']);
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const RAW = new Set(['script', 'style']);
const ALL = fs.readdirSync(SITE).filter((f) => f.endsWith('.html') && f !== '404.html');
// notes written in Korean and English only (<meta name="i18n-langs">) are not generated; their
// English versions come from notes/en/, and other languages link to those
const NOTES = new Set(ALL.filter((f) => /<meta name="i18n-langs"/.test(fs.readFileSync(path.join(SITE, f), 'utf8'))));
const PAGES = ALL.filter((f) => !NOTES.has(f));

const decode = (s) => s.replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: '\u00a0' }[e]));
const escText = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escAttr = (s) => escText(s).replace(/"/g, '&quot;');
const norm = (s) => s.replace(/\s+/g, ' ').trim();

/** A small HTML tree: { tag, attrs, start, end, innerStart, innerEnd, children } / { text, start, end }. */
function parse(src) {
  const root = { tag: '#root', children: [], attrs: {} };
  const stack = [root];
  const re = /<!--[\s\S]*?-->|<!doctype[^>]*>|<\/?([a-zA-Z][\w-]*)((?:\s+[^\s=>\/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>/gi;
  let last = 0, m;
  const top = () => stack[stack.length - 1];
  const text = (a, b) => { if (b > a) top().children.push({ text: src.slice(a, b), start: a, end: b }); };
  while ((m = re.exec(src))) {
    text(last, m.index);
    last = re.lastIndex;
    if (!m[1]) continue; // comment or doctype
    const tag = m[1].toLowerCase();
    if (m[0][1] === '/') { // end tag
      for (let i = stack.length - 1; i > 0; i--) if (stack[i].tag === tag) { const el = stack[i]; el.innerEnd = m.index; el.end = re.lastIndex; stack.length = i; break; }
      continue;
    }
    const attrs = {};
    for (const a of m[2].matchAll(/([^\s=>\/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) attrs[a[1].toLowerCase()] = a[2] ?? a[3] ?? a[4] ?? '';
    const el = { tag, attrs, start: m.index, innerStart: re.lastIndex, children: [], attrSrc: m[2] };
    top().children.push(el);
    if (RAW.has(tag)) { const close = src.toLowerCase().indexOf(`</${tag}`, re.lastIndex); el.innerEnd = close; el.end = src.indexOf('>', close) + 1; re.lastIndex = el.end; last = el.end; continue; }
    if (VOID.has(tag) || m[3]) { el.innerEnd = el.innerStart; el.end = el.innerStart; continue; }
    stack.push(el);
  }
  text(last, src.length);
  return root;
}

/** innerHTML the way a browser serialises it, for the elements our pages use inside text blocks. */
function serialise(src, el) {
  let out = '';
  for (const c of el.children) {
    if (c.text !== undefined) { out += escText(decode(c.text)); continue; }
    const attrs = Object.entries(c.attrs).map(([k, v]) => ` ${k}="${escAttr(decode(v))}"`).join('');
    out += `<${c.tag}${attrs}>`;
    if (!VOID.has(c.tag)) out += serialise(src, c) + `</${c.tag}>`;
  }
  return out;
}

const plain = (el) => el.children.every((c) => c.text !== undefined || (INLINE.has(c.tag) && !c.attrs.id && plain(c)));
function isBlock(el) {
  let has = false;
  for (const c of el.children) {
    if (c.text !== undefined) { if (HANGUL.test(decode(c.text))) has = true; }
    else if (!INLINE.has(c.tag) || c.attrs.id || !plain(c)) return false;
  }
  return has;
}

function translatePage(src, D) {
  const tree = parse(src);
  const edits = []; // { start, end, text }
  const misses = new Set();
  const tr = (k) => { if (k in D) return D[k]; misses.add(k); return null; };
  (function visit(el) {
    if (el.tag === 'svg' || RAW.has(el.tag)) return;
    if (el.tag !== '#root' && isBlock(el)) {
      const v = tr(norm(serialise(src, el)));
      if (v != null) edits.push({ start: el.innerStart, end: el.innerEnd, text: v });
      return;
    }
    for (const c of el.children) {
      if (c.text !== undefined) {
        const t = decode(c.text);
        if (!HANGUL.test(t)) continue;
        const v = tr(norm(t));
        if (v != null) edits.push({ start: c.start, end: c.end, text: escText(t.replace(/\S[\s\S]*\S|\S/, v)) });
      } else visit(c);
    }
  })(tree);
  // labels and meta content
  (function attrs(el) {
    for (const c of el.children || []) {
      if (c.text !== undefined) continue;
      for (const a of ['aria-label', 'title', 'placeholder', 'alt', 'content']) {
        const v = c.attrs[a];
        if (v && HANGUL.test(decode(v))) {
          const t = tr(norm(decode(v)));
          if (t != null) {
            const head = src.slice(c.start, c.innerStart);
            const re = new RegExp(`(\\s${a}\\s*=\\s*)("[^"]*"|'[^']*')`);
            const mm = head.match(re);
            if (mm) { const v0 = c.start + mm.index + mm[1].length + 1; edits.push({ start: v0, end: v0 + mm[2].length - 2, text: escAttr(t) }); }
          }
        }
      }
      attrs(c);
    }
  })(tree);
  // apply from the end
  let out = src;
  for (const e of edits.sort((a, b) => b.start - a.start)) out = out.slice(0, e.start) + e.text + out.slice(e.end);
  return { html: out, misses };
}

function localise(html, page, lang, D) {
  const slug = page === 'index.html' ? '' : page.replace(/\.html$/, '');
  const url = `${ORIGIN}/${lang}/${slug}`;
  html = html.replace(/<html lang="[^"]*"/, `<html lang="${LANGS[lang]}"`);
  html = html.replace(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${url}">`);
  html = html.replace(/<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${url}">`);
  // structured data: the same facts in this language
  html = html.replace(/(<script type="application\/ld\+json">)([\s\S]*?)(<\/script>)/, (m, a, json, b) => {
    const ld = JSON.parse(json);
    const tr = (v) => (typeof v === 'string' && v in D ? D[v] : v);
    ld.name = tr(ld.name);
    if (ld.description) ld.description = tr(ld.description);
    ld.inLanguage = LANGS[lang];
    if (ld.url) ld.url = ld['@type'] === 'WebSite' ? `${ORIGIN}/${lang}/` : url;
    if (ld.isPartOf) ld.isPartOf.url = `${ORIGIN}/${lang}/`;
    return a + JSON.stringify(ld) + b;
  });
  // shared code, styles, art and sounds: from the site root
  html = html.replace(/(src|href)="(app\/|assets\/|vendor\/|style\.css)/g, '$1="/$2');
  // page links stay in this language
  const pages = new Set(PAGES);
  html = html.replace(/href="(\.\/|[\w-]+\.html)(#[^"]*)?"/g, (m, p, hash = '') => {
    if (p === './') return `href="/${lang}/${hash}"`;
    if (NOTES.has(p)) return `href="/en/${p}${hash}"`;
    return pages.has(p) ? `href="/${lang}/${p}${hash}"` : m;
  });
  return html;
}

let total = 0;
for (const lang of Object.keys(LANGS)) {
  const sandbox = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(SITE, 'app/i18n', `${lang}.js`), 'utf8'), sandbox);
  const D = sandbox.window.I18N;
  fs.mkdirSync(path.join(SITE, lang), { recursive: true });
  for (const page of PAGES) {
    const src = fs.readFileSync(path.join(SITE, page), 'utf8');
    const { html, misses } = translatePage(src, D);
    const out = localise(html, page, lang, D);
    fs.writeFileSync(path.join(SITE, lang, page), out);
    total++;
    if (misses.size) console.log(`[${lang}] ${page}: ${misses.size} untranslated: ${[...misses].slice(0, 3).map((x) => x.slice(0, 50)).join(' | ')}`);
  }
}
console.log(`pre-rendered ${total} pages (${PAGES.length} × ${Object.keys(LANGS).length})`);
