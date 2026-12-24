'use strict';
/* ===== Dice Throne engine (1v1, human vs CPU) ===== */

const STATUS = {};
for (const h of Object.values(HEROES)) Object.assign(STATUS, h.statusEffects);

const SYM = {
  bullet:    { g: '◆', n: 'Bullet',     c: '#2e5c86' },
  dash:      { g: '⚡', n: 'Dash',       c: '#b88a12' },
  bullseye:  { g: '◎', n: 'Bullseye',   c: '#b8321a' },
  flame:     { g: '🔥', n: 'Flame',      c: '#c8581a' },
  blaze:     { g: '✸', n: 'Blaze',      c: '#8f2514' },
  fierySoul: { g: '❂', n: 'Fiery Soul', c: '#7d1d3f' },
  meteor:    { g: '☄', n: 'Meteor',     c: '#4a3f6b' }
};

let G = null;
const HOOKS = { render() {}, toast() {}, ask() { return Promise.reject(new Error('no ui')); }, delay: 650, speed: 1 };
const sleep = ms => HOOKS.delay ? new Promise(r => setTimeout(r, ms * (HOOKS.speed || 1))) : Promise.resolve();
const d6 = () => 1 + Math.floor(Math.random() * 6);
const clone = o => JSON.parse(JSON.stringify(o));
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const other = p => G.players[1 - p.idx];
const nm = p => p.isAI ? 'CPU' : 'You';
const vb = (p, you, cpu) => p.isAI ? cpu : you;

function log(msg, cls) { G.log.push({ msg, cls: cls || '', turn: G.turn }); HOOKS.render(); }
function setPhase(ph) { G.phase = ph; HOOKS.render(); }

/* ---------- players, statuses, cards ---------- */
function makePlayer(idx, heroId, isAI) {
  const hero = HEROES[heroId];
  const board = clone(hero.board);
  const levels = {};
  board.offensive.forEach(a => levels[a.id] = 1);
  levels[board.defensive.id] = 1;
  if (board.passive) levels[board.passive.id] = 1;
  const deck = shuffle(hero.cards.map((c, i) => Object.assign(clone(c), { uid: heroId + '-' + idx + '-' + i })));
  return { idx, heroId, hero, isAI, hp: 50, cp: 2, hand: [], deck, discard: [], status: {}, limits: {}, board, levels, prevent: 0, plan: null };
}
const limitOf = (p, k) => p.limits[k] != null ? p.limits[k] : STATUS[k].stackLimit;
function addStatus(p, k, n = 1) { const b = p.status[k] || 0; p.status[k] = Math.min(limitOf(p, k), b + n); if (!p.status[k]) delete p.status[k]; return (p.status[k] || 0) - b; }
function remStatus(p, k, n = 1) { const b = p.status[k] || 0; const a = Math.max(0, b - n); if (a) p.status[k] = a; else delete p.status[k]; return b - a; }
const statusKeys = p => Object.keys(p.status).filter(k => p.status[k] > 0);
const hasNeg = p => statusKeys(p).some(k => STATUS[k].polarity === 'negative');
const posCount = p => statusKeys(p).filter(k => STATUS[k].polarity === 'positive').reduce((s, k) => s + p.status[k], 0);
function gainCP(p, n) { p.cp = Math.min(15, p.cp + n); }
function drawCards(p, n) {
  for (let i = 0; i < n; i++) {
    if (!p.deck.length) { if (!p.discard.length) return; p.deck = shuffle(p.discard); p.discard = []; }
    p.hand.push(p.deck.pop());
  }
}
function sell(p, c) { p.hand = p.hand.filter(x => x !== c); p.discard.push(c); gainCP(p, 1); log(`${nm(p)} ${vb(p, 'sell', 'sells')} ${c.name} for 1 CP`); }

/* ---------- dice & requirements ---------- */
const symOf = (p, v) => p.hero.dice.faces[v];
const symsOf = (p, vals) => vals.map(v => symOf(p, v));
const countSym = (syms, s) => syms.filter(x => x === s).length;
const maxOfKind = vals => Math.max(0, ...[1, 2, 3, 4, 5, 6].map(v => vals.filter(x => x === v).length));
function hasStraight(vals, n) {
  const s = new Set(vals);
  for (let st = 1; st + n - 1 <= 6; st++) { let ok = true; for (let k = 0; k < n; k++) if (!s.has(st + k)) ok = false; if (ok) return true; }
  return false;
}
function reqMet(req, vals, p) {
  if (req.symbols) { const syms = symsOf(p, vals); for (const [s, n] of Object.entries(req.symbols)) if (countSym(syms, s) < n) return false; }
  if (req.straight && !hasStraight(vals, req.straight)) return false;
  if (req.numberOfAKind && maxOfKind(vals) < req.numberOfAKind) return false;
  return true;
}
function condMet(cond, syms) {
  if (cond.symbols) for (const [s, n] of Object.entries(cond.symbols)) if (countSym(syms, s) < n) return false;
  return true;
}
function abilityOptions(p, vals) {
  const out = [];
  for (const a of p.board.offensive) {
    if (a.tiers) { let best = -1; a.tiers.forEach((t, i) => { if (reqMet(t.req, vals, p)) best = i; }); if (best >= 0) out.push({ abil: a, tier: best }); }
    else if (reqMet(a.req, vals, p)) out.push({ abil: a, tier: null });
  }
  if (reqMet(p.board.ultimate.req, vals, p)) out.push({ abil: p.board.ultimate, tier: null, ultimate: true });
  return out;
}
function effectsOf(choice, vals) {
  const a = choice.abil;
  const eff = choice.tier != null ? a.tiers[choice.tier].effects.concat(a.always || []) : a.effects.slice();
  if (a.bonus && vals) for (const b of a.bonus) if (b.if.numberOfAKind && maxOfKind(vals) >= b.if.numberOfAKind) eff.push(...b.then);
  return eff;
}
function evalF(f, get) {
  if (typeof f === 'number') return f;
  return String(f).split('+').reduce((s, t) => {
    t = t.trim();
    if (/^\d+$/.test(t)) return s + Number(t);
    const m = t.match(/^(\d+)\*(\w+)$/);
    return s + (m ? Number(m[1]) * get(m[2]) : 0);
  }, 0);
}
const getterFor = e => name => name in STATUS ? (e.actor.status[name] || 0) : countSym(e.syms || [], name);

async function rollIdx(idx, by) {
  const d = G.dice;
  if (by == null) d.changed = {};
  const before = d.values.slice();
  if (by != null) idx.forEach(i => markChange(i, d.values[i], by));
  for (let f = 0; f < 6 && HOOKS.delay; f++) { idx.forEach(i => d.values[i] = d6()); G.rollAnim = true; HOOKS.render(); await sleep(55); }
  G.rollAnim = false;
  idx.forEach(i => d.values[i] = d6());
  if (by != null) idx.forEach(i => noteChange(i, before[i], d.values[i], by, 're-roll'));
  HOOKS.render();
}

function markChange(i, old, by) {
  const d = G.dice; d.changed = d.changed || {};
  if (!(i in d.changed)) d.changed[i] = { was: old, by, t: Date.now() };
  else { d.changed[i].by = by; d.changed[i].t = Date.now(); }
}
function noteChange(i, from, to, by, how) {
  if (!G.diceLog) G.diceLog = [];
  G.diceLog.push({ i, from, to, by, how, card: G.curCard ? G.curCard.name : null, owner: G.dice.owner, purpose: G.dice.purpose });
}
const dieTxt = v => { const o = G.players[G.dice.owner]; const s = SYM[symOf(o, v)]; return `${s.g} ${s.n} (${v})`; };
function changeDie(i, v, by) { const d = G.dice, old = d.values[i]; if (old === v) return; markChange(i, old, by); d.values[i] = v; noteChange(i, old, v, by, 'set'); log(`${nm(G.players[by])} ${vb(G.players[by], 'change', 'changes')} die ${i + 1}: ${dieTxt(old)} → ${dieTxt(v)}`, 'dchg'); }

function setSide(label, owner, vals, note) { G.sideRoll = { label, owner: owner.idx, vals: vals.slice(), note, turn: G.turn }; HOOKS.render(); }

/* ---------- effects ---------- */
async function runEffects(effects, e) {
  for (const op of effects || []) { if (G.over) return; await runOp(op, e); }
}
function addPrevent(p, n) { if (G.ctx) G.ctx.prevent[p.idx] += n; else p.prevent += n; }
async function directDamage(p, n, why) {
  if (n <= 0) return;
  p.hp = Math.max(0, p.hp - n);
  log(`${nm(p)} ${vb(p, 'take', 'takes')} ${n} dmg${why ? ' (' + why + ')' : ''}`, 'dmg');
  HOOKS.toast(`${nm(p)} −${n}`, p.isAI ? 'good' : 'bad');
  checkOver();
}
function dieCandidates(p, req) {
  const d = G.dice; if (!d || !d.rolled) return [];
  const ownOk = req.filter === 'any' || (req.filter === 'own' ? d.owner === p.idx : d.owner !== p.idx);
  if (!ownOk) return [];
  return d.values.map((_, i) => i).filter(i => !(req.exclude || []).includes(i));
}
function choose(p, req) {
  if (p.isAI) return Promise.resolve(aiChoose(p, req));
  if (p.plan && p.plan.length && ['die', 'value', 'delta'].includes(req.kind)) return Promise.resolve(p.plan.shift());
  return HOOKS.ask(req);
}
const PLAN_OPS = ['setDie', 'nudgeDie', 'copyDie', 'forceReroll', 'rerollDice'];
async function humanPlay(p, c, win) {
  if (HOOKS.plan && c.type !== 'upgrade' && PLAN_OPS.includes(c.effects[0].op)) {
    const plan = await HOOKS.plan(p, c);
    if (!plan) return false;
    p.plan = plan.slice();
  }
  await playCard(p, c, win);
  return true;
}
function keyDice(A, vals, choice) {
  const req = choice.tier != null ? choice.abil.tiers[choice.tier].req : choice.abil.req;
  if (!reqMet(req, vals, A)) return [];
  return vals.map((v, i) => [1, 2, 3, 4, 5, 6].some(x => { if (x === v) return false; const n = vals.slice(); n[i] = x; return !reqMet(req, n, A); })).map((k, i) => k ? i : -1).filter(i => i >= 0);
}

async function runOp(op, e) {
  const p = e.actor, ctx = e.ctx, get = getterFor(e);
  switch (op.op) {
    case 'damage': {
      const amt = evalF(op.amount, get); if (amt <= 0) break;
      if (e.role === 'card' || !ctx) { await directDamage(e.opp, amt, e.source); break; }
      if (e.role === 'defense' || op.target === 'attacker') ctx.toAttacker += amt;
      else if (op.type === 'collateral') ctx.collateral += amt;
      else if (op.undefendable) ctx.undef += amt;
      else ctx.normal += amt;
      break;
    }
    case 'addDamage': { const amt = evalF(op.amount, get); if (ctx && amt > 0) { ctx.mod += amt; log(`+${amt} dmg`); } break; }
    case 'gainStatus': {
      if (op.when) break;
      const n = evalF(op.count == null ? 1 : op.count, get); if (n <= 0) break;
      const g = addStatus(p, op.status, n);
      if (g) log(`${nm(p)} ${vb(p, 'gain', 'gains')} ${g} ${STATUS[op.status].name}${g < n ? ' (at limit)' : ''}`);
      break;
    }
    case 'inflictStatus': {
      const t = e.opp;
      if (addStatus(t, op.status, 1) || op.status === 'stun') {
        log(`${nm(t)} ${vb(t, 'are', 'is')} afflicted with ${STATUS[op.status].name}`);
        if (op.status === 'stun' && ctx) ctx.stunned = t;
      }
      break;
    }
    case 'opposedRoll': {
      const mine = e.role === 'defense' ? G.dice.values[0] : d6();
      const theirs = d6();
      const win = op.winOn === 'gte' ? mine >= theirs : mine > theirs;
      setSide(`Face-off: ${nm(p)} ${mine} vs ${nm(e.opp)} ${theirs}`, p, [mine], `${win ? nm(p) + ' ' + vb(p, 'win', 'wins') : nm(e.opp) + ' ' + vb(e.opp, 'win', 'wins')} (${op.winOn === 'gte' ? 'ties go to ' + nm(p) : 'needs higher'})`);
      G.sideRoll.vals2 = [theirs]; G.sideRoll.owner2 = e.opp.idx;
      log(`Face-off: ${nm(p)} ${mine} vs ${nm(e.opp)} ${theirs} → ${win ? nm(p) + ' ' + vb(p, 'win', 'wins') : nm(p) + ' ' + vb(p, 'lose', 'loses')}`);
      HOOKS.toast(`${mine} vs ${theirs}`);
      await sleep(700);
      await runEffects(win ? op.onWin : op.onLose, e);
      break;
    }
    case 'choose': {
      const i = await choose(p, { kind: 'option', purpose: 'duel', title: 'You won the duel. Choose one:', options: op.options.map((o, k) => ({ label: describeEffects(o), value: k })) });
      await runEffects(op.options[i], e);
      break;
    }
    case 'preventDamage': {
      if (op.amount === 'ceil(incoming/2)') { if (ctx) { ctx.preventHalf = true; log(`${nm(p)} will prevent half the damage`); } break; }
      let t = p;
      if (op.target === 'chosenPlayer') t = G.players[await choose(p, { kind: 'player', purpose: 'prevent', title: 'Who prevents the damage?', options: [p.idx, 1 - p.idx] })];
      addPrevent(t, op.amount);
      log(`${nm(t)} will prevent ${op.amount} dmg`);
      break;
    }
    case 'rollTable': {
      const v = d6(), s = symOf(p, v);
      setSide(`${e.source || (e.ctx && e.ctx.abil ? e.ctx.abil.name : 'Bonus')} roll`, p, [v], describeEffects(op.table[s] || []) || 'no effect');
      log(`${nm(p)} ${vb(p, 'roll', 'rolls')} ${v} (${SYM[s].n})`);
      HOOKS.toast(`Rolled ${SYM[s].g} ${SYM[s].n}`);
      await sleep(600);
      await runEffects(op.table[s] || [], e);
      break;
    }
    case 'bonusRoll': {
      const vals = Array.from({ length: op.dice }, d6);
      log(`${nm(p)} ${vb(p, 'roll', 'rolls')} ${vals.map(v => SYM[symOf(p, v)].n).join(', ')}`);
      setSide(`${e.ctx && e.ctx.abil ? e.ctx.abil.name : 'Bonus'} roll`, p, vals, previewEffects(op.effects, p, e.opp, symsOf(p, vals)).join(', '));
      if (op.optionalReroll) {
        const i = await choose(p, { kind: 'bonusReroll', title: 'You may re-roll one of these dice', vals, owner: p.idx });
        if (i != null) { vals[i] = d6(); log(`Re-rolled: ${SYM[symOf(p, vals[i])].n}`); setSide(`${e.ctx && e.ctx.abil ? e.ctx.abil.name : 'Bonus'} roll (after re-roll)`, p, vals, previewEffects(op.effects, p, e.opp, symsOf(p, vals)).join(', ')); }
      }
      await sleep(500);
      await runEffects(op.effects, Object.assign({}, e, { syms: symsOf(p, vals) }));
      break;
    }
    case 'spendStatusForDamage': {
      const max = Math.min(op.max, p.status[op.status] || 0);
      let n = max;
      if (!p.isAI && max > 0) n = await choose(p, { kind: 'number', min: 0, max, title: `Remove how many ${STATUS[op.status].name}? (${op.damagePer} undefendable dmg each)` });
      remStatus(p, op.status, n);
      if (ctx) ctx.undef += n * op.damagePer;
      log(`${nm(p)} ${vb(p, 'spend', 'spends')} ${n} ${STATUS[op.status].name}`);
      break;
    }
    case 'raiseStackLimit': { p.limits[op.status] = limitOf(p, op.status) + op.amount; log(`${nm(p)}: ${STATUS[op.status].name} limit is now ${limitOf(p, op.status)}`); break; }
    case 'if': { if (condMet(op.cond, e.syms || [])) await runEffects(op.then, e); break; }
    case 'reloadRerollAllowed': { if (ctx) { ctx.reloadReroll = true; if (op.bonusDamageIfRerolled) ctx.wildWest += op.bonusDamageIfRerolled; } break; }
    case 'rollAddDamage': {
      const vals = Array.from({ length: op.dice }, d6), syms = symsOf(p, vals);
      let add = 0; for (const [s, k] of Object.entries(op.perSymbol)) add += k * countSym(syms, s);
      if (ctx) ctx.mod += add;
      setSide(`${e.source || 'Bonus'} roll`, p, vals, `+${add} dmg${op.if && add >= op.if.addedAtLeast ? ', inflicts Knockdown' : ''}`);
      log(`${nm(p)} ${vb(p, 'roll', 'rolls')} 5 dice: +${add} dmg`);
      HOOKS.toast(`+${add} dmg`);
      await sleep(600);
      if (op.if && add >= op.if.addedAtLeast) await runEffects(op.then, e);
      break;
    }
    /* card-only ops */
    case 'transferStatus': {
      const cands = G.players.filter(x => statusKeys(x).length).map(x => x.idx); if (!cands.length) break;
      const from = G.players[await choose(p, { kind: 'player', purpose: 'transferFrom', title: 'Move a token from…', options: cands })];
      const k = await choose(p, { kind: 'status', title: 'Which token?', player: from.idx });
      const to = other(from); remStatus(from, k, 1); addStatus(to, k, 1);
      log(`${STATUS[k].name} moved from ${nm(from)} to ${nm(to)}`);
      break;
    }
    case 'removeAllStatus': {
      const cands = G.players.filter(x => statusKeys(x).length).map(x => x.idx); if (!cands.length) break;
      const t = G.players[await choose(p, { kind: 'player', purpose: 'remove', title: 'Clear all tokens from…', options: cands })];
      t.status = {}; log(`All tokens removed from ${nm(t)}`);
      break;
    }
    case 'removeStatus': {
      const cands = G.players.filter(x => statusKeys(x).length).map(x => x.idx); if (!cands.length) break;
      const t = G.players[await choose(p, { kind: 'player', purpose: 'remove', title: 'Remove a token from…', options: cands })];
      const k = await choose(p, { kind: 'status', title: 'Which token?', player: t.idx });
      remStatus(t, k, 1); log(`${STATUS[k].name} removed from ${nm(t)}`);
      break;
    }
    case 'rollGainCP': { const v = d6(), g = Math.ceil(v / 2); gainCP(p, g); setSide(`${e.source || 'CP'} roll`, p, [v], `+${g} CP`); log(`${nm(p)} ${vb(p, 'roll', 'rolls')} ${v}: +${g} CP`); HOOKS.toast(`Rolled ${v}: +${g} CP`); await sleep(500); break; }
    case 'draw': { drawCards(p, op.count); log(`${nm(p)} ${vb(p, 'draw', 'draws')} ${op.count}`); break; }
    case 'gainCP': { gainCP(p, op.amount); log(`${nm(p)} ${vb(p, 'gain', 'gains')} ${op.amount} CP`); break; }
    case 'nudgeDie': {
      const i = await choose(p, { kind: 'die', filter: 'any', title: 'Pick a die to raise or lower by 1' });
      const v = G.dice.values[i]; const opts = []; if (v < 6) opts.push(1); if (v > 1) opts.push(-1);
      const dlt = opts.length === 1 ? opts[0] : await choose(p, { kind: 'delta', i, opts, title: 'Raise or lower?' });
      changeDie(i, v + dlt, p.idx);
      break;
    }
    case 'setDie': {
      const chosen = [];
      for (let k = 0; k < op.count; k++) {
        const i = await choose(p, { kind: 'die', filter: op.dice, exclude: chosen, title: op.count > 1 ? `Pick die ${k + 1} of ${op.count} to change` : 'Pick a die to change' });
        chosen.push(i);
        const v = op.value != null ? op.value : await choose(p, { kind: 'value', i, title: 'Set it to…' });
        changeDie(i, v, p.idx); HOOKS.render();
      }
      break;
    }
    case 'rerollDice': {
      for (let k = 0; k < op.count; k++) {
        const i = await choose(p, { kind: 'die', filter: 'own', title: `Pick a die to re-roll (${k + 1}/${op.count})`, allowSkip: k > 0 });
        if (i == null) break;
        const old = G.dice.values[i]; await rollIdx([i], p.idx); log(`${nm(p)} re-${vb(p, 'roll', 'rolls')} die ${i + 1}: ${dieTxt(old)} → ${dieTxt(G.dice.values[i])}`);
      }
      break;
    }
    case 'copyDie': {
      const i = await choose(p, { kind: 'die', filter: 'own', title: 'Pick the die to change' });
      const j = await choose(p, { kind: 'die', filter: 'own', exclude: [i], title: 'Copy which die?' });
      changeDie(i, G.dice.values[j], p.idx);
      break;
    }
    case 'extraRollAttempt': { G.dice.rollsLeft += 1; G.dice.locked = G.dice.locked.map(() => false); log(`${nm(G.players[G.dice.owner])} ${vb(G.players[G.dice.owner], 'get', 'gets')} an extra roll`); break; }
    case 'forceReroll': {
      const i = await choose(p, { kind: 'die', filter: 'opp', title: "Pick one of the opponent's dice to re-roll" });
      const old = G.dice.values[i]; await rollIdx([i], p.idx); log(`${nm(p)} ${vb(p, 'force', 'forces')} a re-roll of die ${i + 1}: ${dieTxt(old)} → ${dieTxt(G.dice.values[i])}`);
      break;
    }
    case 'convertCP': {
      const room = limitOf(p, op.status) - (p.status[op.status] || 0), max = Math.min(p.cp, room);
      if (max <= 0) break;
      const n = await choose(p, { kind: 'number', min: 0, max, purpose: 'convert', title: `Spend CP for extra ${STATUS[op.status].name} (1 each)` });
      p.cp -= n; addStatus(p, op.status, n); if (n) log(`${nm(p)} ${vb(p, 'convert', 'converts')} ${n} CP into ${STATUS[op.status].name}`);
      break;
    }
  }
  HOOKS.render();
}

/* ---------- card play ---------- */
function upgradeCost(p, c) {
  const cur = p.levels[c.upgrades] || 1;
  if (cur >= 2 && c.level === 3) {
    const two = p.hero.cards.find(x => x.type === 'upgrade' && x.upgrades === c.upgrades && x.level === 2);
    return Math.max(0, c.cost - (two ? two.cost : 0));
  }
  return c.cost;
}
const cardCost = (p, c) => c.type === 'upgrade' ? upgradeCost(p, c) : c.cost;
const DICE_OPS = ['nudgeDie', 'setDie', 'rerollDice', 'copyDie', 'forceReroll'];
const ROLL_WINS = ['roll', 'respond', 'defense', 'modifier', 'final'];

function cardLegal(p, c, win) {
  if (!win || win === 'discard' || p.status.stun) return false;
  if (p.cp < cardCost(p, c)) return false;
  const t = c.type;
  if ((t === 'upgrade' || t === 'mainAction') && win !== 'main') return false;
  if (t === 'rollAction' && !ROLL_WINS.includes(win)) return false;
  if (t === 'upgrade') return (p.levels[c.upgrades] || 1) < c.level;
  if (c.attackModifier) {
    if (!(win === 'modifier' && !!G.ctx && G.ctx.attacker === p && G.ctx.isAttack)) return false;
    if (c.effects.some(o => o.op === 'reloadRerollAllowed') && !p.status.reload) return false;
    return true;
  }
  for (const op of c.effects) {
    if (DICE_OPS.includes(op.op)) {
      if (!['roll', 'respond', 'defense'].includes(win)) return false;
      const filter = op.op === 'forceReroll' ? 'opp' : (op.op === 'rerollDice' || op.op === 'copyDie') ? 'own' : (op.dice || 'any');
      const n = dieCandidates(p, { filter }).length;
      if (n < (op.op === 'copyDie' ? 2 : op.count && op.op === 'setDie' ? op.count : 1)) return false;
    }
    if (op.op === 'extraRollAttempt') {
      if (!['roll', 'respond', 'defense'].includes(win)) return false;
      if (!G.dice || !G.dice.rolled || G.dice.purpose !== op.phase || G.dice.owner !== p.idx) return false;
    }
    if (op.op === 'preventDamage' && !G.ctx && win !== 'roll' && win !== 'respond') return false;
    if (['removeStatus', 'removeAllStatus', 'transferStatus'].includes(op.op) && !G.players.some(x => statusKeys(x).length)) return false;
  }
  return true;
}
function applyUpgrade(p, c) {
  for (const r of clone(c.replaces)) {
    if (p.board.defensive.id === r.id) p.board.defensive = r;
    else if (p.board.passive && p.board.passive.id === r.id) p.board.passive = r;
    else { const i = p.board.offensive.findIndex(a => a.id === r.id); if (i >= 0) p.board.offensive[i] = r; else p.board.offensive.push(r); }
  }
  p.levels[c.upgrades] = c.level;
}
async function playCard(p, c, win) {
  const cost = cardCost(p, c);
  G.curCard = c;
  p.cp -= cost;
  p.hand = p.hand.filter(x => x !== c);
  p.discard.push(c);
  log(`${nm(p)} ${vb(p, 'play', 'plays')} ${c.name}${cost ? ' (' + cost + ' CP)' : ''}`, 'cplay');
  if (p.isAI) {
    G.cpuPlay = { turn: G.turn, card: c, text: c.type === 'upgrade' ? `Upgrades ${c.replaces[0].name.replace(/ I+$/, '')} to level ${c.level}: ` + c.replaces.map(r => r.name).join(' + ') : c.text };
    HOOKS.toast(`CPU plays ${c.name}`);
  }
  if (c.type === 'upgrade') applyUpgrade(p, c);
  else await runEffects(c.effects, { actor: p, opp: other(p), ctx: G.ctx, syms: [], role: 'card', source: c.name });
  p.plan = null;
  G.curCard = null;
  HOOKS.render();
  if (p.isAI) await sleep(HOOKS.delay * 1.6);
}

/* ---------- specials (tokens, extra rolls) ---------- */
function preview(ctx) {
  const A = ctx.attacker, D = ctx.defender;
  const atk = ctx.normal + ctx.undef + ctx.mod;
  let toD = atk, col = ctx.collateral;
  if (!ctx.ultimate) {
    let prev = ctx.prevent[D.idx];
    const u = Math.min(prev, toD); toD -= u; prev -= u;
    if (ctx.preventHalf) toD -= Math.ceil(toD / 2);
    if (ctx.dodged) toD = 0;
    col = Math.max(0, col - prev);
  }
  return { atk, toD, col, toA: Math.max(0, ctx.toAttacker - ctx.prevent[A.idx]) };
}
function specialActions(p, win) {
  const out = [], d = G.dice, ctx = G.ctx;
  if ((win === 'defense' || win === 'respond') && d && d.owner === p.idx && d.rollsLeft > 0) out.push({ id: 'roll', label: `Roll unlocked dice (${d.rollsLeft})` });
  if (win === 'modifier' && ctx && ctx.attacker === p && ctx.isAttack && p.status.reload) out.push({ id: 'reload', label: `Spend Reload (${p.status.reload})` });
  if (win === 'final' && ctx && ctx.defender === p && !ctx.ultimate && !ctx.dodged && p.status.evasive && preview(ctx).toD > 0) out.push({ id: 'evasive', label: `Spend Evasive (${p.status.evasive})` });
  return out;
}
async function doSpecial(p, id) {
  const ctx = G.ctx;
  if (id === 'roll') {
    const idx = G.dice.values.map((_, i) => i).filter(i => !G.dice.locked[i]);
    if (idx.length) await rollIdx(idx);
    G.dice.rollsLeft--; log(`${nm(p)} ${vb(p, 'roll', 'rolls')} again`);
  }
  if (id === 'reload') {
    remStatus(p, 'reload', 1);
    let v = d6(), bonus = 0;
    log(`${nm(p)} ${vb(p, 'spend', 'spends')} Reload: rolled ${v} (+${Math.ceil(v / 2)})`);
    setSide('Reload roll', p, [v], `+${Math.ceil(v / 2)} dmg (half of ${v}, rounded up)`);
    HOOKS.toast(`Reload: ${v}`);
    await sleep(500);
    if (ctx.reloadReroll) {
      const re = p.isAI ? v <= 3 : await choose(p, { kind: 'option', title: `Your Reload die shows ${v}, which adds +${Math.ceil(v / 2)} dmg (shown on the tray). Re-roll it once?${ctx.wildWest ? ' Wild West adds +' + ctx.wildWest + ' if you do.' : ''}`, options: [{ label: `Keep ${v} (+${Math.ceil(v / 2)} dmg)`, value: false }, { label: 'Re-roll', value: true }] });
      if (re) { const was = v; v = d6(); bonus = ctx.wildWest || 0; log(`Re-rolled: ${v}${bonus ? ' (+' + bonus + ' Wild West)' : ''}`); setSide(`Reload roll (re-rolled from ${was})`, p, [v], `+${Math.ceil(v / 2) + bonus} dmg${bonus ? ' incl. Wild West' : ''}`); await sleep(500); }
    }
    ctx.mod += Math.ceil(v / 2) + bonus;
  }
  if (id === 'evasive') {
    remStatus(p, 'evasive', 1);
    const v = d6(), ok = v <= 2;
    if (ok) ctx.dodged = true;
    setSide('Evasive roll', p, [v], ok ? 'rolled 1–2: dodged the attack' : 'needed 1–2: hit');
    log(`${nm(p)} ${vb(p, 'spend', 'spends')} Evasive: rolled ${v} — ${ok ? 'dodged!' : 'no luck'}`);
    HOOKS.toast(ok ? `Evasive ${v}: dodged!` : `Evasive ${v}: hit`, ok === !p.isAI ? 'good' : 'bad');
    await sleep(600);
  }
  HOOKS.render();
}

/* ---------- windows ---------- */
function relevantCards(p, win) {
  return p.hand.filter(c => {
    if (!cardLegal(p, c, win)) return false;
    const op = c.effects[0].op;
    if (c.type === 'instantAction' && ['draw', 'gainCP'].includes(op)) return false;
    // preventing damage only matters if damage is coming your way
    if (op === 'preventDamage' && G.ctx && preview(G.ctx)[G.ctx.attacker === p ? 'toA' : 'toD'] + (G.ctx.defender === p ? preview(G.ctx).col : 0) <= 0) return false;
    // status cards outside your own main phase only when there is a token worth moving
    return true;
  });
}
async function runWindow(p, win, title) {
  if (G.over || p.status.stun) return false;
  let acted = false;
  for (let guard = 0; guard < 20; guard++) {
    if (G.over) return acted;
    if (p.isAI) { const did = await aiWindow(p, win); if (!did) return acted; acted = true; continue; }
    const specials = specialActions(p, win);
    if (!specials.length && !relevantCards(p, win).length) return acted;
    const r = await HOOKS.ask({ kind: 'window', win, title: typeof title === 'function' ? title() : title, specials });
    if (r.type === 'pass') return acted;
    if (r.type === 'card') { if (await humanPlay(p, r.card, win)) acted = true; }
    if (r.type === 'special') { await doSpecial(p, r.id); acted = true; }
  }
  return acted;
}
async function windowLoop(ps, win, titleFor) {
  let passes = 0, i = 0, any = false;
  const actedBy = new Set();
  while (passes < ps.length && !G.over && i < 12) {
    const p = ps[i % ps.length];
    const othersActed = ps.some(q => q !== p && actedBy.has(q));
    const acted = await runWindow(p, win, () => titleFor(p, othersActed));
    if (acted) { any = true; passes = 1; actedBy.add(p); } else passes++;
    i++;
  }
  return any;
}

/* ---------- phases ---------- */
async function upkeep(p) {
  setPhase('Upkeep');
  if (p.status.burn) await directDamage(p, 2, 'Burn');
  if (G.over) return;
  if (p.status.fireMastery) { remStatus(p, 'fireMastery', 1); log(`${nm(p)} ${vb(p, 'cool', 'cools')} off: −1 Fire Mastery`); }
  for (const op of (p.board.passive && p.board.passive.effects) || []) {
    if (op.op === 'gainStatus' && op.when === 'upkeep') { const g = addStatus(p, op.status, op.count || 1); if (g) log(`${p.board.passive.name}: ${nm(p)} ${vb(p, 'gain', 'gains')} ${STATUS[op.status].name}`); }
  }
}
async function mainPhase(p, label) {
  setPhase(label);
  if (p.isAI) { await aiMain(p); return; }
  for (let guard = 0; guard < 60 && !G.over; guard++) {
    const r = await HOOKS.ask({ kind: 'main', title: label });
    if (r.type === 'end') return;
    if (r.type === 'card') await playCard(p, r.card, 'main');
    if (r.type === 'sell') sell(p, r.card);
  }
}
async function humanRoll(p) {
  const d = G.dice;
  for (let guard = 0; guard < 40; guard++) {
    if (d.rolled && d.rollsLeft === 0 && !p.hand.some(c => cardLegal(p, c, 'roll'))) return;
    const r = await HOOKS.ask({ kind: 'roll' });
    if (r.type === 'roll') {
      const idx = d.values.map((_, i) => i).filter(i => !d.rolled || !d.locked[i]);
      await rollIdx(idx); d.rolled = true; d.rollsLeft--;
    } else if (r.type === 'done') { d.rollsLeft = 0; return; }
    else if (r.type === 'card') await humanPlay(p, r.card, 'roll');
  }
}
async function chooseAbility(A) {
  const opts = abilityOptions(A, G.dice.values);
  if (!opts.length) { log(`${nm(A)}: no ability matches`); return null; }
  if (A.isAI) {
    let best = null, bv = -1;
    for (const o of opts) { const v = estValue(A, o, G.dice.values); if (v > bv) { bv = v; best = o; } }
    return best;
  }
  const i = await HOOKS.ask({ kind: 'ability', options: opts, title: 'Choose your attack' });
  return i < 0 ? null : opts[i];
}
function abilLabel(ch) { return ch.abil.name + (ch.tier != null ? ` (${ch.abil.tiers[ch.tier].req.symbols ? Object.values(ch.abil.tiers[ch.tier].req.symbols)[0] + ' dice' : ''})` : ''); }

async function offensivePhase(A, D) {
  setPhase('Offensive roll');
  if (A.status.knockdown) {
    let pay = false;
    if (A.cp >= 2) pay = A.isAI ? true : await choose(A, { kind: 'option', title: 'You are Knocked Down. Pay 2 CP to remove it, or skip your attack?', options: [{ label: 'Pay 2 CP', value: true }, { label: 'Skip attack', value: false }] });
    remStatus(A, 'knockdown', 1);
    if (pay) { A.cp -= 2; log(`${nm(A)} ${vb(A, 'pay', 'pays')} 2 CP to get up from Knockdown`); }
    else { log(`${nm(A)} ${vb(A, 'are', 'is')} Knocked Down and ${vb(A, 'skip', 'skips')} the attack`); return false; }
  }
  G.diceLog = []; G.attackDice = null; G.sideRoll = null;
  G.dice = { owner: A.idx, purpose: 'offensive', values: [1, 1, 1, 1, 1], locked: [false, false, false, false, false], rollsLeft: 3, rolled: false, changed: {} };
  G.announced = null;
  if (A.isAI) await aiRoll(A); else await humanRoll(A);
  G.dice.locked = G.dice.locked.map(() => false);
  if (G.over) return false;
  let choice = null;
  for (let guard = 0; guard < 6 && !G.over; guard++) {
    G.dice.rollsLeft = 0;
    choice = await chooseAbility(A);
    G.announced = choice;
    if (!choice) break;
    log(`${nm(A)} ${vb(A, 'aim', 'aims')} for ${choice.abil.name}`);
    const changed = await windowLoop([D, A], 'respond', (p, othersActed) => p === D
      ? `CPU is going for ${choice.abil.name}. Change its dice with a card, or pass.`
      : othersActed ? `CPU played a card against your ${choice.abil.name} roll (see the changes on the tray). Respond with a card, or pass.`
        : `Last chance to adjust your dice before ${choice.abil.name} goes off. Play a card, or pass.`);
    if (!changed) break;
  }
  G.announced = null;
  if (!choice || G.over) { G.players.forEach(x => x.prevent = 0); return false; }
  await resolveAbility(A, D, choice);
  G.players.forEach(x => x.prevent = 0);
  const st = G.ctx && G.ctx.stunned;
  G.ctx = null;
  if (!G.over && st && st.status.stun) {
    remStatus(st, 'stun', 1);
    log(`Stun! ${nm(A)} ${vb(A, 'attack', 'attacks')} again`, 'big');
    HOOKS.toast('Stun: extra attack!');
    return true;
  }
  return false;
}
async function resolveAbility(A, D, choice) {
  const ctx = G.ctx = {
    attacker: A, defender: D, abil: choice.abil, ultimate: !!choice.ultimate,
    normal: 0, undef: 0, collateral: 0, mod: 0, toAttacker: 0, preventHalf: false,
    prevent: [G.players[0].prevent, G.players[1].prevent], dodged: false, stunned: null, isAttack: false,
    reloadReroll: !!(A.board.passive && A.board.passive.effects.some(o => o.op === 'reloadRerollAllowed')), wildWest: 0
  };
  G.players.forEach(x => x.prevent = 0);
  G.attackDice = { owner: A.idx, values: G.dice.values.slice(), changed: Object.assign({}, G.dice.changed) };
  const bang = /!$/.test(choice.abil.name) ? choice.abil.name : choice.abil.name + '!';
  log(`${nm(A)} ${vb(A, 'use', 'uses')} ${bang}`, 'big');
  HOOKS.toast(bang);
  await sleep(500);
  const vals = G.dice.values.slice();
  await runEffects(effectsOf(choice, vals), { actor: A, opp: D, ctx, syms: symsOf(A, vals), role: 'offense' });
  if (G.over) return;
  ctx.isAttack = ctx.normal + ctx.undef > 0;
  if (ctx.isAttack && D.status.bounty) { ctx.mod += 1; gainCP(A, 1); log(`Bounty: +1 dmg and +1 CP for ${nm(A)}`); }
  if (ctx.isAttack && !ctx.ultimate && ctx.normal > 0 && !D.status.stun) await defensePhase(A, D, ctx);
  if (G.over) return;
  setPhase('Damage');
  if (ctx.isAttack) await runWindow(A, 'modifier', () => `Boost your attack before damage lands: spend a token or play one of the cards below, or pass. Damage so far: ${preview(ctx).toD + preview(ctx).col}.`);
  if (G.over) return;
  const pv = preview(ctx);
  if (!ctx.ultimate && !D.status.stun && pv.toD + pv.col > 0) await runWindow(D, 'final', () => { const q = preview(ctx); return `Incoming: ${q.toD + q.col} dmg to you. Reduce it, or pass.`; });
  if (G.over) return;
  resolveDamage(ctx);
}
async function defensePhase(A, D, ctx) {
  const def = D.board.defensive;
  setPhase('Defensive roll');
  G.dice = { owner: D.idx, purpose: 'defensive', values: Array(def.defenseDice).fill(1), locked: Array(def.defenseDice).fill(false), rollsLeft: 0, rolled: false, changed: {} };
  log(`${nm(D)} ${vb(D, 'defend', 'defends')} with ${def.name}`);
  await rollIdx([...Array(def.defenseDice).keys()]);
  G.dice.rolled = true;
  await sleep(500);
  await windowLoop([D, A], 'defense', (p, othersActed) => p === D
    ? (othersActed ? `CPU played a card against your ${def.name} roll. Respond with a card, or pass.` : `Your ${def.name} roll. Change it with a card, or pass.`)
    : (othersActed ? `CPU changed its ${def.name} roll. Respond with a card, or pass.` : `CPU rolled for ${def.name}. Play a card, or pass.`));
  if (G.over) return;
  const vals = G.dice.values.slice();
  await runEffects(def.effects, { actor: D, opp: A, ctx, syms: symsOf(D, vals), role: 'defense' });
}
function resolveDamage(ctx) {
  const A = ctx.attacker, D = ctx.defender, r = preview(ctx);
  const dD = r.toD + r.col, dA = r.toA;
  if (dD > 0) { D.hp = Math.max(0, D.hp - dD); log(`${nm(D)} ${vb(D, 'take', 'takes')} ${dD} dmg`, 'dmg'); }
  else if (r.atk + ctx.collateral > 0) log(`${nm(D)} ${vb(D, 'take', 'takes')} no damage`);
  if (dA > 0) { A.hp = Math.max(0, A.hp - dA); log(`${nm(A)} ${vb(A, 'take', 'takes')} ${dA} dmg`, 'dmg'); }
  const parts = []; if (dD) parts.push(`${nm(D)} −${dD}`); if (dA) parts.push(`${nm(A)} −${dA}`);
  if (parts.length) HOOKS.toast(parts.join(' · '), D.isAI ? 'good' : 'bad');
  checkOver();
}
function checkOver() {
  if (G.over) return;
  const dead = G.players.filter(p => p.hp <= 0);
  if (!dead.length) return;
  G.over = true;
  G.winner = dead.length === 2 ? null : other(dead[0]);
  log(G.winner ? `${nm(G.winner)} ${vb(G.winner, 'win', 'wins')}!` : 'Draw!', 'big');
  HOOKS.render();
}
async function discardPhase(p) {
  setPhase('Discard');
  for (let guard = 0; guard < 20 && p.hand.length > 6 && !G.over; guard++) {
    if (p.isAI) { sell(p, aiWorstCard(p)); await sleep(HOOKS.delay * 0.5); }
    else { const r = await HOOKS.ask({ kind: 'discard', title: `Sell cards down to 6 (you have ${p.hand.length})` }); if (r.type === 'sell') sell(p, r.card); }
  }
}
async function gameLoop() {
  while (!G.over) {
    const A = G.players[G.active], D = other(A);
    G.turn++;
    log(`Turn ${G.turn}: ${A.isAI ? 'CPU' : 'Your'} turn`, 'turn');
    await upkeep(A); if (G.over) break;
    setPhase('Income');
    if (!G.firstTurn) { gainCP(A, 1); drawCards(A, 1); }
    G.firstTurn = false;
    await mainPhase(A, 'Main phase 1'); if (G.over) break;
    let again = true;
    while (again && !G.over) again = await offensivePhase(A, D);
    if (G.over) break;
    G.ctx = null;
    await mainPhase(A, 'Main phase 2'); if (G.over) break;
    await discardPhase(A);
    G.active = 1 - G.active;
  }
}
function newGame(heroA, heroB, bothAI) {
  G = { players: [], active: 0, turn: 0, firstTurn: true, dice: null, ctx: null, announced: null, log: [], req: { kind: 'wait' }, over: false, winner: null, phase: '' };
  G.players = [makePlayer(0, heroA, !!bothAI), makePlayer(1, heroB, true)];
  G.players.forEach(p => drawCards(p, 4));
  G.active = Math.random() < 0.5 ? 0 : 1;
  log(`${G.active === 0 ? 'You go' : 'CPU goes'} first (and skip the first Income)`);
  return gameLoop();
}

/* ---------- previews for the UI (no side effects) ---------- */
function previewEffects(effs, p, opp, syms, mine, local) {
  const out = [];
  local = local || Object.assign({}, p.status);
  const get = name => name in STATUS ? (local[name] || 0) : countSym(syms, name);
  for (const op of effs || []) {
    switch (op.op) {
      case 'damage': { const a = evalF(op.amount, get); if (a > 0) out.push(`${a} dmg to ${opp.isAI ? 'CPU' : 'you'}${op.undefendable ? ' (undefendable)' : op.type === 'collateral' ? ' (collateral)' : ''}`); break; }
      case 'gainStatus': { if (op.when) break; const n = evalF(op.count == null ? 1 : op.count, get); if (n > 0) { local[op.status] = Math.min(limitOf(p, op.status), (local[op.status] || 0) + n); out.push(`${nm(p)} ${vb(p, 'gain', 'gains')} ${n} ${STATUS[op.status].name}`); } break; }
      case 'inflictStatus': out.push(`Inflict ${STATUS[op.status].name}`); break;
      case 'if': if (condMet(op.cond, syms)) out.push(...previewEffects(op.then, p, opp, syms, mine, local)); break;
      case 'preventDamage': out.push(op.amount === 'ceil(incoming/2)' ? 'prevent half' : `prevent ${op.amount}`); break;
      case 'choose': out.push('choose: ' + op.options.map(o => previewEffects(o, p, opp, syms, mine).join(', ')).join(' OR ')); break;
      case 'opposedRoll': {
        if (mine == null) { out.push('face-off roll'); break; }
        const gte = op.winOn === 'gte', need = gte ? mine : mine - 1;
        const pct = Math.round(Math.max(0, need) / 6 * 100);
        out.push(need <= 0 ? `${mine} can't win the face-off` : `win if ${nm(opp)} ${vb(opp, 'roll', 'rolls')} ${need === 1 ? '1' : '1–' + need} (${pct}%)`);
        const w = previewEffects(op.onWin, p, opp, syms, mine).join(', '), l = previewEffects(op.onLose, p, opp, syms, mine).join(', ');
        out.push(`win: ${w}`, `lose: ${l}`);
        break;
      }
      default: { const t = describeOp(op); if (t) out.push(t); }
    }
  }
  return out;
}
function previewDefense(D, vals) {
  return previewEffects(D.board.defensive.effects, D, other(D), symsOf(D, vals), vals[0]);
}
function previewAttack(A, vals) {
  const opts = abilityOptions(A, vals);
  if (!opts.length) return null;
  let best = opts[0], bv = -1;
  for (const o of opts) { const v = estValue(A, o, vals); if (v > bv) { bv = v; best = o; } }
  return { choice: best, lines: previewEffects(effectsOf(best, vals), A, other(A), symsOf(A, vals)) };
}

/* ===== AI (average player) ===== */
const STATUS_VAL = { knockdown: 4, burn: 5, stun: 6, bounty: 3, evasive: 2, reload: 2.5, fireMastery: 1.2 };
function estEffects(effects, syms, st) {
  let v = 0;
  const get = name => name === 'fireMastery' ? st.fm : (name in STATUS ? (st.p.status[name] || 0) : countSym(syms, name));
  for (const op of effects || []) {
    switch (op.op) {
      case 'damage': { const a = evalF(op.amount, get); v += a * (op.undefendable ? 1.2 : 1); break; }
      case 'addDamage': v += evalF(op.amount, get); break;
      case 'gainStatus': {
        if (op.when) break;
        const n = evalF(op.count == null ? 1 : op.count, get);
        if (op.status === 'fireMastery') { const g = Math.max(0, Math.min(st.fmLimit, st.fm + n) - st.fm); st.fm += g; v += g * 1.2; }
        else { const room = limitOf(st.p, op.status) - (st.p.status[op.status] || 0); v += Math.min(room, n) * (STATUS_VAL[op.status] || 1.5); }
        break;
      }
      case 'inflictStatus': if (op.status === 'stun' || !st.opp.status[op.status]) v += STATUS_VAL[op.status] || 2; break;
      case 'opposedRoll': {
        const pw = st.mine != null ? (op.winOn === 'gte' ? st.mine / 6 : (st.mine - 1) / 6) : (op.winOn === 'gte' ? 21 / 36 : 15 / 36);
        v += pw * estEffects(op.onWin, syms, Object.assign({}, st)) + (1 - pw) * estEffects(op.onLose, syms, Object.assign({}, st));
        break;
      }
      case 'choose': v += Math.max(...op.options.map(o => estEffects(o, syms, Object.assign({}, st)))); break;
      case 'preventDamage': v += op.amount === 'ceil(incoming/2)' ? 3.5 : op.amount; break;
      case 'rollTable': { let s = 0; for (let f = 1; f <= 6; f++) s += estEffects(op.table[symOf(st.p, f)] || [], syms, Object.assign({}, st)); v += s / 6; break; }
      case 'bonusRoll': { let s = 0; for (let k = 0; k < 12; k++) s += estEffects(op.effects, symsOf(st.p, Array.from({ length: op.dice }, d6)), Object.assign({}, st)); v += s / 12; break; }
      case 'spendStatusForDamage': { const n = Math.min(op.max, st.fm); v += n * op.damagePer * 1.2 - n * 1.2; st.fm -= n; break; }
      case 'raiseStackLimit': v += 2; st.fmLimit += op.amount; break;
      case 'if': if (condMet(op.cond, syms)) v += estEffects(op.then, syms, st); break;
      case 'reloadRerollAllowed': v += 1; break;
      case 'rollAddDamage': v += 3.3; break;
    }
  }
  return v;
}
function estValue(p, t, vals) {
  const opp = other(p), a = t.abil;
  let syms = [];
  if (vals) syms = symsOf(p, vals);
  else { const req = t.tier != null ? a.tiers[t.tier].req : a.req; if (req.symbols) for (const [s, n] of Object.entries(req.symbols)) for (let k = 0; k < n; k++) syms.push(s); }
  const eff = effectsOf(t, vals);
  const st = { p, opp, fm: p.status.fireMastery || 0, fmLimit: limitOf(p, 'fireMastery') };
  let v = estEffects(eff, syms, st);
  if (t.ultimate) v *= 1.25;
  if (opp.status.bounty) v += 1.5;
  if (opp.hp <= v * 0.9) v += 15; // lethal-ish
  return v;
}
function bestValue(p, vals) { let b = 0; for (const o of abilityOptions(p, vals)) b = Math.max(b, estValue(p, o, vals)); return b; }
function defValue(p, vals) {
  const def = p.board.defensive;
  return estEffects(def.effects, symsOf(p, vals), { p, opp: other(p), fm: p.status.fireMastery || 0, fmLimit: limitOf(p, 'fireMastery'), mine: vals[0] });
}
function aiTargets(p) {
  const t = [];
  for (const a of p.board.offensive) { if (a.tiers) a.tiers.forEach((tr, i) => t.push({ abil: a, tier: i, req: tr.req })); else t.push({ abil: a, tier: null, req: a.req }); }
  t.push({ abil: p.board.ultimate, tier: null, req: p.board.ultimate.req, ultimate: true });
  return t;
}
function keepMask(req, vals, p) {
  const keep = vals.map(() => false);
  if (req.symbols) { const need = Object.assign({}, req.symbols); vals.forEach((v, i) => { const s = symOf(p, v); if (need[s] > 0) { keep[i] = true; need[s]--; } }); }
  if (req.straight) {
    let bw = 1, bc = -1;
    for (let st = 1; st + req.straight - 1 <= 6; st++) { let c = 0; for (let k = 0; k < req.straight; k++) if (vals.includes(st + k)) c++; if (c > bc) { bc = c; bw = st; } }
    const used = new Set();
    vals.forEach((v, i) => { if (v >= bw && v < bw + req.straight && !used.has(v)) { keep[i] = true; used.add(v); } });
  }
  return keep;
}
function simP(req, vals, p, rolls, N = 140) {
  let ok = 0;
  for (let n = 0; n < N; n++) {
    const v = vals.slice();
    for (let r = 0; r < rolls && !reqMet(req, v, p); r++) { const m = keepMask(req, v, p); for (let i = 0; i < v.length; i++) if (!m[i]) v[i] = d6(); }
    if (reqMet(req, v, p)) ok++;
  }
  return ok / N;
}
function aiPlan(p) {
  const d = G.dice, vals = d.values, cur = bestValue(p, vals);
  let best = null;
  for (const t of aiTargets(p)) {
    const V = estValue(p, t, null); if (V <= 0) continue;
    const P = simP(t.req, vals, p, d.rollsLeft);
    const s = P * V * (0.85 + Math.random() * 0.3);
    if (!best || s > best.s) best = { t, s };
  }
  if (!best || cur >= best.s) return { stop: true };
  const keep = keepMask(best.t.req, vals, p);
  if (keep.every(x => x)) return { stop: true };
  return { stop: false, keep };
}
async function aiRoll(p) {
  const d = G.dice;
  await rollIdx([0, 1, 2, 3, 4]); d.rolled = true; d.rollsLeft--;
  await sleep(HOOKS.delay);
  let usedExtra = false;
  for (let guard = 0; guard < 12 && !G.over; guard++) {
    if (d.rollsLeft > 0) {
      const plan = aiPlan(p);
      if (plan.stop) break;
      d.locked = plan.keep.slice(); HOOKS.render(); await sleep(HOOKS.delay * 0.6);
      const idx = d.values.map((_, i) => i).filter(i => !d.locked[i]);
      await rollIdx(idx); d.rollsLeft--;
      await sleep(HOOKS.delay);
      continue;
    }
    const hand = p.hand.filter(c => cardLegal(p, c, 'roll'));
    if (await aiImprove(p, hand, v => bestValue(p, v))) { await sleep(HOOKS.delay); continue; }
    if (!usedExtra && bestValue(p, d.values) < 6) {
      const omt = hand.find(c => c.effects[0].op === 'extraRollAttempt');
      if (omt) { usedExtra = true; await playCard(p, omt, 'roll'); continue; }
    }
    break;
  }
  d.locked = d.locked.map(() => false);
  d.rollsLeft = 0;
}
function diceVariants(p, c) {
  const op = c.effects[0], vals = G.dice.values, out = [];
  const idxs = f => dieCandidates(p, { filter: f });
  if (op.op === 'setDie') {
    const ii = idxs(op.dice), vs = op.value != null ? [op.value] : [1, 2, 3, 4, 5, 6];
    if (op.count === 1) for (const i of ii) for (const v of vs) { if (vals[i] === v) continue; const n = vals.slice(); n[i] = v; out.push({ plan: op.value != null ? [i] : [i, v], vals: n }); }
    else for (const i of ii) for (const j of ii) if (j > i) for (const v1 of vs) for (const v2 of vs) { const n = vals.slice(); n[i] = v1; n[j] = v2; out.push({ plan: [i, v1, j, v2], vals: n }); }
  }
  if (op.op === 'nudgeDie') for (const i of idxs('any')) for (const dl of [1, -1]) { const nv = vals[i] + dl; if (nv < 1 || nv > 6) continue; const n = vals.slice(); n[i] = nv; out.push({ plan: [i, dl], vals: n }); }
  if (op.op === 'copyDie') for (const i of idxs('own')) for (const j of idxs('own')) if (i !== j && vals[i] !== vals[j]) { const n = vals.slice(); n[i] = vals[j]; out.push({ plan: [i, j], vals: n }); }
  return out;
}
async function aiImprove(p, hand, score) {
  const base = score(G.dice.values);
  let best = null;
  for (const c of hand) {
    if (!['setDie', 'nudgeDie', 'copyDie'].includes(c.effects[0].op)) continue;
    const cost = cardCost(p, c);
    for (const v of diceVariants(p, c)) { const g = score(v.vals) - base - cost * 1.5; if (!best || g > best.g) best = { g, c, plan: v.plan }; }
  }
  if (!best || best.g < 2.5) return false;
  p.plan = best.plan.slice();
  await playCard(p, best.c, G.dice.purpose === 'defensive' ? 'defense' : 'roll');
  return true;
}
async function aiDisrupt(p, hand) {
  const A = other(p), vals = G.dice.values, base = bestValue(A, vals);
  if (base < 6) return false;
  let best = null;
  for (const c of hand) {
    const op = c.effects[0], cost = cardCost(p, c);
    if (op.op === 'forceReroll') {
      for (const i of dieCandidates(p, { filter: 'opp' })) { let s = 0; for (let f = 1; f <= 6; f++) { const n = vals.slice(); n[i] = f; s += bestValue(A, n); } const red = base - s / 6 - cost * 1.5; if (!best || red > best.red) best = { red, c, plan: [i] }; }
    } else if ((op.op === 'setDie' && op.dice === 'any') || op.op === 'nudgeDie') {
      for (const v of diceVariants(p, c)) { const red = base - bestValue(A, v.vals) - cost * 1.5; if (!best || red > best.red) best = { red, c, plan: v.plan }; }
    }
  }
  if (!best || best.red < 3) return false;
  p.plan = best.plan.slice();
  await playCard(p, best.c, 'respond');
  return true;
}
async function aiWindow(p, win) {
  const opp = other(p), ctx = G.ctx, d = G.dice;
  const hand = p.hand.filter(c => cardLegal(p, c, win));
  await sleep(HOOKS.delay * 0.3);
  if (win === 'respond') return d.owner !== p.idx ? aiDisrupt(p, hand) : aiImprove(p, hand, v => bestValue(p, v));
  if (win === 'defense') {
    if (d.owner !== p.idx) return false;
    if (d.rollsLeft > 0) {
      const def = p.board.defensive, good = ['flame', 'fierySoul'];
      d.locked = d.values.map(v => def.defenseDice === 1 ? v >= 4 : good.includes(symOf(p, v)));
      await doSpecial(p, 'roll'); return true;
    }
    if (await aiImprove(p, hand, v => defValue(p, v))) return true;
    const bd = hand.find(c => c.effects[0].op === 'extraRollAttempt');
    const weak = p.board.defensive.defenseDice === 1 ? d.values[0] <= 3 : defValue(p, d.values) < 3;
    if (bd && weak) { await playCard(p, bd, 'defense'); return true; }
    return false;
  }
  if (win === 'modifier') {
    if (!ctx || ctx.attacker !== p || !ctx.isAttack) return false;
    const ww = hand.find(c => c.effects[0].op === 'reloadRerollAllowed');
    if (ww && p.status.reload && !ctx.wildWest) { await playCard(p, ww, win); return true; }
    if (p.status.reload) { await doSpecial(p, 'reload'); return true; }
    for (const c of hand) {
      const op = c.effects[0].op;
      if (op === 'addDamage' && (p.status.fireMastery || 0) >= 2) { await playCard(p, c, win); return true; }
      if ((op === 'rollTable' || op === 'rollAddDamage') && p.cp >= 2) { await playCard(p, c, win); return true; }
    }
    return false;
  }
  if (win === 'final') {
    if (!ctx || ctx.defender !== p) return false;
    const q = preview(ctx);
    const ntt = hand.find(c => c.effects[0].op === 'preventDamage');
    if (ntt && q.toD + q.col >= 6 && !ctx.prevent[p.idx]) { await playCard(p, ntt, win); return true; }
    if (p.status.evasive && !ctx.dodged && q.toD >= 3) { await doSpecial(p, 'evasive'); return true; }
    return false;
  }
  return false;
}
function aiCardScore(p, c) {
  if (c.type === 'upgrade') return 10 - cardCost(p, c) * 0.3;
  const op = c.effects[0], opp = other(p), cost = cardCost(p, c);
  switch (op.op) {
    case 'gainCP': return 7;
    case 'rollGainCP': return 6;
    case 'draw': return p.hand.length <= 3 && p.cp - cost >= 2 ? 3 : 0;
    case 'inflictStatus': return opp.status[op.status] ? 0 : 4;
    case 'gainStatus': return (p.status[op.status] || 0) < limitOf(p, op.status) ? 3.5 : 0;
    case 'rollTable': return 3;
    case 'removeStatus': case 'removeAllStatus': case 'transferStatus': return hasNeg(p) ? 7 : (posCount(opp) >= 3 ? 3 : 0);
    case 'raiseStackLimit': return p.cp >= 5 ? 3 : 0;
  }
  return 0;
}
async function aiMain(p) {
  await sleep(HOOKS.delay * 0.5);
  for (let k = 0; k < 10 && !G.over; k++) {
    const opts = [];
    for (const c of p.hand) { if (!cardLegal(p, c, 'main')) continue; const s = aiCardScore(p, c); if (s > 0) opts.push({ c, s }); }
    if (!opts.length) break;
    opts.sort((a, b) => b.s - a.s);
    await playCard(p, opts[0].c, 'main');
    await sleep(HOOKS.delay);
  }
}
function aiWorstCard(p) {
  const score = c => {
    if (c.type === 'upgrade') return (p.levels[c.upgrades] || 1) >= c.level ? 0 : 8;
    const op = c.effects[0].op;
    if (['setDie', 'nudgeDie', 'forceReroll', 'copyDie', 'preventDamage'].includes(op)) return 5;
    if (op === 'draw') return 2;
    return 3;
  };
  return p.hand.slice().sort((a, b) => score(a) - score(b))[0];
}
function aiChoose(p, req) {
  if (p.plan && p.plan.length && ['die', 'value', 'delta'].includes(req.kind)) return p.plan.shift();
  switch (req.kind) {
    case 'die': return dieCandidates(p, req)[0] != null ? dieCandidates(p, req)[0] : null;
    case 'value': return 6;
    case 'delta': return req.opts[0];
    case 'player': {
      const self = p.idx, opp = 1 - p.idx;
      if (req.purpose === 'prevent') return self;
      if (req.options.includes(self) && hasNeg(p)) return self;
      return req.options.includes(opp) ? opp : req.options[0];
    }
    case 'status': {
      const t = G.players[req.player], keys = statusKeys(t);
      const neg = keys.filter(k => STATUS[k].polarity === 'negative'), pos = keys.filter(k => STATUS[k].polarity === 'positive');
      return t === p ? (neg[0] || keys[0]) : (pos[0] || keys[0]);
    }
    case 'number': return req.purpose === 'convert' ? Math.min(req.max, Math.max(0, p.cp - 4)) : req.max;
    case 'option': {
      if (req.purpose === 'duel') { const c = G.ctx; return c && c.normal + c.undef + c.mod >= 6 ? 1 : 0; }
      return req.options[0].value;
    }
    case 'bonusReroll': { const i = req.vals.findIndex(v => symOf(p, v) !== 'flame'); return i >= 0 ? i : null; }
  }
  return null;
}

if (typeof module !== 'undefined') module.exports = { newGame, HOOKS, get G() { return G; } };
