// Wraps the Korean string literals of the game code in t() for translation (see app/t.js):
// 'x' → t('x'), `a ${b} c` → t`a ${b} c`. Skips comments, literals already wrapped, and literals
// that are compared (===, !==, case …) or used as object keys, since those are data, not text.
//   node tools/i18n-wrap.mjs --dry app/mj.js …   list what would change
//   node tools/i18n-wrap.mjs app/mj.js …         rewrite the files (adds the import of t)
//   node tools/i18n-wrap.mjs --keys app/*.js     print every translation key (wrapped or not) as JSON
import fs from 'fs';

const HANGUL = /[가-힣]/;
const args = process.argv.slice(2);
const dry = args.includes('--dry'), keysMode = args.includes('--keys');
const files = args.filter((a) => !a.startsWith('--'));

/** Tokens: { type: 'str'|'tpl'|'other', start, end, parts (tpl: [quasis], exprs ranges) } — strings and templates at any depth. */
function scan(src) {
  const lits = [];
  let i = 0, lastSig = '';
  const regexOK = () => !lastSig || /[(,=:[!&|?{};+\-*%<>~^]$/.test(lastSig) || /\b(return|typeof|case|do|else|in|of|new|delete|void|throw|yield|await)$/.test(lastSig);
  function readString(q) { const s = i; i++; while (i < src.length && src[i] !== q) { if (src[i] === '\\') i++; i++; } i++; return { type: 'str', start: s, end: i }; }
  function readTemplate() {
    const s = i; i++; const quasis = []; const exprs = []; let qs = i;
    while (i < src.length && src[i] !== '`') {
      if (src[i] === '\\') { i += 2; continue; }
      if (src[i] === '$' && src[i + 1] === '{') {
        quasis.push(src.slice(qs, i)); i += 2; const es = i; let depth = 1;
        while (i < src.length && depth) {
          const c = src[i];
          if (c === '{') { depth++; i++; } else if (c === '}') { depth--; if (depth) i++; }
          else if (c === "'" || c === '"') lits.push(readString(c));
          else if (c === '`') lits.push(readTemplate());
          else if (c === '/' && src[i + 1] === '/') { while (i < src.length && src[i] !== '\n') i++; }
          else if (c === '/' && src[i + 1] === '*') { i = src.indexOf('*/', i + 2) + 2; }
          else i++;
        }
        exprs.push([es, i]); i++; qs = i; continue;
      }
      i++;
    }
    quasis.push(src.slice(qs, i)); i++;
    return { type: 'tpl', start: s, end: i, quasis, exprs };
  }
  while (i < src.length) {
    const c = src[i];
    if (c === '/' && src[i + 1] === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (c === '/' && src[i + 1] === '*') { i = src.indexOf('*/', i + 2) + 2; continue; }
    if (c === "'" || c === '"') { lits.push(readString(c)); lastSig = 'x'; continue; }
    if (c === '`') { lits.push(readTemplate()); lastSig = 'x'; continue; }
    if (c === '/' && regexOK()) { // regex literal
      i++; let cls = false;
      while (i < src.length && (src[i] !== '/' || cls)) { if (src[i] === '\\') i++; else if (src[i] === '[') cls = true; else if (src[i] === ']') cls = false; i++; }
      i++; while (/[a-z]/.test(src[i])) i++; lastSig = 'x'; continue;
    }
    if (!/\s/.test(c)) { const w = src.slice(i).match(/^[A-Za-z_$][\w$]*/); if (w) { lastSig = w[0]; i += w[0].length; continue; } lastSig = c; }
    i++;
  }
  return lits;
}

function decision(src, lit) {
  const text = src.slice(lit.start, lit.end);
  if (!HANGUL.test(lit.type === 'tpl' ? lit.quasis.join('') : text)) return null;
  const before = src.slice(Math.max(0, lit.start - 12), lit.start).replace(/\s+$/, '');
  const after = src.slice(lit.end, lit.end + 8).replace(/^\s+/, '');
  if (/(^|[^\w$.])t\($/.test(before) || (lit.type === 'tpl' && /(^|[^\w$.])t$/.test(before))) return 'skip-wrapped';
  if (/(===|!==|==|!=|case)$/.test(before) || /^(===|!==|==|!=)/.test(after)) return 'skip-compare';
  if (/^:/.test(after) && /[{,]$/.test(before)) return 'skip-key';
  if (/(includes|indexOf|startsWith|endsWith|has|get|set|delete)\($/.test(before)) return 'skip-lookup';
  return 'wrap';
}

function keyOf(src, lit) {
  if (lit.type === 'str') return eval(src.slice(lit.start, lit.end)); // a plain string literal
  return lit.quasis.map((q, i) => (i < lit.quasis.length - 1 ? `${q}{${i}}` : q)).join('').replace(/\\`/g, '`');
}

const allKeys = new Set();
for (const f of files) {
  let src = fs.readFileSync(f, 'utf8');
  const lits = scan(src);
  const plan = lits.map((l) => ({ l, d: decision(src, l) })).filter((x) => x.d);
  for (const { l } of plan) allKeys.add(keyOf(src, l));
  if (keysMode) continue;
  if (dry) {
    for (const { l, d } of plan) if (d !== 'wrap' && d !== 'skip-wrapped') {
      const line = src.slice(0, l.start).split('\n').length;
      console.log(`${f}:${line} ${d}  ${src.slice(Math.max(0, l.start - 30), l.end).replace(/\n/g, ' ').slice(-90)}`);
    }
    console.log(`${f}: ${plan.filter((x) => x.d === 'wrap').length} to wrap, ${plan.filter((x) => x.d.startsWith('skip') && x.d !== 'skip-wrapped').length} skipped`);
    continue;
  }
  // rewrite from the end so offsets stay valid
  const wraps = plan.filter((x) => x.d === 'wrap').map((x) => x.l).sort((a, b) => b.start - a.start);
  for (const l of wraps) {
    const body = src.slice(l.start, l.end);
    src = src.slice(0, l.start) + (l.type === 'tpl' ? `t${body}` : `t(${body})`) + src.slice(l.end);
  }
  if (wraps.length && !/import \{ t \} from '\.\/t\.js';/.test(src)) {
    const m = src.match(/^(?:\/\/.*\n)*/);
    src = src.slice(0, m[0].length) + "import { t } from './t.js';\n" + src.slice(m[0].length);
  }
  fs.writeFileSync(f, src);
  console.log(`${f}: wrapped ${wraps.length}`);
}
if (keysMode) console.log(JSON.stringify([...allKeys], null, 1));
