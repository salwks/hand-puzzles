// Google Analytics 4 (property "Game Field", stream games.serious-lab.com). Loads only on the public
// site, never on localhost or other hosts, so development and tests send nothing. Camera frames and
// game state are never sent: only the standard page views and enhanced-measurement events.
(() => {
  const ID = 'G-92G7P2CE3L';
  if (location.hostname !== 'games.serious-lab.com') return;
  const s = document.createElement('script');
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${ID}`;
  document.head.appendChild(s);
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { window.dataLayer.push(arguments); };
  window.gtag('js', new Date());
  window.gtag('config', ID);
})();
