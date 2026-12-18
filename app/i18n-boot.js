// Language choice, loaded first in <head>: ?lang= in the address, else a language the visitor picked
// in the menu, else the browser's language (Korean, Japanese, otherwise English). For English and Japanese it loads the
// dictionary right away (so the page and the game code both have it) and hides the page until the
// static text is translated by i18n-apply.js.
(function () {
  var LANGS = ['ko', 'en', 'ja', 'zh'];
  var lang = null;
  // 1. a language in the address (?lang=en — shared links, search engines); not remembered
  try { lang = new URLSearchParams(location.search).get('lang'); } catch (e) { /* old browser */ }
  // 2. a language the visitor picked in the language menu
  if (LANGS.indexOf(lang) < 0) { try { lang = localStorage.getItem('lang-picked'); } catch (e) { lang = null; } }
  // 3. the browser's language (the default): Korean, Japanese, Chinese (Simplified), otherwise English
  if (LANGS.indexOf(lang) < 0) {
    var nav = (navigator.languages || [navigator.language || 'en']).map(function (x) { return String(x).slice(0, 2).toLowerCase(); });
    lang = nav.filter(function (x) { return LANGS.indexOf(x) >= 0; })[0] || 'en';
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
