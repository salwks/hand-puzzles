// Google Analytics 4 (G-92G7P2CE3L) with a consent banner. Nothing is stored or sent with cookies
// until the visitor agrees; the choice is kept in localStorage ('consent': 'granted' | 'denied') and
// can be changed from any element with [data-cookie-settings] (the privacy page has one).
// Loads only on games.serious-lab.com, so local runs and tests send nothing.
(() => {
  const ID = 'G-92G7P2CE3L';
  const live = location.hostname === 'games.serious-lab.com';
  const KEY = 'consent';
  const get = () => { try { return localStorage.getItem(KEY); } catch (e) { return null; } };
  const put = (v) => { try { localStorage.setItem(KEY, v); } catch (e) { /* private mode */ } };

  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { window.dataLayer.push(arguments); };
  const choice = get();
  gtag('consent', 'default', {
    analytics_storage: choice === 'granted' ? 'granted' : 'denied',
    ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied',
  });
  if (live) {
    const s = document.createElement('script');
    s.async = true;
    s.src = `https://www.googletagmanager.com/gtag/js?id=${ID}`;
    document.head.appendChild(s);
    gtag('js', new Date());
    gtag('config', ID);
  }

  const TEXT = {
    ko: ['이 사이트는 방문 통계를 위해 쿠키를 사용합니다.', '자세히', '동의', '거부'],
    en: ['This site uses cookies for visit statistics.', 'Details', 'Accept', 'Decline'],
    ja: ['このサイトはアクセス統計のために Cookie を使用します。', '詳細', '同意する', '拒否する'],
    zh: ['本网站使用 Cookie 进行访问统计。', '详情', '同意', '拒绝'],
  };
  function banner() {
    if (document.querySelector('.consent-bar')) return;
    const lang = window.LANG in TEXT ? window.LANG : 'ko';
    const [msg, more, yes, no] = TEXT[lang];
    const prefix = lang === 'ko' ? '' : `/${lang}`;
    const bar = document.createElement('div');
    bar.className = 'consent-bar';
    bar.setAttribute('role', 'dialog');
    bar.setAttribute('aria-label', msg);
    bar.style.cssText = 'position:fixed;left:16px;bottom:16px;z-index:70;max-width:min(380px,calc(100vw - 32px));padding:12px 14px;background:#14110c;border:1px solid #b8963e;border-radius:2px;color:#efe6d2;font:13px/1.5 system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.45)';
    bar.innerHTML = `<div>${msg} <a href="${prefix}/privacy" style="color:#e3c473">${more}</a></div>`
      + `<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:10px">`
      + `<button data-c="denied" style="padding:6px 12px;background:none;border:1px solid #6b5d40;color:#efe6d2;cursor:pointer">${no}</button>`
      + `<button data-c="granted" style="padding:6px 12px;background:#b8963e;border:1px solid #b8963e;color:#14110c;font-weight:600;cursor:pointer">${yes}</button></div>`;
    bar.addEventListener('click', (e) => {
      const v = e.target.dataset && e.target.dataset.c;
      if (!v) return;
      put(v);
      gtag('consent', 'update', { analytics_storage: v });
      bar.remove();
      document.documentElement.classList.remove('consent-open');
    });
    document.body.appendChild(bar);
    document.documentElement.classList.add('consent-open');
  }
  const ready = (fn) => (document.body ? fn() : document.addEventListener('DOMContentLoaded', fn));
  ready(() => {
    if (!get()) banner();
    document.addEventListener('click', (e) => {
      if (e.target.closest && e.target.closest('[data-cookie-settings]')) { e.preventDefault(); banner(); }
    });
  });
})();
