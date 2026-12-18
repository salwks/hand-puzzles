#!/bin/sh
# Collects the files the public site serves into _site/ (no tools, logs, dev servers or notes).
# Used by Cloudflare (build command: sh tools/build-site.sh, output: _site) and the GitHub Pages workflow.
set -e
cd "$(dirname "$0")/.."
rm -rf _site
mkdir _site
cp *.html style.css CNAME robots.txt sitemap.xml .nojekyll _site/
[ -f ads.txt ] && cp ads.txt _site/ || true
cp -r app assets _site/
mkdir -p _site/vendor/splash && cp vendor/splash/splash-tank.js vendor/splash/LICENSE _site/vendor/splash/
# games held back from the public site until their patent status is checked
for g in laser domino hacker; do rm -f "_site/$g.html" _site/app/$g*.js; done
rm -f _site/app/i18n/keys.json
echo "site collected in _site ($(du -sh _site | cut -f1))"
