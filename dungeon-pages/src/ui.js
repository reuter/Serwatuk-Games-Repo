// Interactive Illuminated Parchment & Ink UI for Dungeon Pages.
// Adaptive phone-first + tablet side-by-side "open quest sheet" layout,
// auto-saved run, mid-turn Undo, Top 10 local scores, and Rules & Icon Glossary.

import {
  HEROES,
  HERO_LIST,
  REGIONS,
  REGION_LIST,
  RANGE_META,
  ITEMS_META,
  parseDungeonGrid,
} from './content.js';
import {
  createGame,
  migrateState,
  canEnterDungeon,
  enterDungeon,
  rollDice,
  resolveMonsterAttacks,
  resolvePending,
  activateDieOnCell,
  useCoin,
  useHealthPotion,
  useIntellectPotion,
  useStrengthPotion,
  useSpeedPotion,
  usePoisonPotion,
  useHeroAbility,
  useRelic,
  useWeaponReroll,
  useWeaponSplit,
  useXpReroll,
  chooseReward,
  getHero,
  getRegion,
  getWeaponDef,
  getRelicDef,
  getRelicBaseId,
  findUnlockedRelicByBase,
  getMonsterDef,
  getMonsterById,
  getItemById,
  getLeverById,
  getHealthSummary,
  getMonsterDefValue,
  getEffectiveWeaponRange,
  getValidTargets,
  getAllOpenTargets,
  getAdjacentToMarkedTargets,
  getPoisonPotionTargets,
  getLuckyHelmTargets,
  getWyrmEggTargets,
  getForceMarkTargets,
  getChalkTargets,
  getOpenRockChutes,
  getUnbridgedChasms,
  getOpenUnderwaterCells,
  getCursedOrbColumns,
  getSwarmingNestTargets,
  hasDoublesInPool,
  getCompletedColumns,
  getEligibleRewards,
  getAvailableDamageMitigationRelics,
  getFairyEligibleItems,
  countUnmarkedTraps,
  hasComboDiceInPool,
  previewMonsterAttacks,
  previewPlacement,
  concedeDungeon,
  undo,
  canUndo,
  DIRS_ORTHO,
  isCellNormallyMarkable,
  getCell,
} from './engine.js';
import {
  dieFaceSvg,
  rangeArt,
  itemArt,
  tileArt,
  monsterArt,
  heroPortraitSvg,
  uiIcon,
} from './art.js';

const SAVE_KEY = 'dp-save-v1';
const SCORES_KEY = 'dp-scores-v1';
const THEME_KEY = 'dp-theme';

// --- Local Storage Helpers ---
function lsGet(key) {
  try {
    return localStorage.getItem(key);
  } catch (e) {
    return null;
  }
}
function lsSet(key, val) {
  try {
    localStorage.setItem(key, val);
  } catch (e) {
    // Ignore storage quota/privacy errors
  }
}
function lsRemove(key) {
  try {
    localStorage.removeItem(key);
  } catch (e) {}
}

function loadSavedGame() {
  const raw = lsGet(SAVE_KEY);
  if (!raw) return null;
  try {
    const obj = JSON.parse(raw);
    if (obj && obj.version === 1 && HEROES[obj.heroId] && REGIONS[obj.regionId]) {
      return migrateState(obj);
    }
  } catch (e) {}
  return null;
}

function saveGame(state) {
  if (!state) return;
  if (state.phase === 'victory' || state.phase === 'defeat') {
    lsRemove(SAVE_KEY);
    return;
  }
  lsSet(SAVE_KEY, JSON.stringify(state));
}

function loadScores() {
  const raw = lsGet(SCORES_KEY);
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch (e) {
    return [];
  }
}

function saveScore(entry) {
  const list = loadScores();
  list.push(entry);
  list.sort((a, b) => b.xp - a.xp || b.ts - a.ts);
  const top = list.slice(0, 10);
  lsSet(SCORES_KEY, JSON.stringify(top));
  return top;
}

// --- UI View State ---
const ui = {
  screen: 'home', // 'home' | 'play'
  setupHeroId: 'zafinn',
  setupRegionId: 'highmount',
  setupTab: 'hero', // 'hero' | 'region' (phone switcher)
  heroPack: 'all', // 'all' | 'core' | 'yla'
  heroChar: 'all',
  heroQuery: '',
  regionPack: 'all', // 'all' | 'core' | 'yla'
  regionQuery: '',
  state: null,
  selectedDieId: null,
  armed: null, // null | { kind: 'key'|'teleport'|'poison'|'magic'|'crystal'|'missile'|'final_strike'|'steam_boots'|'cursed_statue', relicId?, val? }
  tritusDieId: null,
  mobileTab: 'hero', // 'hero' | 'monsters' | 'log'
  bossWing: 'full', // 'full' | 'west' | 'east'
  scoreSubmitted: false,
  modal: null,
};

const root = document.getElementById('root');
const dlg = document.getElementById('dlg');

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getTheme() {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const meta = document.querySelector('meta[name=theme-color]');
  if (meta) meta.content = theme === 'dark' ? '#151210' : '#f2ead9';
  lsSet(THEME_KEY, theme);
  render();
}

function setState(newState) {
  ui.state = newState;
  ui.armed = null;
  ui.tritusDieId = null;
  syncSelectedDie();
  saveGame(newState);
  render();
}

function syncSelectedDie() {
  const s = ui.state;
  if (!s || !s.dice) {
    ui.selectedDieId = null;
    return;
  }
  const unused = s.dice.filter((d) => d.status === 'unused');
  if (!unused.some((d) => d.id === ui.selectedDieId)) {
    ui.selectedDieId = unused.length ? unused[0].id : null;
  }
}

// --- Sequential Chain Preview (for subtle gold highlight from Door) ---
function computeSequentialReachFromDoor(dungeon) {
  const reached = new Set();
  if (!dungeon || !dungeon.door) return reached;
  if (getCell(dungeon, dungeon.door.r, dungeon.door.c)?.crushed) return reached;
  const q = [];
  for (const [dr, dc] of DIRS_ORTHO) {
    const nb = getCell(dungeon, dungeon.door.r + dr, dungeon.door.c + dc);
    if (nb && nb.mark !== null && !nb.crushed) {
      const k = `${nb.r},${nb.c}`;
      if (!reached.has(k)) {
        reached.add(k);
        q.push(nb);
      }
    }
  }
  const portalMembers = (pts) => {
    const arr = [];
    const set = new Set();
    for (const pt of pts) {
      for (const [dr, dc] of DIRS_ORTHO) {
        const nb = getCell(dungeon, pt.r + dr, pt.c + dc);
        if (nb && nb.mark !== null && !nb.crushed) {
          const k = `${nb.r},${nb.c}`;
          if (!set.has(k)) {
            set.add(k);
            arr.push(nb);
          }
        }
      }
    }
    return { arr, set };
  };
  const stGrp = portalMembers(dungeon.stairs || []);
  const tnGrp = portalMembers(dungeon.tunnels || []);

  while (q.length > 0) {
    const cur = q.shift();
    const curKey = `${cur.r},${cur.c}`;
    const cands = [];
    for (const [dr, dc] of DIRS_ORTHO) {
      const nb = getCell(dungeon, cur.r + dr, cur.c + dc);
      if (nb && nb.mark !== null && !nb.crushed) cands.push(nb);
    }
    if (stGrp.set.has(curKey)) cands.push(...stGrp.arr);
    if (tnGrp.set.has(curKey)) cands.push(...tnGrp.arr);
    for (const nb of cands) {
      const nk = `${nb.r},${nb.c}`;
      if (!reached.has(nk) && (cur.wild || nb.wild || Math.abs(nb.mark - cur.mark) <= 1)) {
        reached.add(nk);
        q.push(nb);
      }
    }
  }
  return reached;
}

// --- Modal Control ---
function openModal(html) {
  dlg.innerHTML = html;
  if (!dlg.open) dlg.showModal();
}

function closeModal() {
  if (dlg.open) dlg.close();
  ui.modal = null;
}

dlg.addEventListener('click', (e) => {
  if (e.target === dlg) closeModal();
});

// --- Render Topbar & HUD ---
function renderStickyChrome() {
  const dark = getTheme() === 'dark';
  const s = ui.state;
  const inPlay = ui.screen === 'play' && s;
  const hero = inPlay ? getHero(s) : null;
  const region = inPlay ? getRegion(s) : null;

  let hudHtml = '';
  if (inPlay) {
    const hp = getHealthSummary(s);
    const canPopHp = s.items.health_potion > 0 && hp.nextLockedIdx !== -1 && s.phase !== 'victory' && s.phase !== 'defeat';
    const ipCount = s.items.intellect_potion || 0;
    const showIp = ipCount > 0 || Boolean(s.dungeon?.items?.some((it) => it.kind === 'intellect_potion'));
    const canPopIp = ipCount > 0 && s.phase !== 'victory' && s.phase !== 'defeat';
    const spCount = s.items.speed_potion || 0;
    const showSp = spCount > 0 || Boolean(s.dungeon?.items?.some((it) => it.kind === 'speed_potion'));
    const strCount = s.items.strength_potion || 0;
    const showStr = strCount > 0 || Boolean(s.dungeon?.items?.some((it) => it.kind === 'strength_potion'));
    const canPopStr = strCount > 0 && Boolean(s.dungeon) && !s.dungeon.strengthBreak && s.phase !== 'victory' && s.phase !== 'defeat';
    const inExplore = s.phase === 'explore' && s.turn.pending.length === 0;
    const armKey = ui.armed?.kind === 'key';
    const armTp = ui.armed?.kind === 'teleport';
    const armPp = ui.armed?.kind === 'poison';
    const armSp = ui.armed?.kind === 'speed_pot';
    const breakVal = Math.min(s.breakMinVal || 99, s.dungeon?.strengthBreak ? 5 : 99);

    hudHtml = `
      <div class="hud-strip" aria-label="Hero status and inventory">
        <span class="hud-pill hp" title="Remaining Health / Unlocked Max">
          ${uiIcon('heart')} ${hp.remaining}/${hp.unlockedTotal}
        </span>
        <span class="hud-pill xp" title="Experience Points">
          ${uiIcon('star')} ${s.xp} XP
        </span>
        <span class="hud-pill" title="Good Dice &amp; Passive Bonuses">
          🎲 ${s.goodDiceCount} Good${s.rangeBonus ? ` · +${s.rangeBonus} Rng` : ''}${s.tactics ? ' · -1 DEF' : ''}${breakVal < 99 ? ` · Break ${breakVal}+` : ''}
        </span>
        <span class="hud-pill" title="Gold Coins (+1/-1 on any die)">
          ${itemArt('coin', 1)} ${s.items.coin}
        </span>
        <button class="hud-pill btn-pill ${armKey ? 'armed' : ''}" data-act="arm-key" ${!inExplore || s.items.key <= 0 ? 'disabled' : ''} title="Use Key on a Locked Door">
          ${itemArt('key')} ${s.items.key}
        </button>
        <button class="hud-pill btn-pill" data-act="use-hp" ${!canPopHp ? 'disabled' : ''} title="Use Health Potion to unlock next Health group">
          ${itemArt('health_potion')} ${s.items.health_potion}
        </button>
        <button class="hud-pill btn-pill ${armPp ? 'armed' : ''}" data-act="arm-poison" ${!inExplore || s.items.poison_potion <= 0 ? 'disabled' : ''} title="Use Poison Potion: mark a 4 adjacent">
          ${itemArt('poison_potion')} ${s.items.poison_potion}
        </button>
        <button class="hud-pill btn-pill ${armTp ? 'armed' : ''}" data-act="arm-teleport" ${!inExplore || s.items.teleport_potion <= 0 ? 'disabled' : ''} title="Use Teleport Potion: mark a Wall or Locked Door">
          ${itemArt('teleport_potion')} ${s.items.teleport_potion}
        </button>
        ${showIp ? `
          <button class="hud-pill btn-pill" data-act="use-ip" ${!canPopIp ? 'disabled' : ''} title="Use Intellect Potion: gain +2 XP immediately">
            ${itemArt('intellect_potion')} ${ipCount}
          </button>
        ` : ''}
        ${showSp ? `
          <button class="hud-pill btn-pill ${armSp ? 'armed' : ''}" data-act="arm-speed" ${!inExplore || spCount <= 0 ? 'disabled' : ''} title="Use Speed Potion: mark a 1, 2, or 3 anywhere in this dungeon">
            ${itemArt('speed_potion')} ${spCount}
          </button>
        ` : ''}
        ${showStr ? `
          <button class="hud-pill btn-pill" data-act="use-strp" ${!canPopStr ? 'disabled' : ''} title="Use Strength Potion: gain Break 5+ for this dungeon">
            ${itemArt('strength_potion')} ${strCount}
          </button>
        ` : ''}
      </div>
    `;
  }

  return `
    <div class="sticky-chrome">
      <div class="topbar">
        ${inPlay
          ? `<button class="btn btn-sm btn-ghost" data-act="go-home" aria-label="Setup and Hero Select" style="padding:5px 9px">← <span class="desktop-only">Sheet</span></button>`
          : `<a class="btn btn-sm btn-ghost" href="../" aria-label="Back to Serwatuk Games" style="padding:5px 9px">← Games</a>`}
        <div class="brand">
          <div>
            <div class="brand-title">${inPlay ? `${esc(hero.name)} · ${esc(region.name)}` : 'Dungeon Pages'}</div>
            ${inPlay ? `<div class="brand-sub">${esc(hero.title)}${s.dungeon ? ` — ${esc(s.dungeon.name)}` : ' — Choose Dungeon'}</div>` : `<div class="brand-sub">${HERO_LIST.length} Heroes · ${REGION_LIST.length} Regions · Mix &amp; Match</div>`}
          </div>
        </div>
        ${inPlay ? `<button class="btn btn-ico btn-ghost" data-act="undo" ${!canUndo(s) ? 'disabled' : ''} aria-label="Undo last action" title="Undo (resets on dice roll)">${uiIcon('undo')}</button>` : ''}
        <button class="btn btn-ico btn-ghost" data-act="open-rules" aria-label="Rules and Icon Glossary" title="Rules &amp; Glossary">${uiIcon('book')}</button>
        <button class="btn btn-ico btn-ghost" data-act="open-scores" aria-label="High Scores" title="Top 10 Scores">${uiIcon('trophy')}</button>
        <button class="btn btn-ico btn-ghost" data-act="toggle-theme" aria-label="${dark ? 'Switch to light parchment mode' : 'Switch to dark dungeon mode'}" title="Toggle theme">${dark ? '☀️' : '🌙'}</button>
      </div>
      ${hudHtml}
    </div>
  `;
}

// --- Scalable Hero & Region Filtering Helpers ---
function packTag(obj) {
  return obj.pack === 'yla' ? `Wk ${obj.week}` : 'Core';
}

function getFilteredHeroes() {
  const q = ui.heroQuery.trim().toLowerCase();
  return HERO_LIST.filter((hId) => {
    const h = HEROES[hId];
    if (ui.heroPack !== 'all' && h.pack !== ui.heroPack) return false;
    if (ui.heroChar !== 'all' && h.character !== ui.heroChar) return false;
    if (!q) return true;
    const hay = `${h.name} ${h.title} ${h.character} ${h.ability.name} ${h.ability.desc} ${h.pack === 'yla' ? `week ${h.week} wk ${h.week}` : 'core'}`.toLowerCase();
    return hay.includes(q);
  });
}

function getFilteredRegions() {
  const q = ui.regionQuery.trim().toLowerCase();
  return REGION_LIST.filter((rId) => {
    const r = REGIONS[rId];
    if (ui.regionPack !== 'all' && r.pack !== ui.regionPack) return false;
    if (!q) return true;
    const hay = `${r.name} ${r.subtitle} ${r.monsters.boss.name} ${r.monsters.m1.name} ${r.monsters.m2.name} ${r.trap.name} ${r.bossRule?.title || ''} ${r.pack === 'yla' ? `week ${r.week} wk ${r.week}` : 'core'}`.toLowerCase();
    return hay.includes(q);
  });
}

function renderHeroListItems(ids) {
  if (ids.length === 0) {
    return `<div style="padding:18px;text-align:center;color:var(--mute);font-size:13.5px">No heroes match those filters.</div>`;
  }
  return ids.map((hId) => {
    const h = HEROES[hId];
    const selected = hId === ui.setupHeroId;
    const totalHp = h.healthGroups.reduce((a, b) => a + b, 0);
    return `
      <button class="pick-card ${selected ? 'selected' : ''}" data-act="pick-hero" data-id="${hId}" aria-pressed="${selected}">
        ${heroPortraitSvg(hId)}
        <div style="flex:1;min-width:0">
          <div class="pick-card-top">
            <h4>${esc(h.name)}, <span style="font-weight:600">${esc(h.title)}</span></h4>
            <span class="badge ${h.pack === 'yla' ? 'badge-plum' : 'badge-gold'}">${esc(packTag(h))}</span>
          </div>
          <div class="sub">${h.healthGroups[0]}/${totalHp} HP · ${esc(h.weapons[0].name)}</div>
          <div class="desc"><strong>${esc(h.ability.name)}:</strong> ${esc(h.ability.desc)}</div>
        </div>
      </button>
    `;
  }).join('');
}

function renderRegionListItems(ids) {
  if (ids.length === 0) {
    return `<div style="padding:18px;text-align:center;color:var(--mute);font-size:13.5px">No regions match those filters.</div>`;
  }
  return ids.map((rId) => {
    const r = REGIONS[rId];
    const selected = rId === ui.setupRegionId;
    return `
      <button class="pick-card ${selected ? 'selected' : ''}" data-act="pick-region" data-id="${rId}" aria-pressed="${selected}">
        <div style="width:42px;height:42px;flex:none;display:grid;place-items:center;border-radius:8px;background:var(--sheet);border:1.5px solid var(--line)">
          ${monsterArt(r.monsters.boss.id)}
        </div>
        <div style="flex:1;min-width:0">
          <div class="pick-card-top">
            <h4>${esc(r.name)}</h4>
            <span class="badge ${r.pack === 'yla' ? 'badge-plum' : 'badge-gold'}">${esc(packTag(r))}</span>
          </div>
          <div class="sub">Boss: ${esc(r.monsters.boss.name)} · Trap: ${esc(r.trap.name)}</div>
          <div class="desc">${r.bossRule ? `<strong>${esc(r.bossRule.title)}:</strong> ` : ''}${esc(r.subtitle)}</div>
        </div>
      </button>
    `;
  }).join('');
}

// --- Render Home / Mix & Match Screen ---
function renderHome() {
  const saved = loadSavedGame();
  const selHero = HEROES[ui.setupHeroId] || HEROES[HERO_LIST[0]];
  const selRegion = REGIONS[ui.setupRegionId] || REGIONS[REGION_LIST[0]];
  const isDefaultPair = selHero.defaultRegion === selRegion.id;
  const selHeroHp = selHero.healthGroups.reduce((a, b) => a + b, 0);

  const filteredHeroes = getFilteredHeroes();
  const filteredRegions = getFilteredRegions();
  const allChars = [...new Set(HERO_LIST.map((id) => HEROES[id].character))].sort();

  const resumeHtml = saved
    ? `
      <div class="sheet" style="margin-bottom:10px;border-color:var(--emerald);background:var(--emerald-soft)">
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px">
          <div>
            <div style="font-weight:800;font-family:var(--font-display);font-size:16px">Resume Active Quest</div>
            <div style="font-size:13px;color:var(--mute)">
              ${esc(HEROES[saved.heroId].name)} (${esc(HEROES[saved.heroId].title)}) in ${esc(REGIONS[saved.regionId].name)} ·
              ${saved.xp} XP · ${Object.keys(saved.completedDungeons || {}).length}/5 Dungeons
              ${saved.dungeon ? `· Inside ${esc(saved.dungeon.name)}` : ''}
            </div>
          </div>
          <div style="display:flex;gap:8px">
            <button class="btn btn-emerald" data-act="resume-save">Continue Quest</button>
          </div>
        </div>
      </div>
    `
    : '';

  return `
    ${renderStickyChrome()}
    <section class="hero-banner">
      <h1>Dungeon Pages</h1>
      <p>Tactical solo roll-and-write dungeon crawl. Clear 4 minor dungeons to level up, then conquer the Boss. Mix &amp; match ${HERO_LIST.length} Heroes across ${REGION_LIST.length} Regions (${REGION_LIST.length * 5} dungeons)!</p>
    </section>
    ${resumeHtml}

    <div class="matchup-bar" aria-label="Selected hero and dungeon matchup">
      <div class="matchup-pair">
        <div class="matchup-side">
          ${heroPortraitSvg(selHero.id)}
          <div style="flex:1;min-width:0">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
              <strong style="font-family:var(--font-display);font-size:15.5px">${esc(selHero.name)}</strong>
              <span style="font-size:12.5px;color:var(--mute);font-weight:600">${esc(selHero.title)}</span>
              <span class="badge ${selHero.pack === 'yla' ? 'badge-plum' : 'badge-gold'}">${esc(packTag(selHero))}</span>
            </div>
            <div style="font-size:12px;color:var(--mute);margin-top:2px">
              ${selHero.healthGroups[0]}/${selHeroHp} HP · Starter: ${esc(selHero.weapons[0].name)}
            </div>
            <div style="font-size:12px;margin-top:2px"><strong>${esc(selHero.ability.name)}:</strong> ${esc(selHero.ability.desc)}</div>
          </div>
        </div>
        <div class="matchup-side">
          <div class="matchup-boss-ico">${monsterArt(selRegion.monsters.boss.id)}</div>
          <div style="flex:1;min-width:0">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
              <strong style="font-family:var(--font-display);font-size:15.5px">${esc(selRegion.name)}</strong>
              <span class="badge ${selRegion.pack === 'yla' ? 'badge-plum' : 'badge-gold'}">${esc(packTag(selRegion))}</span>
            </div>
            <div style="font-size:12px;color:var(--mute);margin-top:2px">
              Boss: ${esc(selRegion.monsters.boss.name)} · Trap: ${esc(selRegion.trap.name)}
            </div>
            <div style="font-size:12px;margin-top:2px">${selRegion.bossRule ? `<strong>${esc(selRegion.bossRule.title)}:</strong> ` : ''}${esc(selRegion.subtitle)}</div>
          </div>
        </div>
      </div>
      <div class="matchup-actions">
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
          ${isDefaultPair
            ? `<span class="badge badge-gold">Official Sheet Pairing</span>`
            : `<span class="badge badge-plum">Mix &amp; Match</span>
               <button class="btn btn-xs btn-ghost" data-act="match-pair" title="Pair this Hero with their official Region">Match Sheet Pair</button>`}
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:8px">
          <button class="btn btn-sm btn-ghost" data-act="random-mix">🎲 Random Mix</button>
          <button class="btn btn-primary" data-act="start-game">Embark on Quest →</button>
        </div>
      </div>
    </div>

    <div class="setup-tabs" role="tablist" aria-label="Choose Hero or Region">
      <button class="setup-tab ${ui.setupTab === 'hero' ? 'active' : ''}" data-act="setup-tab" data-tab="hero" role="tab" aria-selected="${ui.setupTab === 'hero'}">
        1. Hero (${HERO_LIST.length})
      </button>
      <button class="setup-tab ${ui.setupTab === 'region' ? 'active' : ''}" data-act="setup-tab" data-tab="region" role="tab" aria-selected="${ui.setupTab === 'region'}">
        2. Region (${REGION_LIST.length})
      </button>
    </div>

    <div class="setup-grid">
      <div class="sheet setup-pane ${ui.setupTab !== 'hero' ? 'mobile-hidden' : ''}">
        <div class="sheet-hdr">
          <h2>1. Choose Hero</h2>
          <span class="badge badge-cobalt" id="heroCount">${filteredHeroes.length}/${HERO_LIST.length}</span>
        </div>
        <div class="filter-controls">
          <input id="heroSearch" class="search-input" type="search" placeholder="Search hero, title, week, or ability…" value="${esc(ui.heroQuery)}" aria-label="Search heroes">
          <div class="chip-row" role="group" aria-label="Filter heroes by pack">
            <button class="filter-chip ${ui.heroPack === 'all' ? 'active' : ''}" data-act="hero-pack" data-val="all">All Packs</button>
            <button class="filter-chip ${ui.heroPack === 'core' ? 'active' : ''}" data-act="hero-pack" data-val="core">Core Set</button>
            <button class="filter-chip ${ui.heroPack === 'yla' ? 'active' : ''}" data-act="hero-pack" data-val="yla">Year-Long</button>
          </div>
          <div class="chip-row" role="group" aria-label="Filter heroes by character">
            <button class="filter-chip ${ui.heroChar === 'all' ? 'active' : ''}" data-act="hero-char" data-val="all">All Heroes</button>
            ${allChars.map((ch) => `<button class="filter-chip ${ui.heroChar === ch ? 'active' : ''}" data-act="hero-char" data-val="${esc(ch)}">${esc(ch)}</button>`).join('')}
          </div>
        </div>
        <div class="pick-scroll" id="heroList">${renderHeroListItems(filteredHeroes)}</div>
      </div>

      <div class="sheet setup-pane ${ui.setupTab !== 'region' ? 'mobile-hidden' : ''}">
        <div class="sheet-hdr">
          <h2>2. Choose Dungeon Region</h2>
          <span class="badge badge-crimson" id="regionCount">${filteredRegions.length}/${REGION_LIST.length}</span>
        </div>
        <div class="filter-controls">
          <input id="regionSearch" class="search-input" type="search" placeholder="Search region, week, boss, monster, or trap…" value="${esc(ui.regionQuery)}" aria-label="Search regions">
          <div class="chip-row" role="group" aria-label="Filter regions by pack">
            <button class="filter-chip ${ui.regionPack === 'all' ? 'active' : ''}" data-act="region-pack" data-val="all">All Packs</button>
            <button class="filter-chip ${ui.regionPack === 'core' ? 'active' : ''}" data-act="region-pack" data-val="core">Core Set</button>
            <button class="filter-chip ${ui.regionPack === 'yla' ? 'active' : ''}" data-act="region-pack" data-val="yla">Year-Long</button>
          </div>
        </div>
        <div class="pick-scroll" id="regionList">${renderRegionListItems(filteredRegions)}</div>
      </div>
    </div>
  `;
}

// --- Render Dungeon Picker ---
function renderDungeonPicker(state) {
  const region = getRegion(state);
  const minors = region.dungeons.filter((d) => !d.isBoss);
  const minorsDone = minors.filter((d) => state.completedDungeons[d.id]).length;

  const lastBanner = state.lastCompletion
    ? `
      <div class="prompt-box" style="margin-bottom:12px">
        <h4>${esc(state.lastCompletion.dungeonName)} Completed!</h4>
        <p>${state.lastCompletion.sequential
          ? `Sequential Path! Earned <strong>+${state.lastCompletion.xpEarned} XP</strong> (${state.lastCompletion.colsCompleted} completed columns + ${state.lastCompletion.monsterXp} monster XP).`
          : `Non-sequential path (0 XP earned, all collected items kept).`}
        </p>
      </div>
    `
    : '';

  const cards = region.dungeons.map((dDef) => {
    const done = state.completedDungeons[dDef.id];
    const unlocked = canEnterDungeon(state, dDef.id);
    const parsed = parseDungeonGrid(dDef, region);

    let miniCells = '';
    for (let r = 0; r < parsed.height; r++) {
      for (let c = 0; c < parsed.width; c++) {
        const cell = parsed.cells[r][c];
        const cls =
          cell.type === 'void' ? 'void' :
          cell.type === 'wall' || cell.type === 'locked' || cell.type === 'combo_lock' || cell.type === 'chasm' ? 'wall' :
          cell.type === 'door' ? 'door' :
          cell.type === 'chest' ? 'chest' :
          cell.type === 'monster' ? 'monster' :
          cell.type === 'trap' ? 'trap' :
          cell.type === 'item' || cell.type === 'lever' ? 'item' : '';
        miniCells += `<span class="mini-cell ${cls}"></span>`;
      }
    }

    const evilBadges = '⬛'.repeat(dDef.evilDice);
    return `
      <button class="dungeon-card ${dDef.isBoss ? 'boss-card' : ''} ${done ? 'done' : ''}" data-act="enter-dungeon" data-id="${dDef.id}" ${!unlocked ? 'disabled' : ''}>
        <div class="dungeon-card-top">
          <h3>${dDef.isBoss ? '👑 ' : ''}${esc(dDef.name)}</h3>
          ${done
            ? `<span class="badge badge-emerald">✓ ${done.sequential ? `+${done.xpEarned} XP` : 'Cleared'}</span>`
            : dDef.isBoss && !unlocked
              ? `<span class="badge badge-crimson">Clear ${4 - minorsDone} more</span>`
              : `<span class="badge">${evilBadges} ${dDef.evilDice} Evil${dDef.evilDice >= 2 ? ' · ✳' : ''}</span>`}
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
          <div class="mini-preview" style="grid-template-columns:repeat(${parsed.width}, 10px)">${miniCells}</div>
          <div style="font-size:12px;color:var(--mute);flex:1;min-width:120px">
            <div>${parsed.monsters.length} Monster${parsed.monsters.length === 1 ? '' : 's'} · ${parsed.items.length} Loot</div>
            ${dDef.isBoss && region.bossRule ? `<div style="margin-top:3px;color:var(--crimson);font-weight:700">${esc(region.bossRule.title)}</div>` : ''}
          </div>
        </div>
      </button>
    `;
  }).join('');

  return `
    ${lastBanner}
    <div class="sheet">
      <div class="sheet-hdr">
        <h2>${esc(region.name)} — Choose Dungeon</h2>
        <span class="badge badge-gold">${minorsDone}/4 Minor Cleared</span>
      </div>
      <p style="margin:0 0 10px;font-size:13.5px;color:var(--mute)">Explore the 4 minor dungeons in any order. Complete all 4 to unlock the Boss Dungeon.</p>
      <div class="dungeon-cards">${cards}</div>
    </div>
  `;
}

// --- Render Reward Choice ---
function renderRewardChoice(state) {
  const elig = getEligibleRewards(state);
  const lc = state.lastCompletion;
  const wCards = elig.weapons.map((w) => `
    <button class="gear-row unlocked" data-act="pick-reward" data-kind="weapon" data-id="${w.id}">
      <div>
        <div class="gear-title">⚔️ ${esc(w.name)} <span class="badge badge-cobalt">${w.xp} XP</span></div>
        <div class="gear-meta">Range ${w.range} · ${esc(RANGE_META[w.dir]?.name || w.dir)}${w.effect ? ` · ${esc(w.effect.label)}` : ''}</div>
      </div>
      <span class="btn btn-xs btn-cobalt">Equip</span>
    </button>
  `).join('');

  const rCards = elig.relics.map((r) => `
    <button class="gear-row unlocked" data-act="pick-reward" data-kind="relic" data-id="${r.id}">
      <div>
        <div class="gear-title">✨ ${esc(r.name)} <span class="badge badge-plum">${r.xp} XP · ${r.charges}⚡</span></div>
        <div class="gear-meta">${esc(r.desc)}</div>
      </div>
      <span class="btn btn-xs btn-plum">Unlock</span>
    </button>
  `).join('');

  return `
    <div class="sheet" style="border-color:var(--gold)">
      <div class="sheet-hdr">
        <h2>Dungeon Complete — Claim 1 Reward!</h2>
        <span class="badge badge-gold">${state.xp} XP Total</span>
      </div>
      ${lc ? `<p style="margin:0 0 10px;font-size:14px">Finished <strong>${esc(lc.dungeonName)}</strong> sequentially for <strong>+${lc.xpEarned} XP</strong> (${lc.colsCompleted} columns + ${lc.monsterXp} monsters).${lc.bonusesUnlocked?.length ? ` Unlocked: <strong>${lc.bonusesUnlocked.map((b) => esc(b.label)).join(', ')}</strong>!` : ''}</p>` : ''}
      <p style="margin:0 0 10px;font-size:13.5px;color:var(--mute)">Choose <strong>one</strong> Weapon or Relic with XP requirement ≤ ${state.xp} XP:</p>
      <div class="gear-list">
        ${wCards}
        ${rCards}
      </div>
      <div style="margin-top:12px;display:flex;justify-content:flex-end">
        <button class="btn btn-sm btn-ghost" data-act="pick-reward" data-kind="skip" data-id="">Skip Reward</button>
      </div>
    </div>
  `;
}

// --- Render Victory / Defeat ---
function renderEndScreen(state) {
  const won = state.phase === 'victory';
  const hero = getHero(state);
  const region = getRegion(state);
  const clearedCount = Object.keys(state.completedDungeons).length;

  const scoreBox = won && !ui.scoreSubmitted
    ? `
      <form id="scoreForm" style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin:14px 0;padding:12px;border-radius:10px;background:var(--gold-soft);border:1.5px solid var(--gold)">
        <label for="initialsIn" style="font-weight:700;font-size:14px">Record Score (${state.xp} XP) — Initials:</label>
        <input id="initialsIn" class="initials-input" maxlength="3" placeholder="AAA" value="AAA" required aria-label="3-letter initials">
        <button type="submit" class="btn btn-gold">Save to Top 10</button>
      </form>
    `
    : won && ui.scoreSubmitted
      ? `<div class="badge badge-emerald" style="margin:10px 0;padding:6px 12px;font-size:13px">✓ Recorded on Top 10 Leaderboard!</div>`
      : '';

  return `
    <div class="sheet" style="border-color:${won ? 'var(--emerald)' : 'var(--crimson)'}">
      <div class="sheet-hdr">
        <h2>${won ? '🏆 Quest Victorious!' : '💀 Quest Ended'}</h2>
        <span class="badge ${won ? 'badge-emerald' : 'badge-crimson'}">${state.xp} XP</span>
      </div>
      <p style="font-size:15px;font-weight:700;margin:0 0 8px">${esc(state.outcomeReason)}</p>
      <p style="font-size:13.5px;color:var(--mute);margin:0 0 12px">
        ${esc(hero.name)} (${esc(hero.title)}) in ${esc(region.name)} · ${clearedCount}/5 Dungeons Cleared
      </p>
      ${scoreBox}
      <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:12px">
        <button class="btn btn-primary" data-act="replay-same">Play Same Pairing Again</button>
        <button class="btn btn-ghost" data-act="go-home">Choose New Hero / Region</button>
        <button class="btn btn-ghost" data-act="open-scores">View Top 10</button>
      </div>
    </div>
  `;
}

// --- Render Pending Prompt Banner ---
function renderPendingPrompt(state) {
  const p = state.turn.pending[0];
  if (!p) return '';

  if (p.type === 'damage_mitigate') {
    const mitigators = getAvailableDamageMitigationRelics(state, p.source);
    const hp = getHealthSummary(state);
    const canPopHp = state.items.health_potion > 0 && hp.nextLockedIdx !== -1;
    const canMaestroCoin = (p.maestroDmg || 0) > 0 && state.items.coin > 0;
    const btns = mitigators
      .map((m) => {
        const label = m.baseId === 'smoke_amulet'
          ? `Use ${esc(m.name)} (Discard Evil & Cancel)`
          : `Use ${esc(m.name)} (Block ${m.block >= 99 ? 'ALL' : m.block})`;
        return `<button class="btn btn-sm btn-plum" data-act="pend-mitigate-relic" data-id="${m.relicId}">${label}</button>`;
      })
      .join('');
    return `
      <div class="prompt-box danger">
        <h4>Incoming Damage: ${p.amount} DMG (${esc(p.source)})</h4>
        <p>Current Health: <strong>${hp.remaining}/${hp.unlockedTotal}</strong>. Spend a defensive Relic${canMaestroCoin ? ', Gold Coin (-2 Maestro DMG),' : ''} or Health Potion, or take the damage.</p>
        <div class="prompt-actions">
          ${canMaestroCoin ? `<button class="btn btn-sm btn-gold" data-act="pend-maestro-coin">Spend 1 Coin (-${Math.min(2, p.maestroDmg)} Maestro DMG)</button>` : ''}
          ${btns}
          ${canPopHp ? `<button class="btn btn-sm btn-emerald" data-act="use-hp">Use Health Potion (+${Math.max(0, state.health.groups[hp.nextLockedIdx].size - (state.health.groups[hp.nextLockedIdx].poisoned || 0))} HP)</button>` : ''}
          <button class="btn btn-sm btn-primary" data-act="pend-mitigate-accept">Take ${p.amount} Damage</button>
        </div>
      </div>
    `;
  }

  if (p.type === 'poison_dart') {
    const unused = state.dice.filter((d) => d.status === 'unused');
    return `
      <div class="prompt-box danger">
        <h4>Poison Dart Triggered!</h4>
        <p>Discard 1 unused die this turn, or take 1 damage.</p>
        <div class="prompt-actions">
          ${unused.map((d) => `<button class="btn btn-sm btn-ghost" data-act="pend-poison-discard" data-id="${d.id}">Discard ${d.kind === 'good' ? 'Good' : 'Evil'} [${d.val}]</button>`).join('')}
          <button class="btn btn-sm btn-primary" data-act="pend-poison-dmg">Take 1 Damage</button>
        </div>
      </div>
    `;
  }

  if (p.type === 'spike_pit') {
    const willHit = p.rolledVal >= 3;
    return `
      <div class="prompt-box ${willHit ? 'danger' : ''}">
        <h4>Spike Pit Reroll: [${p.rolledVal}]</h4>
        <p>${willHit ? 'Result is 3 or more — will deal <strong>2 damage</strong>!' : 'Result is 2 or less — safe!'} ${state.items.coin > 0 ? 'You may spend Gold Coins to modify this roll.' : ''}</p>
        <div class="prompt-actions">
          ${state.items.coin > 0 && p.rolledVal > 1 ? `<button class="btn btn-sm btn-gold" data-act="coin-spike" data-delta="-1">Coin -1 (→${p.rolledVal - 1})</button>` : ''}
          ${state.items.coin > 0 && p.rolledVal < 6 ? `<button class="btn btn-sm btn-gold" data-act="coin-spike" data-delta="1">Coin +1 (→${p.rolledVal + 1})</button>` : ''}
          <button class="btn btn-sm ${willHit ? 'btn-primary' : 'btn-emerald'}" data-act="pend-spike-confirm">${willHit ? 'Take 2 Damage' : 'Dodge Spikes!'}</button>
        </div>
      </div>
    `;
  }

  if (p.type === 'underwater') {
    const unusedGood = state.dice.filter((d) => d.kind === 'good' && d.status === 'unused');
    return `
      <div class="prompt-box">
        <h4>Underwater Trap (${p.r + 1}, ${p.c + 1})</h4>
        <p>Reduce an unused Good Die by 1 (min 1) or take 1 damage before marking [${p.markVal}].</p>
        <div class="prompt-actions">
          ${unusedGood.map((d) => `<button class="btn btn-sm btn-cobalt" data-act="pend-uw-reduce" data-id="${d.id}">Reduce Good [${d.val}→${Math.max(1, d.val - 1)}]</button>`).join('')}
          <button class="btn btn-sm btn-primary" data-act="pend-uw-dmg">Take 1 Damage</button>
        </div>
      </div>
    `;
  }

  if (p.type === 'shifting_tiles' || p.type === 'splatter_plant') {
    return `
      <div class="prompt-box">
        <h4>${p.type === 'splatter_plant' ? 'Splatter Plant Burst!' : 'Shifting Tiles Triggered!'}</h4>
        <p>Tap one of the highlighted adjacent spaces on the map to immediately mark a <strong>[1]</strong>.</p>
      </div>
    `;
  }

  if (p.type === 'sliding_wall') {
    return `
      <div class="prompt-box danger">
        <h4>Sliding Wall Triggered!</h4>
        <p>Tap a highlighted empty adjacent space on the map to seal it with an <strong>[X]</strong> wall.</p>
      </div>
    `;
  }

  if (p.type === 'force_mark') {
    const tgts = getForceMarkTargets(state, p.monsterId, p.val);
    return `
      <div class="prompt-box danger">
        <h4>${esc(p.source)} — Forced Mark [${p.val}]</h4>
        <p>${tgts.length > 0
          ? `Tap a highlighted space diagonal to ${esc(p.source)} or to a [${p.val}] to mark <strong>[${p.val}]</strong>.`
          : p.noDamageOnEmpty ? 'No legal diagonal spaces available.' : 'No legal diagonal spaces available — must take 1 damage.'}</p>
        ${tgts.length === 0 ? `<div class="prompt-actions"><button class="btn btn-sm btn-primary" data-act="pend-force-empty">${p.noDamageOnEmpty ? 'Continue' : 'Take 1 Damage'}</button></div>` : ''}
      </div>
    `;
  }

  if (p.type === 'wyrm_egg') {
    return `
      <div class="prompt-box">
        <h4>Wyrm Egg — ${p.remaining} Free Space${p.remaining === 1 ? '' : 's'} Left</h4>
        <p>Tap any highlighted space within 3 Range to mark a wildcard <strong>Free (★)</strong> space.</p>
        <div class="prompt-actions">
          <button class="btn btn-sm btn-ghost" data-act="pend-skip">Skip Remaining</button>
        </div>
      </div>
    `;
  }

  if (p.type === 'snap_trap_mark') {
    return `
      <div class="prompt-box">
        <h4>Snap Trap Disarmed — Rerolled [${p.val}]!</h4>
        <p>Tap a highlighted space adjacent to Gareth to mark <strong>[${p.val}]</strong>, or take 1 damage.</p>
        <div class="prompt-actions">
          <button class="btn btn-sm btn-primary" data-act="pend-snap-dmg">Take 1 Damage</button>
        </div>
      </div>
    `;
  }

  if (p.type === 'pressure_plate' || p.type === 'vodan_chute') {
    return `
      <div class="prompt-box danger">
        <h4>${p.type === 'vodan_chute' ? 'Vodan, Architect (Evil 1)' : 'Pressure Plate Triggered!'}</h4>
        <p>Tap a highlighted Rock Chute on the map to permanently seal it with an <strong>[X]</strong>.</p>
      </div>
    `;
  }

  if (p.type === 'lever_bridge') {
    return `
      <div class="prompt-box">
        <h4>Lever Activated!</h4>
        <p>Tap any highlighted <strong>Chasm</strong> on the map to build a bridge across it.</p>
      </div>
    `;
  }

  if (p.type === 'area_follow') {
    return `
      <div class="prompt-box">
        <h4>Area Weapon Bonus</h4>
        <p>Tap a highlighted adjacent space to mark a second <strong>[${p.val}]</strong>, or skip.</p>
        <div class="prompt-actions">
          <button class="btn btn-sm btn-ghost" data-act="pend-skip">Skip Area</button>
        </div>
      </div>
    `;
  }

  if (p.type === 'repeat_mark') {
    return `
      <div class="prompt-box">
        <h4>${esc(p.source)} — ${p.remaining} Mark${p.remaining === 1 ? '' : 's'} Left</h4>
        <p>Tap a valid space within range to mark <strong>[${p.val}]</strong>.</p>
        <div class="prompt-actions">
          <button class="btn btn-sm btn-ghost" data-act="pend-skip">Skip Remaining</button>
        </div>
      </div>
    `;
  }

  if (p.type === 'frozen_guardian_discard') {
    const unusedGood = state.dice.filter((d) => d.kind === 'good' && d.status === 'unused');
    return `
      <div class="prompt-box danger">
        <h4>${esc(p.source || 'Frozen Guardian')} — Chilled Touch</h4>
        <p>Choose 1 unused Good Die to discard for this turn.</p>
        <div class="prompt-actions">
          ${unusedGood.map((d) => `<button class="btn btn-sm btn-primary" data-act="pend-frozen-discard" data-id="${d.id}">Discard Good [${d.val}]</button>`).join('')}
        </div>
      </div>
    `;
  }

  if (p.type === 'king_tritus') {
    const unusedGood = state.dice.filter((d) => d.kind === 'good' && d.status === 'unused');
    const uws = getOpenUnderwaterCells(state);
    if (unusedGood.length > 0 && uws.length > 0 && !unusedGood.some((d) => d.id === ui.tritusDieId)) {
      ui.tritusDieId = unusedGood[0].id;
    }
    return `
      <div class="prompt-box danger">
        <h4>King Tritus — Abyssal Curse</h4>
        <p>${unusedGood.length > 0 && uws.length > 0
          ? 'Pick a Good Die below, then tap any highlighted Underwater space on the map — or take 1 extra damage.'
          : 'No Good Die or open Underwater space available — must take 1 extra damage.'}</p>
        <div class="prompt-actions">
          ${unusedGood.length > 0 && uws.length > 0
            ? unusedGood.map((d) => `<button class="btn btn-sm ${ui.tritusDieId === d.id ? 'btn-cobalt' : 'btn-ghost'}" data-act="pick-tritus-die" data-id="${d.id}">Use Good [${d.val}]</button>`).join('')
            : ''}
          <button class="btn btn-sm btn-primary" data-act="pend-tritus-dmg">Take 1 Extra Damage</button>
        </div>
      </div>
    `;
  }

  if (p.type === 'iron_crest') {
    const unused = state.dice.filter((d) => d.status === 'unused');
    return `
      <div class="prompt-box">
        <h4>Iron Crest Triggered (Damaged Enemy)</h4>
        <p>Spend 1 charge to reroll any unused die, or skip.</p>
        <div class="prompt-actions">
          ${unused.map((d) => `<button class="btn btn-sm btn-plum" data-act="pend-iron-reroll" data-id="${d.id}">Reroll ${d.kind} [${d.val}]</button>`).join('')}
          <button class="btn btn-sm btn-ghost" data-act="pend-skip">Skip</button>
        </div>
      </div>
    `;
  }

  if (p.type === 'jade_crest' || p.type === 'scarlet_crest') {
    const usedGood = state.dice.filter((d) => d.kind === 'good' && d.status === 'used');
    const title = p.type === 'jade_crest' ? 'Jade Crest (Monster Defeated)' : 'Scarlet Crest (Coins Gained)';
    return `
      <div class="prompt-box">
        <h4>${title}</h4>
        <p>Spend 1 charge to add a used Good Die back to your pool, or skip.</p>
        <div class="prompt-actions">
          ${usedGood.map((d) => `<button class="btn btn-sm btn-plum" data-act="pend-crest-return" data-id="${d.id}">Return Good [${d.val}]</button>`).join('')}
          <button class="btn btn-sm btn-ghost" data-act="pend-skip">Skip</button>
        </div>
      </div>
    `;
  }

  if (p.type === 'ivory_crest') {
    const unusedGood = state.dice.filter((d) => d.kind === 'good' && d.status === 'unused');
    return `
      <div class="prompt-box">
        <h4>Ivory Crest (Took Damage)</h4>
        <p>Spend 1 charge &amp; sacrifice an unused Good Die to mark its value twice, or skip.</p>
        <div class="prompt-actions">
          ${unusedGood.map((d) => `<button class="btn btn-sm btn-plum" data-act="pend-ivory-use" data-id="${d.id}">Sacrifice Good [${d.val}] → Mark Twice</button>`).join('')}
          <button class="btn btn-sm btn-ghost" data-act="pend-skip">Skip</button>
        </div>
      </div>
    `;
  }

  if (p.type === 'swarming_nest') {
    const tgts = getSwarmingNestTargets(state);
    return `
      <div class="prompt-box danger">
        <h4>${esc(p.source || 'Swarming Nest')} — Spawn Hornet [H]</h4>
        <p>${tgts.length > 0
          ? 'Tap any highlighted empty space on the map to spawn a new <strong>Hornet</strong> (1 HP, DEF 4+, 1 DMG on Evil 5+).'
          : 'No empty spaces left to spawn a Hornet — must take 1 damage.'}</p>
        ${tgts.length === 0 ? `<div class="prompt-actions"><button class="btn btn-sm btn-primary" data-act="pend-swarm-empty">Take 1 Damage</button></div>` : ''}
      </div>
    `;
  }

  if (p.type === 'frozen_orc_discard') {
    const unused = state.dice.filter((d) => d.status === 'unused');
    return `
      <div class="prompt-box danger">
        <h4>${esc(p.source || 'Frozen Orc')} — Last Orc Chill</h4>
        <p>Choose 1 unused die (Good or Evil) to remove for this turn.</p>
        <div class="prompt-actions">
          ${unused.map((d) => `<button class="btn btn-sm btn-primary" data-act="pend-frozen-orc" data-id="${d.id}">Remove ${d.kind === 'good' ? 'Good' : 'Evil'} [${d.val}]</button>`).join('')}
        </div>
      </div>
    `;
  }

  return '';
}

// --- Render Rolled Dice Tray & Controls (Directly Above Dungeon Map) ---
function renderDiceTray(state) {
  const hero = getHero(state);
  const pend = state.turn.pending[0];

  if (state.phase === 'pre_roll') {
    const vampRed = state.dungeon.monsters.some((m) => !m.defeated && m.defId === 'grim_vampire')
      ? (() => {
          const vamp = state.dungeon.monsters.find((m) => !m.defeated && m.defId === 'grim_vampire');
          const { r: vr, c: vc } = vamp.cells[0];
          let n = 0;
          for (let r = 0; r < state.dungeon.height; r++)
            for (let c = 0; c < state.dungeon.width; c++)
              if ((r === vr || c === vc) && state.dungeon.cells[r][c].mark !== null) n++;
          return n;
        })()
      : 0;
    const effGood = Math.max(0, state.goodDiceCount - vampRed);
    const evilMod = state.nextTurnEvilDiceMod || 0;
    const effEvil = Math.max(0, state.dungeon.evilDice + evilMod);
    return `
      <div class="dice-panel">
        <div class="phase-banner">
          <div>
            <div class="phase-title">Turn ${state.turnNumber + 1} · Ready to Roll</div>
            <div style="font-size:13px;color:var(--mute)">
              Pool: <strong>${effGood} Good</strong>${vampRed ? ` (-${vampRed} Grim Vampire)` : ''} + <strong>${effEvil} Evil</strong>${evilMod < 0 ? ` (${evilMod} Frost Giant Hand)` : ''}
              ${effEvil >= 2 ? ' · Evil doubles trigger Wandering Monster (1 DMG)' : ''}
            </div>
          </div>
          <button class="btn btn-primary" data-act="roll-dice">🎲 Roll Dice</button>
        </div>
      </div>
    `;
  }

  const preview = state.phase === 'monster_phase' ? previewMonsterAttacks(state) : null;
  const selDie = state.dice.find((d) => d.id === ui.selectedDieId && d.status === 'unused');
  const activeWeapon = getWeaponDef(hero, state.selectedWeaponId) || hero.weapons[0];

  // Dice buttons
  const diceBtns = state.dice.map((d) => {
    const isSel = d.id === ui.selectedDieId && d.status === 'unused';
    const isThreat =
      state.phase === 'monster_phase' &&
      d.kind === 'evil' &&
      d.status === 'unused' &&
      preview &&
      (preview.totalDamage > 0 || preview.specials.length > 0);
    const label = d.status === 'unused' ? (d.kind === 'good' ? 'Good' : 'Evil') : d.status;
    return `
      <button class="die-btn ${d.kind} ${d.status} ${isSel ? 'selected' : ''} ${isThreat ? 'threat' : ''}"
        data-act="select-die" data-id="${d.id}" ${d.status !== 'unused' ? 'disabled' : ''}
        aria-label="${d.kind} die ${d.val} (${d.status})" aria-pressed="${isSel}">
        ${dieFaceSvg(d.val, d.kind)}
        <span class="die-tag">${esc(label)}</span>
      </button>
    `;
  }).join('');

  // Monster Phase Threat Box + Resolve CTA
  let monsterControls = '';
  if (state.phase === 'monster_phase' && !pend) {
    const dmg = preview.totalDamage;
    const hasUnusedEvil = state.dice.some((d) => d.kind === 'evil' && d.status === 'unused');
    const saraRelic = hasUnusedEvil ? findUnlockedRelicByBase(state, 'saras_amulet') : null;
    const smokeRelic = hasUnusedEvil ? findUnlockedRelicByBase(state, 'smoke_amulet') : null;
    const hsLute = findUnlockedRelicByBase(state, 'heartstring_lute');
    const plainLute = findUnlockedRelicByBase(state, 'lute');
    const hsLuteCount = hsLute ? state.dice.filter((d) => d.status !== 'sacrificed' && d.status !== 'discarded' && d.val === (hsLute.rDef.reqVal || 4)).length : 0;
    const plainLuteCount = plainLute ? state.dice.filter((d) => d.status !== 'sacrificed' && d.status !== 'discarded' && d.val === (plainLute.rDef.reqVal || 4)).length : 0;
    const canGroundShake = hero.ability.id === 'ground_shake' && !state.turn.groundShakeUsed && hasUnusedEvil;
    const attackSummary = preview.attackers.length
      ? preview.attackers.map((a) => `${esc(a.name)} (${a.nullified ? '0 DMG — silenced' : `${a.dmg} DMG`})`).join(', ')
      : 'None';
    monsterControls = `
      <div style="margin-top:8px;padding:8px 10px;border-radius:8px;background:${dmg > 0 || preview.specials.length ? 'var(--crimson-soft)' : 'var(--emerald-soft)'};border:1.5px solid ${dmg > 0 || preview.specials.length ? 'var(--crimson)' : 'var(--emerald)'}">
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px">
          <div style="font-size:13px">
            <strong>Monster Attacks:</strong> ${attackSummary}
            ${preview.specials.length ? `<div style="margin-top:2px;color:var(--crimson);font-weight:700">${preview.specials.map(esc).join(' · ')}</div>` : ''}
            <div style="font-size:12px;color:var(--mute);margin-top:2px">Modify dice with Coins, Hero Ability, XP Rerolls, or Relics before resolving!</div>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:6px">
            ${canGroundShake ? `<button class="btn btn-sm btn-gold" data-act="open-ability">✦ Ground Shake</button>` : ''}
            ${saraRelic ? `<button class="btn btn-sm btn-plum" data-act="use-discard-evil" data-id="${saraRelic.rDef.id}">Sara's Amulet (Discard Evil)</button>` : ''}
            ${smokeRelic ? `<button class="btn btn-sm btn-plum" data-act="use-discard-evil" data-id="${smokeRelic.rDef.id}">Smoke Amulet (Discard Evil)</button>` : ''}
            ${hsLute && hsLuteCount > 0 && dmg > 0 ? `<button class="btn btn-sm btn-plum" data-act="use-discard-evil" data-id="${hsLute.rDef.id}">Heartstring Lute (-${hsLuteCount} mon)</button>` : ''}
            ${plainLute && plainLuteCount > 0 && dmg > 0 ? `<button class="btn btn-sm btn-plum" data-act="use-discard-evil" data-id="${plainLute.rDef.id}">Lute (-${plainLuteCount} non-boss)</button>` : ''}
            <button class="btn btn-sm ${dmg > 0 ? 'btn-primary' : 'btn-emerald'}" data-act="resolve-monsters">
              ${dmg > 0 ? `Resolve Attacks (Take ${dmg} DMG)` : 'Start Explore →'}
            </button>
          </div>
        </div>
      </div>
    `;
  }

  // Die modification & quick ability bar (works in monster_phase & explore when no blocking prompt)
  let modBar = '';
  if (!pend && (state.phase === 'monster_phase' || state.phase === 'explore')) {
    const canCoinDown = state.items.coin > 0 && selDie && selDie.val > 1;
    const canCoinUp = state.items.coin > 0 && selDie && selDie.val < 6;
    const unused = state.dice.filter((d) => d.status === 'unused');
    const hasUnusedGood = unused.some((d) => d.kind === 'good');
    const canAbility = canUseHeroAbilityNow(state);
    const canRerollGood = state.hasRerollGood && !state.turn.xpRerollGoodUsed && hasUnusedGood;
    const canRerollEvil = state.hasRerollEvil && !state.turn.xpRerollEvilUsed && unused.some((d) => d.kind === 'evil');
    const canRerollAll = state.hasRerollAll && !state.turn.xpRerollAllUsed && unused.length > 0;

    // Weapon & Relic-specific effects in Explore
    let weaponFxBtns = '';
    if (state.phase === 'explore' && selDie) {
      const fx = activeWeapon.effect;
      if (fx?.type === 'reroll_x' && !state.turn.weaponEffectUsed[activeWeapon.id] && fx.values.includes(selDie.val)) {
        weaponFxBtns += `<button class="btn btn-xs btn-cobalt" data-act="weapon-reroll" data-wid="${activeWeapon.id}" data-did="${selDie.id}">↻ ${esc(activeWeapon.name)}: Reroll ${selDie.val}</button>`;
      }
      if (fx?.type === 'split' && selDie.val % 2 === 0 && getValidTargets(state, activeWeapon.id, selDie.val / 2, { dieKind: selDie.kind, dieId: selDie.id }).length > 0) {
        weaponFxBtns += `<button class="btn btn-xs btn-cobalt" data-act="weapon-split" data-wid="${activeWeapon.id}" data-did="${selDie.id}">✂️ Split ${selDie.val} → [${selDie.val / 2}, ${selDie.val / 2}]</button>`;
      }
      if (fx?.type === 'magic' && selDie.kind === 'good' && !state.turn.weaponEffectUsed[activeWeapon.id]) {
        const armed = ui.armed?.kind === 'magic';
        weaponFxBtns += `<button class="btn btn-xs ${armed ? 'btn-emerald' : 'btn-cobalt'}" data-act="arm-magic">${armed ? '✓ ' : ''}✨ Magic +${fx.amount} (→${Math.min(6, selDie.val + fx.amount)})</button>`;
      }
      if (fx?.type === 'missile' && selDie.val === 1 && !state.turn.weaponEffectUsed[activeWeapon.id]) {
        const armed = ui.armed?.kind === 'missile';
        weaponFxBtns += `<button class="btn btn-xs ${armed ? 'btn-emerald' : 'btn-cobalt'}" data-act="arm-missile">${armed ? '✓ ' : ''}🎯 Missile (Mark 1 anywhere)</button>`;
      }
      if (activeWeapon.isBow && selDie.kind === 'good' && findUnlockedRelicByBase(state, 'crystal_arrows')) {
        const armed = ui.armed?.kind === 'crystal';
        weaponFxBtns += `<button class="btn btn-xs ${armed ? 'btn-emerald' : 'btn-plum'}" data-act="arm-crystal">${armed ? '✓ ' : ''}🏹 Crystal Arrows (+2 next to Monster)</button>`;
      }
      if (unused.length === 1 && findUnlockedRelicByBase(state, 'scroll_of_final_strike')) {
        const armed = ui.armed?.kind === 'final_strike';
        weaponFxBtns += `<button class="btn btn-xs ${armed ? 'btn-emerald' : 'btn-plum'}" data-act="arm-final-strike">${armed ? '✓ ' : ''}📜 Final Strike (×2 → ${Math.min(6, selDie.val * 2)})</button>`;
      }
      if (unused.length === 1 && findUnlockedRelicByBase(state, 'scroll_of_plenty')) {
        const armed = ui.armed?.kind === 'scroll_of_plenty';
        weaponFxBtns += `<button class="btn btn-xs ${armed ? 'btn-emerald' : 'btn-plum'}" data-act="arm-scroll-plenty">${armed ? '✓ ' : ''}📜 Scroll of Plenty (Repeat Adj)</button>`;
      }
      if (hero.ability.id === 'undead_army' && (state.undeadArmyLeft || 0) > 0 && selDie.val < 6) {
        const maxX = Math.min(6 - selDie.val, Object.keys(state.completedDungeons || {}).length + 1);
        const armed = ui.armed?.kind === 'undead_army';
        const curB = armed ? Math.max(1, Math.min(ui.armed.bonus || 1, maxX)) : maxX;
        weaponFxBtns += `<button class="btn btn-xs ${armed ? 'btn-emerald' : 'btn-plum'}" data-act="arm-undead-army">${armed ? '✓ ' : ''}💀 Undead Army (+${curB} → ${Math.min(6, selDie.val + curB)}) [${state.undeadArmyLeft}/4]</button>`;
      }
    }

    const showAbilityInBar = !(hero.ability.id === 'ground_shake' && state.phase === 'monster_phase' && canAbility) && !(hero.ability.id === 'undead_army' && state.phase === 'explore' && selDie && selDie.val < 6 && (state.undeadArmyLeft || 0) > 0);
    const barContent = `
        ${selDie && state.items.coin > 0 ? `
          <button class="btn btn-xs btn-gold" data-act="coin-mod" data-id="${selDie.id}" data-delta="-1" ${!canCoinDown ? 'disabled' : ''}>Coin -1</button>
          <button class="btn btn-xs btn-gold" data-act="coin-mod" data-id="${selDie.id}" data-delta="1" ${!canCoinUp ? 'disabled' : ''}>Coin +1</button>
        ` : ''}
        ${showAbilityInBar ? `<button class="btn btn-xs btn-ghost" data-act="open-ability" ${!canAbility ? 'disabled' : ''}>✦ ${esc(hero.ability.name)}</button>` : ''}
        ${canRerollGood ? `<button class="btn btn-xs btn-ghost" data-act="open-xpreroll" data-kind="good">↻ Reroll Good</button>` : ''}
        ${canRerollEvil ? `<button class="btn btn-xs btn-ghost" data-act="open-xpreroll" data-kind="evil">↻ Reroll Evil</button>` : ''}
        ${canRerollAll ? `<button class="btn btn-xs btn-ghost" data-act="open-xpreroll" data-kind="all">↻ Reroll All</button>` : ''}
        ${weaponFxBtns}
    `.trim();
    if (barContent) {
      modBar = `<div class="die-mod-bar">${barContent}</div>`;
    }
  }

  // Weapon selector bar (in explore or repeat_mark when not locked)
  let weaponBar = '';
  if (state.phase === 'explore' && (!pend || (pend.type === 'repeat_mark' && !pend.lockWeaponId))) {
    const chips = state.weapons.map((wId) => {
      const w = getWeaponDef(hero, wId);
      const effRange = getEffectiveWeaponRange(state, w);
      const active = wId === state.selectedWeaponId;
      return `
        <button class="weapon-chip ${active ? 'active' : ''}" data-act="select-weapon" data-id="${wId}" aria-pressed="${active}">
          ${rangeArt(w.dir)}
          <span>${esc(w.name)}${w.effect?.type === 'curse' ? ' (-1)' : ''}</span>
          <span class="badge">${effRange}</span>
        </button>
      `;
    }).join('');
    weaponBar = `<div class="weapon-bar" aria-label="Select active weapon">${chips}</div>`;
  }

  // Armed tool banner
  let armedBanner = '';
  if (ui.armed) {
    const maxUndeadBonus = ui.armed.kind === 'undead_army' && selDie
      ? Math.min(6 - selDie.val, Object.keys(state.completedDungeons || {}).length + 1)
      : 0;
    const undeadB = ui.armed.kind === 'undead_army' ? Math.max(1, Math.min(ui.armed.bonus || 1, Math.max(1, maxUndeadBonus))) : 1;
    const labels = {
      key: 'Key armed: tap a highlighted Locked Door within range to mark it with your selected die.',
      teleport: 'Teleport Potion armed: tap a highlighted Wall or Locked Door within range.',
      poison: 'Poison Potion armed: tap any highlighted adjacent open/trap space to mark a [4] (no die spent).',
      speed_pot: `Speed Potion armed (value [${ui.armed.val || 1}]): tap ANY open space in this dungeon (no die spent).`,
      magic: `Magic +${activeWeapon.effect?.amount || 0} armed: tap a highlighted space to mark [${selDie ? Math.min(6, selDie.val + (activeWeapon.effect?.amount || 0)) : ''}].`,
      crystal: `Crystal Arrows armed: tap a highlighted space next to a monster to mark [${selDie ? Math.min(6, selDie.val + 2) : ''}].`,
      missile: 'Missile armed: tap ANY open space in the dungeon to mark [1]!',
      final_strike: `Scroll of Final Strike armed: tap a highlighted space to double your last die to [${selDie ? Math.min(6, selDie.val * 2) : ''}]!`,
      scroll_of_plenty: `Scroll of Plenty armed: tap a highlighted space to mark [${selDie ? selDie.val : ''}] and immediately repeat it on all orthogonally adjacent open spaces!`,
      undead_army: `Undead Army armed (+${undeadB} → [${selDie ? Math.min(6, selDie.val + undeadB) : ''}], ${state.undeadArmyLeft || 0}/4 left): tap a highlighted space.`,
      steam_boots: 'Steam-Powered Boots armed: tap a space orthogonally adjacent to any marked space to mark [1].',
      old_boots: 'Old Boots armed: tap a space orthogonally adjacent to any marked space to mark [2].',
      lucky_helm: `Lucky Helm armed: tap any highlighted space adjacent to an item to mark [${selDie ? selDie.val : ''}]!`,
      chalk: 'Chalk armed: tap any already-marked space to circle it as a wildcard for sequential paths.',
      cursed_statue: `Cursed Statue armed (value [${ui.armed.val}], takes 2 DMG): tap a highlighted space.`,
    };
    const speedPicker = ui.armed.kind === 'speed_pot'
      ? `<span style="display:inline-flex;gap:4px;margin-left:6px">${[1, 2, 3].map((v) => `<button class="btn btn-xs ${(ui.armed.val || 1) === v ? 'btn-cobalt' : 'btn-ghost'}" data-act="speed-val" data-val="${v}">${v}</button>`).join('')}</span>`
      : '';
    const undeadPicker = ui.armed.kind === 'undead_army' && maxUndeadBonus > 1
      ? `<span style="display:inline-flex;gap:4px;margin-left:6px">${Array.from({ length: maxUndeadBonus }, (_, i) => i + 1).map((b) => `<button class="btn btn-xs ${undeadB === b ? 'btn-cobalt' : 'btn-ghost'}" data-act="undead-bonus" data-val="${b}">+${b}</button>`).join('')}</span>`
      : '';
    armedBanner = `
      <div style="margin-top:8px;padding:7px 10px;border-radius:8px;background:var(--emerald-soft);border:1.5px solid var(--emerald);display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;font-size:13px">
        <span><strong>${esc(labels[ui.armed.kind] || '')}</strong>${speedPicker}${undeadPicker}</span>
        <button class="btn btn-xs btn-ghost" data-act="cancel-armed">Cancel</button>
      </div>
    `;
  }

  const stunBatsActive =
    state.turn?.goodNaturalDoubles &&
    !state.turn?.ignoreNonBossAbilities &&
    state.dungeon?.monsters?.some((m) => !m.defeated && m.defId === 'stunning_bats');
  const hasTwinGriffins = state.dungeon?.monsters?.some((m) => !m.defeated && m.defId === 'twin_griffins');

  return `
    ${renderPendingPrompt(state)}
    <div class="dice-panel">
      <div class="phase-banner">
        <div class="phase-title">
          Turn ${state.turnNumber} · ${state.phase === 'monster_phase' ? 'Monster Phase' : 'Explore Phase'}
          ${state.turn.rangeMod !== 0 ? `<span class="badge ${state.turn.rangeMod > 0 ? 'badge-emerald' : 'badge-crimson'}" style="margin-left:6px">${state.turn.rangeMod > 0 ? `+${state.turn.rangeMod}` : state.turn.rangeMod} Range</span>` : ''}
          ${stunBatsActive ? `<span class="badge badge-crimson" style="margin-left:6px">Stunning Bats (-1 Rng)</span>` : ''}
          ${state.turn.corruptWhelkApplied ? `<span class="badge badge-crimson" style="margin-left:6px">Corrupt Whelk (Evil +1)</span>` : ''}
          ${hasTwinGriffins ? `<span class="badge ${hasDoublesInPool(state) ? 'badge-emerald' : 'badge-crimson'}" style="margin-left:6px">Twin Griffins: ${hasDoublesInPool(state) ? 'Doubles ✓' : 'Need Doubles'}</span>` : ''}
          ${state.turn.shadowCloakActive ? `<span class="badge badge-plum" style="margin-left:6px">Shadow Cloak</span>` : ''}
          ${state.turn.heirloomShieldActive ? `<span class="badge badge-plum" style="margin-left:6px">Heirloom Shield</span>` : ''}
          ${state.turn.heavyPlatemailActive ? `<span class="badge badge-plum" style="margin-left:6px">Heavy Platemail</span>` : ''}
          ${state.turn.ignoreOneWall ? `<span class="badge badge-cobalt" style="margin-left:6px">Spyglass (Ignore 1 Wall)</span>` : ''}
          ${state.turn.gabrielTimepieceActive ? `<span class="badge badge-gold" style="margin-left:6px">Timepiece (×2 Good)</span>` : ''}
          ${state.turn.ignoreNonBossAbilities ? `<span class="badge badge-emerald" style="margin-left:6px">Love Letter</span>` : ''}
        </div>
        <div style="font-size:12px;color:var(--mute)">
          ${state.dice.filter((d) => d.status === 'unused').length} dice left
        </div>
      </div>
      <div class="dice-row">${diceBtns}</div>
      ${monsterControls}
      ${modBar}
      ${weaponBar}
      ${armedBanner}
    </div>
  `;
}

// --- Render Active Dungeon Map ---
function renderDungeonMap(state) {
  const dungeon = state.dungeon;
  const region = getRegion(state);
  const hero = getHero(state);
  const pend = state.turn.pending[0];
  const isWideBoss = dungeon.width > 8;

  // Determine column slice for narrow phone wing switcher
  let cStart = 0;
  let cEnd = dungeon.width;
  const isPhone = typeof window !== 'undefined' && window.innerWidth < 720;
  if (isWideBoss && isPhone && ui.bossWing === 'west') {
    cStart = 0;
    cEnd = Math.ceil(dungeon.width / 2);
  } else if (isWideBoss && isPhone && ui.bossWing === 'east') {
    cStart = Math.floor(dungeon.width / 2);
    cEnd = dungeon.width;
  }
  const visCols = cEnd - cStart;

  // Compute interactive target highlights
  const targetMap = new Map(); // "r,c" -> { kind: 'normal'|'special', ghostVal?, warn?, danger? }
  const selDie = state.dice.find((d) => d.id === ui.selectedDieId && d.status === 'unused');
  const activeWeapon = getWeaponDef(hero, state.selectedWeaponId) || hero.weapons[0];

  const markDanger = (prev) => prev.bossIncomplete || prev.snapTrapLethal;
  const markWarn = (prev) => prev.completes && !prev.sequential && !prev.bossIncomplete && !prev.snapTrapLethal;

  if (pend) {
    if (pend.type === 'shifting_tiles' || pend.type === 'splatter_plant' || pend.type === 'area_follow') {
      const val = pend.type === 'area_follow' ? pend.val : 1;
      for (const [dr, dc] of DIRS_ORTHO) {
        const nr = pend.originR + dr;
        const nc = pend.originC + dc;
        if (isCellNormallyMarkable(state, nr, nc)) {
          const prev = previewPlacement(state, nr, nc, val);
          targetMap.set(`${nr},${nc}`, { kind: 'special', ghostVal: val, warn: markWarn(prev), danger: markDanger(prev) });
        }
      }
    } else if (pend.type === 'sliding_wall') {
      for (const [dr, dc] of DIRS_ORTHO) {
        const nr = pend.originR + dr;
        const nc = pend.originC + dc;
        const nb = dungeon.cells[nr]?.[nc];
        if (nb && nb.type === 'empty' && nb.mark === null && !nb.crushed) {
          targetMap.set(`${nr},${nc}`, { kind: 'special', ghostVal: 'X' });
        }
      }
    } else if (pend.type === 'force_mark') {
      for (const p of getForceMarkTargets(state, pend.monsterId, pend.val)) {
        const prev = previewPlacement(state, p.r, p.c, pend.val);
        targetMap.set(`${p.r},${p.c}`, { kind: 'special', ghostVal: pend.val, warn: markWarn(prev), danger: markDanger(prev) });
      }
    } else if (pend.type === 'wyrm_egg') {
      for (const p of getWyrmEggTargets(state)) {
        targetMap.set(`${p.r},${p.c}`, { kind: 'special', ghostVal: '★' });
      }
    } else if (pend.type === 'snap_trap_mark') {
      for (const [dr, dc] of DIRS_ORTHO) {
        const nr = pend.garethR + dr;
        const nc = pend.garethC + dc;
        if (isCellNormallyMarkable(state, nr, nc)) {
          const prev = previewPlacement(state, nr, nc, pend.val);
          targetMap.set(`${nr},${nc}`, { kind: 'special', ghostVal: pend.val, warn: markWarn(prev), danger: markDanger(prev) });
        }
      }
    } else if (pend.type === 'pressure_plate' || pend.type === 'vodan_chute') {
      for (const p of getOpenRockChutes(dungeon)) targetMap.set(`${p.r},${p.c}`, { kind: 'special', ghostVal: 'X' });
    } else if (pend.type === 'lever_bridge') {
      for (const p of getUnbridgedChasms(dungeon)) targetMap.set(`${p.r},${p.c}`, { kind: 'special', ghostVal: '═' });
    } else if (pend.type === 'repeat_mark') {
      const wId = pend.lockWeaponId || activeWeapon.id;
      for (const p of getValidTargets(state, wId, pend.val)) {
        const prev = previewPlacement(state, p.r, p.c, pend.val);
        targetMap.set(`${p.r},${p.c}`, {
          kind: 'normal',
          ghostVal: pend.val,
          warn: markWarn(prev),
          danger: markDanger(prev),
        });
      }
    } else if (pend.type === 'king_tritus') {
      const td = state.dice.find((d) => d.id === ui.tritusDieId && d.kind === 'good' && d.status === 'unused');
      if (td) {
        for (const p of getOpenUnderwaterCells(state)) targetMap.set(`${p.r},${p.c}`, { kind: 'special', ghostVal: td.val });
      }
    } else if (pend.type === 'swarming_nest') {
      for (const p of getSwarmingNestTargets(state)) {
        targetMap.set(`${p.r},${p.c}`, { kind: 'special', ghostVal: 'H' });
      }
    }
  } else if (state.phase === 'explore' || ui.armed?.kind === 'chalk') {
    if (ui.armed?.kind === 'chalk') {
      for (const p of getChalkTargets(state)) {
        targetMap.set(`${p.r},${p.c}`, { kind: 'special', ghostVal: '◯' });
      }
    } else if (ui.armed?.kind === 'poison') {
      for (const p of getPoisonPotionTargets(state)) {
        const prev = previewPlacement(state, p.r, p.c, 4);
        targetMap.set(`${p.r},${p.c}`, { kind: 'normal', ghostVal: 4, warn: markWarn(prev), danger: markDanger(prev) });
      }
    } else if (ui.armed?.kind === 'speed_pot') {
      const v = ui.armed.val || 1;
      for (const p of getAllOpenTargets(state)) {
        const prev = previewPlacement(state, p.r, p.c, v);
        targetMap.set(`${p.r},${p.c}`, { kind: 'normal', ghostVal: v, warn: markWarn(prev), danger: markDanger(prev) });
      }
    } else if (ui.armed?.kind === 'steam_boots' || ui.armed?.kind === 'old_boots') {
      const v = ui.armed.kind === 'old_boots' ? 2 : 1;
      for (const p of getAdjacentToMarkedTargets(state, false)) {
        const prev = previewPlacement(state, p.r, p.c, v);
        targetMap.set(`${p.r},${p.c}`, { kind: 'normal', ghostVal: v, warn: markWarn(prev), danger: markDanger(prev) });
      }
    } else if (ui.armed?.kind === 'lucky_helm' && selDie) {
      for (const p of getLuckyHelmTargets(state, selDie)) {
        const prev = previewPlacement(state, p.r, p.c, selDie.val);
        targetMap.set(`${p.r},${p.c}`, { kind: 'special', ghostVal: selDie.val, warn: markWarn(prev), danger: markDanger(prev) });
      }
    } else if (ui.armed?.kind === 'cursed_statue') {
      const rDef = getRelicDef(hero, ui.armed.relicId);
      const base = rDef ? getRelicBaseId(rDef) : '';
      const tgts = base === 'cursed_statue_any' ? getAllOpenTargets(state) : getAdjacentToMarkedTargets(state, true);
      for (const p of tgts) {
        const prev = previewPlacement(state, p.r, p.c, ui.armed.val);
        targetMap.set(`${p.r},${p.c}`, { kind: 'normal', ghostVal: ui.armed.val, warn: markWarn(prev), danger: markDanger(prev) });
      }
    } else if (selDie) {
      let markVal = selDie.val;
      const opts = { dieKind: selDie.kind, dieId: selDie.id };
      if (ui.armed?.kind === 'key') opts.key = true;
      if (ui.armed?.kind === 'teleport') opts.teleport = true;
      if (ui.armed?.kind === 'missile') opts.missile = true;
      if (ui.armed?.kind === 'magic' && activeWeapon.effect?.type === 'magic') {
        markVal = Math.min(6, markVal + activeWeapon.effect.amount);
      }
      if (ui.armed?.kind === 'crystal') {
        opts.crystalArrows = true;
        markVal = Math.min(6, markVal + 2);
      }
      if (ui.armed?.kind === 'final_strike') {
        opts.finalStrike = true;
        markVal = Math.min(6, markVal * 2);
      }
      if (ui.armed?.kind === 'scroll_of_plenty') {
        opts.scrollOfPlenty = true;
      }
      if (ui.armed?.kind === 'undead_army') {
        const maxB = Math.min(6 - selDie.val, Object.keys(state.completedDungeons || {}).length + 1);
        const b = Math.max(1, Math.min(ui.armed.bonus || 1, maxB));
        opts.undeadArmyBonus = b;
        markVal = Math.min(6, markVal + b);
      }
      if (activeWeapon.effect?.type === 'curse') {
        markVal = Math.max(1, markVal - (activeWeapon.effect.amount || 1));
      }
      for (const p of getValidTargets(state, activeWeapon.id, markVal, opts)) {
        const prev = previewPlacement(state, p.r, p.c, markVal);
        targetMap.set(`${p.r},${p.c}`, {
          kind: 'normal',
          ghostVal: markVal,
          warn: markWarn(prev),
          danger: markDanger(prev),
        });
      }
    }
  }

  const seqChain = computeSequentialReachFromDoor(dungeon);
  const completedCols = new Set(getCompletedColumns(dungeon));

  // Final Score live green tally for Arena of the People
  let evenGreen = 0;
  let oddGreen = 0;
  if (dungeon.finalScore) {
    for (let r = 0; r < dungeon.height; r++) {
      for (let c = 0; c < dungeon.width; c++) {
        const cell = dungeon.cells[r][c];
        if (cell.green && typeof cell.mark === 'number') {
          if (cell.mark % 2 === 0) evenGreen++;
          else oddGreen++;
        }
      }
    }
  }

  // Build cells HTML
  let cellsHtml = '';
  const skippedBossCells = new Set();
  for (let r = 0; r < dungeon.height; r++) {
    for (let c = cStart; c < cEnd; c++) {
      const key = `${r},${c}`;
      if (skippedBossCells.has(key)) continue;
      const cell = dungeon.cells[r][c];
      const tgt = targetMap.get(key);
      const classes = ['cell', cell.type];
      if (cell.crushed || cell.slidWall) classes.push('crushed');
      if (cell.green) classes.push('green-score');
      if (cell.wild) classes.push('wild-mark');
      if (cell.free) classes.push('free-mark');
      if (cell.mark !== null) classes.push('marked');
      if (seqChain.has(key)) classes.push('seq-chain');
      if (state.turn.lastMarkedCell && state.turn.lastMarkedCell.r === r && state.turn.lastMarkedCell.c === c) classes.push('last-marked');
      if (cell.bridged) classes.push('bridged');
      if (cell.blockedX) classes.push('blocked-x');
      if (cell.type === 'combo_lock' && cell.mark === null && !cell.crushed && hasComboDiceInPool(state, cell.comboReq)) {
        classes.push('unlocked-combo');
      }

      let inner = '';
      let extraStyle = '';
      let aria = `Row ${r + 1} Col ${c + 1} ${cell.type}`;

      if (cell.crushed || cell.slidWall) {
        inner = tileArt('crushed');
        aria = `Row ${r + 1} Col ${c + 1} ${cell.slidWall ? 'sliding wall X' : 'crushed wall'}`;
      } else if (cell.type === 'monster' && cell.monsterId) {
        const mon = getMonsterById(dungeon, cell.monsterId);
        const mdef = getMonsterDef(region, mon.slot);
        if (mon.defeated) classes.push('defeated');
        if (mon.sleeping && !mon.defeated) classes.push('sleeping');
        let isVisAnchor = mon.cells[0].r === r && mon.cells[0].c === c;
        if (mon.cells.length > 1) {
          let minR = Infinity;
          let maxR = -Infinity;
          let minC = Infinity;
          let maxC = -Infinity;
          for (const mc of mon.cells) {
            if (mc.r < minR) minR = mc.r;
            if (mc.r > maxR) maxR = mc.r;
            if (mc.c < minC) minC = mc.c;
            if (mc.c > maxC) maxC = mc.c;
          }
          const vMinC = Math.max(minC, cStart);
          const vMaxC = Math.min(maxC, cEnd - 1);
          isVisAnchor = r === minR && c === vMinC;
          if (isVisAnchor) {
            const rowSpan = maxR - minR + 1;
            const colSpan = vMaxC - vMinC + 1;
            for (let rr = minR; rr <= maxR; rr++) {
              for (let cc = vMinC; cc <= vMaxC; cc++) {
                if (rr !== r || cc !== c) skippedBossCells.add(`${rr},${cc}`);
              }
            }
            if (rowSpan > 1 || colSpan > 1) {
              extraStyle = ` style="grid-column:span ${colSpan};grid-row:span ${rowSpan}"`;
              classes.push('boss-2x2');
              if (Math.max(rowSpan, colSpan) >= 3) classes.push('boss-giant');
            }
          }
        }
        const sleepBadge = mon.sleeping && !mon.defeated && isVisAnchor ? '<span class="mon-sleep" title="Sleeping (will not attack until a space adjacent to it is marked)">💤</span>' : '';
        inner = `${monsterArt(mdef.id)}${sleepBadge}${!mon.defeated && isVisAnchor ? `<span class="mon-hp">${mon.hp}</span>` : ''}`;
        const defTxt = mdef.id === 'gareth' ? 'Disarm Snap Traps' : `DEF ${getMonsterDefValue(state, mon)}+`;
        aria = `${mdef.name} (${mon.defeated ? 'defeated' : `${mon.hp}/${mon.maxHp} HP, ${defTxt}${mon.sleeping ? ', sleeping' : ''}`})`;
      } else if (cell.type === 'item' && cell.itemId) {
        const it = getItemById(dungeon, cell.itemId);
        if (it.collected) classes.push('collected');
        inner = itemArt(it.kind, it.amount);
        aria = `${it.amount > 1 ? `${it.amount} ` : ''}${it.kind.replace('_', ' ')} (${it.collected ? 'collected' : 'pair adjacent numbers to collect'})`;
      } else if (cell.type === 'lever' && cell.leverId) {
        const lv = getLeverById(dungeon, cell.leverId);
        if (lv.used) classes.push('used');
        inner = tileArt('lever');
        aria = `Lever (${lv.used ? 'activated' : 'pair adjacent numbers to bridge a chasm'})`;
      } else if (cell.mark !== null) {
        const bgIco = cell.type !== 'empty' ? `<span class="bg-ico">${tileArt(cell.type, region.trap.baseId || region.trap.id, cell)}</span>` : '';
        const dispMark = cell.free ? '★' : cell.mark;
        inner = `${bgIco}<span class="mark-num ${cell.wild ? 'circled' : ''}">${dispMark}</span>`;
        aria = `Row ${r + 1} Col ${c + 1} marked ${cell.free ? 'Free wildcard' : cell.mark}${cell.wild && !cell.free ? ' (Chalk wildcard)' : ''}`;
      } else if (cell.type !== 'empty' && cell.type !== 'void' && cell.type !== 'wall') {
        inner = tileArt(cell.type, region.trap.baseId || region.trap.id, cell);
        if (cell.type === 'trap') aria = `${region.trap.name} trap (${region.trap.undisarmable ? 'Cannot be disarmed' : `Disarm ${region.trap.disarm}`})`;
        if (cell.type === 'combo_lock') aria = `Combination Lock (requires ${(cell.comboReq || []).join(' & ')} in dice pool)`;
      }

      if (tgt) {
        classes.push(tgt.kind === 'special' ? 'special-target' : 'target');
        if (tgt.warn) classes.push('warn-exit');
        if (tgt.danger) classes.push('danger-exit');
        inner += `<span class="ghost-num">${tgt.ghostVal}</span>`;
        cellsHtml += `<button class="${classes.join(' ')}" data-act="cell-click" data-r="${r}" data-c="${c}" aria-label="${esc(aria)} — tap to place ${tgt.ghostVal}">${inner}</button>`;
      } else {
        cellsHtml += `<div class="${classes.join(' ')}"${extraStyle} aria-label="${esc(aria)}">${inner}</div>`;
      }
    }
  }

  // Column XP dots row
  let colDots = '';
  for (let c = cStart; c < cEnd; c++) {
    const isCrushed = dungeon.crushedCols?.includes(c);
    let hasWhite = false;
    if (!isCrushed) {
      for (let r = 0; r < dungeon.height; r++) {
        const cell = dungeon.cells[r][c];
        if (!cell.crushed && (cell.type === 'empty' || cell.type === 'trap' || cell.type === 'plate' || (cell.type === 'chute' && !cell.blockedX) || (cell.type === 'chasm' && cell.bridged))) {
          hasWhite = true;
          break;
        }
      }
    }
    const isDone = completedCols.has(c);
    colDots += `<div class="col-dot ${!hasWhite && !isDone ? 'none' : isDone ? 'done' : ''}" title="Column ${c + 1}${isCrushed ? ' (Crushed)' : isDone ? ' (+1 XP)' : ''}"></div>`;
  }

  const gridClass = isWideBoss
    ? `dungeon-grid boss-grid ${ui.bossWing === 'full' ? 'boss-full' : ''}`
    : 'dungeon-grid';

  return `
    <div class="map-sheet">
      <div class="map-header">
        <div>
          <h2>${dungeon.isBoss ? '👑 ' : ''}${esc(dungeon.name)}</h2>
          <div style="font-size:12px;color:var(--mute)">
            ${dungeon.evilDice} Evil ${dungeon.evilDice === 1 ? 'Die' : 'Dice'}${dungeon.evilDice >= 2 ? ' · ✳ Wandering Monster on Evil doubles' : ''}
            · ${completedCols.size} Col XP
            ${dungeon.crushingWall ? ` · <strong style="color:var(--crimson)">Crushing Wall: ${dungeon.crushedCols?.length || 0}/${dungeon.width}</strong>` : ''}
            ${dungeon.finalScore ? ` · <strong style="color:${oddGreen > evenGreen ? 'var(--crimson)' : 'var(--emerald)'}">Green Even ${evenGreen} / Odd ${oddGreen}</strong>` : ''}
            ${dungeon.sleepingSerpents ? ` · <strong style="color:var(--cobalt)">Sleeping Serpents (${dungeon.monsters.filter((m) => !m.defeated && m.sleeping).length} asleep)</strong>` : ''}
          </div>
        </div>
        ${isWideBoss ? `
          <div class="wing-tabs" role="group" aria-label="Boss dungeon zoom view">
            <button class="wing-btn ${ui.bossWing === 'full' ? 'active' : ''}" data-act="boss-wing" data-wing="full">Full</button>
            <button class="wing-btn ${ui.bossWing === 'west' ? 'active' : ''}" data-act="boss-wing" data-wing="west">West</button>
            <button class="wing-btn ${ui.bossWing === 'east' ? 'active' : ''}" data-act="boss-wing" data-wing="east">East</button>
          </div>
        ` : ''}
      </div>
      ${dungeon.isBoss && region.bossRule ? `
        <div style="font-size:12px;padding:6px 8px;margin-bottom:8px;border-radius:8px;background:var(--sheet-2);border:1px solid var(--line-soft)">
          <strong>${esc(region.bossRule.title)}:</strong> ${esc(region.bossRule.desc)}
        </div>
      ` : ''}
      <div class="dungeon-grid-wrap">
        <div class="${gridClass}" style="--cols:${visCols}">${cellsHtml}</div>
      </div>
      <div class="col-xp-row ${isWideBoss ? 'boss-grid' : ''}" style="--cols:${visCols}">${colDots}</div>
    </div>
  `;
}

// --- Render Monsters & Trap Reference ---
function renderMonstersPanel(state) {
  const region = getRegion(state);
  const dungeon = state.dungeon;
  const preview = dungeon && state.phase === 'monster_phase' ? previewMonsterAttacks(state) : null;
  const threatenedIds = new Set((preview?.attackers || []).map((a) => a.defId));

  const slots = ['m1', 'm2', 'boss'];
  const cards = slots.map((slot) => {
    const mdef = region.monsters[slot];
    const inDungeon = dungeon ? dungeon.monsters.filter((m) => m.slot === slot) : [];
    const aliveCount = inDungeon.filter((m) => !m.defeated).length;
    const isThreat = threatenedIds.has(mdef.id) && aliveCount > 0;
    const isCleared = dungeon && inDungeon.length > 0 && aliveCount === 0;
    const effDef = dungeon && inDungeon.length > 0 ? getMonsterDefValue(state, inDungeon[0]) : (mdef.id === 'gareth' ? 99 : Math.max(1, mdef.def - (state.tactics ? 1 : 0)));
    let dispDmg = mdef.dmg;
    if (mdef.id === 'gareth') {
      dispDmg = dungeon ? countUnmarkedTraps(dungeon) : '?';
    } else if (mdef.id === 'vhor_gi_shan') {
      dispDmg = 1 + (state.unmarkedCursedRunesPast || 0) + (dungeon ? countUnmarkedTraps(dungeon) : 0);
    } else if (mdef.id === 'the_maestro') {
      const uniq = new Set((state.dice || []).filter((d) => d.status !== 'sacrificed' && d.status !== 'discarded').map((d) => d.val)).size;
      dispDmg = uniq > 0 ? uniq : '*';
    } else if (mdef.id === 'koraviss') {
      dispDmg = mdef.dmg + (state.poisonedHpCount || 0);
    } else if (mdef.id === 'berserk_piranha') {
      const anyMarkedTrap = dungeon ? dungeon.cells.some((row) => row.some((c) => c.type === 'trap' && c.mark !== null)) : false;
      dispDmg = anyMarkedTrap ? 2 : mdef.dmg;
    } else if (mdef.id === 'dire_golem') {
      dispDmg = dungeon?.trapTriggeredHere ? 4 : mdef.dmg;
    }

    return `
      <div class="mon-card ${isThreat ? 'threat' : ''} ${isCleared ? 'cleared' : ''}">
        <div class="mon-ico">${monsterArt(mdef.id)}</div>
        <div style="flex:1">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:4px">
            <strong style="font-size:14px">${esc(mdef.name)}${mdef.ongoing ? '*' : ''}</strong>
            ${dungeon && inDungeon.length > 0 ? `<span class="badge ${aliveCount > 0 ? 'badge-crimson' : 'badge-emerald'}">${aliveCount}/${inDungeon.length}</span>` : ''}
          </div>
          <div class="mon-stats">
            <span class="stat-chip trg">${mdef.trigger >= 99 ? '✦' : `${mdef.trigger}+`}</span>
            <span class="stat-chip dmg">${mdef.trigger >= 99 && mdef.dmg === 0 ? 'Spawns' : `${dispDmg} DMG`}</span>
            <span class="stat-chip def">${effDef >= 99 ? 'DEF —' : `DEF ${effDef}+`}</span>
            <span class="stat-chip">♥ ${mdef.hp}</span>
            <span class="stat-chip">★ ${mdef.xp} XP</span>
          </div>
          ${mdef.abilityText ? `<div class="mon-ability">${esc(mdef.abilityText)}</div>` : ''}
        </div>
      </div>
    `;
  }).join('');

  const trap = region.trap;
  return `
    <div class="sheet">
      <div class="sheet-hdr">
        <h3>Monsters &amp; Trap</h3>
        <span class="badge">${esc(region.name)}</span>
      </div>
      <div class="monster-grid">
        ${cards}
        <div class="mon-card">
          <div class="mon-ico">${tileArt('trap', trap.baseId || trap.id)}</div>
          <div style="flex:1">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:4px">
              <strong style="font-size:14px">${esc(trap.name)}</strong>
              <span class="badge badge-cobalt">${trap.undisarmable ? 'Disarm X' : `Disarm ${trap.disarm}${trap.disarm < 6 ? '+' : ''}`}</span>
            </div>
            <div class="mon-ability">${esc(trap.desc)}</div>
          </div>
        </div>
      </div>
    </div>
  `;
}

// --- Render Hero Sheet (Right Column on Tablet/Desktop, Hero Tab on Phone) ---
function renderHeroSheet(state) {
  const hero = getHero(state);
  const region = getRegion(state);
  const hp = getHealthSummary(state);

  const hpGroupsHtml = state.health.groups.map((g, idx) => {
    const p = g.poisoned || 0;
    const usable = Math.max(0, g.size - p);
    let pips = '';
    for (let i = 0; i < g.size; i++) {
      if (i >= usable) {
        pips += `<span class="hp-pip poisoned" title="Poisoned (crossed out &amp; circled)">⊗</span>`;
      } else {
        const cls = !g.unlocked ? 'locked' : i < g.used ? 'used' : '';
        pips += `<span class="hp-pip ${cls}">${!g.unlocked ? '+' : i < g.used ? '✕' : '+'}</span>`;
      }
    }
    const statusTxt = g.unlocked
      ? `${Math.max(0, usable - g.used)} left${p > 0 ? `, ${p} poisoned` : ''}`
      : p > 0 ? `Locked (${p} poisoned)` : 'Locked';
    return `<div class="hp-group ${g.unlocked ? 'unlocked' : ''}" title="Group ${idx + 1}: ${g.size} HP (${statusTxt})">${pips}</div>`;
  }).join('');

  const xpNodesHtml = hero.xpBonuses.map((b, idx) => {
    const unlocked = state.xpBonusesClaimed.includes(idx);
    return `
      <div class="xp-node ${unlocked ? 'unlocked' : ''}">
        <div style="font-weight:800">${b.xp} XP</div>
        <div>${esc(b.label)}</div>
      </div>
    `;
  }).join('');

  const weaponsHtml = hero.weapons.map((w) => {
    const owned = state.weapons.includes(w.id);
    const active = owned && state.selectedWeaponId === w.id;
    const effRange = getEffectiveWeaponRange(state, w);
    return `
      <button class="gear-row ${owned ? (active ? 'active' : 'unlocked') : 'locked'}"
        data-act="select-weapon" data-id="${w.id}" ${!owned ? 'disabled' : ''}>
        <div style="display:flex;align-items:center;gap:8px">
          ${rangeArt(w.dir)}
          <div>
            <div class="gear-title">${esc(w.name)} ${!owned ? `<span class="badge">${w.xp} XP</span>` : ''}</div>
            <div class="gear-meta">Range ${owned ? effRange : w.range} · ${esc(RANGE_META[w.dir]?.name || w.dir)}${w.effect ? ` · ${esc(w.effect.label)}` : ''}</div>
          </div>
        </div>
        ${active ? `<span class="badge badge-cobalt">Active</span>` : owned ? `<span class="badge">Owned</span>` : ''}
      </button>
    `;
  }).join('');

  const relicsHtml = hero.relics.map((r) => {
    const st = state.relics[r.id];
    const owned = st?.unlocked;
    const chargesLeft = st?.chargesLeft || 0;
    const base = getRelicBaseId(r);
    const passiveOnly = [
      'iron_crest',
      'jade_crest',
      'scarlet_crest',
      'ivory_crest',
      'enchanted_chainmail',
      'heirloom_platemail',
      'runed_shield',
      'crystal_arrows',
      'scroll_of_final_strike',
      'scroll_of_plenty',
      'blood_chalice',
      'scarlet_tunic',
    ].includes(base);
    const anytimeInDungeon = ['elder_salve', 'improved_salve', 'frost_giant_hand', 'chalk', 'cursed_orb'].includes(base);
    const canClick =
      owned &&
      chargesLeft > 0 &&
      !passiveOnly &&
      state.dungeon &&
      state.turn.pending.length === 0 &&
      (state.phase === 'explore' || state.phase === 'monster_phase' || (anytimeInDungeon && state.phase === 'pre_roll'));
    let dots = '';
    for (let i = 0; i < r.charges; i++) {
      dots += `<span class="charge-dot ${i < chargesLeft ? 'full' : ''}">⚡</span>`;
    }
    return `
      <button class="gear-row ${owned ? 'unlocked' : 'locked'}"
        data-act="use-relic-click" data-id="${r.id}" ${!canClick ? 'disabled' : ''}>
        <div style="flex:1">
          <div class="gear-title">${esc(r.name)} ${!owned ? `<span class="badge">${r.xp} XP</span>` : ''}</div>
          <div class="gear-meta">${esc(r.desc)}</div>
        </div>
        <div class="charges" title="${chargesLeft}/${r.charges} charges left">${dots}</div>
      </button>
    `;
  }).join('');

  const progressHtml = region.dungeons.map((d) => {
    const done = state.completedDungeons[d.id];
    const cur = state.dungeon?.id === d.id;
    return `<span class="badge ${done ? 'badge-emerald' : cur ? 'badge-cobalt' : ''}">${done ? '✓ ' : cur ? '▶ ' : ''}${esc(d.name)}</span>`;
  }).join('');

  return `
    <div class="sheet">
      <div style="display:flex;gap:10px;align-items:center;margin-bottom:10px">
        ${heroPortraitSvg(hero.id)}
        <div style="flex:1">
          <h3 style="font-size:18px">${esc(hero.name)}</h3>
          <div style="font-size:12.5px;color:var(--mute);font-weight:600">${esc(hero.title)}</div>
        </div>
        ${state.dungeon && state.turn.pending.length === 0 && (state.phase === 'explore' || state.phase === 'monster_phase') ? `<button class="btn btn-xs btn-ghost" data-act="open-ability" ${!canUseHeroAbilityNow(state) ? 'disabled' : ''}>Use Ability</button>` : ''}
      </div>
      <div style="font-size:12.5px;padding:7px 9px;border-radius:8px;background:var(--sheet-2);border:1px solid var(--line-soft);margin-bottom:10px">
        <strong>${esc(hero.ability.name)}:</strong> ${esc(hero.ability.desc)}${hero.ability.id === 'undead_army' ? ` <span class="badge badge-plum">${state.undeadArmyLeft ?? 4}/4 left</span>` : ''}
      </div>

      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:5px">
        <strong style="font-size:12.5px;text-transform:uppercase;letter-spacing:0.04em">Health (${hp.remaining}/${hp.unlockedTotal})${hp.poisonedTotal > 0 ? ` · <span style="color:var(--plum)">⊗${hp.poisonedTotal}</span>` : ''}</strong>
        ${state.items.health_potion > 0 && hp.nextLockedIdx !== -1 ? `<button class="btn btn-xs btn-emerald" data-act="use-hp">Unlock Next (+${Math.max(0, state.health.groups[hp.nextLockedIdx].size - (state.health.groups[hp.nextLockedIdx].poisoned || 0))})</button>` : ''}
      </div>
      <div class="health-groups">${hpGroupsHtml}</div>

      <div style="margin-top:12px">
        <div style="display:flex;align-items:center;justify-content:space-between">
          <strong style="font-size:12.5px;text-transform:uppercase;letter-spacing:0.04em">Experience Milestones</strong>
          <span class="badge badge-gold">${state.xp} XP</span>
        </div>
        <div class="xp-track">${xpNodesHtml}</div>
      </div>

      <div style="margin-top:12px">
        <strong style="font-size:12.5px;text-transform:uppercase;letter-spacing:0.04em;display:block;margin-bottom:5px">Weapons</strong>
        <div class="gear-list">${weaponsHtml}</div>
      </div>

      <div style="margin-top:12px">
        <strong style="font-size:12.5px;text-transform:uppercase;letter-spacing:0.04em;display:block;margin-bottom:5px">Relics</strong>
        <div class="gear-list">${relicsHtml}</div>
      </div>

      <div style="margin-top:12px">
        <strong style="font-size:12.5px;text-transform:uppercase;letter-spacing:0.04em;display:block;margin-bottom:5px">Quest Progress</strong>
        <div style="display:flex;flex-wrap:wrap;gap:5px">${progressHtml}</div>
      </div>

      ${state.dungeon && state.phase !== 'victory' && state.phase !== 'defeat' ? `
        <div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--line-soft);display:flex;justify-content:flex-end">
          <button class="btn btn-xs btn-ghost" data-act="confirm-concede">Abandon Run</button>
        </div>
      ` : ''}
    </div>
  `;
}

function renderLogPanel(state) {
  return `
    <div class="sheet">
      <div class="sheet-hdr">
        <h3>Chronicle Log</h3>
        <span class="badge">${state.log.length} entries</span>
      </div>
      <ul class="log-list">
        ${state.log.map((l) => `<li>${esc(l)}</li>`).join('')}
      </ul>
    </div>
  `;
}

// --- Render Play Screen (Adaptive Phone + Tablet) ---
function renderPlay() {
  const s = ui.state;
  let mainContent = '';

  if (s.phase === 'select_dungeon') {
    mainContent = renderDungeonPicker(s);
  } else if (s.phase === 'reward_choice') {
    mainContent = renderRewardChoice(s);
  } else if (s.phase === 'victory' || s.phase === 'defeat') {
    mainContent = renderEndScreen(s) + (s.dungeon ? `<div style="margin-top:10px">${renderDungeonMap(s)}</div>` : '');
  } else {
    mainContent = renderDiceTray(s) + renderDungeonMap(s);
  }

  return `
    ${renderStickyChrome()}
    <div class="play-layout">
      <div class="table-column">
        ${mainContent}
        <div class="desktop-only" style="margin-top:12px">
          ${renderMonstersPanel(s)}
        </div>
        <div class="mobile-tabs" role="tablist" aria-label="Quest sheet sections">
          <button class="mobile-tab ${ui.mobileTab === 'hero' ? 'active' : ''}" data-act="mobile-tab" data-tab="hero" role="tab" aria-selected="${ui.mobileTab === 'hero'}">Hero Sheet</button>
          <button class="mobile-tab ${ui.mobileTab === 'monsters' ? 'active' : ''}" data-act="mobile-tab" data-tab="monsters" role="tab" aria-selected="${ui.mobileTab === 'monsters'}">Monsters &amp; Trap</button>
          <button class="mobile-tab ${ui.mobileTab === 'log' ? 'active' : ''}" data-act="mobile-tab" data-tab="log" role="tab" aria-selected="${ui.mobileTab === 'log'}">Log</button>
        </div>
        <div class="mobile-only" style="margin-top:10px">
          ${ui.mobileTab === 'hero' ? renderHeroSheet(s) : ui.mobileTab === 'monsters' ? renderMonstersPanel(s) : renderLogPanel(s)}
        </div>
      </div>
      <aside class="hero-column desktop-only" aria-label="Hero character sheet">
        ${renderHeroSheet(s)}
        <div style="margin-top:10px">${renderLogPanel(s)}</div>
      </aside>
    </div>
  `;
}

function render() {
  root.innerHTML = `<div class="app">${ui.screen === 'play' && ui.state ? renderPlay() : renderHome()}</div>`;
}

// --- Modal Builders ---

function getAbilityTargetsForSacrifice(abId, sacDie, unusedAll) {
  const others = unusedAll.filter((d) => d.id !== sacDie.id);
  if (abId === 'beam_of_energy') return others.filter((d) => d.val <= 3);
  if (abId === 'channeled_rage' || abId === 'beacon_of_light') return others.filter((d) => d.val < 6);
  if (abId === 'blade_and_claw') return others.filter((d) => d.val < 6 || d.val > 1);
  return others;
}

function canUseHeroAbilityNow(state) {
  if (!state || !state.dungeon || state.turn.pending.length > 0) return false;
  if (state.phase !== 'monster_phase' && state.phase !== 'explore') return false;
  const hero = getHero(state);
  const abId = hero.ability.id;
  if (abId === 'ground_shake') {
    return (
      state.phase === 'monster_phase' &&
      !state.turn.monstersAttacked &&
      !state.turn.groundShakeUsed &&
      state.dice.some((d) => d.kind === 'evil' && d.status === 'unused')
    );
  }
  if (abId === 'two_of_a_kind') {
    const doubles = state.turn.naturalDoublesVals || [];
    return (
      !state.turn.twoOfAKindUsed &&
      state.turn.wanderingResolved &&
      doubles.length > 0 &&
      state.dice.some((d) => d.status === 'unused' && doubles.some((v) => d.val !== v))
    );
  }
  if (abId === 'undead_army') {
    return (
      state.phase === 'explore' &&
      (state.undeadArmyLeft || 0) > 0 &&
      state.dice.some((d) => d.status === 'unused' && d.val < 6)
    );
  }
  const unusedGood = state.dice.filter((d) => d.kind === 'good' && d.status === 'unused');
  if (unusedGood.length === 0) return false;
  if (abId === 'finesse') return !state.turn.finesseUsed;
  if (abId === 'trick_shot') return true;
  const unusedAll = state.dice.filter((d) => d.status === 'unused');
  return unusedGood.some((sac) => getAbilityTargetsForSacrifice(abId, sac, unusedAll).length > 0);
}

function openAbilityModal(sel = {}) {
  const s = ui.state;
  const hero = getHero(s);
  const ab = hero.ability;
  const unusedGood = s.dice.filter((d) => d.kind === 'good' && d.status === 'unused');
  const unusedEvil = s.dice.filter((d) => d.kind === 'evil' && d.status === 'unused');
  const unusedAll = s.dice.filter((d) => d.status === 'unused');

  if (ab.id === 'undead_army') {
    const elig = unusedAll.filter((d) => d.val < 6);
    if (elig.length === 0 || (s.undeadArmyLeft || 0) <= 0) return;
    if (!elig.some((d) => d.id === ui.selectedDieId)) {
      ui.selectedDieId = elig[0].id;
    }
    const selDie = s.dice.find((d) => d.id === ui.selectedDieId);
    const maxB = Math.min(6 - selDie.val, Object.keys(s.completedDungeons || {}).length + 1);
    ui.armed = { kind: 'undead_army', bonus: maxB };
    render();
    return;
  }

  if (ab.id === 'two_of_a_kind') {
    const doubles = s.turn.naturalDoublesVals || [];
    const btns = [];
    for (const mv of doubles) {
      for (const d of unusedAll) {
        if (d.val !== mv) {
          btns.push(`<button class="btn btn-cobalt" data-mact="two-of-a-kind" data-val="${mv}" data-id="${d.id}">${d.kind === 'good' ? 'Good' : 'Evil'} [${d.val} → ${mv}]</button>`);
        }
      }
    }
    openModal(`
      <div class="modal-head"><h3>${esc(ab.name)}</h3><button class="btn btn-xs btn-ghost" data-modal-close>✕</button></div>
      <div class="modal-body">
        <p>${esc(ab.desc)}</p>
        <div class="prompt-actions">
          ${btns.join('') || '<p>No eligible die to match your natural doubles.</p>'}
        </div>
      </div>
    `);
    return;
  }

  if (ab.id === 'ground_shake') {
    openModal(`
      <div class="modal-head"><h3>${esc(ab.name)}</h3><button class="btn btn-xs btn-ghost" data-modal-close>✕</button></div>
      <form id="groundShakeForm" class="modal-body">
        <p>${esc(ab.desc)}</p>
        <div style="display:flex;flex-wrap:wrap;gap:10px;margin-bottom:12px">
          ${unusedEvil.map((d) => `<label style="display:flex;align-items:center;gap:6px;padding:8px;border:1.5px solid var(--line-soft);border-radius:8px;background:var(--sheet-2)"><input type="checkbox" name="die" value="${d.id}" checked> Evil [${d.val}]</label>`).join('')}
        </div>
        <div class="modal-foot" style="margin:0 -14px -14px">
          <button type="button" class="btn btn-sm btn-ghost" data-modal-close>Cancel</button>
          <button type="submit" class="btn btn-sm btn-primary" ${unusedEvil.length ? '' : 'disabled'}>Reroll Selected Evil Dice</button>
        </div>
      </form>
    `);
    return;
  }

  if (ab.id === 'finesse') {
    openModal(`
      <div class="modal-head"><h3>${esc(ab.name)}</h3><button class="btn btn-xs btn-ghost" data-modal-close>✕</button></div>
      <div class="modal-body">
        <p>${esc(ab.desc)}</p>
        <div class="prompt-actions">
          ${unusedGood.map((d) => `<button class="btn btn-cobalt" data-mact="finesse-flip" data-id="${d.id}">Flip Good [${d.val} → ${7 - d.val}]</button>`).join('')}
        </div>
      </div>
    `);
    return;
  }

  if (ab.id === 'trick_shot') {
    openModal(`
      <div class="modal-head"><h3>${esc(ab.name)}</h3><button class="btn btn-xs btn-ghost" data-modal-close>✕</button></div>
      <div class="modal-body">
        <p>${esc(ab.desc)}</p>
        <div class="prompt-actions">
          ${unusedGood.map((d) => `<button class="btn btn-emerald" data-mact="trick-shot" data-id="${d.id}">Sacrifice Good [${d.val}] (+2 Range)</button>`).join('')}
        </div>
      </div>
    `);
    return;
  }

  // Abilities that sacrifice a Good Die to modify a DIFFERENT unused die
  const defaultSac =
    unusedGood.find((d) => d.id === sel.sacId) ||
    unusedGood.find((d) => getAbilityTargetsForSacrifice(ab.id, d, unusedAll).length > 0) ||
    unusedGood[0];
  if (!defaultSac) return;

  const sacId = defaultSac.id;
  const optsSac = unusedGood
    .map((d) => `<option value="${d.id}" ${d.id === sacId ? 'selected' : ''}>Good [${d.val}]</option>`)
    .join('');
  const selectStyle = 'padding:6px;border-radius:6px;border:1.5px solid var(--line);background:var(--sheet-2)';

  if (ab.id === 'beam_of_energy') {
    const targets = getAbilityTargetsForSacrifice(ab.id, defaultSac, unusedAll);
    const chosenTgt = targets.find((d) => d.id === sel.tgtId)?.id || targets[0]?.id || '';
    const lowOpts = targets
      .map((d) => `<option value="${d.id}" ${d.id === chosenTgt ? 'selected' : ''}>${d.kind === 'good' ? 'Good' : 'Evil'} [${d.val} → ${d.val * 2}]</option>`)
      .join('');
    openModal(`
      <div class="modal-head"><h3>${esc(ab.name)}</h3><button class="btn btn-xs btn-ghost" data-modal-close>✕</button></div>
      <form id="abilityForm" class="modal-body">
        <p>${esc(ab.desc)}</p>
        <div style="display:grid;gap:10px">
          <label>Sacrifice Good Die: <select name="sac" style="${selectStyle}">${optsSac}</select></label>
          ${targets.length
            ? `<label>Double Die (≤ 3): <select name="tgt" style="${selectStyle}">${lowOpts}</select></label>`
            : `<p style="color:var(--crimson);margin:0">No other unused die with value 3 or less to double.</p>`}
        </div>
        <div class="modal-foot" style="margin:14px -14px -14px">
          <button type="button" class="btn btn-sm btn-ghost" data-modal-close>Cancel</button>
          <button type="submit" class="btn btn-sm btn-primary" ${targets.length ? '' : 'disabled'}>Activate</button>
        </div>
      </form>
    `);
    return;
  }

  if (ab.id === 'channeled_rage' || ab.id === 'beacon_of_light') {
    const delta = ab.id === 'channeled_rage' ? (sel.delta === 1 ? 1 : 2) : defaultSac.val;
    const targets = getAbilityTargetsForSacrifice(ab.id, defaultSac, unusedAll);
    const chosenTgt = targets.find((d) => d.id === sel.tgtId)?.id || targets[0]?.id || '';
    const tgtOpts = targets
      .map((d) => `<option value="${d.id}" ${d.id === chosenTgt ? 'selected' : ''}>${d.kind === 'good' ? 'Good' : 'Evil'} [${d.val} → ${Math.min(6, d.val + delta)}]</option>`)
      .join('');
    openModal(`
      <div class="modal-head"><h3>${esc(ab.name)}</h3><button class="btn btn-xs btn-ghost" data-modal-close>✕</button></div>
      <form id="abilityForm" class="modal-body">
        <p>${esc(ab.desc)}</p>
        <div style="display:grid;gap:10px">
          <label>Sacrifice Good Die: <select name="sac" style="${selectStyle}">${optsSac}</select></label>
          ${ab.id === 'channeled_rage' ? `<label>Increase by: <select name="delta" style="${selectStyle}"><option value="2" ${delta === 2 ? 'selected' : ''}>+2</option><option value="1" ${delta === 1 ? 'selected' : ''}>+1</option></select></label>` : ''}
          ${targets.length
            ? `<label>Target Die: <select name="tgt" style="${selectStyle}">${tgtOpts}</select></label>`
            : `<p style="color:var(--crimson);margin:0">No other unused die below 6 to increase.</p>`}
        </div>
        <div class="modal-foot" style="margin:14px -14px -14px">
          <button type="button" class="btn btn-sm btn-ghost" data-modal-close>Cancel</button>
          <button type="submit" class="btn btn-sm btn-primary" ${targets.length ? '' : 'disabled'}>Activate</button>
        </div>
      </form>
    `);
    return;
  }

  if (ab.id === 'blade_and_claw') {
    const others = unusedAll.filter((d) => d.id !== sacId);
    const upCands = others.filter((d) => d.val < 6 && d.id !== sel.downId);
    const downCands = others.filter((d) => d.val > 1 && d.id !== sel.upId);
    let chosenUp = upCands.some((d) => d.id === sel.upId) ? sel.upId : '';
    let chosenDown = downCands.some((d) => d.id === sel.downId) ? sel.downId : '';
    if (sel.upId === undefined && sel.downId === undefined) {
      if (upCands.length > 0) chosenUp = upCands[0].id;
      else if (downCands.length > 0) chosenDown = downCands[0].id;
    }
    const upOpts = others
      .filter((d) => d.val < 6 && d.id !== chosenDown)
      .map((d) => `<option value="${d.id}" ${d.id === chosenUp ? 'selected' : ''}>${d.kind === 'good' ? 'Good' : 'Evil'} [${d.val} → ${d.val + 1}]</option>`)
      .join('');
    const downOpts = others
      .filter((d) => d.val > 1 && d.id !== chosenUp)
      .map((d) => `<option value="${d.id}" ${d.id === chosenDown ? 'selected' : ''}>${d.kind === 'good' ? 'Good' : 'Evil'} [${d.val} → ${d.val - 1}]</option>`)
      .join('');
    const canSubmit = Boolean(chosenUp || chosenDown);
    openModal(`
      <div class="modal-head"><h3>${esc(ab.name)}</h3><button class="btn btn-xs btn-ghost" data-modal-close>✕</button></div>
      <form id="abilityForm" class="modal-body">
        <p>${esc(ab.desc)}</p>
        <div style="display:grid;gap:10px">
          <label>Sacrifice Good Die: <select name="sac" style="${selectStyle}">${optsSac}</select></label>
          <label>Increase (+1): <select name="up" style="${selectStyle}"><option value="" ${!chosenUp ? 'selected' : ''}>— None —</option>${upOpts}</select></label>
          <label>Decrease (-1): <select name="down" style="${selectStyle}"><option value="" ${!chosenDown ? 'selected' : ''}>— None —</option>${downOpts}</select></label>
          ${!canSubmit ? `<p style="color:var(--crimson);margin:0">Pick at least one other die to increase or decrease.</p>` : ''}
        </div>
        <div class="modal-foot" style="margin:14px -14px -14px">
          <button type="button" class="btn btn-sm btn-ghost" data-modal-close>Cancel</button>
          <button type="submit" class="btn btn-sm btn-primary" ${canSubmit ? '' : 'disabled'}>Activate</button>
        </div>
      </form>
    `);
  }
}

function openRelicModal(relicId) {
  const s = ui.state;
  const hero = getHero(s);
  const rDef = getRelicDef(hero, relicId);
  if (!rDef) return;
  const base = getRelicBaseId(rDef);

  if (base === 'saras_amulet' || base === 'smoke_amulet') {
    const next = useRelic(s, relicId);
    if (next === s) {
      openModal(`<div class="modal-head"><h3>${esc(rDef.name)}</h3><button class="btn btn-xs btn-ghost" data-modal-close>✕</button></div><div class="modal-body"><p>Usable during the Monster Phase before monsters attack (Smoke Amulet also triggers on Wandering Monsters).</p></div>`);
    } else {
      setState(next);
    }
    return;
  }
  if (base === 'heartstring_lute' || base === 'lute') {
    const next = useRelic(s, relicId);
    if (next === s) {
      const req = rDef.reqVal || 4;
      openModal(`<div class="modal-head"><h3>${esc(rDef.name)}</h3><button class="btn btn-xs btn-ghost" data-modal-close>✕</button></div><div class="modal-body"><p>Usable during the Monster Phase before monsters attack when at least one <strong>${req}</strong> is in your active dice pool.</p></div>`);
    } else {
      setState(next);
    }
    return;
  }
  if (base === 'ring_of_confounding') {
    const next = useRelic(s, relicId);
    if (next === s) {
      openModal(`<div class="modal-head"><h3>${esc(rDef.name)}</h3><button class="btn btn-xs btn-ghost" data-modal-close>✕</button></div><div class="modal-body"><p>No unused Evil Dice to reroll.</p></div>`);
    } else {
      setState(next);
    }
    return;
  }
  if (base === 'ring_of_repeat') {
    const next = useRelic(s, relicId);
    if (next === s) {
      openModal(`<div class="modal-head"><h3>${esc(rDef.name)}</h3><button class="btn btn-xs btn-ghost" data-modal-close>✕</button></div><div class="modal-body"><p>No matching unused dice to reroll right now.</p></div>`);
    } else {
      setState(next);
    }
    return;
  }
  if (
    base === 'frost_giant_hand' ||
    base === 'gabriels_timepiece' ||
    base === 'love_letter' ||
    base === 'heavy_platemail' ||
    base === 'festarios_spyglass'
  ) {
    const next = useRelic(s, relicId);
    if (next === s) {
      openModal(`<div class="modal-head"><h3>${esc(rDef.name)}</h3><button class="btn btn-xs btn-ghost" data-modal-close>✕</button></div><div class="modal-body"><p>${esc(rDef.name)} is already active or not usable right now.</p></div>`);
    } else {
      setState(next);
    }
    return;
  }
  if (base === 'wyrm_egg') {
    const next = useRelic(s, relicId);
    if (next === s) {
      openModal(`<div class="modal-head"><h3>${esc(rDef.name)}</h3><button class="btn btn-xs btn-ghost" data-modal-close>✕</button></div><div class="modal-body"><p>Usable during Explore after completing at least 1 dungeon, when an open space is within 3 Range.</p></div>`);
    } else {
      setState(next);
    }
    return;
  }
  if (base === 'shadow_cloak') {
    const next = useRelic(s, relicId);
    if (next === s) {
      openModal(`<div class="modal-head"><h3>Shadow Cloak</h3><button class="btn btn-xs btn-ghost" data-modal-close>✕</button></div><div class="modal-body"><p>Good Dice total must be strictly higher than Evil Dice total to activate Shadow Cloak.</p></div>`);
    } else {
      setState(next);
    }
    return;
  }
  if (base === 'heirloom_shield') {
    const next = useRelic(s, relicId);
    if (next === s) {
      const req = rDef.reqVal || 6;
      openModal(`<div class="modal-head"><h3>Heirloom Shield</h3><button class="btn btn-xs btn-ghost" data-modal-close>✕</button></div><div class="modal-body"><p>You must have a <strong>${req}</strong> in your active dice pool to activate Heirloom Shield.</p></div>`);
    } else {
      setState(next);
    }
    return;
  }
  if (base === 'steam_powered_boots') {
    ui.armed = { kind: 'steam_boots', relicId };
    render();
    return;
  }
  if (base === 'old_boots') {
    if (s.phase !== 'explore' || s.turn.relicOncePerTurnUsed[relicId]) {
      openModal(`<div class="modal-head"><h3>${esc(rDef.name)}</h3><button class="btn btn-xs btn-ghost" data-modal-close>✕</button></div><div class="modal-body"><p>Old Boots can be used once per turn during Explore to mark [2] adjacent to a marked space.</p></div>`);
      return;
    }
    ui.armed = { kind: 'old_boots', relicId };
    render();
    return;
  }
  if (base === 'chalk') {
    ui.armed = { kind: 'chalk', relicId };
    render();
    return;
  }
  if (base === 'lucky_helm') {
    if (!s.turn.attackedThisTurn || s.phase !== 'explore') {
      openModal(`<div class="modal-head"><h3>${esc(rDef.name)}</h3><button class="btn btn-xs btn-ghost" data-modal-close>✕</button></div><div class="modal-body"><p>Lucky Helm can only be used during Explore on a turn in which you were attacked.</p></div>`);
      return;
    }
    ui.armed = { kind: 'lucky_helm', relicId };
    render();
    return;
  }
  if (base === 'liars_lyre') {
    const unusedGood = s.dice.filter((d) => d.kind === 'good' && d.status === 'unused');
    const unusedEvil = s.dice.filter((d) => d.kind === 'evil' && d.status === 'unused');
    const seen = new Set();
    const pairs = [];
    for (const g of unusedGood) {
      for (const e of unusedEvil) {
        if (g.val === e.val) continue;
        const k = `${g.val}-${e.val}`;
        if (seen.has(k)) continue;
        seen.add(k);
        pairs.push({ g, e });
      }
    }
    openModal(`
      <div class="modal-head"><h3>${esc(rDef.name)}</h3><button class="btn btn-xs btn-ghost" data-modal-close>✕</button></div>
      <div class="modal-body">
        <p>${esc(rDef.desc)}</p>
        <div class="prompt-actions">
          ${pairs.map(({ g, e }) => `<button class="btn btn-plum" data-mact="liars-lyre" data-id="${relicId}" data-gid="${g.id}" data-eid="${e.id}">Swap Good [${g.val}] ↔ Evil [${e.val}]</button>`).join('') || '<p>Need an unused Good Die and Evil Die with different values to swap.</p>'}
        </div>
      </div>
    `);
    return;
  }
  if (base === 'wand_of_shrinking') {
    const unused = s.dice.filter((d) => d.status === 'unused' && d.val > 1);
    openModal(`
      <div class="modal-head"><h3>${esc(rDef.name)}</h3><button class="btn btn-xs btn-ghost" data-modal-close>✕</button></div>
      <div class="modal-body">
        <p>Decrease an unused die by 1 (min 1):</p>
        <div class="prompt-actions">
          ${unused.map((d) => `<button class="btn btn-plum" data-mact="relic-die" data-id="${relicId}" data-did="${d.id}">${d.kind} [${d.val} → ${d.val - 1}]</button>`).join('') || '<p>No dice above 1.</p>'}
        </div>
      </div>
    `);
    return;
  }
  if (base === 'cursed_statue_any' || base === 'cursed_statue_adj') {
    openModal(`
      <div class="modal-head"><h3>${esc(rDef.name)}</h3><button class="btn btn-xs btn-ghost" data-modal-close>✕</button></div>
      <div class="modal-body">
        <p>${esc(rDef.desc)} Choose the number to ink:</p>
        <div class="prompt-actions">
          ${[1, 2, 3, 4, 5, 6].map((v) => `<button class="btn btn-plum" data-mact="arm-cursed" data-id="${relicId}" data-val="${v}">${v}</button>`).join('')}
        </div>
      </div>
    `);
    return;
  }
  if (base === 'elder_salve') {
    const unusedEvil = s.dice.filter((d) => d.kind === 'evil' && d.status === 'unused' && d.val > 1);
    openModal(`
      <div class="modal-head"><h3>${esc(rDef.name)}</h3><button class="btn btn-xs btn-ghost" data-modal-close>✕</button></div>
      <div class="modal-body">
        <p>${esc(rDef.desc)}</p>
        <div class="prompt-actions">
          <button class="btn btn-emerald" data-mact="elder-hp" data-id="${relicId}">Gain 1 Health Potion</button>
          ${unusedEvil.map((d) => `<button class="btn btn-cobalt" data-mact="elder-evil" data-id="${relicId}" data-did="${d.id}">Reduce Evil [${d.val}→${d.val - 1}]</button>`).join('')}
        </div>
      </div>
    `);
    return;
  }
  if (base === 'improved_salve') {
    const unusedEvil = s.dice.filter((d) => d.kind === 'evil' && d.status === 'unused' && d.val < 6);
    openModal(`
      <div class="modal-head"><h3>${esc(rDef.name)}</h3><button class="btn btn-xs btn-ghost" data-modal-close>✕</button></div>
      <div class="modal-body">
        <p>${esc(rDef.desc)}</p>
        <div class="prompt-actions">
          <button class="btn btn-emerald" data-mact="improved-hp" data-id="${relicId}">Gain 1 Health Potion</button>
          ${unusedEvil.map((d) => `<button class="btn btn-cobalt" data-mact="improved-evil" data-id="${relicId}" data-did="${d.id}" data-delta="1">Evil [${d.val}→${Math.min(6, d.val + 1)}] (+1)</button>`).join('')}
          ${unusedEvil.filter((d) => d.val <= 4).map((d) => `<button class="btn btn-plum" data-mact="improved-evil" data-id="${relicId}" data-did="${d.id}" data-delta="2">Evil [${d.val}→${Math.min(6, d.val + 2)}] (+2)</button>`).join('')}
        </div>
      </div>
    `);
    return;
  }
  if (base === 'rescued_fairy') {
    const items = getFairyEligibleItems(s);
    openModal(`
      <div class="modal-head"><h3>${esc(rDef.name)}</h3><button class="btn btn-xs btn-ghost" data-modal-close>✕</button></div>
      <div class="modal-body">
        <p>${esc(rDef.desc)}</p>
        <div class="prompt-actions">
          ${items.map((it) => `<button class="btn btn-emerald" data-mact="fairy-item" data-id="${relicId}" data-item="${it.id}">Collect ${it.amount > 1 ? `${it.amount}× ` : ''}${esc(it.kind.replace('_', ' '))} (${it.r + 1},${it.c + 1})</button>`).join('') || '<p>No uncollected items have an adjacent marked space yet.</p>'}
        </div>
      </div>
    `);
    return;
  }
  if (base === 'spiked_helm') {
    if (!s.turn.attackedThisTurn || s.phase !== 'explore') {
      openModal(`<div class="modal-head"><h3>${esc(rDef.name)}</h3><button class="btn btn-xs btn-ghost" data-modal-close>✕</button></div><div class="modal-body"><p>Spiked Helm can only be used during Explore on a turn in which you were attacked.</p></div>`);
      return;
    }
    const unused = s.dice.filter((d) => d.status === 'unused');
    const minVal = unused.length ? Math.min(...unused.map((d) => d.val)) : 0;
    const lowest = unused.filter((d) => d.val === minVal);
    openModal(`
      <div class="modal-head"><h3>${esc(rDef.name)}</h3><button class="btn btn-xs btn-ghost" data-modal-close>✕</button></div>
      <div class="modal-body">
        <p>Choose your lowest unused die ([${minVal}]) to mark twice:</p>
        <div class="prompt-actions">
          ${lowest.map((d) => `<button class="btn btn-plum" data-mact="relic-die" data-id="${relicId}" data-did="${d.id}">Repeat ${d.kind} [${d.val}] ×2</button>`).join('') || '<p>No unused dice.</p>'}
        </div>
      </div>
    `);
    return;
  }
  if (base === 'bone_helm') {
    if (!s.turn.attackedThisTurn) {
      openModal(`<div class="modal-head"><h3>${esc(rDef.name)}</h3><button class="btn btn-xs btn-ghost" data-modal-close>✕</button></div><div class="modal-body"><p>Bone Helm can only be used on a turn in which you were attacked.</p></div>`);
      return;
    }
    const unused = s.dice.filter((d) => d.status === 'unused' && d.val < 6);
    openModal(`
      <div class="modal-head"><h3>${esc(rDef.name)}</h3><button class="btn btn-xs btn-ghost" data-modal-close>✕</button></div>
      <div class="modal-body">
        <p>Increase an unused die by 1 (max 6):</p>
        <div class="prompt-actions">
          ${unused.map((d) => `<button class="btn btn-plum" data-mact="relic-die" data-id="${relicId}" data-did="${d.id}">${d.kind} [${d.val} → ${d.val + 1}]</button>`).join('') || '<p>No dice below 6.</p>'}
        </div>
      </div>
    `);
    return;
  }
  if (base === 'wand_of_growth') {
    const unused = s.dice.filter((d) => d.status === 'unused' && d.val < 6);
    openModal(`
      <div class="modal-head"><h3>${esc(rDef.name)}</h3><button class="btn btn-xs btn-ghost" data-modal-close>✕</button></div>
      <div class="modal-body">
        <p>Increase an unused die by 1 (max 6):</p>
        <div class="prompt-actions">
          ${unused.map((d) => `<button class="btn btn-plum" data-mact="relic-die" data-id="${relicId}" data-did="${d.id}">${d.kind} [${d.val} → ${d.val + 1}]</button>`).join('') || '<p>No dice below 6.</p>'}
        </div>
      </div>
    `);
    return;
  }
  if (base === 'destiny_mirror') {
    const unused = s.dice.filter((d) => d.status === 'unused');
    openModal(`
      <div class="modal-head"><h3>${esc(rDef.name)}</h3><button class="btn btn-xs btn-ghost" data-modal-close>✕</button></div>
      <div class="modal-body">
        <p>Flip any unused die to its opposite side:</p>
        <div class="prompt-actions">
          ${unused.map((d) => `<button class="btn btn-cobalt" data-mact="relic-die" data-id="${relicId}" data-did="${d.id}">Flip ${d.kind} [${d.val} → ${7 - d.val}]</button>`).join('') || '<p>No unused dice.</p>'}
        </div>
      </div>
    `);
    return;
  }
  if (base === 'ring_of_good_fortune') {
    const unusedGood = s.dice.filter((d) => d.kind === 'good' && d.status === 'unused');
    openModal(`
      <div class="modal-head"><h3>${esc(rDef.name)}</h3><button class="btn btn-xs btn-ghost" data-modal-close>✕</button></div>
      <div class="modal-body">
        <p>Choose an unused Good Die to reroll:</p>
        <div class="prompt-actions">
          ${unusedGood.map((d) => `<button class="btn btn-cobalt" data-mact="relic-die" data-id="${relicId}" data-did="${d.id}">Reroll Good [${d.val}]</button>`).join('') || '<p>No unused Good Dice.</p>'}
        </div>
      </div>
    `);
    return;
  }
  if (base === 'holy_ward') {
    const unusedEvil = s.dice.filter((d) => d.kind === 'evil' && d.status === 'unused' && d.val > 1);
    openModal(`
      <div class="modal-head"><h3>${esc(rDef.name)}</h3><button class="btn btn-xs btn-ghost" data-modal-close>✕</button></div>
      <div class="modal-body">
        <p>Decrease an unused Evil Die by 1:</p>
        <div class="prompt-actions">
          ${unusedEvil.map((d) => `<button class="btn btn-cobalt" data-mact="relic-die" data-id="${relicId}" data-did="${d.id}">Evil [${d.val} → ${d.val - 1}]</button>`).join('') || '<p>No Evil Dice above 1.</p>'}
        </div>
      </div>
    `);
    return;
  }
  if (base === 'bracers_of_strength') {
    const unused = s.dice.filter((d) => d.status === 'unused' && d.val < 6);
    openModal(`
      <div class="modal-head"><h3>${esc(rDef.name)}</h3><button class="btn btn-xs btn-ghost" data-modal-close>✕</button></div>
      <div class="modal-body">
        <p>Increase an unused die by 2 (max 6):</p>
        <div class="prompt-actions">
          ${unused.map((d) => `<button class="btn btn-plum" data-mact="relic-die" data-id="${relicId}" data-did="${d.id}">${d.kind} [${d.val} → ${Math.min(6, d.val + 2)}]</button>`).join('') || '<p>No dice below 6.</p>'}
        </div>
      </div>
    `);
    return;
  }
  if (base === 'wind_up_golem') {
    const usedGood = s.dice.filter((d) => d.kind === 'good' && d.status === 'used');
    openModal(`
      <div class="modal-head"><h3>${esc(rDef.name)}</h3><button class="btn btn-xs btn-ghost" data-modal-close>✕</button></div>
      <div class="modal-body">
        <p>Reroll an already-activated Good Die to use it again this turn:</p>
        <div class="prompt-actions">
          ${usedGood.map((d) => `<button class="btn btn-plum" data-mact="relic-die" data-id="${relicId}" data-did="${d.id}">Reroll Used Good [${d.val}]</button>`).join('') || '<p>Activate a Good Die first.</p>'}
        </div>
      </div>
    `);
    return;
  }
  if (base === 'wand_of_repeat') {
    const unused = s.dice.filter((d) => d.status === 'unused');
    openModal(`
      <div class="modal-head"><h3>${esc(rDef.name)}</h3><button class="btn btn-xs btn-ghost" data-modal-close>✕</button></div>
      <div class="modal-body">
        <p>Choose an unused die to mark twice:</p>
        <div class="prompt-actions">
          ${unused.map((d) => `<button class="btn btn-plum" data-mact="relic-die" data-id="${relicId}" data-did="${d.id}">Repeat ${d.kind} [${d.val}] ×2</button>`).join('') || '<p>No unused dice.</p>'}
        </div>
      </div>
    `);
    return;
  }
  if (base === 'cursed_orb') {
    const cols = getCursedOrbColumns(s);
    openModal(`
      <div class="modal-head"><h3>${esc(rDef.name)}</h3><button class="btn btn-xs btn-ghost" data-modal-close>✕</button></div>
      <div class="modal-body">
        <p>${esc(rDef.desc)}</p>
        <div class="prompt-actions">
          ${cols.map((c) => `<button class="btn btn-plum" data-mact="cursed-orb" data-id="${relicId}" data-col="${c}">Complete Col ${c + 1} (Take 2 DMG)</button>`).join('') || '<p>No incomplete columns available.</p>'}
        </div>
      </div>
    `);
    return;
  }
  if (base === 'great_ale') {
    const unusedGood = s.dice.filter((d) => d.kind === 'good' && d.status === 'unused');
    const canBoostAll = unusedGood.some((d) => d.val < 6);
    openModal(`
      <div class="modal-head"><h3>${esc(rDef.name)}</h3><button class="btn btn-xs btn-ghost" data-modal-close>✕</button></div>
      <div class="modal-body">
        <p>${esc(rDef.desc)}</p>
        ${canBoostAll ? `<div class="prompt-actions" style="margin-bottom:10px"><button class="btn btn-emerald" data-mact="great-ale-all" data-id="${relicId}">Increase ALL Good Dice by +1</button></div>` : ''}
        ${unusedGood.length > 0 ? `
          <div style="display:grid;gap:8px">
            ${unusedGood.map((d) => `
              <div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px">
                <strong style="font-size:13px">Set Good [${d.val}] to:</strong>
                ${[1, 2, 3, 4, 5, 6].filter((v) => v !== d.val).map((v) => `<button class="btn btn-xs btn-cobalt" data-mact="great-ale-set" data-id="${relicId}" data-did="${d.id}" data-val="${v}">${v}</button>`).join('')}
              </div>
            `).join('')}
          </div>
        ` : '<p>No unused Good Dice available.</p>'}
      </div>
    `);
    return;
  }
  if (base === 'ring_of_trickery') {
    const unusedEvil = s.dice.filter((d) => d.kind === 'evil' && d.status === 'unused');
    openModal(`
      <div class="modal-head"><h3>${esc(rDef.name)}</h3><button class="btn btn-xs btn-ghost" data-modal-close>✕</button></div>
      <div class="modal-body">
        <p>Choose an unused Evil Die to reroll:</p>
        <div class="prompt-actions">
          ${unusedEvil.map((d) => `<button class="btn btn-cobalt" data-mact="relic-die" data-id="${relicId}" data-did="${d.id}">Reroll Evil [${d.val}]</button>`).join('') || '<p>No unused Evil Dice.</p>'}
        </div>
      </div>
    `);
  }
}

function openXpRerollModal(kind) {
  const s = ui.state;
  if (kind === 'good' || kind === 'evil') {
    const list = s.dice.filter((d) => d.kind === kind && d.status === 'unused');
    openModal(`
      <div class="modal-head"><h3>XP Bonus: Reroll ${kind === 'good' ? 'Good' : 'Evil'} Die</h3><button class="btn btn-xs btn-ghost" data-modal-close>✕</button></div>
      <div class="modal-body">
        <div class="prompt-actions">
          ${list.map((d) => `<button class="btn btn-cobalt" data-mact="xpreroll-one" data-kind="${kind}" data-did="${d.id}">Reroll ${kind} [${d.val}]</button>`).join('')}
        </div>
      </div>
    `);
    return;
  }
  const unused = s.dice.filter((d) => d.status === 'unused');
  openModal(`
    <div class="modal-head"><h3>XP Bonus: Reroll All (1 or more)</h3><button class="btn btn-xs btn-ghost" data-modal-close>✕</button></div>
    <form id="xpRerollAllForm" class="modal-body">
      <p>Check the unused dice you want to reroll:</p>
      <div style="display:flex;flex-wrap:wrap;gap:10px;margin-bottom:12px">
        ${unused.map((d) => `<label style="display:flex;align-items:center;gap:6px;padding:8px;border:1.5px solid var(--line-soft);border-radius:8px;background:var(--sheet-2)"><input type="checkbox" name="die" value="${d.id}" checked> ${d.kind} [${d.val}]</label>`).join('')}
      </div>
      <div class="modal-foot" style="margin:0 -14px -14px">
        <button type="button" class="btn btn-sm btn-ghost" data-modal-close>Cancel</button>
        <button type="submit" class="btn btn-sm btn-primary">Reroll Selected</button>
      </div>
    </form>
  `);
}

function openScoresModal() {
  const scores = loadScores();
  const rows = scores.length
    ? scores.map((sc, i) => `
        <tr>
          <td><strong>#${i + 1}</strong></td>
          <td><strong>${esc(sc.initials)}</strong></td>
          <td><strong>${sc.xp} XP</strong></td>
          <td>${esc(HEROES[sc.heroId]?.name || sc.heroId)}</td>
          <td>${esc(REGIONS[sc.regionId]?.name || sc.regionId)}</td>
        </tr>
      `).join('')
    : `<tr><td colspan="5" style="text-align:center;color:var(--mute);padding:18px">No victories recorded yet. Conquer a Boss Dungeon to claim #1!</td></tr>`;

  openModal(`
    <div class="modal-head"><h3>🏆 Top 10 Quest Scores</h3><button class="btn btn-xs btn-ghost" data-modal-close>✕</button></div>
    <div class="modal-body">
      <table class="score-table">
        <thead><tr><th>Rank</th><th>Init</th><th>Score</th><th>Hero</th><th>Region</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
    <div class="modal-foot">
      <button class="btn btn-sm btn-primary" data-modal-close>Close</button>
    </div>
  `);
}

function openRulesModal() {
  const rangeRows = Object.values(RANGE_META).map((r) => `
    <div class="glossary-row">${rangeArt(r.id)}<div><strong>${esc(r.name)}</strong><div style="font-size:12.5px;color:var(--mute)">${esc(r.desc)}</div></div></div>
  `).join('');
  const itemRows = Object.values(ITEMS_META).map((it) => `
    <div class="glossary-row">${itemArt(it.id, 1)}<div><strong>${esc(it.name)}</strong><div style="font-size:12.5px;color:var(--mute)">${esc(it.desc)}</div></div></div>
  `).join('');

  openModal(`
    <div class="modal-head"><h3>📖 Dungeon Pages Rules &amp; Glossary</h3><button class="btn btn-xs btn-ghost" data-modal-close>✕</button></div>
    <div class="modal-body" style="font-size:13.5px">
      <h4 style="margin-bottom:6px">Turn Order</h4>
      <ol style="margin:0 0 12px;padding-left:20px">
        <li><strong>Roll Dice:</strong> Roll all Good Dice (starts at 1, +1 from XP milestones) and the dungeon's Evil Dice.</li>
        <li><strong>Monster Phase:</strong>
          <ul>
            <li><strong>Wandering Monsters:</strong> Natural doubles on Evil Dice deal 1 damage (max once/turn, even if monsters are defeated; cannot modify dice to avoid).</li>
            <li><strong>Monster Attacks:</strong> Before resolving, you may modify dice with Coins, Hero Abilities, XP Rerolls, or Relics. Each undefeated monster whose Trigger is met by any Evil Die deals its damage.</li>
          </ul>
        </li>
        <li><strong>Explore Phase:</strong> Activate every die (Good &amp; Evil) one by one, choosing any unlocked Weapon for each die. You cannot count range through walls, locked doors, uncollected items, undefeated monsters, unmarked traps, or diagonally between two blockers.</li>
      </ol>
      <h4 style="margin-bottom:6px">Combat, Loot &amp; Completing Dungeons</h4>
      <ul style="margin:0 0 12px;padding-left:20px">
        <li><strong>Attack Monsters:</strong> Mark a space orthogonally adjacent to a monster with a value ≥ its DEF to deal 1 HP.</li>
        <li><strong>Collect Loot:</strong> Mark two spaces orthogonally adjacent to an item (or Lever) with a <em>matching pair</em> of numbers. Unused items carry across dungeons!</li>
        <li><strong>Sequential Path:</strong> Connect Entry Door to Treasure Chest with orthogonally adjacent marks where each step differs by at most 1 (equal, +1, or -1). Earns <strong>1 XP per fully explored column</strong> + <strong>Monster XP</strong>, unlocks XP bonuses, and grants 1 Weapon or Relic!</li>
        <li><strong>Boss Dungeon:</strong> Unlocks after all 4 minor dungeons. You <strong>must defeat all Boss monsters before</strong> connecting a path to the Treasure Chest, or you lose!</li>
      </ul>
      <h4 style="margin-bottom:6px">Range Types</h4>
      <div class="glossary-grid" style="margin-bottom:12px">${rangeRows}</div>
      <h4 style="margin-bottom:6px">Items</h4>
      <div class="glossary-grid">${itemRows}</div>
    </div>
    <div class="modal-foot">
      <button class="btn btn-sm btn-primary" data-modal-close>Got It</button>
    </div>
  `);
}

// --- Cell Click Handler (with Safety Warnings!) ---
function needsConfirm(prev) {
  return prev.snapTrapLethal || prev.bossIncomplete || (prev.completes && !prev.sequential);
}

function handleCellClick(r, c) {
  const s = ui.state;
  const pend = s.turn.pending[0];

  if (pend) {
    if (pend.type === 'shifting_tiles' || pend.type === 'splatter_plant' || pend.type === 'area_follow') {
      const val = pend.type === 'area_follow' ? pend.val : 1;
      const prev = previewPlacement(s, r, c, val);
      const go = () => setState(resolvePending(s, { r, c }));
      if (needsConfirm(prev)) confirmPlacementModal(prev, go);
      else go();
      return;
    }
    if (pend.type === 'snap_trap_mark') {
      const prev = previewPlacement(s, r, c, pend.val);
      const go = () => setState(resolvePending(s, { r, c }));
      if (needsConfirm(prev)) confirmPlacementModal(prev, go);
      else go();
      return;
    }
    if (pend.type === 'pressure_plate' || pend.type === 'vodan_chute' || pend.type === 'lever_bridge' || pend.type === 'sliding_wall') {
      setState(resolvePending(s, { r, c }));
      return;
    }
    if (pend.type === 'force_mark') {
      const prev = previewPlacement(s, r, c, pend.val);
      const go = () => setState(resolvePending(s, { r, c }));
      if (needsConfirm(prev)) confirmPlacementModal(prev, go);
      else go();
      return;
    }
    if (pend.type === 'wyrm_egg') {
      const prev = previewPlacement(s, r, c, 'F');
      const go = () => setState(resolvePending(s, { r, c }));
      if (needsConfirm(prev)) confirmPlacementModal(prev, go);
      else go();
      return;
    }
    if (pend.type === 'repeat_mark') {
      const prev = previewPlacement(s, r, c, pend.val);
      const go = () => setState(resolvePending(s, { r, c, weaponId: pend.lockWeaponId || s.selectedWeaponId }));
      if (needsConfirm(prev)) confirmPlacementModal(prev, go);
      else go();
      return;
    }
    if (pend.type === 'king_tritus') {
      if (ui.tritusDieId) {
        setState(resolvePending(s, { choice: 'spend_good', dieId: ui.tritusDieId, r, c }));
      }
      return;
    }
    if (pend.type === 'swarming_nest') {
      setState(resolvePending(s, { r, c }));
      return;
    }
    return;
  }

  // Armed special items/relics
  if (ui.armed?.kind === 'chalk') {
    setState(useRelic(s, ui.armed.relicId, { r, c }));
    return;
  }
  if (ui.armed?.kind === 'speed_pot') {
    const val = ui.armed.val || 1;
    const prev = previewPlacement(s, r, c, val);
    const go = () => setState(useSpeedPotion(s, r, c, val));
    if (needsConfirm(prev)) confirmPlacementModal(prev, go);
    else go();
    return;
  }
  if (ui.armed?.kind === 'poison') {
    const prev = previewPlacement(s, r, c, 4);
    const go = () => setState(usePoisonPotion(s, r, c));
    if (needsConfirm(prev)) confirmPlacementModal(prev, go);
    else go();
    return;
  }
  if (ui.armed?.kind === 'steam_boots' || ui.armed?.kind === 'old_boots') {
    const val = ui.armed.kind === 'old_boots' ? 2 : 1;
    const prev = previewPlacement(s, r, c, val);
    const relicId = ui.armed.relicId;
    const go = () => setState(useRelic(s, relicId, { r, c }));
    if (needsConfirm(prev)) confirmPlacementModal(prev, go);
    else go();
    return;
  }
  if (ui.armed?.kind === 'lucky_helm') {
    const die = s.dice.find((d) => d.id === ui.selectedDieId && d.status === 'unused');
    if (!die) return;
    const relicId = ui.armed.relicId;
    const prev = previewPlacement(s, r, c, die.val);
    const go = () => setState(useRelic(s, relicId, { dieId: die.id, r, c }));
    if (needsConfirm(prev)) confirmPlacementModal(prev, go);
    else go();
    return;
  }
  if (ui.armed?.kind === 'cursed_statue') {
    const { relicId, val } = ui.armed;
    const prev = previewPlacement(s, r, c, val);
    const go = () => setState(useRelic(s, relicId, { r, c, val }));
    if (needsConfirm(prev)) confirmPlacementModal(prev, go);
    else go();
    return;
  }

  // Normal die activation
  const die = s.dice.find((d) => d.id === ui.selectedDieId && d.status === 'unused');
  if (!die) return;
  const hero = getHero(s);
  const w = getWeaponDef(hero, s.selectedWeaponId) || hero.weapons[0];
  const opts = {};
  let markVal = die.val;
  if (ui.armed?.kind === 'key') opts.key = true;
  if (ui.armed?.kind === 'teleport') opts.teleport = true;
  if (ui.armed?.kind === 'missile') opts.missile = true;
  if (ui.armed?.kind === 'magic') {
    opts.useMagic = true;
    markVal = Math.min(6, markVal + (w.effect?.amount || 0));
  }
  if (ui.armed?.kind === 'crystal') {
    opts.crystalArrows = true;
    markVal = Math.min(6, markVal + 2);
  }
  if (ui.armed?.kind === 'final_strike') {
    opts.finalStrike = true;
    markVal = Math.min(6, markVal * 2);
  }
  if (ui.armed?.kind === 'scroll_of_plenty') {
    opts.scrollOfPlenty = true;
  }
  if (ui.armed?.kind === 'undead_army') {
    const maxB = Math.min(6 - die.val, Object.keys(s.completedDungeons || {}).length + 1);
    const b = Math.max(1, Math.min(ui.armed.bonus || 1, maxB));
    opts.undeadArmyBonus = b;
    markVal = Math.min(6, markVal + b);
  }
  if (w.effect?.type === 'curse') {
    markVal = Math.max(1, markVal - (w.effect.amount || 1));
  }

  const prev = previewPlacement(s, r, c, markVal);
  const go = () => setState(activateDieOnCell(s, die.id, w.id, r, c, opts));
  if (needsConfirm(prev)) {
    confirmPlacementModal(prev, go);
  } else {
    go();
  }
}

let pendingConfirmFn = null;
function confirmPlacementModal(prev, onConfirm) {
  pendingConfirmFn = onConfirm;
  if (prev.snapTrapLethal) {
    openModal(`
      <div class="modal-head"><h3>☠️ Lethal Snap Trap!</h3><button class="btn btn-xs btn-ghost" data-modal-close>✕</button></div>
      <div class="modal-body">
        <p>Marking a <strong>Snap Trap</strong> with less than <strong>6</strong> triggers it and <strong>immediately loses the quest</strong>!</p>
      </div>
      <div class="modal-foot">
        <button type="button" class="btn btn-sm btn-ghost" data-modal-close>Cancel</button>
        <button type="button" class="btn btn-sm btn-primary" data-mact="confirm-place">Trigger Trap (Lose)</button>
      </div>
    `);
  } else if (prev.bossIncomplete) {
    openModal(`
      <div class="modal-head"><h3>⚠️ Boss Still Alive!</h3><button class="btn btn-xs btn-ghost" data-modal-close>✕</button></div>
      <div class="modal-body">
        <p>Marking this space completes a path to the Boss Dungeon's Treasure Chest <strong>before all Boss monsters are defeated</strong>, which immediately loses the quest!</p>
      </div>
      <div class="modal-foot">
        <button type="button" class="btn btn-sm btn-ghost" data-modal-close>Cancel</button>
        <button type="button" class="btn btn-sm btn-primary" data-mact="confirm-place">Mark Anyway (Lose)</button>
      </div>
    `);
  } else {
    openModal(`
      <div class="modal-head"><h3>⚠️ Non-Sequential Path</h3><button class="btn btn-xs btn-ghost" data-modal-close>✕</button></div>
      <div class="modal-body">
        <p>Marking this space connects the Door to the Treasure Chest with a <strong>non-sequential path</strong>. You will exit the dungeon immediately for <strong>0 XP</strong> and no Weapon/Relic reward (you still keep collected items).</p>
      </div>
      <div class="modal-foot">
        <button type="button" class="btn btn-sm btn-ghost" data-modal-close>Cancel</button>
        <button type="button" class="btn btn-sm btn-gold" data-mact="confirm-place">Exit Non-Sequentially</button>
      </div>
    `);
  }
}

// --- Live Search Inputs (preserves focus without full DOM rebuild) ---
root.addEventListener('input', (e) => {
  if (e.target.id === 'heroSearch') {
    ui.heroQuery = e.target.value;
    const filtered = getFilteredHeroes();
    const listEl = document.getElementById('heroList');
    const cntEl = document.getElementById('heroCount');
    if (listEl) listEl.innerHTML = renderHeroListItems(filtered);
    if (cntEl) cntEl.textContent = `${filtered.length}/${HERO_LIST.length}`;
  } else if (e.target.id === 'regionSearch') {
    ui.regionQuery = e.target.value;
    const filtered = getFilteredRegions();
    const listEl = document.getElementById('regionList');
    const cntEl = document.getElementById('regionCount');
    if (listEl) listEl.innerHTML = renderRegionListItems(filtered);
    if (cntEl) cntEl.textContent = `${filtered.length}/${REGION_LIST.length}`;
  }
});

// --- Event Delegation ---
root.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const act = el.dataset.act;

  if (act === 'toggle-theme') {
    setTheme(getTheme() === 'dark' ? 'light' : 'dark');
  } else if (act === 'open-rules') {
    openRulesModal();
  } else if (act === 'open-scores') {
    openScoresModal();
  } else if (act === 'go-home') {
    ui.screen = 'home';
    render();
  } else if (act === 'setup-tab') {
    ui.setupTab = el.dataset.tab;
    render();
  } else if (act === 'hero-pack') {
    ui.heroPack = el.dataset.val;
    render();
  } else if (act === 'hero-char') {
    ui.heroChar = el.dataset.val;
    render();
  } else if (act === 'region-pack') {
    ui.regionPack = el.dataset.val;
    render();
  } else if (act === 'pick-hero') {
    ui.setupHeroId = el.dataset.id;
    render();
  } else if (act === 'pick-region') {
    ui.setupRegionId = el.dataset.id;
    render();
  } else if (act === 'match-pair') {
    const h = HEROES[ui.setupHeroId];
    if (h && REGIONS[h.defaultRegion]) {
      ui.setupRegionId = h.defaultRegion;
      render();
    }
  } else if (act === 'random-mix') {
    ui.setupHeroId = HERO_LIST[Math.floor(Math.random() * HERO_LIST.length)];
    ui.setupRegionId = REGION_LIST[Math.floor(Math.random() * REGION_LIST.length)];
    render();
  } else if (act === 'start-game') {
    ui.scoreSubmitted = false;
    ui.screen = 'play';
    ui.bossWing = 'full';
    ui.mobileTab = 'hero';
    setState(createGame(ui.setupHeroId, ui.setupRegionId));
    window.scrollTo(0, 0);
  } else if (act === 'replay-same') {
    ui.scoreSubmitted = false;
    ui.screen = 'play';
    ui.bossWing = 'full';
    setState(createGame(ui.state.heroId, ui.state.regionId));
    window.scrollTo(0, 0);
  } else if (act === 'resume-save') {
    const saved = loadSavedGame();
    if (saved) {
      ui.scoreSubmitted = false;
      ui.screen = 'play';
      ui.state = saved;
      syncSelectedDie();
      render();
      window.scrollTo(0, 0);
    }
  } else if (act === 'undo') {
    setState(undo(ui.state));
  } else if (act === 'enter-dungeon') {
    ui.bossWing = 'full';
    setState(enterDungeon(ui.state, el.dataset.id));
    window.scrollTo(0, 0);
  } else if (act === 'roll-dice') {
    setState(rollDice(ui.state));
  } else if (act === 'resolve-monsters') {
    setState(resolveMonsterAttacks(ui.state));
  } else if (act === 'use-discard-evil') {
    setState(useRelic(ui.state, el.dataset.id));
  } else if (act === 'select-die') {
    ui.selectedDieId = el.dataset.id;
    if (ui.armed && ['magic', 'crystal', 'missile', 'final_strike', 'scroll_of_plenty', 'undead_army'].includes(ui.armed.kind)) ui.armed = null;
    render();
  } else if (act === 'select-weapon') {
    if (ui.state && ui.state.weapons.includes(el.dataset.id)) {
      ui.state.selectedWeaponId = el.dataset.id;
      if (ui.armed && ['magic', 'crystal', 'missile'].includes(ui.armed.kind)) ui.armed = null;
      saveGame(ui.state);
      render();
    }
  } else if (act === 'coin-mod') {
    setState(useCoin(ui.state, el.dataset.id, Number(el.dataset.delta)));
  } else if (act === 'coin-spike') {
    setState(useCoin(ui.state, 'spike_pit', Number(el.dataset.delta)));
  } else if (act === 'use-hp') {
    setState(useHealthPotion(ui.state));
  } else if (act === 'use-ip') {
    setState(useIntellectPotion(ui.state));
  } else if (act === 'use-strp') {
    setState(useStrengthPotion(ui.state));
  } else if (act === 'arm-speed') {
    ui.armed = ui.armed?.kind === 'speed_pot' ? null : { kind: 'speed_pot', val: 1 };
    render();
  } else if (act === 'speed-val') {
    if (ui.armed?.kind === 'speed_pot') {
      ui.armed.val = Number(el.dataset.val) || 1;
      render();
    }
  } else if (act === 'arm-key') {
    ui.armed = ui.armed?.kind === 'key' ? null : { kind: 'key' };
    render();
  } else if (act === 'arm-teleport') {
    ui.armed = ui.armed?.kind === 'teleport' ? null : { kind: 'teleport' };
    render();
  } else if (act === 'arm-poison') {
    ui.armed = ui.armed?.kind === 'poison' ? null : { kind: 'poison' };
    render();
  } else if (act === 'arm-magic') {
    ui.armed = ui.armed?.kind === 'magic' ? null : { kind: 'magic' };
    render();
  } else if (act === 'arm-crystal') {
    ui.armed = ui.armed?.kind === 'crystal' ? null : { kind: 'crystal' };
    render();
  } else if (act === 'arm-missile') {
    ui.armed = ui.armed?.kind === 'missile' ? null : { kind: 'missile' };
    render();
  } else if (act === 'arm-final-strike') {
    ui.armed = ui.armed?.kind === 'final_strike' ? null : { kind: 'final_strike' };
    render();
  } else if (act === 'arm-scroll-plenty') {
    ui.armed = ui.armed?.kind === 'scroll_of_plenty' ? null : { kind: 'scroll_of_plenty' };
    render();
  } else if (act === 'arm-undead-army') {
    if (ui.armed?.kind === 'undead_army') {
      ui.armed = null;
    } else {
      const selDie = ui.state?.dice?.find((d) => d.id === ui.selectedDieId && d.status === 'unused');
      const maxB = selDie && ui.state ? Math.min(6 - selDie.val, Object.keys(ui.state.completedDungeons || {}).length + 1) : 1;
      ui.armed = { kind: 'undead_army', bonus: Math.max(1, maxB) };
    }
    render();
  } else if (act === 'undead-bonus') {
    if (ui.armed?.kind === 'undead_army') {
      ui.armed.bonus = Number(el.dataset.val) || 1;
      render();
    }
  } else if (act === 'cancel-armed') {
    ui.armed = null;
    render();
  } else if (act === 'weapon-reroll') {
    setState(useWeaponReroll(ui.state, el.dataset.wid, el.dataset.did));
  } else if (act === 'weapon-split') {
    setState(useWeaponSplit(ui.state, el.dataset.wid, el.dataset.did));
  } else if (act === 'open-ability') {
    openAbilityModal();
  } else if (act === 'open-xpreroll') {
    openXpRerollModal(el.dataset.kind);
  } else if (act === 'use-relic-click') {
    openRelicModal(el.dataset.id);
  } else if (act === 'cell-click') {
    handleCellClick(Number(el.dataset.r), Number(el.dataset.c));
  } else if (act === 'pick-reward') {
    setState(chooseReward(ui.state, el.dataset.kind, el.dataset.id));
  } else if (act === 'mobile-tab') {
    ui.mobileTab = el.dataset.tab;
    render();
  } else if (act === 'boss-wing') {
    ui.bossWing = el.dataset.wing;
    render();
  } else if (act === 'pend-mitigate-relic') {
    setState(resolvePending(ui.state, { type: 'use_relic', relicId: el.dataset.id }));
  } else if (act === 'pend-maestro-coin') {
    setState(resolvePending(ui.state, { type: 'maestro_coin' }));
  } else if (act === 'pend-mitigate-accept') {
    setState(resolvePending(ui.state, { type: 'accept' }));
  } else if (act === 'pend-force-empty') {
    setState(resolvePending(ui.state, { r: -1, c: -1 }));
  } else if (act === 'pend-swarm-empty') {
    setState(resolvePending(ui.state, { r: -1, c: -1 }));
  } else if (act === 'pend-frozen-orc') {
    setState(resolvePending(ui.state, { dieId: el.dataset.id }));
  } else if (act === 'pend-poison-discard') {
    setState(resolvePending(ui.state, { choice: 'discard', dieId: el.dataset.id }));
  } else if (act === 'pend-poison-dmg') {
    setState(resolvePending(ui.state, { choice: 'damage' }));
  } else if (act === 'pend-spike-confirm') {
    setState(resolvePending(ui.state, { choice: 'confirm' }));
  } else if (act === 'pend-uw-reduce') {
    setState(resolvePending(ui.state, { choice: 'reduce_good', dieId: el.dataset.id }));
  } else if (act === 'pend-uw-dmg') {
    setState(resolvePending(ui.state, { choice: 'damage' }));
  } else if (act === 'pend-snap-dmg') {
    setState(resolvePending(ui.state, { choice: 'damage' }));
  } else if (act === 'pend-frozen-discard') {
    setState(resolvePending(ui.state, { dieId: el.dataset.id }));
  } else if (act === 'pick-tritus-die') {
    ui.tritusDieId = el.dataset.id;
    render();
  } else if (act === 'pend-tritus-dmg') {
    setState(resolvePending(ui.state, { choice: 'damage' }));
  } else if (act === 'pend-iron-reroll') {
    setState(resolvePending(ui.state, { dieId: el.dataset.id }));
  } else if (act === 'pend-crest-return') {
    setState(resolvePending(ui.state, { dieId: el.dataset.id }));
  } else if (act === 'pend-ivory-use') {
    setState(resolvePending(ui.state, { dieId: el.dataset.id }));
  } else if (act === 'pend-skip') {
    setState(resolvePending(ui.state, { choice: 'skip' }));
  } else if (act === 'confirm-concede') {
    openModal(`
      <div class="modal-head"><h3>Abandon Quest?</h3><button class="btn btn-xs btn-ghost" data-modal-close>✕</button></div>
      <div class="modal-body"><p>Abandoning the current dungeon ends your run in defeat.</p></div>
      <div class="modal-foot">
        <button class="btn btn-sm btn-ghost" data-modal-close>Keep Playing</button>
        <button class="btn btn-sm btn-primary" data-mact="do-concede">Abandon Run</button>
      </div>
    `);
  }
});

root.addEventListener('submit', (e) => {
  if (e.target.id === 'scoreForm') {
    e.preventDefault();
    const raw = (document.getElementById('initialsIn')?.value || 'AAA').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3) || 'AAA';
    saveScore({
      initials: raw,
      xp: ui.state.xp,
      heroId: ui.state.heroId,
      regionId: ui.state.regionId,
      ts: Date.now(),
    });
    ui.scoreSubmitted = true;
    render();
  }
});

dlg.addEventListener('click', (e) => {
  if (e.target.closest('[data-modal-close]')) {
    closeModal();
    return;
  }
  const el = e.target.closest('[data-mact]');
  if (!el) return;
  const mact = el.dataset.mact;

  if (mact === 'confirm-place') {
    const fn = pendingConfirmFn;
    pendingConfirmFn = null;
    closeModal();
    if (fn) fn();
  } else if (mact === 'do-concede') {
    closeModal();
    setState(concedeDungeon(ui.state));
  } else if (mact === 'finesse-flip') {
    closeModal();
    setState(useHeroAbility(ui.state, { targetDieId: el.dataset.id }));
  } else if (mact === 'two-of-a-kind') {
    closeModal();
    setState(useHeroAbility(ui.state, { matchVal: Number(el.dataset.val), targetDieId: el.dataset.id }));
  } else if (mact === 'trick-shot') {
    closeModal();
    setState(useHeroAbility(ui.state, { sacrificeDieId: el.dataset.id }));
  } else if (mact === 'liars-lyre') {
    closeModal();
    setState(useRelic(ui.state, el.dataset.id, { goodDieId: el.dataset.gid, evilDieId: el.dataset.eid }));
  } else if (mact === 'arm-cursed') {
    const relicId = el.dataset.id;
    const val = Number(el.dataset.val);
    closeModal();
    ui.armed = { kind: 'cursed_statue', relicId, val };
    render();
  } else if (mact === 'elder-hp' || mact === 'improved-hp') {
    closeModal();
    setState(useRelic(ui.state, el.dataset.id, { choice: 'health_potion' }));
  } else if (mact === 'elder-evil') {
    closeModal();
    setState(useRelic(ui.state, el.dataset.id, { choice: 'reduce_evil', dieId: el.dataset.did }));
  } else if (mact === 'improved-evil') {
    closeModal();
    setState(useRelic(ui.state, el.dataset.id, { choice: 'increase_evil', dieId: el.dataset.did, delta: Number(el.dataset.delta) }));
  } else if (mact === 'fairy-item') {
    closeModal();
    setState(useRelic(ui.state, el.dataset.id, { itemId: el.dataset.item }));
  } else if (mact === 'cursed-orb') {
    closeModal();
    setState(useRelic(ui.state, el.dataset.id, { col: Number(el.dataset.col) }));
  } else if (mact === 'great-ale-all') {
    closeModal();
    setState(useRelic(ui.state, el.dataset.id, { mode: 'boost_all' }));
  } else if (mact === 'great-ale-set') {
    closeModal();
    setState(useRelic(ui.state, el.dataset.id, { mode: 'set_one', dieId: el.dataset.did, val: Number(el.dataset.val) }));
  } else if (mact === 'relic-die') {
    closeModal();
    setState(useRelic(ui.state, el.dataset.id, { dieId: el.dataset.did }));
  } else if (mact === 'xpreroll-one') {
    closeModal();
    setState(useXpReroll(ui.state, el.dataset.kind, [el.dataset.did]));
  }
});

dlg.addEventListener('change', (e) => {
  const form = e.target.closest('#abilityForm');
  if (!form || !ui.state) return;
  const fd = new FormData(form);
  openAbilityModal({
    sacId: fd.get('sac') || undefined,
    tgtId: fd.get('tgt') || undefined,
    delta: fd.get('delta') ? Number(fd.get('delta')) : undefined,
    upId: form.querySelector('select[name="up"]') ? String(fd.get('up') || '') : undefined,
    downId: form.querySelector('select[name="down"]') ? String(fd.get('down') || '') : undefined,
  });
});

dlg.addEventListener('submit', (e) => {
  if (e.target.id === 'abilityForm') {
    e.preventDefault();
    const fd = new FormData(e.target);
    const hero = getHero(ui.state);
    const ab = hero.ability.id;
    let next = ui.state;
    if (ab === 'beam_of_energy' || ab === 'beacon_of_light') {
      next = useHeroAbility(ui.state, { sacrificeDieId: fd.get('sac'), targetDieId: fd.get('tgt') });
    } else if (ab === 'channeled_rage') {
      next = useHeroAbility(ui.state, { sacrificeDieId: fd.get('sac'), targetDieId: fd.get('tgt'), delta: Number(fd.get('delta')) });
    } else if (ab === 'blade_and_claw') {
      next = useHeroAbility(ui.state, {
        sacrificeDieId: fd.get('sac'),
        upDieId: fd.get('up') || null,
        downDieId: fd.get('down') || null,
      });
    }
    if (next !== ui.state) {
      closeModal();
      setState(next);
    }
  } else if (e.target.id === 'groundShakeForm') {
    e.preventDefault();
    const ids = [...e.target.querySelectorAll('input[name="die"]:checked')].map((x) => x.value);
    if (ids.length > 0) {
      closeModal();
      setState(useHeroAbility(ui.state, { dieIds: ids }));
    }
  } else if (e.target.id === 'xpRerollAllForm') {
    e.preventDefault();
    const ids = [...e.target.querySelectorAll('input[name="die"]:checked')].map((x) => x.value);
    if (ids.length > 0) {
      closeModal();
      setState(useXpReroll(ui.state, 'all', ids));
    }
  }
});

// Re-render on resize crossing phone/tablet breakpoint so wing switcher updates cleanly
let lastPhone = typeof window !== 'undefined' ? window.innerWidth < 720 : false;
window.addEventListener('resize', () => {
  const nowPhone = window.innerWidth < 720;
  if (nowPhone !== lastPhone) {
    lastPhone = nowPhone;
    if (ui.screen === 'play') render();
  }
});

// Register offline service worker
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  });
}

// Initial render
render();
