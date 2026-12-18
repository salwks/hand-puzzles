// Site settings for the public site (games.serious-lab.com). Set them with
//   node tools/set-site.mjs --adsense ca-pub-XXXXXXXXXXXXXXXX [--slot-hub 123] [--slot-guide 456] [--email you@example.com]
// which also writes ads.txt and the AdSense verification tag into the pages.
// Until an AdSense client is set, no ad code loads and the ad boxes stay hidden.
window.SITE = {
  name: 'Game Field',
  url: 'https://games.serious-lab.com',
  adsenseClient: '',            // ca-pub-…
  slots: { hub: '', guide: '' }, // display ad unit ids (data-ad-slot)
  contactEmail: 'master@serious-lab.com',             // shown on the policy pages; empty → GitHub issues
  issues: 'https://github.com/salwks/hand-puzzles/issues',
};
