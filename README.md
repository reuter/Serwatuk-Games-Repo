# Serwatuk Games

All of Andy's browser games in one repo, served from **games.serwatuk.ca** behind Cloudflare Access.

| Path | Game | Notes |
| --- | --- | --- |
| `/` | Landing page | Links to every game. Light mode by default, dark toggle. |
| `/ace-catraz/` | Escape from Ace-catraz | Imported with full history from `reuter/escape-from-acecatraz`. Edit `ace-catraz/src/`, then run `ace-catraz/build.sh`. |
| `/wild-solo/` | Something Wild Solo | Imported with full history from `reuter/something-wild`. Sources in `wild-solo/source/` (`node build.js`, then copy `dist/pwa/*` up into `wild-solo/`). |
| `/roll-for-it/` | Roll For It! | Hotseat dice game for 2 to 8 players. One file: `roll-for-it/index.html`. |
| external | Got Five! | Lives in its own repo (`reuter/gotfive`) and Worker at gotfive.serwatuk.ca. Only linked from here. |

## Deploy (Cloudflare Pages)

1. Workers & Pages → Create → Pages → Connect to Git → `reuter/serwatuk-games-repo`.
2. Production branch `main`. Build command `sh build.sh`. Build output directory `dist`.
3. Custom domains → add `games.serwatuk.ca`.

`build.sh` copies only the playable files into `dist/`, so game source folders aren't published. `_headers` keeps every `sw.js` and manifest uncached so installed games pick up updates.

## Sign-in (Cloudflare Zero Trust Access)

1. Zero Trust → Access → Applications → Add → Self-hosted.
2. Domain `games.serwatuk.ca` (no path, so it covers every game). Also add the `*.pages.dev` hostname of the project, or anyone could skip sign-in through that address.
3. Policy: Allow, with the emails of the people you want in. Login method: one-time PIN (same as Got Five).
4. Session duration: a long one (e.g. 1 month) means fewer sign-in prompts.

## Offline

Each game, and the landing page, has its own service worker scoped to its folder and its own manifest, so each installs as a separate app.

- Open a game once while online and signed in. After that it plays with no connection.
- Ace-catraz, Roll For It! and the landing page check the network first when online, so updates arrive right away and an expired Access session leads to the sign-in page. Offline, they serve the cached copy.
- Wild Solo serves its cached copy first and updates in the background. If its Access session has expired it keeps playing the version it has; opening the landing page (or any other game) online signs you back in, and Wild Solo updates on its next launch.
- Redirects (Cloudflare's `/index.html` → `/`, and Access's sign-in page) are never cached in place of a game.
- Moving to this domain is a new site to the browser: reinstall the apps from here, and saved games from the old addresses don't carry over.
