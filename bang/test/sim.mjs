// Plays bot-only games and checks the table after every single decision.
//   node bang/test/sim.mjs [games]            rule check, all levels mixed
//   node bang/test/sim.mjs [games] levels     how often each level wins against the others
import { newGame, act, viewFor, legal, canSid, wins, aliveCount } from '../src/engine.js';
import { decide } from '../src/bots.js';
import { CHARS, KINDS, kindOf } from '../src/cards.js';

function check(s) {
  const seen = [...s.deck, ...s.discard];
  s.players.forEach((p) => seen.push(...p.hand, ...p.table));
  s.stack.forEach((f) => { if (f.k === 'kit' || f.k === 'store') seen.push(...f.cards); });
  if (seen.length !== 80 || new Set(seen).size !== 80) throw new Error('cards lost or doubled: ' + seen.length);
  s.players.forEach((p, i) => {
    if (p.char && p.max && p.hp > p.max) throw new Error('too much life');
    if (!s.winner && !p.alive && (p.hand.length || p.table.length)) throw new Error('knocked-out player holds cards');
    const k = p.table.map((c) => (KINDS[kindOf(c)].range ? 'weapon' : kindOf(c)));
    if (new Set(k).size !== k.length) throw new Error('same card twice in play, or two weapons');
  });
}
const N = +process.argv[2] || 2000, mode = process.argv[3];
export function playOut(seats, opts, seed, rand = Math.random, each = check) {
  const s = newGame(seats, opts, seed);
  let n = 0;
  while (!s.winner) {
    if (++n > 6000) throw new Error('game never ends, seed ' + seed);
    const seat = s.prompt.seats[0], v = viewFor(s, seat);
    if (JSON.stringify(legal(v, seat)) !== JSON.stringify(legal(s, seat)) || canSid(v, seat) !== canSid(s, seat)) throw new Error('view and state disagree');
    act(s, seat, decide(v, s.players[seat].bot, rand, mode === 'think' ? 350 : 0));
    each(s);
  }
  s.moves = n;
  return s;
}
if (process.argv[1]?.endsWith('sim.mjs')) {
  const L = ['easy', 'medium', 'hard'];
  const t0 = Date.now(), w = {}, lv = { easy: [0, 0], medium: [0, 0], hard: [0, 0] }, ch = {};
  let moves = 0, rounds = 0;
  for (let g = 0; g < N; g++) {
    const n = 4 + (g % 4);
    const seats = Array.from({ length: n }, (_, i) => ({ name: 'P' + i, bot: mode === 'levels' ? L[(Math.random() * 3) | 0] : mode && L.includes(mode) ? mode : L[(g + i) % 3] }));
    let s;
    try { s = playOut(seats, { pickTwo: g % 3 === 0, extras: g % 5 !== 0, autoPass: g % 7 !== 0 }, g * 7919); } catch (e) { console.error('seed', g * 7919, 'players', n); throw e; }
    moves += s.moves; rounds += s.round;
    (w[n] ??= { law: 0, outlaw: 0, renegade: 0 })[s.winner]++;
    s.players.forEach((p) => { const x = +wins(p.role, s.winner); lv[p.bot][0] += x; lv[p.bot][1]++; const c = (ch[p.char] ??= [0, 0]); c[0] += x; c[1]++; });
  }
  console.log(N, 'games ok,', Date.now() - t0, 'ms; decisions/game', (moves / N).toFixed(0), 'turns/game', (rounds / N).toFixed(0));
  for (const n in w) { const t = w[n].law + w[n].outlaw + w[n].renegade; console.log(n, 'players', Object.entries(w[n]).map(([k, x]) => `${k} ${(100 * x / t).toFixed(0)}%`).join('  ')); }
  for (const k in lv) if (lv[k][1]) console.log(k, 'win rate', (100 * lv[k][0] / lv[k][1]).toFixed(1) + '%');
  console.log(Object.keys(CHARS).map((c) => `${c} ${(100 * ch[c][0] / ch[c][1]).toFixed(0)}`).join(' '));
}
