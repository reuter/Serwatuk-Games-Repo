#!/bin/sh
# Collects the playable files of every game into dist/ for Cloudflare.
# Source folders (ace-catraz/src, wild-solo/source, tools, notes) are left out of the site.
# Cloudflare Pages: build command "sh build.sh", output directory "dist".
set -e
cd "$(dirname "$0")"
rm -rf dist
mkdir -p dist/ace-catraz dist/wild-solo dist/roll-for-it dist/farkle dist/dice-throne dist/bang dist/80s-vs-evil dist/dungeon-pages

cp index.html sw.js manifest.webmanifest icon-192.png icon-512.png icon-maskable-512.png _headers dist/

cp ace-catraz/index.html ace-catraz/sw.js ace-catraz/app.webmanifest ace-catraz/icon-192.png ace-catraz/icon-512.png \
   ace-catraz/Escape_from_Ace-catraz_Rules.pdf ace-catraz/Escape_from_Ace-catraz_Prison_Deck_Rules.pdf dist/ace-catraz/

cp wild-solo/index.html wild-solo/sw.js wild-solo/manifest.webmanifest \
   wild-solo/icon-192.png wild-solo/icon-512.png wild-solo/icon-maskable-512.png dist/wild-solo/

cp roll-for-it/index.html roll-for-it/sw.js roll-for-it/manifest.webmanifest \
   roll-for-it/icon-192.png roll-for-it/icon-512.png roll-for-it/icon-maskable-512.png dist/roll-for-it/

cp farkle/index.html farkle/sw.js farkle/manifest.webmanifest \
   farkle/icon-192.png farkle/icon-512.png farkle/icon-maskable-512.png dist/farkle/

cp dice-throne/index.html dice-throne/sw.js dice-throne/manifest.webmanifest \
   dice-throne/icon-192.png dice-throne/icon-512.png dice-throne/icon-maskable-512.png dist/dice-throne/

cp bang/index.html bang/sw.js bang/manifest.webmanifest \
   bang/icon-192.png bang/icon-512.png bang/icon-maskable-512.png dist/bang/

cp 80s-vs-evil/index.html 80s-vs-evil/sw.js 80s-vs-evil/manifest.webmanifest \
   80s-vs-evil/icon-192.png 80s-vs-evil/icon-512.png 80s-vs-evil/icon-maskable-512.png dist/80s-vs-evil/

cp dungeon-pages/index.html dungeon-pages/sw.js dungeon-pages/manifest.webmanifest \
   dungeon-pages/icon-192.png dungeon-pages/icon-512.png dungeon-pages/icon-maskable-512.png dist/dungeon-pages/

find dist -type f | sort
