# Serwatuk Games: working rules for AI agents

Two agents work in this repo: **Claude** and **Antigravity**. They share no memory, so this file and the git history are how they stay in step. Both follow the same rules. `CLAUDE.md` only imports this file; make rule changes here.

If something here conflicts with what Andy asks for in chat, Andy wins. If it conflicts with the code, stop and tell him.

## The project

Andy's browser games, served as static files by a Cloudflare Worker at games.serwatuk.ca. `main` is the live site: anything merged there gets published. The site is behind a login (see "Sign-in" below), but the repo is public.

- One folder per game, plus the landing page at the root.
- Each game is a self-contained `index.html` that installs as its own app and plays offline, mostly on phones.
- Plain HTML, CSS and JavaScript. No frameworks, npm dependencies, bundlers, CDNs, analytics or server code unless Andy approves it first.

## Working alongside the other agent

1. **Start fresh.** Pull `main`, then read `git log -15` and the open branches and pull requests before planning.
2. **One agent per game folder at a time.** If the other agent has an unmerged branch touching the same game, stop and tell Andy.
3. **Never push to `main`.** Work on `antigravity/<game>-<topic>` or `claude/<game>-<topic>` and open a pull request. Andy merges.
4. **One game or topic per pull request.** Don't fix, reformat, rename or modernize anything outside the request. List what you noticed in the pull request instead.
5. **Go easy on shared files:** `index.html`, `sw.js`, `manifest.webmanifest`, `build.sh`, `_headers`, `wrangler.jsonc`, `README.md`, `AGENTS.md`. Make the smallest edit that works.
6. **Don't undo the other agent's work** because you would have done it differently. If it looks wrong, ask Andy.
7. **Sign your work.** Commit with the author name `Antigravity` or `Claude`.
8. **Record lasting decisions.** When Andy settles something the other agent could undo by accident, add a line under "Settled decisions" in the same pull request.

Commit titles: `Game Name: what changed`, e.g. `Farkle: combo list that lights up with the roll`. Add a short plain-language body when the reason isn't obvious. Never force-push or rewrite shared history.

## Where to edit

Six games have **generated** `index.html` files. Edit the source, rebuild, and commit both together. Never hand-edit the generated file; the next build erases it.

| Game | Edit | Rebuild |
| --- | --- | --- |
| `ace-catraz/` | `ace-catraz/src/` | `cd ace-catraz && sh build.sh` |
| `dice-throne/` | `dice-throne/src/` | `python3 dice-throne/src/build.py` |
| `wild-solo/` | `wild-solo/source/src/` | `cd wild-solo/source && node build.js && cp dist/pwa/* ..` |
| `bang/` | `bang/src/` | `node bang/build.mjs` |
| `80s-vs-evil/` | `80s-vs-evil/src/` | `node 80s-vs-evil/build.mjs` |
| `dungeon-pages/` | `dungeon-pages/src/` | `node dungeon-pages/build.mjs` |
| `roll-for-it/` | `roll-for-it/index.html` | none |
| `farkle/` | `farkle/index.html` | none |
| landing page | root `index.html` | none |

- If a generated file has a merge conflict, resolve the source and rebuild.
- Never commit `dist/`.
- Got Five! lives in `reuter/gotfive`. This repo only links to it.

## Offline and updates

All games share one web address, so careless names let one game break another.

- **Caches:** each `sw.js` deletes only caches with its own prefix: `landing-`, `ace-`, `wild-solo-`, `rfi-`, `farkle-`, `dice-throne-`, `bang-`, `80s-vs-evil-`, `dungeon-pages-`. New games get a new, unique prefix.
- **Storage:** every `localStorage` key starts with the game's own prefix (`ace.`, `sw-`, `rfi-`, `farkle-`, `dt-`, `bang-`, `80s-`, `dp-`; `sg-` is the landing page). Never call `localStorage.clear()`. Wrap reads and writes in `try/catch`.
- **Saved data:** don't lose players' saves, settings or high scores. If the format changes, migrate the old data.
- **Keep the redirect handling** in each `sw.js` (`clean`, the `redirected` checks). Without it, installed games fail to open.
- **Cache version:** bump the number in `CACHE` when you change a service worker or its file list.
- **Wild Solo is cache-first.** Its rebuilt `sw.js` must ship with every change, or installed copies never update. The other games check the network first.
- **Paths stay relative** (`./`, `../`), including manifest `id`, `start_url` and `scope`. Don't change an existing manifest `id`; it can break installed apps.
- **Fonts:** embed them in the page, with the licence noted, as Farkle and Bang! do. No new external requests.

## Sign-in

Since 01/02/2027 the live site has a login in front of it (Cloudflare Access, set up by Andy in the Cloudflare dashboard, not in this repo). Players sign in once online; after that the games still play offline.

- **Don't touch the login.** It lives in Cloudflare, not in the code. Don't remove it, work around it, or add code, links or instructions that assume the site is open to anyone.
- **You can't open the live site.** It needs Andy's sign-in. Test locally instead: `sh build.sh`, then serve `dist/` (for example `python3 -m http.server 8000 -d dist`) and open `http://localhost:8000/`. The login doesn't apply there.
- **Pages load from the network first** (Wild Solo aside) so an expired sign-in can send players to the login page. Keep it that way, and keep the redirect handling: the login page arrives as a redirect and must never be cached in place of a game.
- **New games** start from Farkle's `sw.js`, which already does both. A first visit has to be online and signed in before a game can be installed or played offline.

## Look and feel

- Light mode by default with a dark switch. New games save the choice under their own key and fall back to `sg-theme`, as Dice Throne does. Ace-catraz and Wild Solo have no switch; don't add one unasked.
- Each game keeps its own visual style. Don't unify them.
- Design for a phone first (about 360 to 430 px wide), then check desktop. No sideways page scrolling. Comfortable touch targets, about 44 px.
- Respect `prefers-reduced-motion`, label icon-only buttons, and never rely on colour alone.
- Keep on-screen text short and plain. If a change affects how to play, update the in-game rules too.

## Settled decisions

Don't reverse these unless Andy asks.

- **Site:** behind a login (Cloudflare Access) since 01/02/2027, replacing the earlier open-to-anyone setup. Only Andy changes who can sign in. The games must still play offline once opened.
- **Roll For It!:** no die is auto-selected after rolling, placing or undoing. The dice tray sits under the cards, not pinned to the bottom. Dice are centred in rows of 3. Phones show every player's score at once.
- **Farkle:** solo, 10 rounds, top 10 with 3-letter initials saved on the device.
- **Dice Throne:** gritty, dark-inked comic-book look, not cartoonish. Fanned hand instead of a scrolling row. Phase tracker pinned to the top. Dice changes show a preview with back and cancel.
- **Wild Solo:** Easy, Medium, Hard and Unpredictable opponents. No score tracking between games. Its look is inspired by the original, not copied.
- **Bang!:** offline solo against bots comes first; online multiplayer with turns taken any time comes later and needs Andy's go-ahead. The 3 extra characters stay an on/off option.
- **The 80s vs Evil:** display title is "The 80s vs Evil". 80s VHS / retro comic-zine look with original SVG art (no copied PDF art). Modular content structure starting with The Weird Guy vs Wolfman. Mid-turn undo (resets on dice rolls), auto-saved active runs, local Top 10 scores, and in-game rules/glossary. Mobile layout: topbar (including Undo) and resource HUD stay sticky on scroll; rolled dice tray sits above the map; no horizontal scrolling anywhere on mobile (maps fit viewport width and Final Showdown stacks Card A over Card B on phones). Mix & Match: Heroes, Bosses, and Trap cards mix freely; each Location Set keeps its 3 starting locations, Allies, Final Showdown map, and Stories card bundled together. Rulings: Wolfman can be defeated by either 8 damage or Silver Shavings; The Reporter may claim any unclaimed Story reward (+5 pts); The Popular Girl may spend a Song to absorb 1 damage or as Focus; Crossbow works on Good or Evil dice.
- **Dungeon Pages:** Illuminated Parchment & Ink look (warm parchment light mode, torchlit stone-dungeon dark mode) with original SVG art (no copied PDF art). Core Set + Year-Long Adventure Batches 1–3 (Weeks 1–18) ship 24 Heroes and 24 Regions (120 dungeons) with full Hero × Region Mix & Match (576 combinations), modularly structured in per-batch content files (`content-yla-*.js`) for remaining Year-Long batches and Overland sheets. Scalable Hero & Region picker with pack/character filter chips, live search, official-sheet pairing helper, and phone tabs / tablet side-by-side panes. Mid-turn undo (resets on dice rolls), auto-saved active runs, local Top 10 XP scores, and in-game rules/glossary. Adaptive phone & tablet layout: sticky topbar/HUD and dice tray above the map on phones (zero horizontal page scrolling, plus Full/West/East wing toggle for wide Boss dungeons); side-by-side open quest sheet (map + dice + monsters left, sticky Hero sheet right) on tablets and desktop.
- **Ace-catraz:** `?demo` and `?tour` stay working and unadvertised. Contact address is games@serwatuk.ca.

## Adding a game

Agree on rules, player modes and look with Andy before writing code. Then:

1. Create `<game>/` with `index.html`, `sw.js`, `manifest.webmanifest`, `icon-192.png`, `icon-512.png` and `icon-maskable-512.png`. Start from Farkle's `sw.js` and manifest.
2. Add the folder and its files to `build.sh`. Anything not listed there isn't published.
3. Add a card to the root `index.html`, matching the existing ones.
4. Add its icon to `OWN` in the root `sw.js` and bump `landing-vN`.
5. Add it to the description in the root `manifest.webmanifest` and to the README table.
6. Put larger games in `src/` with a one-command build, and keep rules code separate from interface code so it can be tested without a browser.

## Before opening a pull request

Run the checks for the game you changed, then `sh build.sh`.

| Game | Check |
| --- | --- |
| Ace-catraz | `cd ace-catraz && node src/sim.js 20` |
| Dice Throne | `node dice-throne/src/selftest.js` (read the output: it exits normally even when it prints `ERR` or `runaway`) |
| Wild Solo | `node wild-solo/source/test/engine.test.js`, then `editions.test.js` and `editions2.test.js` |
| Bang! | `node bang/test/rules.test.mjs`, then `node bang/test/sim.mjs 500` |
| The 80s vs Evil | `node --test 80s-vs-evil/test/rules.test.mjs`, then `node 80s-vs-evil/test/sim.mjs 500` |
| Dungeon Pages | `node --test dungeon-pages/test/rules.test.mjs`, then `node dungeon-pages/test/sim.mjs 500` |
| Roll For It!, Farkle | No automated tests. Play a full game. |

Then, in a browser at phone width (locally, as "Sign-in" describes), play the changed part, check light and dark, look for console errors, and reload offline.

In the pull request, say what changed, how to try it, what you tested, and what you did **not** test. Never claim a check you didn't run.

## Public repo

Don't commit passwords, keys, personal details, or photos and scans of published rulebooks, boards or cards. Don't copy artwork or logos from published games.
