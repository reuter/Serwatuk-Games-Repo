// Computer players. `decide(view, level)` gets exactly what a person in that seat sees (see viewFor), so bots
// can't peek at hands or roles. They work out who's who from what people do to each other.
import { CARDS, KINDS, ROLE_SETS, kindOf, isWeapon } from './cards.js';
import { act, viewFor, legal, canSid, others, distance, rangeOf, weaponOf, has, countsAsBang, countsAsMissed, aliveCount } from './engine.js';

const LV = {
  easy: { noise: 34, read: 0, slip: 0.18 },
  medium: { noise: 14, read: 0.45, slip: 0.05 },
  hard: { noise: 2, read: 0.7, slip: 0, ahead: true },
};

/* ---------- reading the table: who is probably what ---------- */
// How likely each role is to do something hostile to each other role (src → target).
const HOSTILE = {
  outlaw: { sheriff: 1, deputy: 0.5, renegade: 0.4, outlaw: 0.15 },
  deputy: { sheriff: 0.02, deputy: 0.2, renegade: 0.7, outlaw: 0.8 },
  renegade: { sheriff: 0.25, deputy: 0.5, renegade: 0.4, outlaw: 0.6 },
  sheriff: { sheriff: 0.1, deputy: 0.35, renegade: 0.6, outlaw: 0.65 },
};
const NAMES = ['deputy', 'outlaw', 'renegade'];

/** For each seat: { deputy, outlaw, renegade, sheriff } probabilities. */
export function readRoles(v, strength = 1, deals = null) {
  const n = v.players.length, known = v.players.map((p) => p.role);
  const pool = ROLE_SETS[n].slice();
  known.forEach((r) => { if (r) pool.splice(pool.indexOf(r), 1); });
  const open = known.map((r, i) => (r ? -1 : i)).filter((i) => i >= 0);
  const acts = [];
  if (strength > 0) for (const e of v.log) {
    if (e.t !== 'play' || e.target === undefined) continue;
    if (e.as === 'bang' || e.as === 'duel') acts.push([e.seat, e.target, 1]);
    else if (e.as === 'jail') acts.push([e.seat, e.target, 0.7]);
    else if (e.as === 'panic' || e.as === 'cat') {
      const freed = e.take !== undefined && (kindOf(e.take) === 'jail' || kindOf(e.take) === 'dynamite');
      if (!freed) acts.push([e.seat, e.target, 0.6]);
    }
  }
  const sum = known.map(() => ({ sheriff: 0, deputy: 0, outlaw: 0, renegade: 0 }));
  const role = known.slice(), left = { deputy: 0, outlaw: 0, renegade: 0 };
  pool.forEach((r) => left[r]++);
  let total = 0;
  (function go(i, ways) {
    if (i === open.length) {
      let w = ways;
      for (const [a, b, k] of acts) w *= Math.pow(HOSTILE[role[a]][role[b]], k * strength);
      total += w;
      if (deals) deals.push([w, role.slice()]);
      role.forEach((r, x) => { sum[x][r] += w; });
      return;
    }
    for (const r of NAMES) if (left[r]) { const c = left[r]--; role[open[i]] = r; go(i + 1, ways * c); left[r]++; }
    role[open[i]] = null;
  })(0, 1);
  sum.forEach((o) => { for (const k in o) o[k] /= total || 1; });
  return sum;
}

/** How much this bot wants each seat gone, from -1 (protect) to 1. */
function feelings(v, lv) {
  const me = v.me, role = v.players[me].role, odds = readRoles(v, lv.read), n = v.players.length;
  const alive = v.players.map((p, i) => i).filter((i) => v.players[i].alive);
  let value;
  if (role === 'outlaw') value = { sheriff: 1, deputy: 0.55, renegade: 0.3, outlaw: -0.8 };
  else if (role === 'deputy') value = { sheriff: -1, deputy: -0.8, renegade: 0.6, outlaw: 1 };
  else if (role === 'sheriff') value = { sheriff: -1, deputy: -1, renegade: 0.7, outlaw: 1 };
  else {
    // Renegade: keep the two sides level, and leave the Sheriff for last.
    let bad = 0, good = 0;
    alive.forEach((i) => { if (i !== me) { bad += odds[i].outlaw; good += odds[i].deputy + odds[i].sheriff; } });
    const sheriff = alive.find((i) => v.players[i].role === 'sheriff');
    if (alive.length === 2) value = { sheriff: 1, deputy: 1, outlaw: 1, renegade: 0 };
    else {
      const weak = sheriff !== undefined && v.players[sheriff].hp <= 2;
      value = { sheriff: weak ? -0.9 : -0.35, outlaw: bad >= good || weak ? 0.95 : 0.5, deputy: bad < good && !weak ? 0.95 : 0.35, renegade: 0 };
    }
  }
  return odds.map((o, i) => (i === me || !v.players[i].alive ? 0 : Object.keys(value).reduce((t, r) => t + o[r] * value[r], 0)));
}

/* ---------- what cards are worth ---------- */
function worth(v, c, feel, hand) {
  const p = v.players[v.me], k = kindOf(c), dup = hand.filter((x) => x !== c && kindOf(x) === k).length;
  const foes = others(v, v.me).filter((o) => feel[o] > 0.1);
  switch (k) {
    case 'missed': return p.char === 'calamity' ? 60 - dup * 5 : [58, 46, 26, 14][Math.min(3, dup)];
    case 'bang': return (p.char === 'willy' || has(p, 'volcanic') ? 52 : 44) - dup * (p.char === 'willy' || has(p, 'volcanic') ? 3 : 9);
    case 'beer': return aliveCount(v) <= 2 ? 1 : p.hp < p.max ? 75 : 62;
    case 'wells': return 90; case 'stage': return 80;
    case 'gatling': return 62; case 'indians': return 48; case 'duel': return 50;
    case 'panic': return 50; case 'cat': return 48; case 'store': return 34;
    case 'saloon': return p.hp < p.max ? 40 : 14; case 'jail': return 42;
    case 'barrel': return has(p, k) ? 5 : 64; case 'mustang': return has(p, k) ? 5 : 60; case 'appaloosa': return has(p, k) ? 5 : 44;
    case 'dynamite': return 18;
  }
  if (isWeapon(k)) {
    if (has(p, k)) return 3;
    if (k === 'volcanic') return p.char === 'willy' ? 5 : foes.some((o) => distance(v, v.me, o) === 1) ? 40 : 14;
    const cur = rangeOf(p), r = KINDS[k].range;
    return r <= cur ? 6 : 26 + Math.min(4, r - cur) * 7;
  }
  return 20;
}
// Cards lying in front of somebody, from the point of view of taking them away.
const TABLE = { barrel: 34, mustang: 30, appaloosa: 18, volcanic: 24, schofield: 14, remington: 18, carabine: 21, winchester: 24, jail: -40, dynamite: -20 };

/* ---------- choosing a move ---------- */
function scorePlay(v, m, feel, lv) {
  const me = v.me, p = v.players[me], c = m.card, t = m.target;
  const T = t === undefined ? null : v.players[t], f = t === undefined ? 0 : feel[t];
  const bangs = p.hand.filter((x) => countsAsBang(p, x)).length;
  const k = m.as === 'store' ? 'store' : countsAsBang(p, c) ? 'bang' : kindOf(c);
  const foes = others(v, me).filter((o) => feel[o] > 0.12);
  const kill = (o) => (v.players[o].hp === 1 ? 26 : v.players[o].hp === 2 ? 9 : 0) + (v.players[o].role === 'sheriff' && feel[o] > 0 ? 8 : 0);
  const willing = 0.12;
  switch (k) {
    case 'wells': return 98; case 'stage': return 95;
    case 'beer': return 70 + (p.max - p.hp) * 4;
    case 'saloon': {
      let x = p.hp < p.max ? 28 : 0;
      others(v, me).forEach((o) => { if (v.players[o].hp < v.players[o].max) x -= feel[o] * 22; });
      return x - 4;
    }
    case 'store': return m.as ? (p.hand.length ? 34 - worth(v, c, feel, p.hand) * 0.8 + 14 : 0) : 26;
    case 'barrel': return 88; case 'mustang': return 87; case 'appaloosa': return 84;
    case 'dynamite': {
      const bad = foes.length, good = others(v, me).length - bad;
      return p.hp > 3 && bad > good ? 14 : p.hand.length > p.hp ? 4 : -8;
    }
    case 'bang': {
      if (f <= willing) return -20;
      let x = 40 * f + kill(t) - (has(T, 'barrel') || T.char === 'jourdonnais' ? 6 : 0) - Math.min(4, T.hand.length) * 1.2;
      if (kindOf(c) === 'missed') x -= bangs > 1 ? 4 : 14;
      if (T.char === 'gringo' && T.hp > 1) x -= 8;
      if (T.char === 'bart' && T.hp > 1) x -= 4;
      return x;
    }
    case 'duel': {
      if (f <= willing) return -20;
      const edge = bangs - T.hand.length * 0.36 * (T.char === 'calamity' ? 1.7 : 1);
      if (p.hp === 1 && edge < 1) return -10;
      return 26 * f + kill(t) + edge * 9 - (p.hp <= 2 ? 10 : 0);
    }
    case 'gatling': case 'indians': {
      let x = 0;
      others(v, me).forEach((o) => {
        const O = v.players[o], pass = k === 'gatling' ? Math.min(0.75, O.hand.length * 0.17 + (has(O, 'barrel') ? 0.22 : 0)) : Math.min(0.8, O.hand.length * 0.24);
        x += (1 - pass) * feel[o] * (24 + kill(o));
        if (O.role === 'sheriff' && feel[o] < 0 && O.hp === 1) x -= p.role === 'sheriff' ? 0 : 60;
      });
      return x;
    }
    case 'jail': return f <= willing ? -20 : 30 * f + (T.hand.length > 3 ? 5 : 0) + 8;
    case 'panic': case 'cat': {
      const mine = k === 'panic' ? 6 : 0;
      if (m.take === 'hand') return f <= willing ? -20 : f * (24 + (T.hand.length === 1 ? 8 : 0) + (T.hp === 1 ? 6 : 0)) + mine;
      const kk = kindOf(m.take), val = TABLE[kk];
      if (val < 0) return f < -0.3 ? -f * -val * (kk === 'jail' ? 1 : p.hp > 0 ? 0.9 : 0) - (k === 'panic' && kk === 'dynamite' ? 4 : 0) : -30;
      return f <= willing ? -20 : f * (val + 6) + mine;
    }
  }
  if (isWeapon(k)) {
    const cur = weaponOf(p), reach = (r) => foes.filter((o) => distance(v, me, o) <= r).reduce((a, o) => a + feel[o], 0);
    const now = reach(rangeOf(p)), then = reach(KINDS[k].range);
    const rapid = cur !== undefined && kindOf(cur) === 'volcanic';
    if (k === 'volcanic') return p.char !== 'willy' && bangs >= 2 && then > 0 ? 80 : cur === undefined && then > 0 && p.char !== 'willy' ? 45 : -5;
    if (rapid && bangs >= 2 && now > 0) return -5;
    return KINDS[k].range > rangeOf(p) || (rapid && bangs < 2) ? 60 + (then - now) * 10 + KINDS[k].range : -5;
  }
  return -5;
}

const best = (arr, fn) => arr.reduce((b, x) => { const y = fn(x); return b === null || y > b.y ? { x, y } : b; }, null).x;

/* ---------- thinking ahead (Hard) ---------- */
// Fill in everything this seat can't see with a guess that fits the evidence: roles by how people have acted,
// hands and draw pile from the cards nobody has shown. Then the game can be played out from here.
function imagine(v, deals, total, rand) {
  let x = rand() * total, roles = deals[0][1];
  for (const [w, r] of deals) { x -= w; if (x <= 0) { roles = r; break; } }
  const seen = new Set(v.discard);
  v.players.forEach((p) => { p.table.forEach((c) => seen.add(c)); p.hand.forEach((c) => c !== null && seen.add(c)); });
  const rest = CARDS.map((_, i) => i).filter((c) => !seen.has(c));
  for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
  return {
    rng: (rand() * 2 ** 31) | 0, opts: { ...v.opts, autoPass: true }, turn: v.turn, bangs: v.bangs, willUsed: v.willUsed, round: v.round,
    players: v.players.map((p, i) => ({ ...p, role: roles[i], shown: !!p.role && i !== v.me || roles[i] === 'sheriff', table: p.table.slice(), hand: i === v.me ? p.hand.slice() : p.hand.map(() => rest.pop()), choices: [] })),
    discard: v.discard.slice(), deck: rest, stack: [{ k: 'turn', seat: v.me, step: 'play' }], prompt: JSON.parse(JSON.stringify(v.prompt)),
    log: v.log.filter((e) => e.t === 'play' && e.target !== undefined).slice(-40), seq: v.seq, winner: null,
  };
}
const ROLL = { noise: 10, read: 0.45, slip: 0 };
function thinkAhead(v, moves, rand, ms, most) {
  const deals = [];
  readRoles(v, 0.8, deals);
  const total = deals.reduce((a, d) => a + d[0], 0), role = v.players[v.me].role;
  const tally = moves.map(() => 0), until = Date.now() + ms;
  let n = 0;
  while (n < most && (n < 2 || Date.now() < until)) {
    n++;
    const base = JSON.stringify(imagine(v, deals, total, rand));
    moves.forEach((m, i) => {
      const s = JSON.parse(base);
      let left = 260;
      try {
        act(s, v.me, m);
        while (!s.winner && left-- > 0) { const q = s.prompt.seats[0]; act(s, q, decide(viewFor(s, q), ROLL, rand)); }
      } catch (e) { return; }
      const mine = role === 'sheriff' || role === 'deputy' ? 'law' : role;
      tally[i] += s.winner ? +(s.winner === mine) : 0.3;
    });
  }
  return tally.map((x) => x / n);
}

/** Pick an action for the seat this view belongs to. `ms` caps how long a Hard bot may think. */
export function decide(v, level = 'medium', rand = Math.random, ms = 350, most = 40) {
  const lv = typeof level === 'object' ? level : LV[level] || LV.medium, me = v.me, p = v.players[me], q = v.prompt, opts = legal(v, me);
  const jitter = () => (rand() - 0.5) * lv.noise;
  const feel = feelings(v, lv);
  const val = (c, hand = p.hand) => worth(v, c, feel, hand) + jitter();
  const cheap = (n) => {
    const hand = p.hand.slice(), out = [];
    while (out.length < n) { const c = best(hand, (x) => -val(x, hand)); out.push(c); hand.splice(hand.indexOf(c), 1); }
    return out;
  };
  switch (q.type) {
    case 'pick': {
      const rank = { willy: 9, suzy: 8, kit: 7, claus: 7, slab: 8, black: 8, bart: 7, jourdonnais: 7, will: 6, paul: 6, lucky: 5, rose: 6, pedro: 6, jesse: 6, calamity: 6, johnny: 5, sam: 5, gringo: 5, sid: 5 };
      return best(opts, (m) => rank[m.char] + jitter() / 6);
    }
    case 'jesse': {
      const t = opts.filter((m) => m.a === 'from' && feel[m.target] > 0.1);
      return t.length ? best(t, (m) => feel[m.target] * 30 + (v.players[m.target].hand.length === 1 ? 6 : 0) + jitter()) : opts[0];
    }
    case 'pedro': return val(v.discard[v.discard.length - 1]) > 45 ? opts[1] : opts[0];
    case 'kit': return best(opts, (m) => -val(m.card, [...p.hand, ...q.cards]));
    case 'store': return best(opts, (m) => val(m.card, [...p.hand, m.card]));
    case 'claus': return best(opts, (m) => (feel[q.to] > 0 ? -1 : 0.6) * val(m.card));
    case 'lucky': return best(opts, (m) => { const c = CARDS[m.card]; return q.why === 'dynamite' ? +!(c.suit === 'S' && c.n <= 9) : +(c.suit === 'H'); });
    case 'shot': {
      const cards = opts.filter((m) => m.a === 'card');
      if (!cards.length || (rand() < lv.slip && p.hp > 2)) return opts[0];
      return best(cards, (m) => (kindOf(m.card) === 'missed' ? 10 : 0) - val(m.card) / 20);
    }
    case 'indians': case 'duel': {
      const cards = opts.filter((m) => m.a === 'card');
      if (!cards.length || (rand() < lv.slip && p.hp > 2)) return opts[0];
      // No point fighting a friend to the death.
      if (q.type === 'duel' && feel[q.src] < -0.4 && p.hp > 1) return opts[0];
      return best(cards, (m) => (kindOf(m.card) === 'bang' ? 10 : 0));
    }
    case 'dying': {
      const beer = opts.find((m) => m.a === 'card');
      if (beer) return beer;
      return canSid(v, me) ? { a: 'sid', cards: cheap(2) } : opts[0];
    }
    case 'discard': return { a: 'discard', cards: cheap(q.n) };
  }
  // The main part of the turn.
  const scored = opts.map((m) => ({ m, y: m.a === 'end' ? 0 : scorePlay(v, m, feel, lv) + jitter() }));
  if (canSid(v, me)) {
    const two = cheap(2), cost = two.reduce((a, c) => a + worth(v, c, feel, p.hand), 0);
    scored.push({ m: { a: 'sid', cards: two }, y: p.hp <= 1 ? 75 : cost < 70 || p.hand.length > p.hp + 1 ? 1 : -9 });
  }
  scored.sort((a, b) => b.y - a.y);
  const top = scored[0];
  // Drawing cards and putting up defences never needs a second thought.
  if (!lv.ahead || top.y >= 80 || ms <= 0) return top.m;
  const few = scored.filter((x) => x.y > top.y - 45 && x.y > -15).slice(0, 5);
  if (few.length < 2) return top.m;
  const odds = thinkAhead(v, few.map((x) => x.m), rand, ms, most);
  return few[best(few.map((_, i) => i), (i) => odds[i] + few[i].y * 0.0012)].m;
}
