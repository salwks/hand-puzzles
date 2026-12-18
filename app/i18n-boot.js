// Language choice, loaded first in <head>. Korean pages live at the site root; English, Japanese
// and Chinese copies are pre-rendered into /en/, /ja/, /zh/ (tools/i18n-prerender.mjs), so the
// language of a page is its folder. On a Korean page, a visitor who asked for another language
// (?lang=, a language picked in the menu, else the browser's language) is sent to that copy —
// never a search crawler, which must see each address in its own language. Other-language pages
// also load the dictionary for text the game code builds (app/t.js).
(function () {
  var LANGS = ['ko', 'en', 'ja', 'zh'];
  var BOT = /bot|crawl|spider|slurp|bingpreview|mediapartners|facebookexternalhit|embedly|preview/i;
  var m = location.pathname.match(/^\/(en|ja|zh)(\/|$)/);
  var lang = m ? m[1] : 'ko';
  if (!m) {
    var want = null;
    try { want = new URLSearchParams(location.search).get('lang'); } catch (e) { /* old browser */ }
    if (LANGS.indexOf(want) < 0) { try { want = localStorage.getItem('lang-picked'); } catch (e) { want = null; } }
    if (LANGS.indexOf(want) < 0 && !BOT.test(navigator.userAgent)) {
      var nav = (navigator.languages || [navigator.language || 'en']).map(function (x) { return String(x).slice(0, 2).toLowerCase(); });
      want = nav.filter(function (x) { return LANGS.indexOf(x) >= 0; })[0] || 'en';
    }
    if (want && want !== 'ko' && LANGS.indexOf(want) >= 0 && !/\/404(\.html)?$/.test(location.pathname)) {
      var q = location.search.replace(/([?&])lang=[^&]*&?/, '$1').replace(/[?&]$/, '');
      document.documentElement.style.visibility = 'hidden';
      location.replace('/' + want + location.pathname + q + location.hash);
      return;
    }
  }
  window.LANG = lang;
  document.documentElement.lang = lang === 'zh' ? 'zh-Hans' : lang;
  // A Korean value on its way to the screen (a card, a hand, a level, "피 12장"): the whole string,
  // without a trailing particle, with its numbers as {0}…, or else word by word.
  var HANGUL = /[가-힣]/;
  function value(v) {
    var D = window.I18N;
    if (!D || typeof v !== 'string' || !HANGUL.test(v)) return v;
    if (v in D) return D[v];
    var p = v.match(/^([\s\S]*?)([!?.…]+)$/); // "쪽!" → "쪽" + "!"
    if (p && p[1]) { var core = value(p[1]); if (core != null) return core + p[2]; }
    var m = v.match(/^([\s\S]*?)(을|를|이|가|은|는|와|과|으로|로|의)$/);
    if (m && m[1] in D) return D[m[1]];
    var nums = [], k = v.replace(/\d+/g, function (d) { nums.push(d); return '{' + (nums.length - 1) + '}'; });
    if (nums.length && k in D) return D[k].replace(/\{(\d+)\}/g, function (_, i) { return nums[+i]; });
    var words = v.split(' ');
    if (words.length > 1) {
      var out = words.map(function (w) { var r = value(w); return r == null ? w : r; }), ok = out.some(function (w, i) { return w !== words[i]; });
      if (ok) return out.join(lang === 'ja' || lang === 'zh' ? '' : ' ');
    }
    return null;
  }
  window.__i18nValue = value;
  if (lang !== 'ko') {
    var base = (document.currentScript && document.currentScript.src || '').replace(/i18n-boot\.js.*$/, '');
    document.write('<script src="' + base + 'i18n/' + lang + '.js"><\/script>');
    document.documentElement.classList.add('i18n-pending');
    setTimeout(function () { document.documentElement.classList.remove('i18n-pending'); }, 2500);
  }
})();
