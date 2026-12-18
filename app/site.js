// Shared bits of the information pages and the game hub: contact links, the year, and ads.
// Ads load only where a page has an <ins class="adsbygoogle" data-slot-key="…"> box and only
// once an AdSense client is configured (app/site-config.js). Game screens carry no ads: the hand
// cursor and pinch clicks must never land on one.
(() => {
  const S = window.SITE || {};
  for (const a of document.querySelectorAll('[data-contact]')) {
    if (S.contactEmail) { a.href = `mailto:${S.contactEmail}`; a.textContent = S.contactEmail; }
    else { a.href = S.issues; a.textContent = 'GitHub 이슈 게시판'; a.target = '_blank'; a.rel = 'noopener'; }
  }
  for (const y of document.querySelectorAll('[data-year]')) y.textContent = new Date().getFullYear();
  const boxes = [...document.querySelectorAll('ins.adsbygoogle[data-slot-key]')];
  if (!S.adsenseClient || !boxes.length) return;
  const sc = document.createElement('script');
  sc.async = true;
  sc.crossOrigin = 'anonymous';
  sc.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${S.adsenseClient}`;
  document.head.appendChild(sc);
  for (const ins of boxes) {
    const slot = S.slots?.[ins.dataset.slotKey];
    if (!slot) continue;
    ins.dataset.adClient = S.adsenseClient;
    ins.dataset.adSlot = slot;
    ins.closest('.ad')?.classList.add('on');
    (window.adsbygoogle = window.adsbygoogle || []).push({});
  }
})();
