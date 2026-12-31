// Rule tests: node --test bang/test/rules.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, act, legal, viewFor, distance, canSid } from '../src/engine.js';
import { decide, readRoles } from '../src/bots.js';
import { CARDS, CHARS, kindOf } from '../src/cards.js';

const C = (k, code) => CARDS.findIndex((c) => c.k === k && (!code || c.suit + c.rank === code));
const any = (k, n = 0) => CARDS.map((c, i) => (c.k === k ? i : -1)).filter((i) => i >= 0)[n];
/** A table mid-turn for seat 0. players: [role, char, hp, hand, table]. top: the next cards to come off the deck. */
function table(players, top = [], opts = {}) {
  const s = newGame(players.map((_, i) => ({ name: 'P' + i })), { extras: true, ...opts }, 1);
  const used = new Set(top);
  s.players = players.map(([role, char, hp, hand = [], tab = []], i) => {
    [...hand, ...tab].forEach((c) => { assert(!used.has(c), 'card used twice in test'); used.add(c); });
    return { name: 'P' + i, bot: null, role, shown: role === 'sheriff', char, choices: [], hp, max: CHARS[char].hp + (role === 'sheriff' ? 1 : 0), hand: hand.slice(), table: tab.slice(), alive: true };
  });
  s.deck = [...CARDS.map((_, i) => i).filter((c) => !used.has(c)), ...top.slice().reverse()];
  s.discard = []; s.log = []; s.bangs = 0; s.turn = 0; s.winner = null;
  s.stack = [{ k: 'turn', seat: 0, step: 'play' }];
  s.prompt = { type: 'play', seats: [0] };
  return s;
}
const play = (s, c, o = {}) => act(s, s.prompt.seats[0], { a: 'play', card: c, ...o });
const pass = (s) => act(s, s.prompt.seats[0], { a: 'pass' });
const card = (s, c) => act(s, s.prompt.seats[0], { a: 'card', card: c });
const end = (s) => act(s, s.prompt.seats[0], { a: 'end' });
const PLAIN = [['sheriff', 'willy', 5], ['outlaw', 'rose', 4], ['renegade', 'kit', 4], ['outlaw', 'sam', 4]];
const setup = (mod, top, opts) => { const p = PLAIN.map((x) => x.slice()); for (const i in mod) p[i] = mod[i]; return table(p, top, opts); };
const HEART = C('beer', 'H6'), CLUB = C('bang', 'C2'), SPADE5 = C('missed', 'S5'), DIA = C('bang', 'D2');

test('deck: 80 cards, right counts, no suit and rank repeated within a card name except Stagecoach', () => {
  assert.equal(CARDS.length, 80);
  const n = {}; CARDS.forEach((c) => { n[c.k] = (n[c.k] || 0) + 1; });
  assert.deepEqual(n, { bang: 25, missed: 12, beer: 6, panic: 4, cat: 4, duel: 3, indians: 2, store: 2, stage: 2, wells: 1, gatling: 1, saloon: 1, jail: 3, mustang: 2, barrel: 2, appaloosa: 1, dynamite: 1, volcanic: 2, schofield: 3, remington: 1, carabine: 1, winchester: 1 });
  assert.equal(new Set(CARDS.map((c) => c.k + c.suit + c.rank)).size, 79);
  assert.equal(Object.keys(CHARS).length, 19);
});
test('setup: roles, Sheriff bonus, hand size, wished-for role', () => {
  for (let i = 0; i < 60; i++) {
    const n = 4 + (i % 4), role = ['sheriff', 'outlaw', 'renegade'][i % 3];
    const s = newGame(Array.from({ length: n }, (_, j) => ({ name: 'x', role: j === 0 ? role : undefined })), { extras: i % 2 === 0 }, i);
    assert.equal(s.players[0].role, role);
    assert.equal(s.players.filter((p) => p.role === 'sheriff').length, 1);
    if (i % 2) assert(s.players.every((p) => !CHARS[p.char].extra));
    s.players.forEach((p) => assert.equal(p.max, CHARS[p.char].hp + (p.role === 'sheriff')));
    assert.equal(s.players[s.turn].role, 'sheriff');
  }
});
test('distance: seats, Mustang, Appaloosa, Paul, Rose, and gaps closing', () => {
  const s = table([['sheriff', 'willy', 5], ['outlaw', 'kit', 4], ['outlaw', 'paul', 3, [], [any('mustang')]], ['renegade', 'rose', 4, [], [any('appaloosa')]], ['deputy', 'sam', 4]]);
  assert.equal(distance(s, 0, 1), 1); assert.equal(distance(s, 0, 2), 4); assert.equal(distance(s, 3, 2), 1);
  assert.equal(distance(s, 3, 1), 1); assert.equal(distance(s, 1, 3), 2);
  s.players[1].alive = false;
  assert.equal(distance(s, 0, 2), 3);
});
test('BANG!: range, one per turn, Volcanic, Willy', () => {
  const b = [any('bang', 3), any('bang', 4), any('bang', 5)];
  let s = setup({ 0: ['sheriff', 'kit', 5, b.slice()] });
  assert.deepEqual([...new Set(legal(s, 0).filter((m) => m.card === b[0]).map((m) => m.target))], [1, 3]);
  play(s, b[0], { target: 1 }); assert.equal(s.players[1].hp, 3);
  assert(!legal(s, 0).some((m) => m.card === b[1]));
  s = setup({ 0: ['sheriff', 'kit', 5, [...b, any('volcanic')]] });
  play(s, b[0], { target: 1 }); play(s, any('volcanic')); play(s, b[1], { target: 1 }); play(s, b[2], { target: 1 });
  assert.equal(s.players[1].hp, 1);
  s = setup({ 0: ['sheriff', 'willy', 5, b.slice()] });
  play(s, b[0], { target: 1 }); play(s, b[1], { target: 1 }); assert.equal(s.players[1].hp, 2);
});
test('Missed!, Barrel and Jourdonnais; Slab needs two but not for Gatling', () => {
  const b = any('bang', 5), m1 = any('missed', 6), m2 = any('missed', 7);
  let s = setup({ 0: ['sheriff', 'kit', 5, [b]], 1: ['outlaw', 'rose', 4, [m1]] });
  play(s, b, { target: 1 }); assert.equal(s.prompt.type, 'shot'); card(s, m1); assert.equal(s.players[1].hp, 4);
  s = setup({ 0: ['sheriff', 'kit', 5, [b]], 1: ['outlaw', 'rose', 4, [], [any('barrel')]] }, [HEART]);
  play(s, b, { target: 1 }); assert.equal(s.players[1].hp, 4);
  s = setup({ 0: ['sheriff', 'kit', 5, [b]], 1: ['outlaw', 'jourdonnais', 4, [], [any('barrel')]] }, [CLUB, HEART]);
  play(s, b, { target: 1 }); assert.equal(s.players[1].hp, 4);
  s = setup({ 0: ['sheriff', 'slab', 5, [b]], 1: ['outlaw', 'rose', 4, [m1]] });
  play(s, b, { target: 1 }); assert.equal(s.players[1].hp, 3); assert.equal(s.players[1].hand.length, 1);
  s = setup({ 0: ['sheriff', 'slab', 5, [b]], 1: ['outlaw', 'rose', 4, [m1, m2]] });
  play(s, b, { target: 1 }); card(s, m1); card(s, m2); assert.equal(s.players[1].hp, 4);
  s = setup({ 0: ['sheriff', 'slab', 5, [b]], 1: ['outlaw', 'rose', 4, [m1], [any('barrel')]] }, [HEART]);
  play(s, b, { target: 1 }); assert.equal(s.prompt.need, 1); card(s, m1); assert.equal(s.players[1].hp, 4);
  s = setup({ 0: ['sheriff', 'slab', 5, [any('gatling')]], 1: ['outlaw', 'rose', 4, [m1]] });
  play(s, any('gatling')); card(s, m1); assert.equal(s.players[1].hp, 4); assert.equal(s.players[2].hp, 3); assert.equal(s.bangs, 0);
});
test('Indians! and Duel; Calamity swaps BANG! and Missed!', () => {
  const m1 = any('missed', 6), b = any('bang', 7);
  let s = setup({ 0: ['sheriff', 'kit', 5, [any('indians')]], 1: ['outlaw', 'calamity', 4, [m1]], 2: ['renegade', 'kit', 4, [any('missed', 8)], [any('barrel')]], 3: ['outlaw', 'sam', 4, [b]] });
  play(s, any('indians')); card(s, m1); assert.equal(s.prompt.seats[0], 3); card(s, b);
  assert.deepEqual(s.players.map((p) => p.hp), [5, 4, 3, 4]);
  s = setup({ 0: ['sheriff', 'gringo', 4, [any('duel'), any('beer')]], 2: ['renegade', 'kit', 4, [b, any('cat')]] });
  play(s, any('duel'), { target: 2 }); card(s, b);
  assert.equal(s.players[0].hp, 3); assert.equal(s.players[2].hand.length, 1, 'El Gringo takes nothing when he started the Duel');
  s = setup({ 0: ['sheriff', 'kit', 5, [any('duel'), any('cat')]], 1: ['outlaw', 'gringo', 3] });
  play(s, any('duel'), { target: 1 }); assert.equal(s.players[1].hp, 2); assert.deepEqual(s.players[1].hand, [any('cat')]);
});
test('Beer: cap, last gasp, useless with 2 players; Saloon', () => {
  const b = any('bang', 7);
  let s = setup({ 0: ['sheriff', 'kit', 4, [any('beer')]] });
  play(s, any('beer')); assert.equal(s.players[0].hp, 5);
  s = setup({ 0: ['sheriff', 'kit', 5, [any('beer')]] }); assert(!legal(s, 0).some((m) => m.a === 'play'));
  s = setup({ 0: ['sheriff', 'kit', 5, [b]], 1: ['outlaw', 'rose', 1, [any('beer')]] });
  play(s, b, { target: 1 }); assert.equal(s.prompt.type, 'dying'); card(s, any('beer')); assert.equal(s.players[1].hp, 1); assert(s.players[1].alive);
  s = setup({ 0: ['sheriff', 'kit', 5, [b]], 1: ['renegade', 'rose', 1, [any('beer')]] });
  s.players[2].alive = s.players[3].alive = false;
  play(s, b, { target: 1 }); assert.equal(s.winner, 'law');
  s = setup({ 0: ['sheriff', 'kit', 4, [any('saloon')]], 1: ['outlaw', 'rose', 2] });
  play(s, any('saloon')); assert.deepEqual(s.players.map((p) => p.hp), [5, 3, 4, 4]);
});
test('Panic! and Cat Balou: reach, and cards in play', () => {
  let s = setup({ 0: ['sheriff', 'kit', 5, [any('panic'), any('cat')]], 1: ['outlaw', 'rose', 4, [any('duel')], [any('barrel')]], 2: ['renegade', 'kit', 4, [any('duel', 1)]] });
  assert(!legal(s, 0).some((m) => m.card === any('panic') && m.target === 2));
  assert(legal(s, 0).some((m) => m.card === any('cat') && m.target === 2));
  play(s, any('panic'), { target: 1, take: any('barrel') }); assert(s.players[0].hand.includes(any('barrel')));
  play(s, any('cat'), { target: 2, take: 'hand' }); assert.equal(s.players[2].hand.length, 0);
});
test('Jail and Dynamite: Dynamite first, passing, exploding, Lucky Duke', () => {
  let s = setup({ 0: ['sheriff', 'kit', 5, [any('jail'), any('dynamite')]] }, [CLUB]);
  assert(!legal(s, 0).some((m) => m.target === 0));
  play(s, any('jail'), { target: 1 }); end(s) ;
  if (s.prompt.type === 'discard') act(s, 0, { a: 'discard', cards: s.players[0].hand.slice(0, s.prompt.n) });
  assert.equal(s.turn, 2); assert.equal(s.players[1].table.length, 0);
  s = setup({ 0: ['sheriff', 'kit', 5], 1: ['outlaw', 'rose', 4, [], [any('jail'), any('dynamite')]] }, [SPADE5, HEART]);
  end(s); assert.equal(s.players[1].hp, 1); assert.equal(s.turn, 1); assert.equal(s.prompt.type, 'play');
  s = setup({ 1: ['outlaw', 'rose', 4, [], [any('dynamite')]] }, [CLUB]);
  end(s); assert.equal(kindOf(s.players[2].table[0]), 'dynamite');
  s = setup({ 1: ['outlaw', 'lucky', 4, [], [any('dynamite')]] }, [SPADE5, CLUB]);
  end(s); assert.equal(s.prompt.type, 'lucky'); card(s, CLUB); assert.equal(s.players[1].hp, 4);
  s = setup({ 1: ['outlaw', 'rose', 3, [], [any('dynamite')]] }, [SPADE5]);
  end(s); assert(!s.players[1].alive); assert.equal(s.players[0].hand.length, 0, 'nobody is rewarded for Dynamite'); assert.equal(s.turn, 2);
});
test('knock-outs: reward, penalty, Vulture Sam', () => {
  const b = any('bang', 7);
  let s = setup({ 0: ['sheriff', 'kit', 5, [b]], 1: ['outlaw', 'rose', 1, [any('stage')], [any('mustang')]] });
  s.players[0].table.push(any('schofield')); s.deck.splice(s.deck.indexOf(any('schofield')), 1);
  play(s, b, { target: 1 }); assert.equal(s.players[0].hand.length, 3); assert.equal(s.players[3].hand.length, 2);
  s = table([['sheriff', 'kit', 5, [b, any('duel')], [any('barrel')]], ['deputy', 'rose', 1], ['renegade', 'kit', 4], ['outlaw', 'bart', 4], ['outlaw', 'suzy', 4, [any('cat')]]]);
  play(s, b, { target: 1 }); assert.equal(s.players[0].hand.length + s.players[0].table.length, 0);
});
test('who wins', () => {
  const b = any('bang', 7), go = (ps) => { const s = table(ps); play(s, b, { target: 1 }); return s.winner; };
  assert.equal(go([['outlaw', 'kit', 4, [b]], ['sheriff', 'rose', 1], ['renegade', 'bart', 4], ['outlaw', 'sam', 4]]), 'outlaw');
  assert.equal(go([['renegade', 'kit', 4, [b]], ['sheriff', 'rose', 1], ['deputy', 'bart', 4], ['deputy', 'sam', 4]]), 'outlaw');
  const s = table([['renegade', 'kit', 4, [b]], ['sheriff', 'rose', 1], ['outlaw', 'bart', 4], ['outlaw', 'sam', 4]]);
  s.players[2].alive = s.players[3].alive = false; play(s, b, { target: 1 }); assert.equal(s.winner, 'renegade');
});
test('characters who draw differently', () => {
  const next = (char, top, more = {}) => { const s = setup({ 1: ['outlaw', char, 4, more.hand || []], ...more.p }, top); if (more.pile) s.discard.push(...more.pile), more.pile.forEach((c) => { const i = s.deck.indexOf(c); if (i >= 0) s.deck.splice(i, 1); }); end(s); return s; };
  assert.equal(next('black', [CLUB, DIA]).players[1].hand.length, 3);
  assert.equal(next('black', [DIA, CLUB]).players[1].hand.length, 2);
  let s = next('kit', [CLUB, DIA, HEART]); assert.equal(s.prompt.type, 'kit'); card(s, CLUB); assert.deepEqual(s.players[1].hand, [DIA, HEART]); assert.equal(s.deck.at(-1), CLUB);
  assert.equal(viewFor(s, 0).log.find((e) => e.t === 'draw').cards, undefined);
  s = next('pedro', [], { pile: [any('gatling')] }); act(s, 1, { a: 'pile' }); assert(s.players[1].hand.includes(any('gatling')));
  s = next('jesse', [], { p: { 2: ['renegade', 'rose', 4, [any('gatling')]] } }); act(s, 1, { a: 'from', target: 2 }); assert(s.players[1].hand.includes(any('gatling'))); assert.equal(s.players[1].hand.length, 2);
  s = next('claus', []); assert.equal(s.players[1].hand.length, 5); for (let i = 0; i < 3; i++) card(s, s.prompt.cards[0]);
  assert.deepEqual(s.players.map((p) => p.hand.length), [1, 2, 1, 1]);
});
test('Bart, El Gringo, Suzy, Sid, Johnny, Uncle Will', () => {
  const b = any('bang', 7);
  let s = setup({ 0: ['sheriff', 'kit', 5, [b]], 1: ['outlaw', 'bart', 4] }); play(s, b, { target: 1 }); assert.equal(s.players[1].hand.length, 1);
  s = setup({ 0: ['sheriff', 'kit', 5, [b, any('duel')]], 1: ['outlaw', 'gringo', 3] }); play(s, b, { target: 1 }); assert.deepEqual(s.players[1].hand, [any('duel')]);
  s = setup({ 0: ['sheriff', 'suzy', 5, [b]] }); play(s, b, { target: 1 }); assert.equal(s.players[0].hand.length, 1);
  s = setup({ 0: ['sheriff', 'kit', 5, [any('duel'), any('bang', 9), any('bang', 10)]], 1: ['outlaw', 'suzy', 4, [b]] }, [DIA]);
  play(s, any('duel'), { target: 1 }); card(s, b); card(s, any('bang', 9)); assert.equal(s.players[1].hp, 3); assert.deepEqual(s.players[1].hand, [DIA], 'Suzy draws only after the Duel');
  s = setup({ 0: ['sheriff', 'sid', 3, [b, any('duel'), any('cat')]] }); assert(canSid(s, 0)); act(s, 0, { a: 'sid', cards: [b, any('duel')] }); assert.equal(s.players[0].hp, 4); assert(!canSid(s, 0));
  s = setup({ 0: ['sheriff', 'kit', 5, [b]], 1: ['outlaw', 'sid', 1, [any('duel'), any('cat')]] }); play(s, b, { target: 1 }); act(s, 1, { a: 'sid', cards: [any('duel'), any('cat')] }); assert(s.players[1].alive); assert.equal(s.players[1].hp, 1);
  s = setup({ 0: ['sheriff', 'johnny', 5, [any('mustang')]], 1: ['outlaw', 'rose', 4, [], [any('mustang', 1), any('barrel')]] }); play(s, any('mustang')); assert.equal(s.players[1].table.length, 1); assert.equal(s.players[0].table.length, 1);
  s = setup({ 0: ['sheriff', 'will', 5, [b, any('beer')]] }); play(s, any('beer'), { as: 'store' }); assert.equal(s.prompt.cards.length, 4); while (s.prompt.type === 'store') card(s, s.prompt.cards[0]);
  assert.equal(s.players[0].hand.length, 2); assert(!legal(s, 0).some((m) => m.as));
});
test('discard down to life, and bad moves are refused', () => {
  const s = setup({ 0: ['sheriff', 'kit', 1, [any('duel'), any('cat'), any('jail')]] });
  end(s); assert.equal(s.prompt.n, 2);
  assert.throws(() => act(s, 0, { a: 'discard', cards: [any('duel')] })); assert.throws(() => act(s, 0, { a: 'discard', cards: [any('duel'), any('duel')] })); assert.throws(() => act(s, 1, { a: 'end' }));
  act(s, 0, { a: 'discard', cards: [any('duel'), any('cat')] }); assert.equal(s.turn, 1);
});
test('views hide what they should, and bots read behaviour', () => {
  const s = newGame(Array.from({ length: 6 }, () => ({ name: 'x' })), {}, 9), me = (s.turn + 1) % 6, v = viewFor(s, me);
  v.players.forEach((p, i) => { if (i !== me) { assert(p.hand.every((c) => c === null)); assert(p.role === null || p.role === 'sheriff'); } });
  assert.equal(typeof v.deck, 'number'); assert(!('stack' in v)); assert(!('rng' in v));
  const t = setup({}), before = readRoles(viewFor(t, 0))[1].outlaw;
  t.log.push({ t: 'play', seat: 1, target: 0, as: 'bang' });
  assert(readRoles(viewFor(t, 0))[1].outlaw > before);
});
