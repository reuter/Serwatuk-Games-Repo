# Serwatuk Games

All of Andy's browser games in one repo, served from **games.serwatuk.ca** behind Cloudflare Access.

| Path | Game | Notes |
| --- | --- | --- |
| `/` | Landing page | Links to every game. Light mode by default, dark toggle. |
| `/ace-catraz/` | Escape from Ace-catraz | Imported with full history from `reuter/escape-from-acecatraz`. Edit `ace-catraz/src/`, then run `ace-catraz/build.sh`. |
| `/wild-solo/` | Something Wild Solo | Imported with full history from `reuter/something-wild`. Sources in `wild-solo/source/` (`node build.js`, then copy `dist/pwa/*` up into `wild-solo/`). |
| `/roll-for-it/` | Roll For It! | Hotseat dice game for 2 to 8 players. One file: `roll-for-it/index.html`. |
| `/farkle/` | Farkle | Solo, 10 rounds, arcade-style top 10 with initials (saved per device). One file: `farkle/index.html`. |
| `/dice-throne/` | Dice Throne | 1v1 vs CPU, Gunslinger and Pyromancer. Edit `dice-throne/src/` (engine, UI, hero JSON), then run `python3 dice-throne/src/build.py`. `node dice-throne/src/selftest.js` plays 100 CPU games to catch rule errors. |
| `/bang/` | Bang! | Solo vs 3 to 6 CPU players, Easy to Hard. Edit `bang/src/` (cards, engine, bots, art, UI), then run `node bang/build.mjs`. Tests: `node --test bang/test/rules.test.mjs` and `node bang/test/sim.mjs 5000`. Online multiplayer comes next. |
| `/80s-vs-evil/` | The 80s vs Evil | Solo 1980s roll-and-write adventure (The Weird Guy vs Wolfman, The Rocker vs Alien Invader, The Rebel vs Dracula, The Lil' Sister vs Wolfman, The Clerk vs Mecha-Doom, plus Mix & Match). Edit `80s-vs-evil/src/`, then run `node 80s-vs-evil/build.mjs`. Tests: `node --test 80s-vs-evil/test/rules.test.mjs` and `node 80s-vs-evil/test/sim.mjs 500`. |
| `/dungeon-pages/` | Dungeon Pages | Solo fantasy roll-and-write (Core Set + Year-Long Batches 1–3, Weeks 1–18: 24 Heroes × 24 Regions with full Mix & Match, filter/search picker, adaptive phone & tablet layout). Edit `dungeon-pages/src/`, then run `node dungeon-pages/build.mjs`. Tests: `node --test dungeon-pages/test/rules.test.mjs` and `node dungeon-pages/test/sim.mjs 500`. |
| external | Got Five! | Lives in its own repo (`reuter/gotfive`) and Worker at gotfive.serwatuk.ca. Only linked from here. |

## Deploy (Cloudflare Workers, static assets)

1. Workers & Pages → Create → import `reuter/serwatuk-games-repo`.
2. Project name `serwatuk-games-repo` (must match `name` in `wrangler.jsonc`). Build command `sh build.sh`. Deploy command `npx wrangler deploy`. Path `/`.
3. Turn on **Protect with Cloudflare Access** before the first deploy.
4. After it deploys: Settings → Domains & Routes → add the custom domain `games.serwatuk.ca`.

`build.sh` copies only the playable files into `dist/`, so game source folders aren't published. `wrangler.jsonc` serves `dist/` as static files. `_headers` keeps every `sw.js` and manifest uncached so installed games pick up updates.

## Sign-in (Cloudflare Zero Trust Access)

Turned on 01/02/2027. The login is set up in the Cloudflare dashboard, not in this repo. To try changes without signing in, run `sh build.sh` and serve `dist/` locally.

1. Check that the Access protection covers every hostname of the Worker: `games.serwatuk.ca`, the `workers.dev` address and preview URLs. Otherwise anyone could skip sign-in through one of them.
2. Policy: Allow, with the emails of the people you want in. Login method: one-time PIN (same as Got Five).
3. Session duration: a long one (e.g. 1 month) means fewer sign-in prompts.

## Offline

Each game, and the landing page, has its own service worker scoped to its folder and its own manifest, so each installs as a separate app.

- Open a game once while online and signed in. After that it plays with no connection.
- Ace-catraz, Roll For It!, Farkle, Dice Throne, Bang!, The 80s vs Evil, Dungeon Pages and the landing page check the network first when online, so updates arrive right away and an expired Access session leads to the sign-in page. Offline, they serve the cached copy.
- Wild Solo serves its cached copy first and updates in the background. If its Access session has expired it keeps playing the version it has; opening the landing page (or any other game) online signs you back in, and Wild Solo updates on its next launch.
- Redirects (Cloudflare's `/index.html` → `/`, and Access's sign-in page) are never cached in place of a game.
- Moving to this domain is a new site to the browser: reinstall the apps from here, and saved games from the old addresses don't carry over.
