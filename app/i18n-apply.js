// Translates the page's static text before the game code runs (a deferred script placed just
// before the page's module, so it runs first). A "text block" — an element with Korean text whose
// children are only text and inline tags (b, strong, i, em, br, small, span without an id) — is
// looked up by its whole innerHTML, so word order can change between languages; anything else is
// translated text node by text node. Also <title>, meta descriptions and labels. Then it adds the
// language switcher. The same block rule is used by tools/i18n-extract to build the dictionaries.
(function () {
  var D = window.I18N || null, lang = window.LANG || 'ko';
  var HANGUL = /[가-힣]/;
  var INLINE = { B: 1, STRONG: 1, I: 1, EM: 1, BR: 1, SMALL: 1, SPAN: 1 };
  var miss = window.__i18nMiss || (window.__i18nMiss = new Set());
  function isBlock(el) {
    var hasText = false;
    for (var n = el.firstChild; n; n = n.nextSibling) {
      if (n.nodeType === 3) { if (HANGUL.test(n.nodeValue)) hasText = true; }
      else if (n.nodeType === 1) { if (!INLINE[n.tagName] || n.id || n.querySelector('[id]') || !isPlain(n)) return false; }
    }
    return hasText;
  }
  function isPlain(el) { for (var n = el.firstElementChild; n; n = n.nextElementSibling) if (!INLINE[n.tagName] || n.id) return false; return true; }
  function norm(s) { return s.replace(/\s+/g, ' ').trim(); }
  function tr(key) { if (key in D) return D[key]; miss.add(key); return null; }
  function walk(root, collect) {
    var out = [];
    (function visit(el) {
      if (el.nodeType !== 1 || el.tagName === 'SCRIPT' || el.tagName === 'STYLE' || el.tagName === 'svg') return;
      if (isBlock(el)) { out.push({ el: el, key: norm(el.innerHTML) }); return; }
      for (var n = el.firstChild; n; n = n.nextSibling) {
        if (n.nodeType === 3 && HANGUL.test(n.nodeValue)) out.push({ node: n, key: norm(n.nodeValue) });
        else if (n.nodeType === 1) visit(n);
      }
    })(root);
    var attrs = root.querySelectorAll('[aria-label],[title],[placeholder],[alt],meta[content]');
    for (var i = 0; i < attrs.length; i++) {
      ['aria-label', 'title', 'placeholder', 'alt', 'content'].forEach(function (a) {
        var v = attrs[i].getAttribute(a);
        if (v && HANGUL.test(v)) out.push({ attrEl: attrs[i], attr: a, key: norm(v) });
      });
    }
    return out;
  }
  window.__i18nWalk = walk; // for tools/i18n-extract
  function apply() {
    if (D) {
      var items = walk(document.documentElement);
      for (var i = 0; i < items.length; i++) {
        var it = items[i], v = tr(it.key);
        if (v == null) continue;
        if (it.el) it.el.innerHTML = v;
        else if (it.node) it.node.nodeValue = it.node.nodeValue.replace(/\S[\s\S]*\S|\S/, v);
        else it.attrEl.setAttribute(it.attr, v);
      }
    }
    switcher();
    suggest();
    document.documentElement.classList.remove('i18n-pending');
    if (D) watch();
  }
  // Text the game puts on screen later that was not passed through t(): translate what the
  // dictionary knows (names set straight into textContent, mostly).
  function watch() {
    var value = window.__i18nValue;
    var fix = function (root) {
      var items = walk(root.nodeType === 1 ? root : root.parentNode);
      for (var i = 0; i < items.length; i++) {
        var it = items[i], v = it.key in D ? D[it.key] : value(it.key);
        if (v == null) { miss.add(it.key); continue; }
        if (it.el) it.el.innerHTML = v;
        else if (it.node) it.node.nodeValue = it.node.nodeValue.replace(/\S[\s\S]*\S|\S/, v);
        else it.attrEl.setAttribute(it.attr, v);
      }
    };
    new MutationObserver(function (list) {
      for (var i = 0; i < list.length; i++) {
        var m = list[i];
        if (m.type === 'characterData') { if (HANGUL.test(m.target.nodeValue)) fix(m.target); }
        else if (m.type === 'attributes') { if (HANGUL.test(m.target.getAttribute(m.attributeName) || '')) fix(m.target); }
        else for (var j = 0; j < m.addedNodes.length; j++) { var n = m.addedNodes[j]; if (n.nodeType === 3 ? HANGUL.test(n.nodeValue) : n.nodeType === 1 && HANGUL.test(n.textContent)) fix(n); }
      }
    }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['aria-label', 'title', 'placeholder'] });
  }
  // On a Korean page in a browser set to another language: offer that copy, without redirecting.
  function suggest() {
    var to = window.LANG_SUGGEST;
    if (!to || lang !== 'ko') return;
    try { if (sessionStorage.getItem('lang-suggest-closed')) return; } catch (e) { /* storage blocked */ }
    var only = document.querySelector('meta[name="i18n-langs"]');
    if (only && only.getAttribute('content').split(',').indexOf(to) < 0) return;
    var TEXT = {
      en: ['This page is also available in English.', 'View in English'],
      ja: ['このページは日本語でもご覧いただけます。', '日本語で見る'],
      zh: ['此页面也提供简体中文版。', '查看中文版'],
    }[to];
    if (!TEXT) return;
    var bar = document.createElement('div');
    bar.className = 'lang-suggest';
    bar.setAttribute('lang', to === 'zh' ? 'zh-Hans' : to);
    var msg = document.createElement('span'); msg.textContent = TEXT[0];
    var go = document.createElement('a'); go.textContent = TEXT[1];
    go.href = '/' + to + location.pathname + location.hash;
    go.addEventListener('click', function () { try { localStorage.setItem('lang-picked', to); } catch (e) { /* storage blocked */ } });
    var close = document.createElement('button'); close.type = 'button'; close.textContent = '×'; close.setAttribute('aria-label', 'Close');
    close.addEventListener('click', function () { bar.remove(); try { sessionStorage.setItem('lang-suggest-closed', '1'); } catch (e) { /* storage blocked */ } });
    bar.append(msg, go, close);
    document.body.appendChild(bar);
  }
  function switcher() {
    if (document.querySelector('.lang-select')) return;
    var slot = document.querySelector('[data-lang-slot]') || document.querySelector('.hud-tools') || document.querySelector('.doc-nav') || document.querySelector('.site-foot');
    var after = !document.querySelector('.hud-tools') && document.querySelector('#hud .sound-toggle');
    if (!slot && !after) return;
    var sel = document.createElement('select');
    sel.className = 'lang-select';
    sel.setAttribute('aria-label', 'Language');
    var only = document.querySelector('meta[name="i18n-langs"]');
    var have = only ? only.getAttribute('content').split(',') : ['ko', 'en', 'ja', 'zh'];
    [['ko', '한국어'], ['en', 'English'], ['ja', '日本語'], ['zh', '简体中文']].filter(function (o) { return have.indexOf(o[0]) >= 0; }).forEach(function (o) {
      var op = document.createElement('option'); op.value = o[0]; op.textContent = o[1]; if (o[0] === lang) op.selected = true; sel.appendChild(op);
    });
    sel.addEventListener('change', function () {
      // remember only an explicit pick; picking the browser's own language goes back to following it
      var browser = (navigator.languages || [navigator.language || 'en']).map(function (x) { return String(x).slice(0, 2).toLowerCase(); }).filter(function (x) { return ['ko', 'en', 'ja', 'zh'].indexOf(x) >= 0; })[0] || 'en';
      try { if (sel.value === browser) localStorage.removeItem('lang-picked'); else localStorage.setItem('lang-picked', sel.value); } catch (e) { /* storage blocked */ }
      // the same page in the other language: Korean at the root, the others in /en/, /ja/, /zh/
      var rest = location.pathname.replace(/^\/(en|ja|zh)(?=\/|$)/, '') || '/';
      location.href = (sel.value === 'ko' ? '' : '/' + sel.value) + rest + location.hash;
    });
    if (after) { sel.classList.add('in-hud'); after.insertAdjacentElement('afterend', sel); }
    else if (slot.matches('.doc-nav, .site-foot')) { sel.classList.add('corner'); document.body.appendChild(sel); } // pages without a HUD: top-right corner
    else slot.appendChild(sel);
  }
  apply();
})();
