// Translation for strings built in code. The Korean source text is the key: t('차를 집어 미세요')
// looks it up in the loaded dictionary (app/i18n/<lang>.js, put on globalThis.I18N by
// i18n-boot.js); a tagged template t`${n}수 남음` uses the key '{0}수 남음' and translates its
// Korean values too (names of cards, levels, hands…), so data stays Korean for the rules and is
// translated only on its way to the screen. Without a dictionary (Korean, or node tests) it is the
// identity. Misses are collected in globalThis.__i18nMiss for checking.
const D = globalThis.I18N || null;
const HANGUL = /[가-힣]/;
const miss = (k) => { (globalThis.__i18nMiss ??= new Set()).add(k); };

/** A Korean value inside a sentence: translated by i18n-boot's rules, else left as it is. */
function value(v) {
  if (!D || typeof v !== 'string' || !HANGUL.test(v)) return v;
  const r = globalThis.__i18nValue?.(v);
  if (r == null) { miss(v); return v; }
  return r;
}

export function t(s, ...vals) {
  if (Array.isArray(s) && s.raw) {
    if (!D) return s.reduce((a, x, i) => a + x + (i < vals.length ? vals[i] : ''), '');
    const key = s.map((x, i) => (i < s.length - 1 ? `${x}{${i}}` : x)).join('');
    let tr = D[key];
    if (tr == null) { if (HANGUL.test(key)) miss(key); tr = key; }
    return tr.replace(/\{(\d+)\}/g, (_, i) => { const v = vals[+i]; return v === undefined ? '' : String(value(v)); });
  }
  if (!D || typeof s !== 'string') return s;
  const r = D[s];
  if (r == null) { if (HANGUL.test(s)) miss(s); return s; }
  return r;
}

export const lang = globalThis.LANG || 'ko';
