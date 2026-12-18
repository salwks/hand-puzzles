#!/bin/sh
# Collects the files the public site serves into _site/ (no tools, logs, dev servers or notes).
# Used by Cloudflare (build command: sh tools/build-site.sh, deploy: npx wrangler deploy).
set -e
cd "$(dirname "$0")/.."
rm -rf _site
mkdir _site
cp *.html style.css _headers robots.txt sitemap.xml _site/
[ -f ads.txt ] && cp ads.txt _site/ || true
cp -r app assets _site/
mkdir -p _site/vendor/splash && cp vendor/splash/splash-tank.js vendor/splash/LICENSE _site/vendor/splash/
# games held back from the public site until their patent status is checked
for g in laser domino hacker; do rm -f "_site/$g.html" _site/app/$g*.js; done
rm -f _site/app/i18n/keys.json
# English, Japanese and Chinese copies of every page in /en/, /ja/, /zh/
node tools/i18n-prerender.mjs _site
# notes written by hand in English
mkdir -p _site/en && cp notes/en/*.html _site/en/
echo "site collected in _site ($(du -sh _site | cut -f1))"
