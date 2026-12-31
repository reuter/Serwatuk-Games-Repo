// Rules engine. No DOM, no network: the same file runs in the browser (solo) and on a server (online play).
//
// The whole game is one plain JSON object. Work in progress sits on `stack` as frames, so a game can be
// saved and resumed in the middle of a Duel. `advance` runs frames until somebody has to decide something
// (`prompt`) or the game ends. `act` applies one player's decision and advances again.
import { CARDS, KINDS, CHARS, ROLE_SETS, kindOf, isWeapon } from './cards.js';

/* ---------- random numbers (seeded, kept in the state) ---------- */
function rnd(s) {
  s.rng = (s.rng + 0x6d2b79f5) | 0;
  let t = Math.imul(s.rng ^ (s.rng >>> 15), 1 | s.rng);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const rint = (s, n) => Math.floor(rnd(s) * n);
function shuffle(s, a) {
  for (let i = a.length - 1; i > 0; i--) { const j = rint(s, i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/* ---------- setup ---------- */
// seats: [{ name, bot: null | 'easy' | 'medium' | 'hard', role?: wanted role }]
export function newGame(seats, opts = {}, seed = (Math.random() * 2 ** 31) | 0) {
  const n = seats.length;
  if (!ROLE_SETS[n]) throw new Error('Bang! needs 4 to 7 players');
  const s = {
    v: 1, rng: seed | 0,
    opts: { extras: true, pickTwo: false, autoPass: true, ...opts },
    players: [], deck: [], discard: [], turn: -1, bangs: 0, willUsed: false, round: 0,
    stack: [], prompt: null, log: [], seq: 0, winner: null,
  };
  const roles = shuffle(s, ROLE_SETS[n].slice());
  seats.forEach((p, i) => {
    if (!p.role || roles[i] === p.role) return;
    const j = roles.findIndex((r, x) => r === p.role && !(x < i && seats[x].role));
    if (j >= 0) [roles[i], roles[j]] = [roles[j], roles[i]];
  });
  const chars = shuffle(s, Object.keys(CHARS).filter((c) => s.opts.extras || !CHARS[c].extra));
  s.players = seats.map((p, i) => ({
    name: p.name, bot: p.bot || null, role: roles[i], shown: roles[i] === 'sheriff',
    char: null, choices: chars.splice(0, s.opts.pickTwo ? 2 : 1), hp: 0, max: 0, hand: [], table: [], alive: true,
  }));
  s.deck = shuffle(s, CARDS.map((_, i) => i));
  s.stack.push({ k: 'setup' });
  advance(s);
  return s;
}

/* ---------- helpers ---------- */
const P = (s, i) => s.players[i];
const log = (s, e) => { e.i = s.seq++; s.log.push(e); if (s.log.length > 600) s.log.splice(0, 100); };
export const aliveCount = (s) => s.players.filter((p) => p.alive).length;
export function nextAlive(s, i) {
  const n = s.players.length;
  for (let d = 1; d <= n; d++) if (s.players[(i + d) % n].alive) return (i + d) % n;
  return i;
}
/** Living players after seat i, in turn order. */
export function others(s, i) {
  const n = s.players.length, out = [];
  for (let d = 1; d < n; d++) if (s.players[(i + d) % n].alive) out.push((i + d) % n);
  return out;
}
export const has = (p, k) => p.table.some((c) => kindOf(c) === k);
export const weaponOf = (p) => p.table.find((c) => isWeapon(kindOf(c)));
export const rangeOf = (p) => { const w = weaponOf(p); return w === undefined ? 1 : KINDS[kindOf(w)].range; };
export function distance(s, a, b) {
  const o = others(s, a), i = o.indexOf(b);
  let d = Math.min(i + 1, o.length - i);
  const A = P(s, a), B = P(s, b);
  if (has(B, 'mustang')) d++;
  if (B.char === 'paul') d++;
  if (has(A, 'appaloosa')) d--;
  if (A.char === 'rose') d--;
  return Math.max(1, d);
}
export const countsAsBang = (p, c) => kindOf(c) === 'bang' || (p.char === 'calamity' && kindOf(c) === 'missed');
export const countsAsMissed = (p, c) => kindOf(c) === 'missed' || (p.char === 'calamity' && kindOf(c) === 'bang');

function takeTop(s) {
  if (!s.deck.length && s.discard.length) {
    s.deck = shuffle(s, s.discard); s.discard = [];
    log(s, { t: 'shuffle' });
  }
  return s.deck.length ? s.deck.pop() : null;
}
function draw(s, seat, n, why) {
  const got = [];
  while (got.length < n) { const c = takeTop(s); if (c === null) break; got.push(c); }
  P(s, seat).hand.push(...got);
  if (got.length) log(s, { t: 'draw', seat, n: got.length, why, cards: got, only: [seat] });
  return got;
}
function drop(arr, c) { const i = arr.indexOf(c); if (i < 0) throw new Error('card not there'); arr.splice(i, 1); }
function toss(s, seat, c) { drop(P(s, seat).hand, c); s.discard.push(c); }
function heal(s, seat, n = 1) { const p = P(s, seat), was = p.hp; p.hp = Math.min(p.max, p.hp + n); if (p.hp > was) log(s, { t: 'heal', seat, n: p.hp - was }); }
const push = (s, f) => s.stack.push(f);
const ask = (s, p) => { s.prompt = p; };
// Suzy waits until whatever emptied her hand has finished.
function suzy(s) {
  s.players.forEach((p, i) => { if (p.alive && p.char === 'suzy' && !p.hand.length && (s.deck.length || s.discard.length)) draw(s, i, 1, 'suzy'); });
}
/** Can this player still save themselves at 0 life or below? */
function canSurvive(s, i) {
  const p = P(s, i), beers = aliveCount(s) > 2 ? p.hand.filter((c) => kindOf(c) === 'beer').length : 0;
  const need = 1 - p.hp;
  if (p.char !== 'sid') return beers >= need;
  for (let b = 0; b <= Math.min(beers, need); b++) if (Math.floor((p.hand.length - b) / 2) >= need - b) return true;
  return false;
}

/* ---------- frames ---------- */
const frames = {
  setup(s, f) {
    for (const p of s.players) if (!p.char && p.choices.length === 1) p.char = p.choices[0];
    const waiting = s.players.map((p, i) => (p.char ? -1 : i)).filter((i) => i >= 0);
    if (waiting.length) return ask(s, { type: 'pick', seats: waiting });
    s.stack.pop();
    s.players.forEach((p) => { p.max = p.hp = CHARS[p.char].hp + (p.role === 'sheriff' ? 1 : 0); for (let i = 0; i < p.hp; i++) p.hand.push(s.deck.pop()); });
    s.players.forEach((p) => { p.choices = []; });
    log(s, { t: 'start' });
    push(s, { k: 'turn', seat: s.players.findIndex((p) => p.role === 'sheriff'), step: 'begin' });
  },

  turn(s, f) {
    const p = P(s, f.seat);
    if (!p.alive || f.step === 'end') {
      s.stack.pop();
      if (p.alive) suzy(s);
      return push(s, { k: 'turn', seat: nextAlive(s, f.seat), step: 'begin' });
    }
    suzy(s);
    if (f.step === 'begin') {
      s.turn = f.seat; s.bangs = 0; s.willUsed = false; s.round++;
      log(s, { t: 'turn', seat: f.seat });
      f.step = 'dynamite';
    } else if (f.step === 'dynamite') {
      const c = p.table.find((x) => kindOf(x) === 'dynamite');
      if (c === undefined) { f.step = 'jail'; return; }
      if (f.flip === undefined) return push(s, { k: 'flip', seat: f.seat, why: 'dynamite' });
      const r = CARDS[f.flip]; delete f.flip;
      f.step = 'jail';
      drop(p.table, c);
      if (r.suit === 'S' && r.n <= 9) {
        s.discard.push(c);
        log(s, { t: 'boom', seat: f.seat });
        push(s, { k: 'damage', seat: f.seat, src: null, n: 3 });
      } else {
        const to = nextAlive(s, f.seat);
        P(s, to).table.push(c);
        log(s, { t: 'pass', seat: f.seat, to });
      }
    } else if (f.step === 'jail') {
      const c = p.table.find((x) => kindOf(x) === 'jail');
      if (c === undefined) { f.step = 'draw'; return; }
      if (f.flip === undefined) return push(s, { k: 'flip', seat: f.seat, why: 'jail' });
      const free = CARDS[f.flip].suit === 'H'; delete f.flip;
      drop(p.table, c); s.discard.push(c);
      log(s, { t: free ? 'free' : 'jailed', seat: f.seat });
      f.step = free ? 'draw' : 'end';
    } else if (f.step === 'draw') {
      if (p.char === 'jesse' && others(s, f.seat).some((o) => P(s, o).hand.length)) return ask(s, { type: 'jesse', seats: [f.seat] });
      if (p.char === 'pedro' && s.discard.length) return ask(s, { type: 'pedro', seats: [f.seat] });
      f.step = 'play';
      if (p.char === 'kit') {
        const cards = [];
        for (let i = 0; i < 3; i++) { const c = takeTop(s); if (c !== null) cards.push(c); }
        if (cards.length < 3) { p.hand.push(...cards); if (cards.length) log(s, { t: 'draw', seat: f.seat, n: cards.length, why: 'turn', cards, only: [f.seat] }); } else push(s, { k: 'kit', seat: f.seat, cards });
      } else if (p.char === 'claus') {
        const got = draw(s, f.seat, aliveCount(s) + 1, 'turn');
        push(s, { k: 'claus', seat: f.seat, cards: got, to: others(s, f.seat) });
      } else if (p.char === 'black') {
        const got = draw(s, f.seat, 2, 'turn');
        if (got.length === 2) {
          const red = 'HD'.includes(CARDS[got[1]].suit);
          log(s, { t: 'show', seat: f.seat, card: got[1], red });
          if (red) draw(s, f.seat, 1, 'black');
        }
      } else draw(s, f.seat, 2, 'turn');
    } else if (f.step === 'play') {
      ask(s, { type: 'play', seats: [f.seat] });
    } else if (f.step === 'discard') {
      if (p.hand.length > p.hp) return ask(s, { type: 'discard', seats: [f.seat], n: p.hand.length - p.hp });
      f.step = 'end';
    }
  },

  // Flip a card for luck. The result lands on the frame underneath as `flip`.
  flip(s, f) {
    const p = P(s, f.seat);
    if (!f.cards) {
      f.cards = [];
      for (let i = 0; i < (p.char === 'lucky' ? 2 : 1); i++) { const c = takeTop(s); if (c !== null) f.cards.push(c); }
      s.discard.push(...f.cards);
    }
    if (f.cards.length > 1 && f.pick === undefined) return ask(s, { type: 'lucky', seats: [f.seat], cards: f.cards, why: f.why });
    s.stack.pop();
    // With no card left anywhere, luck simply fails (and the Dynamite stays quiet).
    const c = f.pick !== undefined ? f.pick : f.cards.length ? f.cards[0] : CARDS.findIndex((x) => x.suit === 'C');
    log(s, { t: 'flip', seat: f.seat, card: c, why: f.why });
    s.stack[s.stack.length - 1].flip = c;
  },

  kit(s, f) { ask(s, { type: 'kit', seats: [f.seat], cards: f.cards, only: true }); },
  claus(s, f) {
    f.to = f.to.filter((x) => P(s, x).alive);
    f.cards = f.cards.filter((c) => P(s, f.seat).hand.includes(c));
    if (!f.to.length || !f.cards.length) { s.stack.pop(); return; }
    ask(s, { type: 'claus', seats: [f.seat], to: f.to[0], left: f.to.length, cards: f.cards, only: true });
  },

  // One card that hits several players in turn order: Gatling, Indians!
  each(s, f) {
    suzy(s);
    f.to = f.to.filter((x) => P(s, x).alive);
    if (!f.to.length) { s.stack.pop(); return; }
    push(s, { k: f.kind === 'gatling' ? 'shot' : 'indians', src: f.src, seat: f.to.shift(), gat: true });
  },

  shot(s, f) {
    const t = P(s, f.seat);
    if (f.need === undefined) {
      f.need = !f.gat && P(s, f.src).char === 'slab' ? 2 : 1;
      f.barrels = (has(t, 'barrel') ? 1 : 0) + (t.char === 'jourdonnais' ? 1 : 0);
    }
    if (f.flip !== undefined) {
      if (CARDS[f.flip].suit === 'H') { f.need--; log(s, { t: 'barrel', seat: f.seat }); }
      delete f.flip;
    }
    if (f.need <= 0) { s.stack.pop(); log(s, { t: 'dodge', seat: f.seat, src: f.src }); return; }
    if (f.barrels > 0) { f.barrels--; return push(s, { k: 'flip', seat: f.seat, why: 'barrel' }); }
    const can = t.hand.filter((c) => countsAsMissed(t, c)).length >= f.need;
    if (!can && s.opts.autoPass) { s.stack.pop(); return push(s, { k: 'damage', seat: f.seat, src: f.src, n: 1 }); }
    ask(s, { type: 'shot', seats: [f.seat], src: f.src, need: f.need, gat: !!f.gat });
  },

  indians(s, f) {
    const t = P(s, f.seat);
    if (!t.hand.some((c) => countsAsBang(t, c)) && s.opts.autoPass) { s.stack.pop(); return push(s, { k: 'damage', seat: f.seat, src: f.src, n: 1 }); }
    ask(s, { type: 'indians', seats: [f.seat], src: f.src });
  },

  duel(s, f) {
    const t = P(s, f.cur);
    if (!t.hand.some((c) => countsAsBang(t, c)) && s.opts.autoPass) return loseDuel(s, f);
    ask(s, { type: 'duel', seats: [f.cur], src: f.cur === f.a ? f.b : f.a, starter: f.a });
  },

  store(s, f) {
    if (f.cards.length === 1 || !f.order.length) {
      if (f.order.length) give(s, f, f.order[0], f.cards[0]);
      s.stack.pop();
      return;
    }
    ask(s, { type: 'store', seats: [f.order[0]], cards: f.cards, order: f.order });
  },

  damage(s, f) {
    const p = P(s, f.seat);
    if (!f.done) {
      f.done = true; p.hp -= f.n;
      log(s, { t: 'hit', seat: f.seat, src: f.src, n: f.n, hp: Math.max(0, p.hp) });
    }
    if (p.hp <= 0) {
      if (!f.gaveUp && canSurvive(s, f.seat)) return ask(s, { type: 'dying', seats: [f.seat], need: 1 - p.hp });
      s.stack.pop();
      return knockOut(s, f.seat, f.src);
    }
    s.stack.pop();
    if (p.char === 'bart') draw(s, f.seat, f.n, 'bart');
    if (p.char === 'gringo' && f.src !== null && f.src !== f.seat) {
      const from = P(s, f.src);
      for (let i = 0; i < f.n && from.hand.length; i++) steal(s, f.seat, f.src, 'gringo');
    }
  },
};

function loseDuel(s, f) {
  s.stack.pop();
  // Losing a Duel you started is your own doing: nobody gets a reward for it.
  push(s, { k: 'damage', seat: f.cur, src: f.cur === f.b ? f.a : null, n: 1 });
}
function steal(s, seat, from, why) {
  const h = P(s, from).hand, c = h[rint(s, h.length)];
  drop(h, c); P(s, seat).hand.push(c);
  log(s, { t: 'steal', seat, from, why, cards: [c], only: [seat, from] });
}
function give(s, f, seat, c) {
  drop(f.cards, c); P(s, seat).hand.push(c); f.order.shift();
  log(s, { t: 'took', seat, card: c });
}

function knockOut(s, seat, src) {
  const p = P(s, seat);
  p.alive = false; p.hp = 0; p.shown = true;
  log(s, { t: 'out', seat, src, role: p.role });
  // The game can end right here, before any card changes hands.
  if (checkWin(s)) return;
  const cards = [...p.hand, ...p.table];
  p.hand = []; p.table = [];
  const sam = s.players.findIndex((x) => x.alive && x.char === 'sam');
  if (sam >= 0) { P(s, sam).hand.push(...cards); if (cards.length) log(s, { t: 'loot', seat: sam, from: seat, n: cards.length }); } else s.discard.push(...cards);
  if (src !== null && src !== seat && P(s, src).alive) {
    if (p.role === 'outlaw') draw(s, src, 3, 'reward');
    else if (p.role === 'deputy' && P(s, src).role === 'sheriff') {
      const k = P(s, src);
      s.discard.push(...k.hand, ...k.table); k.hand = []; k.table = [];
      log(s, { t: 'penalty', seat: src });
    }
  }
}
function checkWin(s) {
  const alive = s.players.filter((p) => p.alive);
  const sheriff = alive.some((p) => p.role === 'sheriff');
  let w = null;
  if (!sheriff) w = alive.length === 1 && alive[0].role === 'renegade' ? 'renegade' : 'outlaw';
  else if (!alive.some((p) => p.role === 'outlaw' || p.role === 'renegade')) w = 'law';
  if (w) { s.winner = w; s.players.forEach((p) => { p.shown = true; }); s.stack = []; s.prompt = null; log(s, { t: 'win', who: w }); }
  return !!w;
}
export const wins = (role, winner) => winner && (winner === 'law' ? role === 'sheriff' || role === 'deputy' : role === winner);

function advance(s) {
  let guard = 0;
  while (!s.prompt && !s.winner) {
    if (++guard > 5000) throw new Error('engine stuck');
    const f = s.stack[s.stack.length - 1];
    frames[f.k](s, f);
  }
}

/* ---------- what a player may do ---------- */
/** Every legal action for `seat`, except card-set choices (discard, sid) which have their own checks.
 *  Works on the full state and on a player's own view alike. */
export function legal(s, seat) {
  const q = s.prompt, p = P(s, seat), out = [];
  if (!q || !q.seats.includes(seat)) return out;
  switch (q.type) {
    case 'pick': return p.choices.map((c) => ({ a: 'pick', char: c }));
    case 'jesse': return [{ a: 'deck' }, ...others(s, seat).filter((o) => P(s, o).hand.length).map((o) => ({ a: 'from', target: o }))];
    case 'pedro': return [{ a: 'deck' }, { a: 'pile' }];
    case 'kit': case 'lucky': case 'store': case 'claus': return q.cards.map((c) => ({ a: 'card', card: c }));
    case 'shot': return [{ a: 'pass' }, ...(p.hand.filter((c) => countsAsMissed(p, c)).length >= q.need ? p.hand.filter((c) => countsAsMissed(p, c)).map((c) => ({ a: 'card', card: c })) : [])];
    case 'indians': case 'duel': return [{ a: 'pass' }, ...p.hand.filter((c) => countsAsBang(p, c)).map((c) => ({ a: 'card', card: c }))];
    case 'dying': return [{ a: 'pass' }, ...(aliveCount(s) > 2 ? p.hand.filter((c) => kindOf(c) === 'beer').map((c) => ({ a: 'card', card: c })) : [])];
    case 'play': break;
    default: return out;
  }
  out.push({ a: 'end' });
  const foes = others(s, seat), canBang = !s.bangs || p.char === 'willy' || has(p, 'volcanic');
  for (const c of p.hand) {
    const k = kindOf(c), add = (o) => out.push({ a: 'play', card: c, ...o });
    if (countsAsBang(p, c) && canBang) for (const o of foes) if (distance(s, seat, o) <= rangeOf(p)) add({ target: o });
    if (KINDS[k].blue) {
      if (k === 'jail') { for (const o of foes) if (P(s, o).role !== 'sheriff' && !has(P(s, o), 'jail')) add({ target: o }); } else if (!has(p, k)) add({});
    } else if (k === 'beer') { if (p.hp < p.max && aliveCount(s) > 2) add({}); } else if (k === 'duel') { for (const o of foes) add({ target: o }); } else if (k === 'panic' || k === 'cat') {
      for (const o of foes) {
        if (k === 'panic' && distance(s, seat, o) > 1) continue;
        if (P(s, o).hand.length) add({ target: o, take: 'hand' });
        for (const t of P(s, o).table) add({ target: o, take: t });
      }
    } else if (k !== 'bang' && k !== 'missed') add({});
    if (p.char === 'will' && !s.willUsed && k !== 'store') out.push({ a: 'play', card: c, as: 'store' });
  }
  return out;
}
export const canSid = (s, seat) => {
  const p = P(s, seat), q = s.prompt;
  return !!q && q.seats.includes(seat) && p.char === 'sid' && p.hand.length >= 2 && (q.type === 'dying' || (q.type === 'play' && p.hp < p.max));
};

const same = (x, y) => ['a', 'card', 'target', 'take', 'as', 'char'].every((k) => x[k] === y[k]);

/** Apply one decision. Throws if it isn't legal; the state is then unchanged. */
export function act(s, seat, m) {
  const q = s.prompt;
  if (s.winner || !q || !q.seats.includes(seat)) throw new Error('It isn’t your move');
  const p = P(s, seat), f = s.stack[s.stack.length - 1];
  if (m.a === 'discard' || m.a === 'sid') {
    const cs = m.cards;
    if (!Array.isArray(cs) || new Set(cs).size !== cs.length || !cs.every((c) => p.hand.includes(c))) throw new Error('Pick cards from your hand');
    if (m.a === 'sid') {
      if (!canSid(s, seat) || cs.length !== 2) throw new Error('Pick 2 cards');
      s.prompt = null;
      cs.forEach((c) => toss(s, seat, c));
      log(s, { t: 'sid', seat, card: cs[0], card2: cs[1] });
      heal(s, seat);
    } else {
      if (q.type !== 'discard' || cs.length !== q.n) throw new Error(`Pick ${q.n} to discard`);
      s.prompt = null;
      cs.forEach((c) => toss(s, seat, c));
      log(s, { t: 'discard', seat, n: cs.length, list: cs.slice() });
    }
    return advance(s);
  }
  if (!legal(s, seat).some((x) => same(x, m))) throw new Error('That isn’t allowed right now');
  s.prompt = null;
  switch (q.type) {
    case 'pick': p.char = m.char; break;
    case 'jesse': case 'pedro':
      f.step = 'play';
      if (m.a === 'deck') draw(s, seat, 2, 'turn');
      else {
        if (m.a === 'from') steal(s, seat, m.target, 'jesse');
        else { const c = s.discard.pop(); p.hand.push(c); log(s, { t: 'pile', seat, card: c }); }
        draw(s, seat, 1, 'turn');
      }
      break;
    case 'kit': {
      const keep = f.cards.filter((c) => c !== m.card);
      s.deck.push(m.card); p.hand.push(...keep); s.stack.pop();
      log(s, { t: 'draw', seat, n: 2, why: 'turn', cards: keep, only: [seat] });
      break;
    }
    case 'claus': {
      const to = f.to.shift();
      drop(p.hand, m.card); drop(f.cards, m.card); P(s, to).hand.push(m.card);
      log(s, { t: 'gift', seat, to, cards: [m.card], only: [seat, to] });
      break;
    }
    case 'lucky': f.pick = m.card; break;
    case 'store': give(s, f, seat, m.card); break;
    case 'shot':
      if (m.a === 'pass') { s.stack.pop(); push(s, { k: 'damage', seat, src: f.src, n: 1 }); } else {
        toss(s, seat, m.card); f.need--;
        log(s, { t: 'react', seat, card: m.card, as: 'missed' });
      }
      break;
    case 'indians':
      s.stack.pop();
      if (m.a === 'pass') push(s, { k: 'damage', seat, src: f.src, n: 1 });
      else { toss(s, seat, m.card); log(s, { t: 'react', seat, card: m.card, as: 'bang' }); }
      break;
    case 'duel':
      if (m.a === 'pass') loseDuel(s, f);
      else { toss(s, seat, m.card); log(s, { t: 'react', seat, card: m.card, as: 'bang' }); f.cur = f.cur === f.a ? f.b : f.a; }
      break;
    case 'dying':
      if (m.a === 'pass') f.gaveUp = true;
      else { toss(s, seat, m.card); log(s, { t: 'react', seat, card: m.card, as: 'beer' }); heal(s, seat); }
      break;
    case 'play':
      if (m.a === 'end') { f.step = 'discard'; break; }
      play(s, seat, m);
  }
  advance(s);
}

function play(s, seat, m) {
  const p = P(s, seat), c = m.card;
  const k = m.as === 'store' ? 'store' : countsAsBang(p, c) ? 'bang' : kindOf(c);
  const ev = { t: 'play', seat, card: c, as: k };
  if (m.target !== undefined) ev.target = m.target;
  if (m.take !== undefined && m.take !== 'hand') ev.take = m.take;
  log(s, ev);
  drop(p.hand, c);
  if (m.as === 'store') s.willUsed = true;
  if (KINDS[k].blue) {
    const spot = k === 'jail' ? P(s, m.target) : p;
    if (isWeapon(k)) { const w = weaponOf(p); if (w !== undefined) { drop(p.table, w); s.discard.push(w); } }
    if (p.char === 'johnny') s.players.forEach((o, i) => o.table.filter((x) => kindOf(x) === k).forEach((x) => { drop(o.table, x); s.discard.push(x); log(s, { t: 'johnny', seat, from: i, card: x }); }));
    spot.table.push(c);
    return;
  }
  s.discard.push(c);
  switch (k) {
    case 'bang': s.bangs++; push(s, { k: 'shot', src: seat, seat: m.target }); break;
    case 'beer': heal(s, seat); break;
    case 'saloon': [seat, ...others(s, seat)].forEach((o) => heal(s, o)); break;
    case 'stage': draw(s, seat, 2, 'card'); break;
    case 'wells': draw(s, seat, 3, 'card'); break;
    case 'gatling': case 'indians': push(s, { k: 'each', kind: k, src: seat, to: others(s, seat) }); break;
    case 'duel': push(s, { k: 'duel', a: seat, b: m.target, cur: m.target }); break;
    case 'store': {
      const cards = [];
      for (let i = aliveCount(s); i > 0; i--) { const x = takeTop(s); if (x !== null) cards.push(x); }
      log(s, { t: 'store', seat, list: cards.slice() });
      if (cards.length) push(s, { k: 'store', cards, order: [seat, ...others(s, seat)].slice(0, cards.length) });
      break;
    }
    case 'panic': case 'cat': {
      const o = P(s, m.target);
      if (m.take === 'hand') {
        if (k === 'panic') steal(s, seat, m.target, 'panic');
        else { const x = o.hand[rint(s, o.hand.length)]; toss(s, m.target, x); log(s, { t: 'lost', seat: m.target, card: x }); }
      } else { drop(o.table, m.take); if (k === 'panic') p.hand.push(m.take); else s.discard.push(m.take); log(s, { t: k === 'panic' ? 'grab' : 'lost', seat: k === 'panic' ? seat : m.target, from: m.target, card: m.take }); }
    }
  }
}

/* ---------- what a player may see ---------- */
/** The game as seat `me` sees it. Hidden cards become null; hidden roles become null. This is all that bots and
 *  (online) other people's browsers are ever given. */
export function viewFor(s, me) {
  const over = !!s.winner, q = s.prompt;
  return {
    me, opts: s.opts, turn: s.turn, round: s.round, bangs: s.bangs, willUsed: s.willUsed, winner: s.winner, seq: s.seq,
    deck: s.deck.length, discard: s.discard.slice(),
    players: s.players.map((p, i) => ({
      name: p.name, bot: p.bot, char: p.char, hp: p.hp, max: p.max, alive: p.alive, table: p.table.slice(),
      role: i === me || p.shown || over ? p.role : null,
      hand: i === me ? p.hand.slice() : p.hand.map(() => null),
      choices: i === me ? p.choices.slice() : [],
    })),
    prompt: q && (q.only && !q.seats.includes(me) ? { type: q.type, seats: q.seats } : JSON.parse(JSON.stringify(q))),
    log: s.log.map((e) => (e.only && !e.only.includes(me) ? { ...e, cards: undefined } : e)),
  };
}
