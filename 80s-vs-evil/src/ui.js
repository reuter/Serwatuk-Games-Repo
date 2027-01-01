// Mobile-first 80s VHS / comic-zine UI for The 80s vs Evil.

import {
  ENEMIES,
  ALLIES,
  HEROES,
  TRAPS,
  TRAP_SETS,
  STORIES,
  STORY_SETS,
  BOSSES,
  LOCATIONS,
  SHOWDOWNS,
  ADVENTURES,
} from './content.js';
import {
  createGame,
  serializeState,
  deserializeState,
  canUndo,
  undo,
  chooseLocation,
  rollStory,
  rollDice,
  useSmokeBomb,
  usePopularGirlHealth,
  useStrobeLights,
  useMarbles,
  useFlare,
  useOilSlick,
  confirmDamage,
  getLegalSpaces,
  getLegalTrapSlots,
  getAllUncircledTrapSlots,
  getSequentialPathInfo,
  getWolfmanProgress,
  getAvailablePlotIcons,
  getSelectableRolledDice,
  getCurrentLocation,
  getResourceAvailable,
  getEffectiveEnemyDef,
  getEffectiveBossDef,
  areTrapsBlocked,
  isAllyActive,
  isStoryActive,
  canDieBePlaced,
  spendStamina,
  spendFocus,
  spendSong,
  useMonsterKid,
  useClerkAbility,
  useGrandma,
  useCheerleader,
  useZapPool,
  usePowerBallads,
  useSmolderingCrossOut,
  usePumpUpTheJam,
  useSteelCage,
  acceptFeedback,
  resolveAbduct,
  resolveAskCrushOut,
  resolveImaginingThings,
  resolveDominate,
  resolveArcadeKid,
  resolveMallrat,
  resolveJingleBells,
  resolveTickTickBoom,
  resolveTechUpgrade,
  markDieInLocation,
  markDieOnTrap,
  discardDie,
  acceptBearTrap,
  resolvePendingChoice,
  markPendingDieInLocation,
  markPendingDieOnTrap,
  useFreeTrapCircle,
  skipPending,
  activateFinalCountdown,
  resolveOnceBitten,
  resolveReporterChoice,
  canAdvanceTime,
  advanceTime,
  calculateScore,
} from './engine.js';
import { iconSvg, dieSvg, portraitSvg, logoSvg } from './art.js';

const SAVE_KEY = '80s-save';
const SCORES_KEY = '80s-scores';
const THEME_KEY = '80s-theme';

let state = null;
let screen = 'title'; // 'title' | 'play'
let activeTab = 'traps'; // 'traps' | 'hero' | 'stories' | 'enemies' | 'log'
let selectedAdventureId = 'weird_guy_wolfman';
let mixOpen = false;
let mixConfig = {
  heroId: 'weird_guy',
  bossId: 'wolfman',
  showdownId: 'secret_lab',
  locationIds: ['quickstop', 'kxtv', 'records_reels'],
  trapSetId: 'weird_guy_traps',
  storySetId: 'weird_guy_stories',
};

let selectedDieIdx = null;
let crossbowArmed = false;
let silverBulletArmed = false;
let copArmed = false;
let canSwingArmed = false;
let bmxKidArmed = false;
let newWaveArmed = false;
let staminaMode = false;
let staminaPicks = new Set();
let grandmaMode = false;
let grandmaPicks = new Set();
let songMode = false;
let songPicks = new Set();
let monsterKidMode = false;
let mkGoodIdx = null;
let mkEvilIdx = null;
let clerkMode = false;
let clerkGoodIdx = null;
let clerkEvilIdx = null;
let flareMode = false;
let flareEvilId = null;
let flareGoodId = null;
let useSongAsFocus = false;
let inspectingEndBoard = false;
let scoreSavedThisRun = false;
let modalTab = 'turn';
let toastTimer = null;
let lastBoardScrollLeft = 0;

// --- Safe Storage Helpers ---
function storageGet(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function storageSet(key, val) {
  try {
    localStorage.setItem(key, val);
  } catch {
    // ignore quota / private mode
  }
}

function storageRemove(key) {
  try {
    localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

function loadSavedGame() {
  const raw = storageGet(SAVE_KEY);
  if (!raw) return null;
  try {
    const s = deserializeState(raw);
    return s.phase !== 'game_over' ? s : null;
  } catch {
    return null;
  }
}

function persistState() {
  if (!state) return;
  if (state.phase === 'game_over') {
    storageRemove(SAVE_KEY);
  } else {
    storageSet(SAVE_KEY, serializeState(state));
  }
}

function loadScores() {
  const raw = storageGet(SCORES_KEY);
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function saveHighScore(initials, score) {
  const clean = (initials || 'PLY').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3) || 'PLY';
  const list = loadScores();
  list.push({
    initials: clean,
    score,
    hero: state.hero.name,
    boss: state.boss.name,
    method: state.boss.defeatMethod === 'silver_shavings' ? 'Silver Shavings' : 'Boss KO',
    date: new Date().toISOString().slice(0, 10),
  });
  list.sort((a, b) => b.score - a.score);
  storageSet(SCORES_KEY, JSON.stringify(list.slice(0, 10)));
}

// --- Theme ---
function getTheme() {
  const saved = storageGet(THEME_KEY);
  if (saved === 'dark' || saved === 'light') return saved;
  const site = storageGet('sg-theme');
  return site === 'dark' ? 'dark' : 'light';
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = theme === 'dark' ? '#0e0d18' : '#f6f1e7';
  storageSet(THEME_KEY, theme);
}

function toggleTheme() {
  applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
  render();
}

function showToast(msg) {
  let el = document.getElementById('toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    el.className = 'toast';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.hidden = true;
  }, 2400);
}

function clearTransientUi() {
  selectedDieIdx = null;
  crossbowArmed = false;
  silverBulletArmed = false;
  copArmed = false;
  canSwingArmed = false;
  bmxKidArmed = false;
  newWaveArmed = false;
  staminaMode = false;
  staminaPicks.clear();
  grandmaMode = false;
  grandmaPicks.clear();
  songMode = false;
  songPicks.clear();
  monsterKidMode = false;
  mkGoodIdx = null;
  mkEvilIdx = null;
  clerkMode = false;
  clerkGoodIdx = null;
  clerkEvilIdx = null;
  flareMode = false;
  flareEvilId = null;
  flareGoodId = null;
  useSongAsFocus = false;
}

function esc(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// --- Rendering Helpers ---
function renderTopBar(inGame) {
  const theme = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
  const loc = inGame && state ? getCurrentLocation(state) : null;

  let subHtml = 'Solo Roll-and-Write Adventure';
  if (inGame && state) {
    if (loc) {
      const clocks = Array.from({ length: loc.timeMax }, (_, i) => {
        const spent = i >= loc.timeLeft;
        return `<span class="time-dot ${spent ? 'spent' : ''}" title="${spent ? 'Spent Time' : 'Remaining Time'}">${iconSvg('time')}</span>`;
      }).join('');
      const bonusHtml =
        (state.bonusTime || 0) > 0
          ? ` <span class="pill pill-lime" title="Bonus Time icons (+3 pts each if unused)">+${state.bonusTime} Bonus</span>`
          : '';
      subHtml = `<span>${esc(loc.name)}</span> <span class="time-row" aria-label="${loc.timeLeft} of ${loc.timeMax} Time left">${clocks}</span>${bonusHtml}`;
    } else if (state.phase === 'roll_story') {
      subHtml = `Location ${state.locationsCompleted + 1} of 3 — Roll Story`;
    } else if (state.phase === 'choose_location') {
      subHtml = `Choose Location ${state.locationsCompleted + 1} of 3`;
    } else if (state.phase === 'game_over') {
      subHtml = state.outcome === 'victory' ? 'Victory!' : 'Defeat';
    }
  }

  return `<header class="topbar">
    ${
      inGame
        ? `<button class="btn btn-ico btn-ghost" data-act="go-title" aria-label="Main menu" title="Main menu">☰</button>`
        : `<a class="btn btn-ico btn-ghost" href="../" aria-label="Back to Serwatuk Games" title="All Games">←</a>`
    }
    <div class="topbar-title">
      <h1>The 80s vs Evil</h1>
      <div class="topbar-sub">${subHtml}</div>
    </div>
    ${
      inGame && state && state.phase !== 'game_over'
        ? `<button class="btn btn-ico" data-act="undo" ${canUndo(state) ? '' : 'disabled'} aria-label="Undo last move" title="Undo">${iconSvg('undo')}</button>`
        : ''
    }
    <button class="btn btn-ico" data-act="open-rules" aria-label="Rules and glossary" title="Rules">?</button>
    <button class="btn btn-ico" data-act="toggle-theme" aria-label="${theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}" title="Theme">${theme === 'dark' ? '☀️' : '🌙'}</button>
  </header>`;
}

function renderMixPanel() {
  const locCount = mixConfig.locationIds.length;
  return `<div class="mix-panel" role="region" aria-label="Mix and Match setup">
    <div style="font-size:12.5px;color:var(--mute)">Mix any Hero, 3 Starting Locations, Trap Set, Story Set, Boss, and Final Showdown pair (Cards A &amp; B stay paired).</div>
    <div class="mix-row">
      <span class="mix-row-lbl">Hero</span>
      <div class="mix-pills">
        ${Object.values(HEROES)
          .map(
            (h) =>
              `<button class="mix-pill ${mixConfig.heroId === h.id ? 'selected' : ''}" data-act="mix-hero" data-id="${h.id}">${esc(h.name)}</button>`
          )
          .join('')}
      </div>
    </div>
    <div class="mix-row">
      <span class="mix-row-lbl">Boss</span>
      <div class="mix-pills">
        ${Object.values(BOSSES)
          .map(
            (b) =>
              `<button class="mix-pill ${mixConfig.bossId === b.id ? 'selected' : ''}" data-act="mix-boss" data-id="${b.id}">${esc(b.name)}</button>`
          )
          .join('')}
      </div>
    </div>
    <div class="mix-row">
      <span class="mix-row-lbl">Final Showdown Map (Cards A + B)</span>
      <div class="mix-pills">
        ${Object.values(SHOWDOWNS)
          .map(
            (sd) =>
              `<button class="mix-pill ${mixConfig.showdownId === sd.id ? 'selected' : ''}" data-act="mix-showdown" data-id="${sd.id}">${esc(sd.name)}</button>`
          )
          .join('')}
      </div>
    </div>
    <div class="mix-row">
      <span class="mix-row-lbl">3 Starting Locations (${locCount}/3 selected)</span>
      <div class="mix-pills">
        ${Object.values(LOCATIONS)
          .map((l) => {
            const on = mixConfig.locationIds.includes(l.id);
            const ally = ALLIES[l.allyId];
            return `<button class="mix-pill ${on ? 'selected' : ''}" data-act="mix-loc" data-id="${l.id}">${esc(l.name)} · ${esc(ally.name)}</button>`;
          })
          .join('')}
      </div>
    </div>
    <div class="mix-row">
      <span class="mix-row-lbl">Traps Card</span>
      <div class="mix-pills">
        ${Object.values(TRAP_SETS)
          .map(
            (ts) =>
              `<button class="mix-pill ${mixConfig.trapSetId === ts.id ? 'selected' : ''}" data-act="mix-traps" data-id="${ts.id}">${esc(ts.name)}</button>`
          )
          .join('')}
      </div>
    </div>
    <div class="mix-row">
      <span class="mix-row-lbl">Stories Card</span>
      <div class="mix-pills">
        ${Object.values(STORY_SETS)
          .map(
            (ss) =>
              `<button class="mix-pill ${mixConfig.storySetId === ss.id ? 'selected' : ''}" data-act="mix-stories" data-id="${ss.id}">${esc(ss.name)}</button>`
          )
          .join('')}
      </div>
    </div>
    <div style="display:flex;justify-content:flex-end">
      <button class="btn btn-teal" data-act="start-mix" ${locCount === 3 ? '' : 'disabled'}>Play Custom Mix (${locCount}/3 Locations)</button>
    </div>
  </div>`;
}

function renderTitleScreen() {
  const saved = loadSavedGame();
  const scores = loadScores();
  const best = scores.length ? scores[0].score : null;
  const advList = Object.values(ADVENTURES);
  const currentAdv = ADVENTURES[selectedAdventureId] || advList[0];

  return `<div class="title-screen">
    ${renderTopBar(false)}
    <section class="card hero-banner">
      ${logoSvg()}
      <p>Explore three 1980s neighborhood hangouts, rescue allies with sequential paths, build traps, and defeat the Boss in the Final Showdown.</p>
      <div class="title-actions" style="margin-top:14px">
        ${
          saved
            ? `<button class="btn btn-lime" data-act="resume-game">Resume: ${esc(saved.hero.name)} vs ${esc(saved.boss.name)}</button>`
            : ''
        }
        <button class="btn btn-primary" data-act="new-game">Play ${esc(currentAdv.name)}</button>
        <button class="btn" data-act="open-scores">High Scores${best !== null ? ` (${best})` : ''}</button>
        <button class="btn" data-act="open-rules">How to Play</button>
      </div>
    </section>

    <section class="card">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;flex-wrap:wrap">
        <strong style="font-family:var(--font-display);font-size:17px;text-transform:uppercase">Choose Adventure Pack</strong>
        <button class="btn btn-sm ${mixOpen ? 'btn-teal' : 'btn-ghost'}" data-act="toggle-mix">${mixOpen ? 'Hide Mix & Match' : 'Mix & Match Cards'}</button>
      </div>
      <div class="adv-grid">
        ${advList
          .map((adv) => {
            const hero = HEROES[adv.heroId];
            const boss = BOSSES[adv.bossId];
            const sel = adv.id === selectedAdventureId;
            return `<button class="adv-card ${sel ? 'selected' : ''}" data-act="select-adventure" data-adv="${adv.id}" aria-pressed="${sel}">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;width:100%">
                <strong style="font-family:var(--font-display);font-size:16px;text-transform:uppercase">${esc(adv.name)}</strong>
                ${sel ? '<span class="pill pill-magenta">Selected</span>' : '<span class="pill">Pack</span>'}
              </div>
              <div class="adv-portraits">
                ${portraitSvg(hero.id, 'portrait-sm')}
                <span class="adv-vs">VS</span>
                ${portraitSvg(boss.id, 'portrait-sm')}
                <div style="font-size:12px;color:var(--mute);flex:1">
                  <div><strong>${esc(hero.abilityName)}:</strong> ${esc(hero.abilityText)}</div>
                </div>
              </div>
              <div style="font-size:12.5px;color:var(--mute)">${esc(adv.description)}</div>
            </button>`;
          })
          .join('')}
      </div>
      ${mixOpen ? renderMixPanel() : ''}
    </section>
  </div>`;
}

function renderHud() {
  const hp = getResourceAvailable(state.hero.tracks.health);
  const st = getResourceAvailable(state.hero.tracks.stamina);
  const fo = getResourceAvailable(state.hero.tracks.focus);
  const so = getResourceAvailable(state.hero.tracks.song);
  const canUseTools = state.phase === 'mark' && state.pending.length === 0;
  const isRocker = state.hero.abilityId === 'turn_it_up';
  const hasUsedForSong = state.dice.some((d) => d.used && (isRocker || d.kind === 'good'));
  const hasUnusedGood = state.dice.some((d) => d.kind === 'good' && !d.used && !d.discarded);

  return `<div class="hud" role="region" aria-label="Hero resources">
    <button class="res-btn health ${hp <= 2 ? 'low' : ''}" data-act="tab" data-tab="hero" aria-label="Health: ${hp} remaining">
      ${iconSvg('health')}
      <span><span class="res-lbl">HP</span><span class="res-val">${hp}</span></span>
    </button>
    <button class="res-btn stamina ${staminaMode ? 'active' : ''}" data-act="toggle-stamina" ${canUseTools && st > 0 && hasUnusedGood ? '' : 'disabled'} aria-label="Stamina: ${st} remaining. Reroll unused Good Dice">
      ${iconSvg('stamina')}
      <span><span class="res-lbl">STAM</span><span class="res-val">${st}</span></span>
    </button>
    <button class="res-btn focus" data-act="focus-hint" ${canUseTools && (fo > 0 || (state.freeFocusCharges || 0) > 0 || (isAllyActive(state, 'popular_girl') && so > 0)) && hasUnusedGood ? '' : 'disabled'} aria-label="Focus: ${fo} remaining${(state.freeFocusCharges || 0) > 0 ? ', plus free 2nd Focus from The Brain' : ''}. Modify a Good Die">
      ${iconSvg('focus')}
      <span><span class="res-lbl">FOCUS</span><span class="res-val">${fo}${(state.freeFocusCharges || 0) > 0 ? '+' : ''}</span></span>
    </button>
    <button class="res-btn song ${songMode ? 'active' : ''}" data-act="toggle-song" ${canUseTools && so > 0 && hasUsedForSong ? '' : 'disabled'} aria-label="Songs: ${so} remaining. ${isRocker ? 'Roll up to 2 used dice (Turn It Up)' : 'Roll a used Good Die'}">
      ${iconSvg('song')}
      <span><span class="res-lbl">SONG</span><span class="res-val">${so}</span></span>
    </button>
  </div>`;
}

function renderStoryRollScreen() {
  const activeStories = state.storyOrder.filter((id) => state.stories[id].activated);
  return `<section class="card">
    <div style="text-align:center;padding:8px 0">
      <span class="pill pill-magenta">Between Locations</span>
      <h2 style="font-family:var(--font-display);font-size:24px;margin:8px 0 4px;text-transform:uppercase">Roll for a Story</h2>
      <p style="margin:0 0 14px;color:var(--mute)">Before entering Location ${state.locationsCompleted + 1}, roll 1 die to reveal which Story twist activates. You'll see it before choosing your next Location.</p>
      <button class="btn btn-primary" data-act="roll-story" style="min-width:210px">Roll Story Die</button>
    </div>
    ${
      activeStories.length
        ? `<div style="margin-top:14px">
            <strong style="font-size:13px;color:var(--mute);text-transform:uppercase">Already Rolled</strong>
            <div class="story-list" style="margin-top:6px">
              ${activeStories.map((id) => renderStorySummaryRow(id)).join('')}
            </div>
          </div>`
        : ''
    }
  </section>`;
}

function renderStorySummaryRow(id) {
  const st = state.stories[id];
  const def = STORIES[id];
  const status = st.rewardEarned
    ? '<span class="pill pill-lime">Reward Earned (+5)</span>'
    : st.cleared
      ? '<span class="pill">Resolved</span>'
      : st.activated
        ? '<span class="pill pill-magenta">Active Penalty</span>'
        : `<span class="pill">Roll ${def.rolls.join('–')}</span>`;
  return `<div class="trap-card" style="${st.activated && !st.cleared ? 'border-color:var(--magenta);background:var(--magenta-soft)' : ''}">
    <div class="trap-head">
      <strong style="font-family:var(--font-display);font-size:15px;text-transform:uppercase">${esc(def.name)}</strong>
      ${status}
    </div>
    <div style="font-size:13px">${esc(def.penaltyText)}</div>
    <div style="font-size:12.5px;color:var(--mute)"><strong>Clear:</strong> ${esc(def.clearText)}${id === 'once_bitten' && st.activated && !st.cleared ? ` (${st.progress}/2)` : ''}</div>
    <div style="font-size:12.5px"><strong>Reward (${esc(def.rewardName)}):</strong> ${esc(def.rewardText)}</div>
  </div>`;
}

function renderChooseLocationScreen() {
  const lastStory =
    state.lastStoryRoll && state.locationsCompleted > 0
      ? STORIES[state.lastStoryRoll.storyId]
      : null;

  return `<section class="card">
    ${
      lastStory
        ? `<div class="story-card" style="margin-bottom:12px">
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">
              ${dieSvg(state.lastStoryRoll.roll, 'evil', 'ico-lg')}
              <h3>Story Activated: ${esc(lastStory.name)}</h3>
            </div>
            <p>${esc(lastStory.penaltyText)}</p>
            <p><strong>Clear:</strong> ${esc(lastStory.clearText)} · <strong>Reward:</strong> ${esc(lastStory.rewardText)}</p>
          </div>`
        : ''
    }
    <h2 style="font-family:var(--font-display);font-size:21px;margin:0 0 4px;text-transform:uppercase">
      Choose Location ${state.locationsCompleted + 1} of 3
    </h2>
    <p style="margin:0;color:var(--mute);font-size:13.5px">Each location has 3 Time. Connect a sequential path from the Door to the Ally to rescue them early and bank unused Time (+3 pts each).</p>
    <div class="loc-grid">
      ${state.locationOrder
        .map((id) => {
          const loc = state.locations[id];
          const ally = ALLIES[loc.allyId];
          const enemyCounts = {};
          for (const e of loc.enemies) enemyCounts[e.typeId] = (enemyCounts[e.typeId] || 0) + 1;
          const enemyLines = Object.entries(enemyCounts)
            .map(([tid, cnt]) => {
              const ed = ENEMIES[tid];
              return `<div style="font-size:12.5px;display:flex;align-items:center;gap:6px">${iconSvg(ed.id)} <span><strong>${cnt}× ${esc(ed.name)}</strong> (TRG ${ed.trg}+, DEF ${ed.def}, LIFE ${ed.life})</span></div>`;
            })
            .join('');
          return `<div class="loc-card ${loc.completed ? 'done' : ''}">
            <div class="loc-card-head">
              <div>
                <h3>${esc(loc.name)}</h3>
                <div style="font-size:12px;color:var(--mute)">${esc(loc.subtitle)}</div>
              </div>
              <span class="pill ${loc.completed ? 'pill-lime' : ''}">${loc.completed ? (loc.allyRescued ? 'Rescued' : 'Done') : `${loc.timeMax} Time`}</span>
            </div>
            ${enemyLines}
            <div class="ally-preview">
              ${portraitSvg(ally.id, 'portrait-sm')}
              <div>
                <strong>${esc(ally.name)}</strong>
                <div>${esc(ally.abilityText)}</div>
              </div>
            </div>
            ${
              loc.completed
                ? `<button class="btn btn-ghost btn-sm" disabled>Completed (${loc.timeLeft} unused Time)</button>`
                : `<button class="btn btn-teal" data-act="pick-location" data-loc="${loc.id}">Enter ${esc(loc.name)}</button>`
            }
          </div>`;
        })
        .join('')}
    </div>
  </section>`;
}

function renderBossStrip() {
  const wp = getWolfmanProgress(state);
  const boss = state.boss;
  const hpPips = Array.from({ length: wp.life }, (_, i) => {
    const hit = i < wp.damage;
    return `<span class="hp-pip ${hit ? 'hit' : ''}" title="${hit ? 'Damaged' : 'Boss Health'}">${hit ? '✕' : '+'}</span>`;
  }).join('');

  let extraRow = '';
  if (boss.silverShavingsBase) {
    const silverChips = [1, 2, 3, 4, 5, 6]
      .map((n) => `<span class="silver-chip ${wp.uniqueNumbers.includes(n) ? 'lit' : ''}">${n}</span>`)
      .join('');
    extraRow = `<div class="boss-silver-row">
      <span>Silver Shavings (${wp.uniqueNumbers.length}/${wp.requiredUnique} unique):</span>
      ${silverChips}
    </div>`;
  } else if (boss.feedback) {
    extraRow = `<div class="boss-silver-row">
      <span class="pill pill-lime">Feedback Plot Icons: ${wp.availablePlotIcons} ready</span>
      <span style="font-size:12px;color:var(--mute)">Spend 1 Song + 1 Plot Icon (1/turn) for 1 Boss dmg · Evil doubles abducts an Ally</span>
    </div>`;
  } else if (boss.dominate) {
    const domCleared = wp.plotIcons >= 3;
    extraRow = `<div class="boss-silver-row">
      <span class="pill ${domCleared ? 'pill-lime' : 'pill-magenta'}">Dominate: ${domCleared ? 'Neutralized (3/3 Plots!)' : `${wp.plotIcons}/3 Plot Icons`}</span>
      <span style="font-size:12px;color:var(--mute)">${
        domCleared
          ? 'All 3 Plot Icons collected — Dracula’s columns are safe to mark!'
          : 'Marking Boss columns discards 1 Good Die or deals 1 dmg (collect 3 Plot Icons to ignore)'
      }</span>
    </div>`;
  } else if (boss.reconfigure || boss.weakspot) {
    const effBossDef = getEffectiveBossDef(state);
    extraRow = `<div class="boss-silver-row">
      <span class="pill pill-lime">Weakspot: DEF ${effBossDef} (base ${boss.def} − ${wp.plotIcons} Plots)</span>
      <span style="font-size:12px;color:var(--mute)">Reconfigure: ${
        state.mechaReconfigureUsedThisTurn
          ? 'Triggered this turn — further adjacent marks will not reroll!'
          : '1st die marked adjacent each turn rerolls before marking'
      }</span>
    </div>`;
  }

  const effBossDef = getEffectiveBossDef(state);
  const defText = effBossDef !== boss.def ? `${effBossDef} (base ${boss.def})` : `${boss.def}`;

  return `<section class="boss-strip" aria-label="Boss status: ${esc(boss.name)}">
    ${portraitSvg(boss.id)}
    <div class="boss-meters">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap">
        <strong style="font-family:var(--font-display);font-size:16px;text-transform:uppercase">${esc(boss.name)} · TRG ${boss.trg}+${boss.deadly ? ' (Deadly)' : ''} · DEF ${defText}</strong>
        <span class="pill pill-magenta">Plot Icons: ${wp.plotIcons}</span>
      </div>
      <div class="boss-hp-row">
        <span>HP (${wp.life - wp.damage}/${wp.life}):</span>
        ${hpPips}
      </div>
      ${extraRow}
    </div>
  </section>`;
}

function renderPromptBar() {
  const top = state.pending[0];

  // 1. Start-of-Showdown / Pending triggers
  if (top) {
    if (top.type === 'smoldering_cross_out') {
      return `<div class="prompt-bar story" role="region" aria-label="Smoldering Crash penalty">
        <div class="prompt-head">
          <span class="prompt-title">Smoldering Crash! Tap ${top.remaining} empty space${top.remaining > 1 ? 's' : ''} on the map to cross out (✕)</span>
          <span class="pill pill-magenta">${top.remaining} left</span>
        </div>
        <div class="prompt-sub">Crossed-out spaces become blocked for this Location. Complete this Location to clear and earn +1 Plot Icon!</div>
      </div>`;
    }

    if (top.type === 'tick_tick_boom_time') {
      return `<div class="prompt-bar danger" role="region" aria-label="Tick. Tick. Boom! penalty">
        <div class="prompt-head">
          <span class="prompt-title">Tick. Tick. Boom! You marked a 6 — cross out 1 Time at an unfinished location:</span>
          <span class="pill pill-magenta">Clear: Defeat all enemies here</span>
        </div>
        <div class="prompt-actions">
          ${top.locationIds
            .map((lid) => {
              const l = state.locations[lid];
              return `<button class="btn btn-danger btn-sm" data-act="resolve-ttb" data-loc="${lid}">${esc(l.name)} (${l.timeLeft} Time)</button>`;
            })
            .join('')}
        </div>
      </div>`;
    }

    if (top.type === 'jingle_bells_choice') {
      return `<div class="prompt-bar reward" role="region" aria-label="Jingle Bells target">
        <div class="prompt-head">
          <span class="prompt-title">Jingle Bells Built! Choose an enemy type to permanently reduce DEF by 1:</span>
          <span class="pill pill-teal">Permanent ∞</span>
        </div>
        <div class="prompt-actions">
          ${top.enemyIds
            .map((eid) => {
              const isBoss = eid === state.bossId;
              const name = isBoss ? state.boss.name : ENEMIES[eid].name;
              const curDef = isBoss ? getEffectiveBossDef(state) : getEffectiveEnemyDef(state, eid);
              return `<button class="btn btn-teal btn-sm" data-act="resolve-jingle-bells" data-enemy="${eid}">${iconSvg(eid)} ${esc(name)} (DEF ${curDef} → ${Math.max(1, curDef - 1)})</button>`;
            })
            .join('')}
        </div>
      </div>`;
    }

    if (top.type === 'mallrat_choice') {
      return `<div class="prompt-bar reward" role="region" aria-label="The Mallrat upgrade">
        <div class="prompt-head">
          <span class="prompt-title">The Mallrat Rescued! Choose your immediate upgrade:</span>
          <span class="pill pill-lime">Mall Haul</span>
        </div>
        <div class="prompt-actions">
          <button class="btn btn-amber btn-sm" data-act="resolve-mallrat" data-res="stamina">${iconSvg('stamina')} Stamina (+2)</button>
          <button class="btn btn-teal btn-sm" data-act="resolve-mallrat" data-res="focus">${iconSvg('focus')} Focus (+2)</button>
          <button class="btn btn-sm" style="background:var(--purple);color:#fff" data-act="resolve-mallrat" data-res="song">${iconSvg('song')} Song (+1)</button>
        </div>
      </div>`;
    }

    if (top.type === 'tech_upgrade_choice') {
      return `<div class="prompt-bar reward" role="region" aria-label="Tech Upgrade reward">
        <div class="prompt-head">
          <span class="prompt-title">Tech Upgrade! Choose a Trap to gain +1 use checkbox:</span>
          <span class="pill pill-lime">+5 pts</span>
        </div>
        <div class="prompt-actions">
          ${top.trapIds
            .map((tid) => {
              const tr = state.traps[tid];
              return `<button class="btn btn-teal btn-sm" data-act="resolve-tech-upgrade" data-trap="${tid}">${iconSvg(tid)} ${esc(tr.name)} (${tr.usesLeft}/${tr.usesMax} → +1)</button>`;
            })
            .join('')}
        </div>
      </div>`;
    }

    if (top.type === 'once_bitten_sacrifice') {
      return `<div class="prompt-bar danger" role="region" aria-label="Once Bitten penalty">
        <div class="prompt-head">
          <span class="prompt-title">Once Bitten! Cross out one rescued Ally</span>
          <span class="pill pill-magenta">Final Showdown Penalty</span>
        </div>
        <div class="prompt-sub">You'll keep their 10 victory points, but lose their ability for the Final Showdown.</div>
        <div class="prompt-actions">
          ${top.allyIds
            .map(
              (aid) =>
                `<button class="btn btn-danger btn-sm" data-act="resolve-once-bitten" data-ally="${aid}">Cross out ${esc(ALLIES[aid].name)}</button>`
            )
            .join('')}
        </div>
      </div>`;
    }

    if (top.type === 'abduct_ally') {
      return `<div class="prompt-bar danger" role="region" aria-label="Alien Invader Abduct">
        <div class="prompt-head">
          <span class="prompt-title">Alien Invader Abduct! Cross out one rescued Ally</span>
          <span class="pill pill-magenta">Evil Doubles</span>
        </div>
        <div class="prompt-sub">You keep their 10 victory points, but lose their ability for the rest of the game.</div>
        <div class="prompt-actions">
          ${top.allyIds
            .map(
              (aid) =>
                `<button class="btn btn-danger btn-sm" data-act="resolve-abduct" data-ally="${aid}">Abduct ${esc(ALLIES[aid].name)}</button>`
            )
            .join('')}
        </div>
      </div>`;
    }

    if (top.type === 'ask_crush_out_reduce') {
      const availGood = state.dice.filter((d) => d.kind === 'good' && !d.used && !d.discarded);
      return `<div class="prompt-bar story" role="region" aria-label="Ask Crush Out penalty">
        <div class="prompt-head">
          <span class="prompt-title">Ask Crush Out: Reduce one Good Die by 2 (min 1)</span>
          <span class="pill pill-magenta">Clear: Rescue an Ally</span>
        </div>
        <div class="prompt-actions">
          ${availGood
            .map(
              (d) =>
                `<button class="btn btn-danger btn-sm" data-act="resolve-ask-crush" data-idx="${d.id}">${dieSvg(d.value, 'good', 'ico')} Good ${d.value} → ${Math.max(1, d.value - 2)}</button>`
            )
            .join('')}
        </div>
      </div>`;
    }

    if (top.type === 'dracula_dominate') {
      const availGood = state.dice.filter((d) => d.kind === 'good' && !d.used && !d.discarded);
      const sb = state.traps.smoke_bomb;
      const canSmoke = sb && sb.built && sb.usesLeft > 0;
      const canPopGirl =
        isAllyActive(state, 'popular_girl') && getResourceAvailable(state.hero.tracks.song) > 0;
      return `<div class="prompt-bar danger" role="region" aria-label="Dracula Dominate">
        <div class="prompt-head">
          <span class="prompt-title">Dracula Dominate! Discard 1 unused Good Die or take 1 Damage</span>
          <span class="pill pill-magenta">Marked Boss Column</span>
        </div>
        <div class="prompt-sub">Collect all 3 Plot Icons in the Gymnasium to permanently ignore Dominate.</div>
        <div class="prompt-actions">
          ${availGood
            .map(
              (d) =>
                `<button class="btn btn-amber btn-sm" data-act="resolve-dominate-die" data-idx="${d.id}">${dieSvg(d.value, 'good', 'ico')} Discard Good ${d.value}</button>`
            )
            .join('')}
          ${
            canSmoke
              ? `<button class="btn btn-teal btn-sm" data-act="resolve-dominate-smoke">${iconSvg('smoke_bomb')} Smoke Bomb (${sb.usesLeft})</button>`
              : ''
          }
          ${
            canPopGirl
              ? `<button class="btn btn-sm" style="background:var(--purple);color:#fff" data-act="resolve-dominate-pop">${iconSvg('song')} Popular Girl: Spend Song</button>`
              : ''
          }
          <button class="btn btn-danger btn-sm" data-act="resolve-dominate-dmg">Take 1 Damage</button>
        </div>
      </div>`;
    }

    if (top.type === 'imagining_things_discard') {
      const lowGood = state.dice.filter((d) => d.kind === 'good' && !d.used && !d.discarded && d.value <= 3);
      return `<div class="prompt-bar story" role="region" aria-label="Imagining Things penalty">
        <div class="prompt-head">
          <span class="prompt-title">Imagining Things: Discard one Good Die (1, 2, or 3)</span>
          <span class="pill pill-magenta">Clear: Rescue Ally or Collect Plot</span>
        </div>
        <div class="prompt-actions">
          ${lowGood
            .map(
              (d) =>
                `<button class="btn btn-danger btn-sm" data-act="resolve-imagining" data-idx="${d.id}">${dieSvg(d.value, 'good', 'ico')} Discard Good ${d.value}</button>`
            )
            .join('')}
        </div>
      </div>`;
    }

    if (top.type === 'arcade_kid_choice') {
      return `<div class="prompt-bar reward" role="region" aria-label="The Arcade Kid upgrade">
        <div class="prompt-head">
          <span class="prompt-title">The Arcade Kid: First enemy defeated here! Choose an upgrade:</span>
          <span class="pill pill-lime">+2 pts</span>
        </div>
        <div class="prompt-actions">
          <button class="btn btn-sm" style="background:var(--danger);color:#fff" data-act="resolve-arcade" data-res="health">${iconSvg('health')} Health (+2)</button>
          <button class="btn btn-amber btn-sm" data-act="resolve-arcade" data-res="stamina">${iconSvg('stamina')} Stamina (+2)</button>
          <button class="btn btn-teal btn-sm" data-act="resolve-arcade" data-res="focus">${iconSvg('focus')} Focus (+2)</button>
        </div>
      </div>`;
    }

    if (top.type === 'feedback_offer') {
      return `<div class="prompt-bar boss" role="region" aria-label="Alien Invader Feedback">
        <div class="prompt-head">
          <span class="prompt-title">Feedback Ready! Spend 1 collected Plot Icon to deal 1 damage to ${esc(state.boss.name)}?</span>
          <span class="pill pill-lime">${getAvailablePlotIcons(state)} Plot Icon${getAvailablePlotIcons(state) === 1 ? '' : 's'} left</span>
        </div>
        <div class="prompt-actions">
          <button class="btn btn-lime btn-sm" data-act="accept-feedback">Deal 1 Boss Damage</button>
          <button class="btn btn-ghost btn-sm" data-act="skip-pending">Save Plot Icon</button>
        </div>
      </div>`;
    }

    if (top.type === 'reporter_choice') {
      return `<div class="prompt-bar reward" role="region" aria-label="The Reporter ability">
        <div class="prompt-head">
          <span class="prompt-title">The Reporter: Claim one unclaimed Story reward!</span>
          <span class="pill pill-lime">+5 pts</span>
        </div>
        <div class="prompt-sub">Pick any Story reward not yet earned to claim it right now.</div>
        <div class="prompt-actions">
          ${top.storyIds
            .map((sid) => {
              const st = STORIES[sid];
              return `<button class="btn btn-teal btn-sm" data-act="resolve-reporter" data-story="${sid}">${esc(st.rewardName)}: ${esc(st.rewardText)}</button>`;
            })
            .join('')}
          <button class="btn btn-ghost btn-sm" data-act="resolve-reporter" data-story="">Skip</button>
        </div>
      </div>`;
    }

    if (top.type === 'bear_trap_offer') {
      return `<div class="prompt-bar reward" role="region" aria-label="Bear Trap triggered">
        <div class="prompt-head">
          <span class="prompt-title">Bear Trap Ready! (${esc(top.source)})</span>
          <span class="pill pill-teal">${state.traps.bear_trap.usesLeft} uses left</span>
        </div>
        <div class="prompt-sub">Spend 1 Bear Trap checkbox to immediately mark a free 5?</div>
        <div class="prompt-actions">
          <button class="btn btn-lime btn-sm" data-act="accept-bear-trap">Spring Bear Trap (Mark a 5)</button>
          <button class="btn btn-ghost btn-sm" data-act="skip-pending">Save for Later</button>
        </div>
      </div>`;
    }

    if (top.type === 'reward_choice') {
      const sc = state.traps.steel_cage;
      const canCage = sc && sc.built && sc.usesLeft > 0 && !top.doubled;
      return `<div class="prompt-bar reward" role="region" aria-label="Enemy reward">
        <div class="prompt-head">
          <span class="prompt-title">${esc(top.source)} Defeated! Choose your free reward die:</span>
          <span class="pill pill-lime">+5 pts</span>
        </div>
        <div class="prompt-actions">
          ${top.values
            .map(
              (v) =>
                `<button class="btn btn-lime" data-act="pick-reward-val" data-val="${v}">${dieSvg(v, 'reward', 'ico-lg')} Mark a ${v}</button>`
            )
            .join('')}
          ${
            canCage && !areTrapsBlocked(state)
              ? `<button class="btn btn-teal btn-sm" data-act="use-steel-cage">${iconSvg('steel_cage')} Steel Cage: Double Reward (${sc.usesLeft})</button>`
              : ''
          }
          <button class="btn btn-ghost btn-sm" data-act="skip-pending">Skip Reward</button>
        </div>
      </div>`;
    }

    if (top.type === 'free_trap_circle') {
      return `<div class="prompt-bar reward" role="region" aria-label="Free Trap circles">
        <div class="prompt-head">
          <span class="prompt-title">${esc(top.source)}: Circle ${top.remaining} Trap number${top.remaining > 1 ? 's' : ''} below</span>
          <span class="pill pill-lime">Tap any glowing circle</span>
        </div>
        <div class="prompt-actions">
          <button class="btn btn-teal btn-sm" data-act="tab" data-tab="traps">View Traps</button>
          <button class="btn btn-ghost btn-sm" data-act="skip-pending">Skip</button>
        </div>
      </div>`;
    }

    if (top.type === 'free_die') {
      const trapsBlocked = areTrapsBlocked(state);
      const cb = state.traps.crossbow;
      const canCb = !trapsBlocked && cb && cb.built && cb.usesLeft > 0;
      const sb = state.traps.silver_bullet;
      const canSb = !trapsBlocked && sb && sb.built && sb.usesLeft > 0 && !top.adjacentTo;
      const canCop = isAllyActive(state, 'cop') && !state.copUsedThisTurn;
      const canBmx = isAllyActive(state, 'bmx_kid') && !state.bmxKidUsedThisTurn && !top.adjacentTo;
      const cs = state.traps.can_swing;
      const canCs = !trapsBlocked && cs && cs.built && cs.usesLeft > 0 && !top.adjacentTo;
      let eff = top.value;
      if (crossbowArmed) eff = Math.min(6, eff + 2);
      if (copArmed) eff = Math.min(6, eff + 1);
      const nw = state.traps.new_wave;
      const canNw = !trapsBlocked && nw && nw.built && nw.usesLeft > 0 && eff === 3;
      const trapMatches = top.noTrap ? 0 : getLegalTrapSlots(state, top.value).length;
      return `<div class="prompt-bar reward" role="region" aria-label="Mark free reward die">
        <div class="prompt-head">
          <span class="prompt-title" style="display:flex;align-items:center;gap:8px">
            ${dieSvg(top.value, 'reward', 'ico-lg')}
            <span>${esc(top.source)}: Tap a highlighted space${top.adjacentTo ? ' next to your mark' : trapMatches ? ' or matching Trap slot' : ''} to mark ${eff !== top.value ? `${top.value} → ${eff}` : top.value}${bmxKidArmed ? ' (BMX Jump)' : ''}${newWaveArmed ? ' (New Wave: fill column!)' : ''}</span>
          </span>
        </div>
        <div class="prompt-actions">
          ${
            canCb
              ? `<button class="btn btn-sm ${crossbowArmed ? 'btn-amber' : ''}" data-act="toggle-crossbow">${iconSvg('crossbow')} Crossbow +2 (${cb.usesLeft})</button>`
              : ''
          }
          ${
            canCop
              ? `<button class="btn btn-sm ${copArmed ? 'btn-teal' : ''}" data-act="toggle-cop">The Cop +1 vs Enemy</button>`
              : ''
          }
          ${
            canBmx
              ? `<button class="btn btn-sm ${bmxKidArmed ? 'btn-teal' : ''}" data-act="toggle-bmx-kid">BMX Kid: Jump 1</button>`
              : ''
          }
          ${
            canSb
              ? `<button class="btn btn-sm ${silverBulletArmed ? 'btn-amber' : ''}" data-act="toggle-silver-bullet">${iconSvg('silver_bullet')} Silver Bullet (${sb.usesLeft})</button>`
              : ''
          }
          ${
            canCs
              ? `<button class="btn btn-sm ${canSwingArmed ? 'btn-amber' : ''}" data-act="toggle-can-swing">${iconSvg('can_swing')} Can Swing (${cs.usesLeft})</button>`
              : ''
          }
          ${
            canNw
              ? `<button class="btn btn-sm ${newWaveArmed ? 'btn-lime' : ''}" data-act="toggle-new-wave">${iconSvg('new_wave')} New Wave Col (${nw.usesLeft})</button>`
              : ''
          }
          ${
            trapMatches
              ? `<button class="btn btn-sm btn-teal" data-act="tab" data-tab="traps">Matching Trap Slots (${trapMatches})</button>`
              : ''
          }
          <button class="btn btn-ghost btn-sm" data-act="skip-pending">Skip</button>
        </div>
      </div>`;
    }
  }

  // 2. Roll phase
  if (state.phase === 'roll') {
    return `<div class="prompt-bar ${state.extraTurn ? 'reward' : ''}" role="region" aria-label="Roll dice">
      <div class="prompt-head">
        <div>
          <div class="prompt-title">${state.extraTurn ? 'Final Countdown Extra Turn!' : 'Step 1: Roll Dice'}</div>
          <div class="prompt-sub">${
            state.extraTurn
              ? 'No Evil effects will trigger and no Time will be crossed out this turn.'
              : 'Roll 3 Good Dice and 2 Evil Dice.'
          }</div>
        </div>
        <button class="btn btn-primary" data-act="roll-dice">Roll Dice</button>
      </div>
    </div>`;
  }

  // 3. Resolve damage phase
  if (state.phase === 'resolve_damage' && state.pendingDamage) {
    const pd = state.pendingDamage;
    const trapsBlocked = areTrapsBlocked(state);
    const sb = state.traps.smoke_bomb;
    const canSmoke = !trapsBlocked && sb && sb.built && sb.usesLeft > 0 && pd.remaining > 0;
    const os = state.traps.oil_slick;
    const canOil =
      !trapsBlocked &&
      os &&
      os.built &&
      os.usesLeft > 0 &&
      state.dice.some((d) => d.kind === 'evil' && d.value > 1);
    const sl = state.traps.strobe_lights;
    const strobeEvilDice =
      !trapsBlocked && sl && sl.built && sl.usesLeft > 0
        ? state.dice.filter(
            (d) => d.kind === 'evil' && !(state.strobeIgnoredEvilIds || []).includes(d.id)
          )
        : [];
    const mb = state.traps.marbles;
    const marblesEvilDice =
      !trapsBlocked && mb && mb.built && mb.usesLeft > 0
        ? state.dice.filter((d) => d.kind === 'evil')
        : [];
    const fl = state.traps.flare;
    const canFlare = !trapsBlocked && fl && fl.built && fl.usesLeft > 0;
    const canPopGirl =
      isAllyActive(state, 'popular_girl') &&
      getResourceAvailable(state.hero.tracks.song) > 0 &&
      pd.remaining > 0;

    let flareBar = '';
    if (canFlare && flareMode) {
      const evilDice = state.dice.filter((d) => d.kind === 'evil');
      const goodDice = state.dice.filter((d) => d.kind === 'good');
      const eObj = evilDice.find((d) => d.id === flareEvilId);
      const gObj = goodDice.find((d) => d.id === flareGoodId);
      const canConfirmFlare = eObj && gObj && eObj.value !== gObj.value;
      flareBar = `<div style="margin-top:8px;padding-top:8px;border-top:1px solid var(--line-soft);display:flex;flex-wrap:wrap;gap:6px;align-items:center">
        <span style="font-size:12px;font-weight:800">Flare — Pick Evil:</span>
        ${evilDice
          .map(
            (d) =>
              `<button class="btn btn-sm ${flareEvilId === d.id ? 'btn-primary' : ''}" data-act="pick-flare-evil" data-id="${d.id}">Evil ${d.value}</button>`
          )
          .join('')}
        <span style="font-size:12px;font-weight:800">→ Match Good:</span>
        ${goodDice
          .map(
            (d) =>
              `<button class="btn btn-sm ${flareGoodId === d.id ? 'btn-teal' : ''}" data-act="pick-flare-good" data-id="${d.id}">Good ${d.value}</button>`
          )
          .join('')}
        <button class="btn btn-lime btn-sm" data-act="confirm-flare" ${canConfirmFlare ? '' : 'disabled'}>Apply Flare</button>
        <button class="btn btn-ghost btn-sm" data-act="toggle-flare">Cancel</button>
      </div>`;
    }

    return `<div class="prompt-bar danger" role="region" aria-label="Step 2: Resolve Evil Damage">
      <div class="prompt-head">
        <span class="prompt-title">Step 2: Evil Strikes! (${pd.remaining} Damage${pd.triggersAbduct ? ' + ABDUCT!' : ''})</span>
        <span class="pill pill-magenta">${pd.sources.length ? pd.sources.map((s) => `${s.label} (-${s.amount})`).join(' · ') : 'All triggers dodged!'}</span>
      </div>
      ${
        trapsBlocked
          ? `<div class="prompt-sub">🚫 Hack Alien Ship: Traps cannot be activated in Final Showdown until you mark 3 even numbers in a turn.</div>`
          : pd.mitigated.length
            ? `<div class="prompt-sub">Used: ${esc(pd.mitigated.join(', '))}</div>`
            : `<div class="prompt-sub">Resolve all enemy attacks and Bad Luck before marking dice.</div>`
      }
      <div class="prompt-actions">
        ${strobeEvilDice
          .map(
            (d) =>
              `<button class="btn btn-amber btn-sm" data-act="use-strobe" data-id="${d.id}">${iconSvg('strobe_lights')} Strobe: Mute Evil ${d.value} (${sl.usesLeft})</button>`
          )
          .join('')}
        ${marblesEvilDice
          .map(
            (d) =>
              `<button class="btn btn-amber btn-sm" data-act="use-marbles" data-id="${d.id}">${iconSvg('marbles')} Marbles: Reroll Evil ${d.value} (${mb.usesLeft})</button>`
          )
          .join('')}
        ${
          canFlare
            ? `<button class="btn btn-sm ${flareMode ? 'btn-primary' : 'btn-amber'}" data-act="toggle-flare">${iconSvg('flare')} Flare: Evil → Good (${fl.usesLeft})</button>`
            : ''
        }
        ${
          canOil
            ? `<button class="btn btn-amber btn-sm" data-act="use-oil-slick">${iconSvg('oil_slick')} Oil Slick: Evil -1 (${os.usesLeft} left)</button>`
            : ''
        }
        ${
          canSmoke
            ? `<button class="btn btn-teal btn-sm" data-act="use-smoke-bomb">${iconSvg('smoke_bomb')} Smoke Bomb (-1 dmg · ${sb.usesLeft} left)</button>`
            : ''
        }
        ${
          canPopGirl
            ? `<button class="btn btn-sm" style="background:var(--purple);color:#fff" data-act="use-pop-health">${iconSvg('song')} Popular Girl: Spend Song (-1 dmg)</button>`
            : ''
        }
        <button class="btn ${pd.remaining > 0 ? 'btn-danger' : 'btn-lime'}" data-act="confirm-damage">
          ${pd.remaining > 0 ? `Take ${pd.remaining} Damage` : 'Continue (0 Damage)'}
        </button>
      </div>
      ${flareBar}
    </div>`;
  }

  // 4. Mark dice phase
  if (state.phase === 'mark') {
    const trapsBlocked = areTrapsBlocked(state);
    if (canAdvanceTime(state)) {
      const loc = getCurrentLocation(state);
      const fc = state.traps.final_countdown;
      const canFc =
        !trapsBlocked &&
        fc &&
        fc.built &&
        fc.usesLeft > 0 &&
        !state.finalCountdownQueued &&
        !(loc && !loc.isShowdown && loc.allyRescued);
      const tw = state.traps.trip_wire;
      const canTripWire = !trapsBlocked && !state.extraTurn && tw && tw.built && tw.usesLeft > 0;
      const canBonusTime = !state.extraTurn && (state.bonusTime || 0) > 0;
      const isRocker = state.hero.abilityId === 'turn_it_up';
      const hasSong =
        getResourceAvailable(state.hero.tracks.song) > 0 &&
        state.dice.some((d) => d.used && (isRocker || d.kind === 'good'));

      return `<div class="prompt-bar reward" role="region" aria-label="Step 4: Advance Time">
        <div class="prompt-head">
          <div>
            <div class="prompt-title">${
              loc && !loc.isShowdown && loc.allyRescued
                ? `${esc(ALLIES[loc.allyId].name)} Rescued! Ready to finish Location`
                : 'Step 4: All Dice Marked — Advance Time'
            }</div>
            <div class="prompt-sub">${
              state.finalCountdownQueued
                ? 'Final Countdown armed: advancing starts your Extra Turn!'
                : hasSong
                  ? `You can still spend a Song (🎵) to roll ${isRocker ? 'up to 2 used dice (Turn It Up)' : 'a used Good Die'}, or advance Time.`
                  : state.extraTurn
                    ? 'Extra Turn complete — no Time will be crossed out.'
                    : 'Cross out 1 Time icon and continue.'
            }</div>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            ${
              canFc
                ? `<button class="btn btn-amber btn-sm" data-act="activate-fc">${iconSvg('final_countdown')} Final Countdown</button>`
                : ''
            }
            ${
              canTripWire
                ? `<button class="btn btn-teal btn-sm" data-act="advance-trip-wire">${iconSvg('trip_wire')} Trip Wire (Save Time · ${tw.usesLeft})</button>`
                : ''
            }
            ${
              canBonusTime
                ? `<button class="btn btn-amber btn-sm" data-act="advance-bonus-time">Use Bonus Time (${state.bonusTime})</button>`
                : ''
            }
            <button class="btn btn-lime" data-act="advance-time">${
              loc && !loc.isShowdown && loc.allyRescued ? 'Finish Location →' : 'Advance Time →'
            }</button>
          </div>
        </div>
      </div>`;
    }

    const cleanActive = isStoryActive(state, 'clean_your_room');
    const groundedActive = isStoryActive(state, 'grounded');
    const homeworkActive = isStoryActive(state, 'homework_first');
    const homeBeforeDarkActive = isStoryActive(state, 'home_before_dark');
    const bullyBrigadeActive = isStoryActive(state, 'bully_brigade');
    const tickTickBoomActive = isStoryActive(state, 'tick_tick_boom');
    const hackActive = isStoryActive(state, 'hack_alien_ship');
    const loc = getCurrentLocation(state);
    const isRocker = state.hero.abilityId === 'turn_it_up';
    let hint = 'Step 3: Tap a die below, then tap a highlighted grid space (or a matching Trap circle for Good Dice).';
    if (staminaMode) {
      hint = 'Stamina Reroll: Tap 1–3 unused Good Dice below, then hit Reroll Selected.';
    } else if (grandmaMode) {
      hint = 'The Grandma (Free Reroll): Tap 1–3 unused Good Dice below, then hit Reroll Selected!';
    } else if (songMode) {
      hint = isRocker
        ? 'Turn It Up (Song): Tap 1 or 2 USED (faded) dice below, then hit Roll Selected!'
        : 'Song Bonus Die: Tap any USED (faded) Good Die below to roll it fresh!';
    } else if (monsterKidMode) {
      hint = 'The Monster Kid: Tap 1 unused Good Die to discard AND 1 Evil Die to duplicate!';
    } else if (clerkMode) {
      hint = 'The Clerk (But Have You Seen This?): Tap 1 unused Good Die AND 1 Evil Die to match its value!';
    } else if (selectedDieIdx !== null) {
      const d = state.dice[selectedDieIdx];
      let eff = d.value;
      if (crossbowArmed) eff = Math.min(6, eff + 2);
      if (copArmed) eff = Math.min(6, eff + 1);
      const mods = [];
      if (crossbowArmed) mods.push('Crossbow +2');
      if (copArmed) mods.push('The Cop +1');
      if (silverBulletArmed) mods.push('Silver Bullet');
      if (canSwingArmed) mods.push('Can Swing');
      if (bmxKidArmed) mods.push('BMX Kid Jump');
      if (newWaveArmed) mods.push('New Wave Column');
      const noTrapMod =
        crossbowArmed || silverBulletArmed || copArmed || canSwingArmed || bmxKidArmed || newWaveArmed;
      hint = `Selected ${d.kind === 'good' ? 'Good' : 'Evil'} ${d.value}${eff !== d.value ? ` → ${eff}` : ''}${mods.length ? ` (${mods.join(', ')})` : ''}: tap a highlighted space${d.kind === 'good' && !noTrapMod && !homeworkActive ? ' or matching Trap slot' : ''}.`;
    }

    const storyNotes = [];
    if (cleanActive) storyNotes.push('🧹 Clean Your Room!: Mark lowest rolled die first.');
    if (groundedActive) storyNotes.push('🚫 Grounded: Cannot collect Songs until you collect ⚡.');
    if (homeworkActive) storyNotes.push('📚 Homework First!: No dice on Traps until you mark a 3-number sequence.');
    if (homeBeforeDarkActive) storyNotes.push('🌙 Home Before Dark: Finish a Location with 1+ Time left to clear & gain +3 Bonus Time.');
    if (bullyBrigadeActive) storyNotes.push('💪 Bully Brigade: Enemies are +1 DEF (max 6) until all enemies in a location are defeated.');
    if (tickTickBoomActive) storyNotes.push('⏱️ Tick. Tick. Boom!: Marking a 6 costs 1 Time until all enemies here are defeated.');
    if (hackActive) storyNotes.push(`🛸 Hack Alien Ship: ${trapsBlocked ? 'Traps blocked in Showdown! ' : ''}Mark 3 even numbers in a turn (${state.evenMarkedThisTurn || 0}/3) to clear.`);

    return `<div class="prompt-bar ${cleanActive || homeworkActive || tickTickBoomActive || trapsBlocked ? 'story' : ''}">
      <div class="prompt-head">
        <span class="prompt-title">${esc(hint)}</span>
        ${loc && loc.allyRescued && !loc.isShowdown ? `<span class="pill pill-lime">Ally Rescued! Finish remaining dice</span>` : ''}
      </div>
      ${storyNotes.length ? `<div class="prompt-sub">${esc(storyNotes.join(' '))}</div>` : ''}
    </div>`;
  }

  return '';
}

function getActivePlacementInfo() {
  const top = state.pending[0];
  if (top && top.type === 'free_die') {
    let val = top.value;
    if (crossbowArmed) val = Math.min(6, val + 2);
    if (copArmed) val = Math.min(6, val + 1);
    const noTrapMod =
      crossbowArmed || silverBulletArmed || copArmed || canSwingArmed || bmxKidArmed || newWaveArmed;
    return {
      mode: 'pending_die',
      rawValue: top.value,
      effValue: val,
      canUseTrap: !top.noTrap && !noTrapMod && !isStoryActive(state, 'homework_first'),
      legalSpaces: getLegalSpaces(state, {
        useCrossbow: crossbowArmed,
        useSilverBullet: silverBulletArmed,
        useCop: copArmed,
        useCanSwing: canSwingArmed,
        useBmxKid: bmxKidArmed,
        adjacentTo: top.adjacentTo || null,
      }),
    };
  }
  if (
    state.phase === 'mark' &&
    !top &&
    selectedDieIdx !== null &&
    !staminaMode &&
    !grandmaMode &&
    !songMode &&
    !monsterKidMode &&
    !clerkMode
  ) {
    const die = state.dice[selectedDieIdx];
    if (die && !die.used && !die.discarded) {
      let val = die.value;
      if (crossbowArmed) val = Math.min(6, val + 2);
      if (copArmed) val = Math.min(6, val + 1);
      const noTrapMod =
        crossbowArmed || silverBulletArmed || copArmed || canSwingArmed || bmxKidArmed || newWaveArmed;
      return {
        mode: 'rolled_die',
        dieIdx: selectedDieIdx,
        die,
        rawValue: die.value,
        effValue: val,
        canUseTrap:
          die.kind === 'good' &&
          !noTrapMod &&
          !isStoryActive(state, 'homework_first'),
        legalSpaces: getLegalSpaces(state, {
          useCrossbow: crossbowArmed,
          useSilverBullet: silverBulletArmed,
          useCop: copArmed,
          useCanSwing: canSwingArmed,
          useBmxKid: bmxKidArmed,
        }),
      };
    }
  }
  return null;
}

function renderBoard() {
  const loc = getCurrentLocation(state);
  if (!loc) return '';
  const placement = getActivePlacementInfo();
  const legalSet = new Set((placement ? placement.legalSpaces : []).map((p) => `${p.r},${p.c}`));
  const smolderingMode = state.pending[0] && state.pending[0].type === 'smoldering_cross_out';
  const seqInfo = !loc.isShowdown ? getSequentialPathInfo(loc) : { reached: new Set() };
  const cellPx = loc.isShowdown ? 44 : loc.cols >= 5 ? 54 : 58;
  const renderedBoss = new Set();

  let bossTopLeft = null;
  if (loc.bossCells.length) {
    const minR = Math.min(...loc.bossCells.map((b) => b.r));
    const minC = Math.min(...loc.bossCells.map((b) => b.c));
    bossTopLeft = `${minR},${minC}`;
    for (const b of loc.bossCells) renderedBoss.add(`${b.r},${b.c}`);
  }

  let cellsHtml = '';
  for (let r = 0; r < loc.rows; r++) {
    for (let c = 0; c < loc.cols; c++) {
      const key = `${r},${c}`;
      const cell = loc.cells[r][c];
      const seamCls = loc.cardSplitCol && c === loc.cardSplitCol - 1 ? 'seam-right' : '';

      if (renderedBoss.has(key)) {
        if (key === bossTopLeft) {
          const bName = state.boss.name.toUpperCase();
          cellsHtml += `<div class="cell-boss-merged" style="grid-row:${r + 1} / span 2;grid-column:${c + 1} / span 2" title="${esc(state.boss.name)} (Boss): DEF ${getEffectiveBossDef(state)}, LIFE ${state.boss.life}">
            ${iconSvg(state.boss.id)}
            <span style="text-align:center;line-height:1">${esc(bName)}</span>
          </div>`;
        }
        continue;
      }

      const gridPos = `grid-row:${r + 1};grid-column:${c + 1}`;

      if (!cell) {
        cellsHtml += `<div class="cell cell-void ${seamCls}" style="${gridPos}"></div>`;
        continue;
      }

      if (cell.type === 'blocked') {
        cellsHtml += `<div class="cell cell-blocked ${seamCls}" style="${gridPos}" title="${cell.crossedOut ? 'Crossed out (Smoldering Crash) — cannot be marked' : 'Blocked obstacle space — cannot be marked (Can Swing / BMX Kid can skip over it)'}" aria-label="${cell.crossedOut ? 'Crossed out space' : 'Blocked obstacle space'}">${cell.crossedOut ? '✕' : ''}</div>`;
        continue;
      }

      if (cell.type === 'door') {
        cellsHtml += `<div class="cell cell-door ${seamCls}" style="${gridPos}" title="Door: begin marking orthogonally adjacent to here">
          ${iconSvg('door')}
          <span>DOOR</span>
        </div>`;
        continue;
      }

      if (cell.type === 'ally') {
        const ally = ALLIES[cell.allyId];
        cellsHtml += `<div class="cell cell-ally ${loc.allyRescued ? 'rescued' : ''} ${seamCls}" style="${gridPos}" title="Ally: ${esc(ally.name)} — connect sequential path from Door to rescue">
          ${portraitSvg(ally.id, 'portrait-sm')}
          ${loc.allyRescued ? '<span class="ally-tag">SAVED</span>' : ''}
        </div>`;
        continue;
      }

      if (cell.type === 'upgrade') {
        const lbl = cell.resource.charAt(0).toUpperCase() + cell.resource.slice(1);
        cellsHtml += `<div class="cell cell-icon res-${cell.resource} ${cell.collected ? 'collected' : ''} ${seamCls}" style="${gridPos}" title="${lbl} Upgrade: mark 2 matching adjacent numbers to collect">
          ${iconSvg(cell.resource, 'ico-lg')}
        </div>`;
        continue;
      }

      if (cell.type === 'plot') {
        cellsHtml += `<div class="cell cell-icon res-plot ${cell.collected ? 'collected' : ''} ${seamCls}" style="${gridPos}" title="Plot Icon: mark 2 matching adjacent numbers to collect">
          ${iconSvg('plot', 'ico-lg')}
        </div>`;
        continue;
      }

      if (cell.type === 'enemy') {
        const e = loc.enemies[cell.enemyIdx];
        const eDef = ENEMIES[e.typeId];
        const effDef = getEffectiveEnemyDef(state, e.typeId);
        const pips = Array.from(
          { length: e.life },
          (_, i) => `<span class="enemy-pip ${i < e.damage ? 'dmg' : ''}"></span>`
        ).join('');
        cellsHtml += `<div class="cell cell-enemy ${e.defeated ? 'defeated' : ''} ${seamCls}" style="${gridPos}" title="${esc(eDef.name)} — TRG ${eDef.trg}+, DMG ${eDef.dmgLabel || eDef.dmg}, DEF ${effDef}, LIFE ${e.damage}/${e.life}">
          ${iconSvg(e.typeId, 'ico-lg')}
          <div class="enemy-hp" aria-label="${e.damage} of ${e.life} damage">${pips}</div>
        </div>`;
        continue;
      }

      if (cell.value !== null) {
        const inSeq = seqInfo.reached.has(key);
        cellsHtml += `<div class="cell cell-marked by-${cell.markedBy || 'good'} ${inSeq ? 'seq-chain' : ''} ${seamCls}" style="${gridPos}" aria-label="Row ${r + 1} Col ${c + 1}: marked ${cell.value}${inSeq ? ', on sequential path from Door' : ''}">
          ${cell.value}
        </div>`;
      } else if (smolderingMode) {
        cellsHtml += `<button class="cell cell-crossout ${seamCls}" style="${gridPos}" data-act="cross-out-cell" data-r="${r}" data-c="${c}" aria-label="Cross out row ${r + 1} column ${c + 1}">✕</button>`;
      } else if (legalSet.has(key)) {
        cellsHtml += `<button class="cell cell-legal ${seamCls}" style="${gridPos}" data-act="mark-cell" data-r="${r}" data-c="${c}" aria-label="Mark ${placement.effValue} at row ${r + 1} column ${c + 1}">
          <span class="ghost-num">${placement.effValue}</span>
        </button>`;
      } else {
        cellsHtml += `<div class="cell cell-empty ${seamCls}" style="${gridPos}"></div>`;
      }
    }
  }

  return `<section class="board-wrap" aria-label="${esc(loc.name)} map grid">
    <div class="board-bar">
      <div class="board-bar-title">
        <span>${esc(loc.name)}</span>
        ${loc.isShowdown ? '<span class="pill pill-magenta">Final Showdown</span>' : ''}
      </div>
      <span style="font-size:12px;color:var(--mute)">${
        loc.isShowdown
          ? 'Cards A + B joined — swipe or tap tabs on phone'
          : `Ally: ${esc(ALLIES[loc.allyId].name)}`
      }</span>
    </div>
    ${
      loc.isShowdown
        ? `<div class="showdown-nav">
            <button class="btn btn-ghost btn-sm" data-act="scroll-board" data-side="left">◀ Card A: Entrance</button>
            <button class="btn btn-ghost btn-sm" data-act="scroll-board" data-side="right">Card B: ${esc(state.boss.name)} ▶</button>
          </div>`
        : ''
    }
    <div class="grid-scroll" id="boardScroll">
      <div class="grid" style="--cell:${cellPx}px;grid-template-columns:repeat(${loc.cols}, ${cellPx}px);grid-template-rows:repeat(${loc.rows}, ${cellPx}px)">
        ${cellsHtml}
      </div>
    </div>
    <div class="board-legend">
      ${
        !loc.isShowdown
          ? '<span>● Green corner dot = valid sequential path from Door</span>'
          : state.boss.silverShavingsBase
            ? '<span>Mark 5+ adjacent to Wolfman for damage, or unique numbers for Silver Shavings</span>'
            : state.boss.dominate
              ? '<span>Mark 6 adjacent to Dracula for damage; collect 3 Plot Icons to neutralize Dominate</span>'
              : state.boss.weakspot
                ? `<span>Collect Plot Icons to reduce Mecha-Doom DEF (currently ${getEffectiveBossDef(state)}); 1st adjacent mark/turn rerolls</span>`
                : '<span>Mark 5+ adjacent to Alien Invader for damage, or use Feedback (Song + Plot Icon)</span>'
      }
      <span>Match 2 adjacent numbers around an icon to collect it</span>
    </div>
  </section>`;
}

function renderDiceTray() {
  if (!state.dice.length || state.phase === 'roll' || state.phase === 'showdown_setup') {
    return '';
  }

  const selectable = new Set(getSelectableRolledDice(state));
  const goodDice = state.dice.filter((d) => d.kind === 'good');
  const evilDice = state.dice.filter((d) => d.kind === 'evil');
  const isRocker = state.hero.abilityId === 'turn_it_up';

  const renderDieBtn = (d) => {
    const isSel =
      selectedDieIdx === d.id ||
      (monsterKidMode && (mkGoodIdx === d.id || mkEvilIdx === d.id)) ||
      (clerkMode && (clerkGoodIdx === d.id || clerkEvilIdx === d.id));
    const isRerollPick = (staminaMode && staminaPicks.has(d.id)) || (grandmaMode && grandmaPicks.has(d.id));
    const isSongPick = songMode && (songPicks.has(d.id) || (d.used && (isRocker || d.kind === 'good')));
    const canClick =
      state.phase === 'mark' &&
      state.pending.length === 0 &&
      (staminaMode || grandmaMode
        ? d.kind === 'good' && !d.used && !d.discarded
        : songMode
          ? d.used && (isRocker || d.kind === 'good')
          : monsterKidMode || clerkMode
            ? (d.kind === 'good' && !d.used && !d.discarded) || d.kind === 'evil'
            : selectable.has(d.id));
    const orderLocked =
      state.phase === 'mark' &&
      !staminaMode &&
      !grandmaMode &&
      !songMode &&
      !monsterKidMode &&
      !clerkMode &&
      !d.used &&
      !d.discarded &&
      !selectable.has(d.id);

    return `<button class="die-btn ${isSel ? 'selected' : ''} ${isRerollPick ? 'reroll-pick' : ''} ${isSongPick ? 'song-pick' : ''} ${d.used || d.discarded ? 'used' : ''} ${orderLocked ? 'locked-order' : ''}"
      data-act="click-die" data-idx="${d.id}" ${canClick ? '' : 'disabled'}
      aria-label="${d.kind === 'good' ? 'Good' : 'Evil'} die ${d.value}${d.used ? ', used' : d.discarded ? ', discarded' : isSel ? ', selected' : ''}">
      ${dieSvg(d.value, d.kind)}
      <span class="die-num-tag">${d.value}</span>
    </button>`;
  };

  let toolsHtml = '';
  if (state.phase === 'mark' && state.pending.length === 0) {
    const trapsBlocked = areTrapsBlocked(state);
    if (staminaMode) {
      toolsHtml = `<div class="tray-tools">
        <button class="btn btn-amber btn-sm" data-act="confirm-stamina" ${staminaPicks.size ? '' : 'disabled'}>Reroll ${staminaPicks.size} Good ${staminaPicks.size === 1 ? 'Die' : 'Dice'} (1 ⚡)</button>
        <button class="btn btn-ghost btn-sm" data-act="cancel-mode">Cancel</button>
      </div>`;
    } else if (grandmaMode) {
      toolsHtml = `<div class="tray-tools">
        <button class="btn btn-teal btn-sm" data-act="confirm-grandma" ${grandmaPicks.size ? '' : 'disabled'}>The Grandma: Reroll ${grandmaPicks.size} Good ${grandmaPicks.size === 1 ? 'Die' : 'Dice'} (Free)</button>
        <button class="btn btn-ghost btn-sm" data-act="cancel-mode">Cancel</button>
      </div>`;
    } else if (songMode) {
      if (isRocker) {
        toolsHtml = `<div class="tray-tools">
          <button class="btn btn-sm" style="background:var(--purple);color:#fff" data-act="confirm-song" ${songPicks.size ? '' : 'disabled'}>Turn It Up: Roll ${songPicks.size}/2 Used Dice (1 🎵)</button>
          <button class="btn btn-ghost btn-sm" data-act="cancel-mode">Cancel</button>
        </div>`;
      } else {
        toolsHtml = `<div class="tray-tools">
          <span style="font-size:13px;font-weight:700;align-self:center">Tap any faded Good Die above to roll it again (1 🎵)</span>
          <button class="btn btn-ghost btn-sm" data-act="cancel-mode">Cancel</button>
        </div>`;
      }
    } else if (monsterKidMode) {
      toolsHtml = `<div class="tray-tools">
        <button class="btn btn-teal btn-sm" data-act="confirm-monster-kid" ${mkGoodIdx !== null && mkEvilIdx !== null ? '' : 'disabled'}>
          Discard Good ${mkGoodIdx !== null ? state.dice[mkGoodIdx].value : '?'} → Copy Evil ${mkEvilIdx !== null ? state.dice[mkEvilIdx].value : '?'}
        </button>
        <button class="btn btn-ghost btn-sm" data-act="cancel-mode">Cancel</button>
      </div>`;
    } else if (clerkMode) {
      const canConfirmClerk =
        clerkGoodIdx !== null &&
        clerkEvilIdx !== null &&
        state.dice[clerkGoodIdx].value !== state.dice[clerkEvilIdx].value;
      toolsHtml = `<div class="tray-tools">
        <button class="btn btn-teal btn-sm" data-act="confirm-clerk" ${canConfirmClerk ? '' : 'disabled'}>
          The Clerk: Good ${clerkGoodIdx !== null ? state.dice[clerkGoodIdx].value : '?'} → Evil ${clerkEvilIdx !== null ? state.dice[clerkEvilIdx].value : '?'}
        </button>
        <button class="btn btn-ghost btn-sm" data-act="cancel-mode">Cancel</button>
      </div>`;
    } else {
      const btns = [];
      if (selectedDieIdx !== null) {
        const die = state.dice[selectedDieIdx];
        const foAvail = getResourceAvailable(state.hero.tracks.focus);
        const soAvail = getResourceAvailable(state.hero.tracks.song);
        const freeFocus = state.freeFocusCharges || 0;
        const popActive = isAllyActive(state, 'popular_girl');
        const jockActive = isAllyActive(state, 'jock');
        const isRebel = state.hero.abilityId === 'rule_breaker';
        const canFocusPay =
          freeFocus > 0 || (useSongAsFocus ? popActive && soAvail > 0 : foAvail > 0);
        const cb = state.traps.crossbow;
        const canCb = !trapsBlocked && cb && cb.built && cb.usesLeft > 0;
        const sb = state.traps.silver_bullet;
        const canSb = !trapsBlocked && sb && sb.built && sb.usesLeft > 0;
        const canCop = isAllyActive(state, 'cop') && !state.copUsedThisTurn;
        const canBmx = isAllyActive(state, 'bmx_kid') && !state.bmxKidUsedThisTurn;
        const canCheer =
          die.kind === 'good' &&
          die.value !== 3 &&
          isAllyActive(state, 'cheerleader') &&
          !state.cheerleaderUsedThisTurn;
        const cs = state.traps.can_swing;
        const canCs = !trapsBlocked && cs && cs.built && cs.usesLeft > 0;
        let eff = die.value;
        if (crossbowArmed) eff = Math.min(6, eff + 2);
        if (copArmed) eff = Math.min(6, eff + 1);
        const nw = state.traps.new_wave;
        const canNw = !trapsBlocked && nw && nw.built && nw.usesLeft > 0 && eff === 3;
        const unplaceable = !canDieBePlaced(state, die);

        if (die.kind === 'good' && (freeFocus > 0 || foAvail > 0 || (popActive && soAvail > 0))) {
          if (freeFocus > 0) {
            btns.push(`<span class="pill pill-lime">Brain: Free 2nd Focus!</span>`);
          } else if (popActive && soAvail > 0) {
            btns.push(`<button class="btn btn-sm ${useSongAsFocus ? 'btn-primary' : 'btn-ghost'}" data-act="toggle-song-focus">${iconSvg('song')} Pay w/ Song</button>`);
          }
          const costSym = freeFocus > 0 ? '2nd' : useSongAsFocus ? '🎵' : '★';
          btns.push(`<button class="btn btn-sm btn-teal" data-act="focus-mod" data-delta="-1" ${canFocusPay && die.value > 1 ? '' : 'disabled'}>${costSym} -1</button>`);
          btns.push(`<button class="btn btn-sm btn-teal" data-act="focus-mod" data-delta="-2" ${canFocusPay && die.value > 1 ? '' : 'disabled'}>${costSym} -2</button>`);
          if (jockActive) {
            btns.push(`<button class="btn btn-sm btn-lime" data-act="focus-mod" data-delta="1" ${canFocusPay && die.value < 6 ? '' : 'disabled'}>${costSym} +1 (Jock)</button>`);
          }
          if (isRebel && die.value === 1) {
            btns.push(`<button class="btn btn-sm btn-primary" data-act="focus-mod" data-delta="5" ${canFocusPay ? '' : 'disabled'}>${costSym} 1 → 6 (Rebel)</button>`);
          }
          if (isRebel && die.value === 6) {
            btns.push(`<button class="btn btn-sm btn-primary" data-act="focus-mod" data-delta="-5" ${canFocusPay ? '' : 'disabled'}>${costSym} 6 → 1 (Rebel)</button>`);
          }
        }
        if (canCheer) {
          btns.push(`<button class="btn btn-sm btn-lime" data-act="use-cheerleader">Cheerleader: Set to 3</button>`);
        }
        if (canCb) {
          btns.push(`<button class="btn btn-sm ${crossbowArmed ? 'btn-amber' : ''}" data-act="toggle-crossbow">${iconSvg('crossbow')} Crossbow +2 (${cb.usesLeft})</button>`);
        }
        if (canCop) {
          btns.push(`<button class="btn btn-sm ${copArmed ? 'btn-teal' : ''}" data-act="toggle-cop">The Cop +1 vs Enemy</button>`);
        }
        if (canBmx) {
          btns.push(`<button class="btn btn-sm ${bmxKidArmed ? 'btn-teal' : ''}" data-act="toggle-bmx-kid">BMX Kid: Jump 1</button>`);
        }
        if (canSb) {
          btns.push(`<button class="btn btn-sm ${silverBulletArmed ? 'btn-amber' : ''}" data-act="toggle-silver-bullet">${iconSvg('silver_bullet')} Silver Bullet (${sb.usesLeft})</button>`);
        }
        if (canCs) {
          btns.push(`<button class="btn btn-sm ${canSwingArmed ? 'btn-amber' : ''}" data-act="toggle-can-swing">${iconSvg('can_swing')} Can Swing (${cs.usesLeft})</button>`);
        }
        if (canNw) {
          btns.push(`<button class="btn btn-sm ${newWaveArmed ? 'btn-lime' : ''}" data-act="toggle-new-wave">${iconSvg('new_wave')} New Wave Col (${nw.usesLeft})</button>`);
        }
        if (unplaceable) {
          btns.push(`<button class="btn btn-sm btn-danger" data-act="discard-die">Discard Unplaceable Die</button>`);
        }
      }

      // Quick-access global abilities usable in Step 3
      const hasUnusedGood = state.dice.some((d) => d.kind === 'good' && !d.used && !d.discarded);
      if (state.hero.abilityId === 'have_you_seen_this' && !state.clerkUsedThisTurn && hasUnusedGood) {
        btns.push(`<button class="btn btn-sm btn-teal" data-act="toggle-clerk">The Clerk: Good → Evil</button>`);
      }
      if (isAllyActive(state, 'grandma') && !state.grandmaUsedThisTurn && hasUnusedGood) {
        btns.push(`<button class="btn btn-sm btn-ghost" data-act="toggle-grandma">The Grandma: Free Reroll</button>`);
      }
      const canMk =
        isAllyActive(state, 'monster_kid') && !state.monsterKidUsedThisTurn && hasUnusedGood;
      if (canMk) {
        btns.push(`<button class="btn btn-sm btn-ghost" data-act="toggle-monster-kid">Monster Kid: Swap Good → 2× Evil</button>`);
      }

      const pj = state.traps.pump_up_the_jam;
      if (!trapsBlocked && pj && pj.built && pj.usesLeft > 0 && state.dice.some((d) => d.kind === 'good' && !d.used && !d.discarded && d.value < 6)) {
        btns.push(`<button class="btn btn-sm btn-lime" data-act="use-pump-up">${iconSvg('pump_up_the_jam')} Pump Up The Jam (+2 Good)</button>`);
      }

      const os = state.traps.oil_slick;
      if (!trapsBlocked && os && os.built && os.usesLeft > 0 && state.dice.some((d) => d.kind === 'evil' && !d.used && !d.discarded && d.value > 1)) {
        btns.push(`<button class="btn btn-sm btn-amber" data-act="use-oil-slick">${iconSvg('oil_slick')} Oil Slick (Evil -1)</button>`);
      }

      if (btns.length) {
        toolsHtml = `<div class="tray-tools">${btns.join('')}</div>`;
      }
    }
  }

  return `<section class="tray" aria-label="Dice tray">
    <div class="dice-row">
      <div class="dice-group good">
        <span class="dice-group-lbl">Good</span>
        ${goodDice.map(renderDieBtn).join('')}
      </div>
      <div class="dice-group evil">
        <span class="dice-group-lbl">Evil</span>
        ${evilDice.map(renderDieBtn).join('')}
      </div>
    </div>
    ${toolsHtml}
  </section>`;
}

function renderTabsSection() {
  const placement = getActivePlacementInfo();
  const top = state.pending[0];
  const freeTrapMode = top && top.type === 'free_trap_circle';
  const trapMatchCount = freeTrapMode
    ? getAllUncircledTrapSlots(state).length
    : placement && placement.canUseTrap
      ? getLegalTrapSlots(state, placement.rawValue).length
      : 0;
  const activeStoryCount = state.storyOrder.filter(
    (id) => state.stories[id].activated && !state.stories[id].cleared
  ).length;
  const rescuedCount = Object.values(state.allies).filter((a) => a.rescued).length;

  let bodyHtml = '';
  if (activeTab === 'traps') {
    bodyHtml = renderTrapsPanel(placement, freeTrapMode);
  } else if (activeTab === 'hero') {
    bodyHtml = renderHeroAlliesPanel();
  } else if (activeTab === 'stories') {
    bodyHtml = `<div class="story-list">${state.storyOrder.map((id) => renderStorySummaryRow(id)).join('')}</div>`;
  } else if (activeTab === 'enemies') {
    bodyHtml = renderEnemiesPanel();
  } else if (activeTab === 'log') {
    bodyHtml = `<ul class="log-list">${[...state.log]
      .reverse()
      .map((entry) => `<li class="${entry.kind}"><strong>T${entry.turn}:</strong> ${esc(entry.text)}</li>`)
      .join('')}</ul>`;
  }

  return `<section class="card">
    <nav class="tabs-nav" aria-label="Game reference and traps">
      <button class="tab-btn ${activeTab === 'traps' ? 'active' : ''}" data-act="tab" data-tab="traps">
        Traps ${trapMatchCount > 0 ? `<span class="tab-badge lime">${trapMatchCount}</span>` : ''}
      </button>
      <button class="tab-btn ${activeTab === 'hero' ? 'active' : ''}" data-act="tab" data-tab="hero">
        Hero &amp; Allies ${rescuedCount > 0 ? `<span class="tab-badge">${rescuedCount}</span>` : ''}
      </button>
      <button class="tab-btn ${activeTab === 'stories' ? 'active' : ''}" data-act="tab" data-tab="stories">
        Stories ${activeStoryCount > 0 ? `<span class="tab-badge">${activeStoryCount}</span>` : ''}
      </button>
      <button class="tab-btn ${activeTab === 'enemies' ? 'active' : ''}" data-act="tab" data-tab="enemies">
        Enemies
      </button>
      <button class="tab-btn ${activeTab === 'log' ? 'active' : ''}" data-act="tab" data-tab="log">
        Log
      </button>
    </nav>
    ${bodyHtml}
  </section>`;
}

function renderTrapsPanel(placement, freeTrapMode) {
  const trapsBlocked = areTrapsBlocked(state);
  return `<div class="traps-grid">
    ${
      trapsBlocked
        ? `<div class="pill pill-magenta" style="justify-self:start">Hack Alien Ship: Traps cannot be activated in Final Showdown until cleared!</div>`
        : ''
    }
    ${state.trapOrder
      .map((tid) => {
        const trap = state.traps[tid];
        const def = TRAPS[tid];
        const slotsHtml = trap.cost
          .map((needed, idx) => {
            const done = trap.circled[idx];
            const clickable =
              !trap.built &&
              !done &&
              (freeTrapMode || (placement && placement.canUseTrap && placement.rawValue === needed));
            return `<button class="trap-slot ${done ? 'circled' : ''} ${clickable ? 'clickable' : ''}"
              data-act="click-trap-slot" data-trap="${tid}" data-slot="${idx}"
              ${clickable ? '' : 'disabled'}
              aria-label="${esc(def.name)} slot ${idx + 1}, needs ${needed}${done ? ', circled' : clickable ? ', tap to circle' : ''}">
              ${done ? '✓' : needed}
            </button>`;
          })
          .join('');

        const usesHtml = trap.permanent
          ? `<span class="pill pill-teal" title="Permanent once built">∞</span>`
          : Array.from({ length: trap.usesMax }, (_, i) => {
              const spent = i >= trap.usesLeft;
              return `<span class="use-box ${spent ? 'spent' : ''}" title="${spent ? 'Used' : 'Available use'}">${spent ? '✕' : ''}</span>`;
            }).join('');

        let extraBtn = '';
        if (!trapsBlocked && trap.built && trap.usesLeft > 0) {
          if (tid === 'final_countdown' && state.phase === 'mark' && !state.finalCountdownQueued) {
            extraBtn = `<button class="btn btn-amber btn-sm" data-act="activate-fc">Arm Final Countdown Extra Turn</button>`;
          } else if (
            tid === 'pump_up_the_jam' &&
            state.phase === 'mark' &&
            state.pending.length === 0 &&
            state.dice.some((d) => d.kind === 'good' && !d.used && !d.discarded && d.value < 6)
          ) {
            extraBtn = `<button class="btn btn-lime btn-sm" data-act="use-pump-up">Pump Up The Jam (+2 Good Dice)</button>`;
          } else if (
            tid === 'oil_slick' &&
            ((state.phase === 'resolve_damage' && state.dice.some((d) => d.kind === 'evil' && d.value > 1)) ||
              (state.phase === 'mark' && state.pending.length === 0 && state.dice.some((d) => d.kind === 'evil' && !d.used && !d.discarded && d.value > 1)))
          ) {
            extraBtn = `<button class="btn btn-amber btn-sm" data-act="use-oil-slick">Use Oil Slick (Evil Dice -1)</button>`;
          } else if (
            tid === 'zap_pool' &&
            state.phase === 'mark' &&
            state.pending.length === 0 &&
            getResourceAvailable(state.hero.tracks.stamina) > 0
          ) {
            const seenVals = new Set();
            const uniqueGood = state.dice.filter((d) => {
              if (d.kind !== 'good' || seenVals.has(d.value)) return false;
              seenVals.add(d.value);
              return true;
            });
            if (uniqueGood.length) {
              extraBtn = `<div style="display:flex;flex-wrap:wrap;gap:6px">${uniqueGood
                .map(
                  (d) =>
                    `<button class="btn btn-amber btn-sm" data-act="use-zap-pool" data-id="${d.id}">Zap Pool: Copy ${d.value} (1 ⚡)</button>`
                )
                .join('')}</div>`;
            }
          } else if (tid === 'power_ballads' && state.phase === 'mark' && state.pending.length === 0) {
            const unlockable = ['health', 'stamina', 'focus'].filter((r) =>
              state.hero.tracks[r].groups.some((g) => !g.unlocked)
            );
            if (unlockable.length) {
              const lbls = { health: 'Health', stamina: 'Stamina', focus: 'Focus' };
              extraBtn = `<div style="display:flex;flex-wrap:wrap;gap:6px">${unlockable
                .map(
                  (r) =>
                    `<button class="btn btn-lime btn-sm" data-act="use-power-ballads" data-res="${r}">Unlock All ${lbls[r]}</button>`
                )
                .join('')}</div>`;
            }
          }
        }

        const jingleTargetName =
          tid === 'jingle_bells' && state.jingleBellsTargetId
            ? state.jingleBellsTargetId === state.bossId
              ? state.boss.name
              : ENEMIES[state.jingleBellsTargetId].name
            : null;
        const statusBadge = !trap.built
          ? 'Build w/ Good Dice'
          : trap.permanent
            ? `Active (∞${jingleTargetName ? ` · ${jingleTargetName} -1 DEF` : ''})`
            : trapsBlocked
              ? `Blocked (${trap.usesLeft}/${trap.usesMax})`
              : `Active (${trap.usesLeft}/${trap.usesMax})`;

        return `<div class="trap-card ${trap.built ? 'built' : ''}">
          <div class="trap-head">
            <span class="trap-name">${iconSvg(tid)} ${esc(def.name)}</span>
            <span class="pill ${trap.built ? (trapsBlocked && !trap.permanent ? 'pill-magenta' : 'pill-teal') : ''}">${esc(statusBadge)}</span>
          </div>
          <div style="font-size:12.5px;color:var(--mute)">${esc(def.text)}</div>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
            <div class="trap-slots">${slotsHtml}</div>
            <div class="trap-uses" aria-label="${trap.permanent ? 'Permanent effect' : `${trap.usesLeft} of ${trap.usesMax} uses left`}">${usesHtml}</div>
          </div>
          ${extraBtn}
        </div>`;
      })
      .join('')}
  </div>`;
}

function renderHeroAlliesPanel() {
  const heroDef = HEROES[state.heroId];
  const sym = { health: '+', stamina: '⚡', focus: '★', song: '🎵' };
  const labels = { health: 'Health', stamina: 'Stamina', focus: 'Focus', song: 'Songs' };

  const tracksHtml = ['health', 'stamina', 'focus', 'song']
    .map((key) => {
      const tr = state.hero.tracks[key];
      const groupsHtml = tr.groups
        .map((g, gi) => {
          const pips = Array.from(
            { length: g.size },
            (_, i) => `<span class="track-pip ${i < g.used ? 'used' : ''}">${sym[key]}</span>`
          ).join('');
          return `<span class="track-group ${g.unlocked ? '' : 'locked'}" title="${g.unlocked ? 'Unlocked' : 'Locked upgrade group'}">${gi > 0 ? (g.unlocked ? '●' : '○') : ''}${pips}</span>`;
        })
        .join('');
      const bonusHtml =
        tr.bonus > 0
          ? `<span class="track-group" title="Bonus from Story">${Array.from(
              { length: tr.bonus },
              (_, i) => `<span class="track-pip ${i < tr.bonusUsed ? 'used' : ''}">${sym[key]}</span>`
            ).join('')}</span>`
          : '';
      return `<div class="track-row">
        <span class="track-lbl">${iconSvg(key)} ${labels[key]}</span>
        ${groupsHtml}${bonusHtml}
      </div>`;
    })
    .join('');

  const alliesHtml = state.locationOrder
    .map((locId) => {
      const loc = LOCATIONS[locId];
      const ally = ALLIES[loc.allyId];
      const st = state.allies[ally.id];
      const badge = !st
        ? `<span class="pill">At ${esc(loc.name)}</span>`
        : st.crossedOut
          ? '<span class="pill pill-magenta">Lost (10 pts kept)</span>'
          : st.active
            ? '<span class="pill pill-teal">Active Ally</span>'
            : '<span class="pill pill-lime">Active Next Turn</span>';
      return `<div class="ally-item ${st && st.active ? 'active' : ''} ${st && st.crossedOut ? 'crossed' : ''}">
        ${portraitSvg(ally.id)}
        <div style="flex:1">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap">
            <strong>${esc(ally.name)}</strong>
            ${badge}
          </div>
          <div style="font-size:13px;margin-top:2px">${esc(ally.abilityText)}</div>
        </div>
      </div>`;
    })
    .join('');

  return `<div style="display:grid;gap:12px">
    <div class="match-card">
      ${portraitSvg(heroDef.id)}
      <div>
        <h3>${esc(heroDef.name)}</h3>
        <p style="margin-bottom:4px"><em>${esc(heroDef.tagline)}</em></p>
        <p><strong>${esc(heroDef.abilityName)}:</strong> ${esc(heroDef.abilityText)}</p>
      </div>
    </div>
    <div>${tracksHtml}</div>
    <div>
      <strong style="font-family:var(--font-display);font-size:15px;text-transform:uppercase;display:block;margin-bottom:6px">Neighborhood Allies</strong>
      <div class="ally-list">${alliesHtml}</div>
    </div>
  </div>`;
}

function renderEnemiesPanel() {
  const boss = BOSSES[state.bossId];
  const effBossDef = getEffectiveBossDef(state);
  const seen = new Set();
  for (const loc of Object.values(state.locations)) {
    for (const tid of loc.enemyTypes) seen.add(tid);
  }
  const enemyIds = [...seen];
  return `<div class="enemy-list">
    ${enemyIds
      .map((id) => {
        const e = ENEMIES[id];
        const effDef = getEffectiveEnemyDef(state, id);
        return `<div class="trap-card">
          <div class="trap-head">
            <span class="trap-name">${iconSvg(id)} ${esc(e.name)}</span>
            <span class="pill">Minion</span>
          </div>
          <div class="stat-table">
            <div class="stat-cell"><small>TRG</small><strong>${e.trg}+</strong></div>
            <div class="stat-cell"><small>DMG</small><strong>${esc(e.dmgLabel || String(e.dmg))}</strong></div>
            <div class="stat-cell"><small>DEF</small><strong>${effDef}${effDef !== e.def ? `<small style="font-size:10px;color:var(--magenta)"> (${e.def})</small>` : ''}</strong></div>
            <div class="stat-cell"><small>LIFE</small><strong>${e.life}</strong></div>
            <div class="stat-cell"><small>REWARD</small><strong>${e.rewardChoice.join('/')}</strong></div>
          </div>
          ${e.note ? `<div style="font-size:12px;color:var(--mute)">${esc(e.note)}</div>` : ''}
        </div>`;
      })
      .join('')}
    <div class="trap-card" style="border-color:var(--magenta)">
      <div class="trap-head">
        <span class="trap-name">${iconSvg(boss.id)} ${esc(boss.name)}</span>
        <span class="pill pill-magenta">Final Boss</span>
      </div>
      <div class="stat-table">
        <div class="stat-cell"><small>TRG</small><strong>${boss.trg}+</strong></div>
        <div class="stat-cell"><small>DMG</small><strong>${boss.dmg}</strong></div>
        <div class="stat-cell"><small>DEF</small><strong>${effBossDef}${effBossDef !== boss.def ? `<small style="font-size:10px;color:var(--teal)"> (${boss.def})</small>` : ''}</strong></div>
        <div class="stat-cell"><small>LIFE</small><strong>${boss.life}</strong></div>
        <div class="stat-cell"><small>REWARD</small><strong>WIN</strong></div>
      </div>
      ${boss.abilities
        .map((ab) => `<div style="font-size:12.5px"><strong>${esc(ab.name)}:</strong> ${esc(ab.text)}</div>`)
        .join('')}
    </div>
    <div class="trap-card">
      <div class="trap-head">
        <span class="trap-name">${iconSvg('bad_luck')} Bad Luck</span>
        <span class="pill pill-amber">Evil Doubles = 1 DMG</span>
      </div>
      <div style="font-size:12.5px;color:var(--mute)">Whenever both Evil Dice roll the same number, take 1 damage during Step 2.</div>
    </div>
  </div>`;
}

function renderGameOverPanel() {
  const sc = calculateScore(state);
  const victory = state.outcome === 'victory';
  const reasonText =
    state.endReason === 'silver_shavings'
      ? `You defeated ${state.boss.name} using Silver Shavings!`
      : state.endReason === 'boss_health'
        ? `You knocked ${state.boss.name} out by depleting all ${state.boss.life} Health!`
        : state.endReason === 'health'
          ? 'You ran out of Health before the night was over.'
          : `Time ran out in the Final Showdown and ${state.boss.name} escaped.`;

  return `<section class="card" style="border-color:${victory ? 'var(--lime-dark)' : 'var(--danger)'}">
    <div style="text-align:center">
      <span class="pill ${victory ? 'pill-lime' : 'pill-magenta'}">${victory ? 'NEIGHBORHOOD SAVED!' : 'DEFEAT'}</span>
      <h2 style="font-family:var(--font-display);font-size:28px;margin:6px 0 4px;text-transform:uppercase">${victory ? 'YOU BEAT THE EVIL!' : 'EVIL PREVAILS...'}</h2>
      <p style="margin:0;color:var(--mute)">${esc(reasonText)}</p>
    </div>

    <table class="score-table" aria-label="Final scoring breakdown">
      <thead><tr><th>Category</th><th class="num">Count</th><th class="num">Points</th></tr></thead>
      <tbody>
        ${sc.items
          .map(
            (it) =>
              `<tr><td>${esc(it.label)} (${it.each} pts)</td><td class="num">${it.count}</td><td class="num">${victory ? it.pts : '—'}</td></tr>`
          )
          .join('')}
        <tr class="score-total"><td colspan="2">Total Final Score</td><td class="num">${victory ? sc.total : 0}</td></tr>
      </tbody>
    </table>

    ${
      victory && !scoreSavedThisRun
        ? `<form class="initials-form" id="scoreForm">
            <label for="initialsInput" style="font-weight:700;font-size:14px">Save to Top 10 (3 initials):</label>
            <input id="initialsInput" class="initials-input" maxlength="3" pattern="[A-Za-z0-9]{1,3}" placeholder="ACE" autocomplete="off" required>
            <button type="submit" class="btn btn-lime">Save Score</button>
          </form>`
        : victory
          ? `<div class="pill pill-lime" style="margin-top:6px">Score saved to this device!</div>`
          : ''
    }

    <div class="prompt-actions" style="margin-top:14px">
      <button class="btn btn-primary" data-act="replay-same">Play Again</button>
      <button class="btn" data-act="toggle-end-board">${inspectingEndBoard ? 'Hide Final Board' : 'Inspect Final Board'}</button>
      <button class="btn" data-act="open-scores">High Scores</button>
      <button class="btn btn-ghost" data-act="go-title">Title Screen</button>
    </div>
  </section>`;
}

// --- Main Render ---
function render() {
  const root = document.getElementById('root');
  const prevScroll = document.getElementById('boardScroll');
  if (prevScroll) lastBoardScrollLeft = prevScroll.scrollLeft;

  if (screen === 'title' || !state) {
    root.innerHTML = `<div class="app">${renderTitleScreen()}</div>`;
    return;
  }

  let mainHtml = '';
  if (state.phase === 'roll_story') {
    mainHtml = `${renderHud()}${renderStoryRollScreen()}${renderTabsSection()}`;
  } else if (state.phase === 'choose_location') {
    mainHtml = `${renderHud()}${renderChooseLocationScreen()}${renderTabsSection()}`;
  } else if (state.phase === 'game_over') {
    mainHtml = `${renderHud()}${renderGameOverPanel()}${inspectingEndBoard ? renderBoard() : ''}${renderTabsSection()}`;
  } else {
    const loc = getCurrentLocation(state);
    mainHtml = `
      ${renderHud()}
      ${loc && loc.isShowdown ? renderBossStrip() : ''}
      ${renderPromptBar()}
      ${renderBoard()}
      ${renderDiceTray()}
      ${renderTabsSection()}
    `;
  }

  root.innerHTML = `<div class="app">${renderTopBar(true)}${mainHtml}</div>`;

  const nextScroll = document.getElementById('boardScroll');
  if (nextScroll && lastBoardScrollLeft > 0) {
    nextScroll.scrollLeft = lastBoardScrollLeft;
  }

  const form = document.getElementById('scoreForm');
  if (form) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const inp = document.getElementById('initialsInput');
      const sc = calculateScore(state);
      saveHighScore(inp.value, sc.total);
      scoreSavedThisRun = true;
      showToast('Score saved to Top 10!');
      render();
    });
  }
}

// --- Dialog Modals ---
function openModal(title, bodyHtml) {
  const dlg = document.getElementById('dlg');
  dlg.innerHTML = `
    <div class="modal-head">
      <h2>${esc(title)}</h2>
      <button class="btn btn-ico btn-sm" data-act="close-modal" aria-label="Close">✕</button>
    </div>
    <div class="modal-body">${bodyHtml}</div>
  `;
  if (!dlg.open) dlg.showModal();
}

function openRulesModal(tab = modalTab) {
  modalTab = tab;
  const nav = `<div class="tabs-nav" style="margin-bottom:12px">
    <button class="tab-btn ${tab === 'turn' ? 'active' : ''}" data-act="rules-tab" data-rtab="turn">Turn Order</button>
    <button class="tab-btn ${tab === 'board' ? 'active' : ''}" data-act="rules-tab" data-rtab="board">Board &amp; Combat</button>
    <button class="tab-btn ${tab === 'scoring' ? 'active' : ''}" data-act="rules-tab" data-rtab="scoring">Scoring</button>
    <button class="tab-btn ${tab === 'glossary' ? 'active' : ''}" data-act="rules-tab" data-rtab="glossary">Glossary</button>
  </div>`;

  let content = '';
  if (tab === 'turn') {
    content = `
      <h3>Goal</h3>
      <p>Explore 3 neighborhood locations (3 Time each), recruit Allies, build Traps, then survive the Final Showdown (7 Time) and defeat the Boss before losing all Health or running out of Time.</p>
      <h3>Each Turn</h3>
      <ul>
        <li><strong>1. Roll Dice:</strong> Roll 3 Good Dice (teal) and 2 Evil Dice (magenta).</li>
        <li><strong>2. Activate Enemies &amp; Bad Luck:</strong> Compare Evil Dice to undefeated enemies in your current Location (each enemy type triggers once per matching die up to the number undefeated; Spiderbot deals 1/2 damage rounded down). Evil doubles trigger <strong>Bad Luck</strong> (1 damage).</li>
        <li><strong>3. Mark Dice:</strong> Place all 5 dice in any order. Good Dice go in your Location or circle a matching Trap number; Evil Dice go in your Location only. Discard any die with no legal spot. Use Hero resources, Allies, and Traps before or after marking.</li>
        <li><strong>4. Advance Time:</strong> Cross out 1 Time. If you rescued the Ally or hit 0 Time, finish the Location. Rescued Allies activate on the next turn.</li>
      </ul>
      <h3>Adventure Packs &amp; Mix &amp; Match</h3>
      <p>Play any of the 5 complete packs (<strong>The Weird Guy vs Wolfman</strong>, <strong>The Rocker vs Alien Invader</strong>, <strong>The Rebel vs Dracula</strong>, <strong>The Lil' Sister vs Wolfman</strong>, or <strong>The Clerk vs Mecha-Doom</strong>) or use <strong>Mix &amp; Match</strong> on the Title Screen to combine any Hero, 3 Locations, Traps, Stories, Boss, and Final Showdown map pair.</p>
    `;
  } else if (tab === 'board') {
    content = `
      <h3>Marking Spaces</h3>
      <ul>
        <li>Every marked space must be <strong>orthogonally adjacent</strong> (up/down/left/right — no diagonals) to the Door or any previously marked space.</li>
        <li><strong>Blocked spaces</strong> (hatched obstacles or crossed-out spaces) cannot be marked, though <em>Can Swing</em> and <em>The BMX Kid</em> can jump over them.</li>
        <li>Numbers do <em>not</em> need to be sequential unless rescuing an Ally (or clearing <em>Homework First!</em>).</li>
      </ul>
      <h3>Rescuing Allies</h3>
      <p>Connect the Door to the Ally portrait with a <strong>sequential path</strong> where each adjacent number is equal, +1, or −1 (no 1↔6 wrap). Finish marking all remaining dice that turn; any unused Time stays for +3 pts each.</p>
      <h3>Upgrades &amp; Plot Icons</h3>
      <p>Mark <strong>two matching numbers</strong> orthogonally adjacent to an icon (they don't need to touch each other) to collect it immediately and unlock the next group on your Hero track (or aid against the Boss).</p>
      <h3>Fighting Enemies &amp; Bosses</h3>
      <ul>
        <li>Mark a number <strong>≥ DEF</strong> orthogonally adjacent to an enemy to deal 1 damage.</li>
        <li>Defeat minions when damage ≥ LIFE to immediately gain a choice between their two reward dice. <strong>Spiderbot</strong> deals 1/2 damage per activation, rounded down (1 trigger = 0 DMG, 2 triggers = 1 DMG).</li>
        <li><strong>Wolfman:</strong> Defeat by 8 damage <em>or</em> Silver Shavings (6 unique adjacent numbers, −1 per Plot Icon). Attacks per Evil 5+.</li>
        <li><strong>Alien Invader:</strong> Defeat by 7 damage. Evil doubles abducts an Ally; once per turn when you spend a Song, spend a collected Plot Icon to deal 1 Boss damage.</li>
        <li><strong>Dracula:</strong> Defeat by 7 damage (DEF 6). <strong>Dominate:</strong> marking any space in Dracula’s columns forces you to discard an unused Good Die or take 1 damage — collect all 3 Plot Icons to neutralize Dominate!</li>
        <li><strong>Mecha-Doom:</strong> Defeat by 8 damage (DEF 8). <strong>Weakspot:</strong> each collected Plot Icon reduces Mecha-Doom’s DEF by 1 (down to 5). <strong>Reconfigure:</strong> cannot be damaged by the same number twice in a row.</li>
      </ul>
      <h3>Hero Resources</h3>
      <ul>
        <li><strong>Stamina (⚡):</strong> Reroll any number of unused Good Dice.</li>
        <li><strong>Focus (★):</strong> Decrease an unused Good Die by 1 or 2 (min 1; +1 with The Jock; 1↔6 wrap with The Rebel’s <em>Rule Breaker</em>).</li>
        <li><strong>Songs (🎵):</strong> Roll a <em>used</em> Good Die again (or 2 used dice of any kind with The Rocker’s <em>Turn It Up</em>).</li>
      </ul>
    `;
  } else if (tab === 'scoring') {
    content = `
      <h3>Final Scoring (Victory Only)</h3>
      <ul>
        <li><strong>Boss defeated:</strong> 20 pts</li>
        <li><strong>Each Ally rescued with a sequential path:</strong> 10 pts (even if later crossed out or abducted)</li>
        <li><strong>Each non-boss enemy defeated:</strong> 5 pts</li>
        <li><strong>Each Story reward earned:</strong> 5 pts</li>
        <li><strong>Each Song collected:</strong> 3 pts</li>
        <li><strong>Each unused Time icon (including Bonus Time):</strong> 3 pts</li>
        <li><strong>Each Health, Stamina, or Focus group unlocked:</strong> 2 pts</li>
      </ul>
      <h3>Mid-Turn Undo</h3>
      <p>You can undo placements, Trap spends, and Focus changes within the current turn. Undo resets whenever random dice are rolled or Time advances.</p>
    `;
  } else {
    content = `<dl class="glossary-dl">
      <dt>Adjacent</dt><dd>Directly above, below, left, or right. Diagonals never count.</dd>
      <dt>Bad Luck</dt><dd>Rolling doubles on Evil Dice deals 1 damage during Step 2.</dd>
      <dt>Blocked Space</dt><dd>Hatched obstacle or crossed-out square that cannot be marked; Can Swing or BMX Kid can jump across it.</dd>
      <dt>Clear</dt><dd>Fulfill a Story's clear condition to end its penalty and earn its reward (+5 pts).</dd>
      <dt>Collect</dt><dd>Mark two matching numbers orthogonally adjacent to an Upgrade or Plot icon.</dd>
      <dt>Dice Clamp</dt><dd>Modified dice cannot go below 1 or above 6 (except The Rebel’s Rule Breaker 1↔6 Focus wrap).</dd>
      <dt>Dominate (Dracula)</dt><dd>When marking in Dracula’s columns, discard 1 unused Good Die or take 1 damage. Collect all 3 Plot Icons to ignore.</dd>
      <dt>Feedback (Alien Invader)</dt><dd>Once per turn when you spend a Song, cross out 1 collected Plot Icon to deal 1 damage to Alien Invader.</dd>
      <dt>Reconfigure (Mecha-Doom)</dt><dd>Mecha-Doom cannot be damaged by the same effective number twice in a row.</dd>
      <dt>Sequential Path</dt><dd>Orthogonal chain of marked numbers where each step is equal, +1, or −1 (1 and 6 do not connect).</dd>
      <dt>Silver Shavings (Wolfman)</dt><dd>Defeat Wolfman by marking 6 unique numbers adjacent to his 2×2 space (−1 per collected Plot Icon).</dd>
      <dt>Trap</dt><dd>Circle all required numbers using Good Dice or eligible rewards; usable immediately once built (∞ Traps stay active permanently).</dd>
      <dt>Weakspot (Mecha-Doom)</dt><dd>Each collected Plot Icon permanently reduces Mecha-Doom’s DEF by 1.</dd>
    </dl>`;
  }

  openModal('How to Play — The 80s vs Evil', nav + content);
}

function openScoresModal() {
  const scores = loadScores();
  const body = scores.length
    ? `<table class="score-table">
        <thead><tr><th>#</th><th>Initials</th><th>Adventure</th><th class="num">Score</th></tr></thead>
        <tbody>
          ${scores
            .map(
              (s, i) =>
                `<tr><td>${i + 1}</td><td><strong style="font-family:var(--font-mono)">${esc(s.initials)}</strong></td><td style="font-size:12px;color:var(--mute)">${esc(s.hero || 'Hero')} vs ${esc(s.boss || 'Boss')}<br>${esc(s.method)} · ${esc(s.date)}</td><td class="num">${s.score}</td></tr>`
            )
            .join('')}
        </tbody>
      </table>`
    : `<p style="color:var(--mute);text-align:center;padding:18px 0">No saved victories on this device yet. Beat a Boss to claim #1!</p>`;
  openModal('Top 10 High Scores', body);
}

// --- Action Dispatch ---
function startGameWithOptions(opts) {
  state = createGame(opts);
  screen = 'play';
  activeTab = 'traps';
  inspectingEndBoard = false;
  scoreSavedThisRun = false;
  lastBoardScrollLeft = 0;
  clearTransientUi();
  persistState();
  render();
}

function handleAction(btn) {
  const act = btn.dataset.act;
  if (!act) return;

  if (act === 'close-modal') {
    document.getElementById('dlg').close();
    return;
  }
  if (act === 'toggle-theme') {
    toggleTheme();
    return;
  }
  if (act === 'open-rules') {
    openRulesModal(modalTab);
    return;
  }
  if (act === 'rules-tab') {
    openRulesModal(btn.dataset.rtab);
    return;
  }
  if (act === 'open-scores') {
    openScoresModal();
    return;
  }
  if (act === 'select-adventure') {
    selectedAdventureId = btn.dataset.adv;
    render();
    return;
  }
  if (act === 'toggle-mix') {
    mixOpen = !mixOpen;
    render();
    return;
  }
  if (act === 'mix-hero') {
    mixConfig.heroId = btn.dataset.id;
    render();
    return;
  }
  if (act === 'mix-boss') {
    mixConfig.bossId = btn.dataset.id;
    if (BOSSES[mixConfig.bossId]) mixConfig.showdownId = BOSSES[mixConfig.bossId].showdownId;
    render();
    return;
  }
  if (act === 'mix-showdown') {
    mixConfig.showdownId = btn.dataset.id;
    render();
    return;
  }
  if (act === 'mix-traps') {
    mixConfig.trapSetId = btn.dataset.id;
    render();
    return;
  }
  if (act === 'mix-stories') {
    mixConfig.storySetId = btn.dataset.id;
    render();
    return;
  }
  if (act === 'mix-loc') {
    const id = btn.dataset.id;
    if (mixConfig.locationIds.includes(id)) {
      mixConfig.locationIds = mixConfig.locationIds.filter((x) => x !== id);
    } else if (mixConfig.locationIds.length < 3) {
      mixConfig.locationIds = [...mixConfig.locationIds, id];
    } else {
      showToast('Pick exactly 3 starting locations (tap one to deselect first).');
      return;
    }
    render();
    return;
  }
  if (act === 'start-mix') {
    if (mixConfig.locationIds.length !== 3) {
      showToast('Select exactly 3 starting locations.');
      return;
    }
    startGameWithOptions({
      customMix: true,
      heroId: mixConfig.heroId,
      bossId: mixConfig.bossId,
      showdownId: mixConfig.showdownId,
      locationIds: [...mixConfig.locationIds],
      trapIds: [...TRAP_SETS[mixConfig.trapSetId].trapIds],
      storyIds: [...STORY_SETS[mixConfig.storySetId].storyIds],
    });
    return;
  }
  if (act === 'new-game') {
    startGameWithOptions({ adventureId: selectedAdventureId });
    return;
  }
  if (act === 'replay-same') {
    if (state && state.adventureId === 'custom') {
      startGameWithOptions({
        customMix: true,
        heroId: state.heroId,
        bossId: state.bossId,
        showdownId: state.showdownId,
        locationIds: [...state.locationOrder],
        trapIds: [...state.trapOrder],
        storyIds: [...state.storyOrder],
      });
    } else {
      startGameWithOptions({ adventureId: state ? state.adventureId : selectedAdventureId });
    }
    return;
  }
  if (act === 'resume-game') {
    const saved = loadSavedGame();
    if (saved) {
      state = saved;
      screen = 'play';
      inspectingEndBoard = false;
      clearTransientUi();
      render();
    }
    return;
  }
  if (act === 'go-title') {
    screen = 'title';
    clearTransientUi();
    render();
    return;
  }
  if (act === 'toggle-end-board') {
    inspectingEndBoard = !inspectingEndBoard;
    render();
    return;
  }
  if (act === 'tab') {
    activeTab = btn.dataset.tab;
    render();
    return;
  }
  if (act === 'scroll-board') {
    const sc = document.getElementById('boardScroll');
    if (sc) {
      const target = btn.dataset.side === 'right' ? sc.scrollWidth : 0;
      sc.scrollTo({ left: target, behavior: 'smooth' });
      lastBoardScrollLeft = target;
    }
    return;
  }

  if (!state) return;

  if (act === 'undo') {
    const r = undo(state);
    if (!r.ok) showToast(r.error);
    else {
      clearTransientUi();
      persistState();
      render();
    }
    return;
  }

  if (act === 'pick-location') {
    const r = chooseLocation(state, btn.dataset.loc);
    if (!r.ok) showToast(r.error);
    else {
      clearTransientUi();
      lastBoardScrollLeft = 0;
      persistState();
      render();
    }
    return;
  }

  if (act === 'roll-story') {
    const r = rollStory(state);
    if (!r.ok) showToast(r.error);
    else {
      persistState();
      render();
    }
    return;
  }

  if (act === 'roll-dice') {
    const r = rollDice(state);
    if (!r.ok) showToast(r.error);
    else {
      clearTransientUi();
      persistState();
      render();
    }
    return;
  }

  if (act === 'use-oil-slick') {
    const r = useOilSlick(state);
    if (!r.ok) showToast(r.error);
    else {
      clearTransientUi();
      persistState();
      render();
    }
    return;
  }

  if (act === 'use-strobe') {
    const r = useStrobeLights(state, Number(btn.dataset.id));
    if (!r.ok) showToast(r.error);
    else {
      persistState();
      render();
    }
    return;
  }

  if (act === 'use-marbles') {
    const r = useMarbles(state, Number(btn.dataset.id));
    if (!r.ok) showToast(r.error);
    else {
      flareMode = false;
      flareEvilId = null;
      flareGoodId = null;
      persistState();
      render();
    }
    return;
  }

  if (act === 'toggle-flare') {
    flareMode = !flareMode;
    flareEvilId = null;
    flareGoodId = null;
    if (flareMode) {
      const evilDice = state.dice.filter((d) => d.kind === 'evil');
      if (evilDice.length) {
        evilDice.sort((a, b) => b.value - a.value);
        flareEvilId = evilDice[0].id;
      }
    }
    render();
    return;
  }

  if (act === 'pick-flare-evil') {
    flareEvilId = Number(btn.dataset.id);
    render();
    return;
  }

  if (act === 'pick-flare-good') {
    flareGoodId = Number(btn.dataset.id);
    render();
    return;
  }

  if (act === 'confirm-flare') {
    const r = useFlare(state, flareEvilId, flareGoodId);
    if (!r.ok) showToast(r.error);
    else {
      flareMode = false;
      flareEvilId = null;
      flareGoodId = null;
      persistState();
      render();
    }
    return;
  }

  if (act === 'use-smoke-bomb') {
    const r = useSmokeBomb(state);
    if (!r.ok) showToast(r.error);
    else {
      persistState();
      render();
    }
    return;
  }

  if (act === 'use-pop-health') {
    const r = usePopularGirlHealth(state);
    if (!r.ok) showToast(r.error);
    else {
      persistState();
      render();
    }
    return;
  }

  if (act === 'confirm-damage') {
    const r = confirmDamage(state);
    if (!r.ok) showToast(r.error);
    else {
      clearTransientUi();
      persistState();
      render();
    }
    return;
  }

  if (act === 'cross-out-cell') {
    const r = useSmolderingCrossOut(state, Number(btn.dataset.r), Number(btn.dataset.c));
    if (!r.ok) showToast(r.error);
    else {
      persistState();
      render();
    }
    return;
  }

  if (act === 'resolve-ttb') {
    const r = resolveTickTickBoom(state, btn.dataset.loc);
    if (!r.ok) showToast(r.error);
    else {
      persistState();
      render();
    }
    return;
  }

  if (act === 'resolve-jingle-bells') {
    const r = resolveJingleBells(state, btn.dataset.enemy);
    if (!r.ok) showToast(r.error);
    else {
      persistState();
      render();
    }
    return;
  }

  if (act === 'resolve-mallrat') {
    const r = resolveMallrat(state, btn.dataset.res);
    if (!r.ok) showToast(r.error);
    else {
      persistState();
      render();
    }
    return;
  }

  if (act === 'resolve-tech-upgrade') {
    const r = resolveTechUpgrade(state, btn.dataset.trap);
    if (!r.ok) showToast(r.error);
    else {
      persistState();
      render();
    }
    return;
  }

  if (act === 'resolve-once-bitten') {
    const r = resolveOnceBitten(state, btn.dataset.ally);
    if (!r.ok) showToast(r.error);
    else {
      persistState();
      render();
    }
    return;
  }

  if (act === 'resolve-abduct') {
    const r = resolveAbduct(state, btn.dataset.ally);
    if (!r.ok) showToast(r.error);
    else {
      persistState();
      render();
    }
    return;
  }

  if (act === 'resolve-ask-crush') {
    const r = resolveAskCrushOut(state, Number(btn.dataset.idx));
    if (!r.ok) showToast(r.error);
    else {
      persistState();
      render();
    }
    return;
  }

  if (act === 'resolve-dominate-die') {
    const r = resolveDominate(state, { dieIndex: Number(btn.dataset.idx) });
    if (!r.ok) showToast(r.error);
    else {
      persistState();
      render();
    }
    return;
  }

  if (act === 'resolve-dominate-smoke') {
    const r = resolveDominate(state, { useSmoke: true });
    if (!r.ok) showToast(r.error);
    else {
      persistState();
      render();
    }
    return;
  }

  if (act === 'resolve-dominate-pop') {
    const r = resolveDominate(state, { usePopularGirl: true });
    if (!r.ok) showToast(r.error);
    else {
      persistState();
      render();
    }
    return;
  }

  if (act === 'resolve-dominate-dmg') {
    const r = resolveDominate(state, { takeDamage: true });
    if (!r.ok) showToast(r.error);
    else {
      persistState();
      render();
    }
    return;
  }

  if (act === 'resolve-imagining') {
    const r = resolveImaginingThings(state, Number(btn.dataset.idx));
    if (!r.ok) showToast(r.error);
    else {
      persistState();
      render();
    }
    return;
  }

  if (act === 'resolve-arcade') {
    const r = resolveArcadeKid(state, btn.dataset.res);
    if (!r.ok) showToast(r.error);
    else {
      persistState();
      render();
    }
    return;
  }

  if (act === 'accept-feedback') {
    const r = acceptFeedback(state);
    if (!r.ok) showToast(r.error);
    else {
      persistState();
      render();
    }
    return;
  }

  if (act === 'use-steel-cage') {
    const r = useSteelCage(state);
    if (!r.ok) showToast(r.error);
    else {
      showToast('Steel Cage: double reward activated!');
      persistState();
      render();
    }
    return;
  }

  if (act === 'use-pump-up') {
    const r = usePumpUpTheJam(state);
    if (!r.ok) showToast(r.error);
    else {
      clearTransientUi();
      persistState();
      render();
    }
    return;
  }

  if (act === 'use-zap-pool') {
    const r = useZapPool(state, Number(btn.dataset.id));
    if (!r.ok) showToast(r.error);
    else {
      clearTransientUi();
      persistState();
      render();
    }
    return;
  }

  if (act === 'use-power-ballads') {
    const r = usePowerBallads(state, btn.dataset.res);
    if (!r.ok) showToast(r.error);
    else {
      clearTransientUi();
      persistState();
      render();
    }
    return;
  }

  if (act === 'resolve-reporter') {
    const sid = btn.dataset.story || null;
    const r = resolveReporterChoice(state, sid);
    if (!r.ok) showToast(r.error);
    else {
      if (state.pending[0] && state.pending[0].type === 'free_trap_circle') activeTab = 'traps';
      persistState();
      render();
    }
    return;
  }

  if (act === 'accept-bear-trap') {
    const r = acceptBearTrap(state);
    if (!r.ok) showToast(r.error);
    else {
      clearTransientUi();
      persistState();
      render();
    }
    return;
  }

  if (act === 'pick-reward-val') {
    const r = resolvePendingChoice(state, Number(btn.dataset.val));
    if (!r.ok) showToast(r.error);
    else {
      clearTransientUi();
      persistState();
      render();
    }
    return;
  }

  if (act === 'skip-pending') {
    const r = skipPending(state);
    if (!r.ok) showToast(r.error);
    else {
      clearTransientUi();
      persistState();
      render();
    }
    return;
  }

  if (act === 'toggle-stamina') {
    const next = !staminaMode;
    clearTransientUi();
    staminaMode = next;
    render();
    return;
  }

  if (act === 'toggle-grandma') {
    const next = !grandmaMode;
    clearTransientUi();
    grandmaMode = next;
    render();
    return;
  }

  if (act === 'toggle-song') {
    const next = !songMode;
    clearTransientUi();
    songMode = next;
    render();
    return;
  }

  if (act === 'toggle-monster-kid') {
    const next = !monsterKidMode;
    clearTransientUi();
    monsterKidMode = next;
    render();
    return;
  }

  if (act === 'toggle-clerk') {
    const next = !clerkMode;
    clearTransientUi();
    clerkMode = next;
    render();
    return;
  }

  if (act === 'focus-hint') {
    showToast('Tap an unused Good Die first, then use the ★ buttons under the tray.');
    return;
  }

  if (act === 'cancel-mode') {
    clearTransientUi();
    render();
    return;
  }

  if (act === 'confirm-stamina') {
    const r = spendStamina(state, [...staminaPicks]);
    if (!r.ok) showToast(r.error);
    else {
      clearTransientUi();
      persistState();
      render();
    }
    return;
  }

  if (act === 'confirm-grandma') {
    const r = useGrandma(state, [...grandmaPicks]);
    if (!r.ok) showToast(r.error);
    else {
      clearTransientUi();
      persistState();
      render();
    }
    return;
  }

  if (act === 'confirm-song') {
    const r = spendSong(state, [...songPicks]);
    if (!r.ok) showToast(r.error);
    else {
      clearTransientUi();
      persistState();
      render();
    }
    return;
  }

  if (act === 'confirm-monster-kid') {
    const r = useMonsterKid(state, mkGoodIdx, mkEvilIdx);
    if (!r.ok) showToast(r.error);
    else {
      clearTransientUi();
      persistState();
      render();
    }
    return;
  }

  if (act === 'confirm-clerk') {
    const r = useClerkAbility(state, clerkGoodIdx, clerkEvilIdx);
    if (!r.ok) showToast(r.error);
    else {
      clearTransientUi();
      persistState();
      render();
    }
    return;
  }

  if (act === 'click-die') {
    const idx = Number(btn.dataset.idx);
    const die = state.dice[idx];
    if (staminaMode) {
      if (staminaPicks.has(idx)) staminaPicks.delete(idx);
      else staminaPicks.add(idx);
      render();
      return;
    }
    if (grandmaMode) {
      if (grandmaPicks.has(idx)) grandmaPicks.delete(idx);
      else grandmaPicks.add(idx);
      render();
      return;
    }
    if (songMode) {
      if (state.hero.abilityId === 'turn_it_up') {
        if (songPicks.has(idx)) songPicks.delete(idx);
        else if (songPicks.size < 2) songPicks.add(idx);
        else showToast('Turn It Up lets you roll up to 2 used dice.');
        render();
      } else {
        const r = spendSong(state, idx);
        if (!r.ok) showToast(r.error);
        else {
          clearTransientUi();
          persistState();
          render();
        }
      }
      return;
    }
    if (monsterKidMode) {
      if (die.kind === 'good') mkGoodIdx = mkGoodIdx === idx ? null : idx;
      else if (die.kind === 'evil') mkEvilIdx = mkEvilIdx === idx ? null : idx;
      render();
      return;
    }
    if (clerkMode) {
      if (die.kind === 'good') clerkGoodIdx = clerkGoodIdx === idx ? null : idx;
      else if (die.kind === 'evil') clerkEvilIdx = clerkEvilIdx === idx ? null : idx;
      render();
      return;
    }
    selectedDieIdx = selectedDieIdx === idx ? null : idx;
    crossbowArmed = false;
    silverBulletArmed = false;
    copArmed = false;
    canSwingArmed = false;
    newWaveArmed = false;
    bmxKidArmed = false;
    useSongAsFocus = false;
    render();
    return;
  }

  if (act === 'toggle-song-focus') {
    useSongAsFocus = !useSongAsFocus;
    render();
    return;
  }

  if (act === 'focus-mod') {
    if (selectedDieIdx === null) return;
    const delta = Number(btn.dataset.delta);
    const r = spendFocus(state, selectedDieIdx, delta, { useSong: useSongAsFocus });
    if (!r.ok) showToast(r.error);
    else {
      newWaveArmed = false;
      persistState();
      render();
    }
    return;
  }

  if (act === 'use-cheerleader') {
    if (selectedDieIdx === null) return;
    const r = useCheerleader(state, selectedDieIdx);
    if (!r.ok) showToast(r.error);
    else {
      newWaveArmed = false;
      persistState();
      render();
    }
    return;
  }

  if (act === 'toggle-crossbow') {
    crossbowArmed = !crossbowArmed;
    if (crossbowArmed) silverBulletArmed = false;
    newWaveArmed = false;
    render();
    return;
  }

  if (act === 'toggle-silver-bullet') {
    silverBulletArmed = !silverBulletArmed;
    if (silverBulletArmed) {
      crossbowArmed = false;
      canSwingArmed = false;
      bmxKidArmed = false;
    }
    render();
    return;
  }

  if (act === 'toggle-cop') {
    copArmed = !copArmed;
    newWaveArmed = false;
    render();
    return;
  }

  if (act === 'toggle-bmx-kid') {
    bmxKidArmed = !bmxKidArmed;
    if (bmxKidArmed) {
      silverBulletArmed = false;
      canSwingArmed = false;
    }
    render();
    return;
  }

  if (act === 'toggle-can-swing') {
    canSwingArmed = !canSwingArmed;
    if (canSwingArmed) {
      silverBulletArmed = false;
      bmxKidArmed = false;
    }
    render();
    return;
  }

  if (act === 'toggle-new-wave') {
    newWaveArmed = !newWaveArmed;
    render();
    return;
  }

  if (act === 'discard-die') {
    if (selectedDieIdx === null) return;
    const r = discardDie(state, selectedDieIdx);
    if (!r.ok) showToast(r.error);
    else {
      clearTransientUi();
      persistState();
      render();
    }
    return;
  }

  if (act === 'mark-cell') {
    const rIdx = Number(btn.dataset.r);
    const cIdx = Number(btn.dataset.c);
    const top = state.pending[0];
    let res;
    if (top && top.type === 'free_die') {
      res = markPendingDieInLocation(state, rIdx, cIdx, {
        useCrossbow: crossbowArmed,
        useSilverBullet: silverBulletArmed,
        useCop: copArmed,
        useCanSwing: canSwingArmed,
        useNewWave: newWaveArmed,
        useBmxKid: bmxKidArmed,
      });
    } else if (selectedDieIdx !== null) {
      res = markDieInLocation(state, selectedDieIdx, rIdx, cIdx, {
        useCrossbow: crossbowArmed,
        useSilverBullet: silverBulletArmed,
        useCop: copArmed,
        useCanSwing: canSwingArmed,
        useNewWave: newWaveArmed,
        useBmxKid: bmxKidArmed,
      });
    } else {
      return;
    }
    if (!res.ok) showToast(res.error);
    else {
      clearTransientUi();
      if (state.pending[0] && state.pending[0].type === 'free_trap_circle') activeTab = 'traps';
      persistState();
      render();
    }
    return;
  }

  if (act === 'click-trap-slot') {
    const tid = btn.dataset.trap;
    const slot = Number(btn.dataset.slot);
    const top = state.pending[0];
    let res;
    if (top && top.type === 'free_trap_circle') {
      res = useFreeTrapCircle(state, tid, slot);
    } else if (top && top.type === 'free_die') {
      res = markPendingDieOnTrap(state, tid, slot);
    } else if (selectedDieIdx !== null) {
      res = markDieOnTrap(state, selectedDieIdx, tid, slot);
    } else {
      return;
    }
    if (!res.ok) showToast(res.error);
    else {
      clearTransientUi();
      persistState();
      render();
    }
    return;
  }

  if (act === 'activate-fc') {
    const r = activateFinalCountdown(state);
    if (!r.ok) showToast(r.error);
    else {
      showToast('Final Countdown armed for an Extra Turn!');
      persistState();
      render();
    }
    return;
  }

  if (act === 'advance-trip-wire') {
    const r = advanceTime(state, { useTripWire: true });
    if (!r.ok) showToast(r.error);
    else {
      clearTransientUi();
      if (state.currentLocationId === state.showdownId) lastBoardScrollLeft = 0;
      persistState();
      render();
    }
    return;
  }

  if (act === 'advance-bonus-time') {
    const r = advanceTime(state, { useBonusTime: true });
    if (!r.ok) showToast(r.error);
    else {
      clearTransientUi();
      if (state.currentLocationId === state.showdownId) lastBoardScrollLeft = 0;
      persistState();
      render();
    }
    return;
  }

  if (act === 'advance-time') {
    const r = advanceTime(state);
    if (!r.ok) showToast(r.error);
    else {
      clearTransientUi();
      if (state.currentLocationId === state.showdownId) lastBoardScrollLeft = 0;
      persistState();
      render();
    }
    return;
  }
}

// --- Bootstrap ---
function init() {
  applyTheme(getTheme());

  document.addEventListener('click', (e) => {
    const dlg = document.getElementById('dlg');
    if (e.target === dlg) {
      dlg.close();
      return;
    }
    const btn = e.target.closest('[data-act]');
    if (btn && !btn.disabled) handleAction(btn);
  });

  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    });
  }

  render();
}

init();
