// Tests for the eight later editions: new scoring modes, swap variants, gifts, flips and peeks.
const assert = require('assert');
const SW = require('../src/engine.js');
const C = id => SW.CARD_BY_ID[id];
const P = id => SW.POWER_BY_ID[id];
const T = (...ids) => ids.map(C);
let n = 0;
const ok = (name, fn) => { fn(); n++; };

// ---- scoring modes
ok('sum "or more" (18+ / 21+)', () => {
  assert.strictEqual(SW.tripleKind(T('red9', 'blue7', 'green2'), P('sb_sum18')), 'power');
  assert.strictEqual(SW.tripleKind(T('red9', 'blue7', 'green1'), P('sb_sum18')), null);
  assert.strictEqual(SW.tripleKind(T('red9', 'blue9', 'green9'), P('ir_sum21')), 'set');
  assert.strictEqual(SW.tripleKind(T('red9', 'blue8', 'green4'), P('ir_sum21')), 'power');
  assert.strictEqual(SW.tripleKind(T('red9', 'blue8', 'green3'), P('ir_sum21')), null);
});
ok('exact sums 7 / 10', () => {
  assert.strictEqual(SW.tripleKind(T('red1', 'blue2', 'green4'), P('jp_sum7')), 'power');
  assert.strictEqual(SW.tripleKind(T('red1', 'blue2', 'green5'), P('jp_sum7')), null);
  assert.strictEqual(SW.tripleKind(T('red2', 'blue3', 'green5'), P('ij_sum10')), 'power');
});
ok('two-colour trio (red or green / green or blue)', () => {
  assert.strictEqual(SW.tripleKind(T('red2', 'red5', 'red9'), P('pl_holly')), 'power');
  assert.strictEqual(SW.tripleKind(T('green2', 'green5', 'green9'), P('pl_holly')), 'power');
  assert.strictEqual(SW.tripleKind(T('red2', 'green5', 'green9'), P('pl_holly')), null);   // not mixed
  assert.strictEqual(SW.tripleKind(T('blue2', 'blue5', 'blue9'), P('fn_gb3')), 'power');
  assert.strictEqual(SW.tripleKind(T('red2', 'red5', 'red9'), P('fn_gb3')), null);
});
ok('number order (any colours)', () => {
  assert.strictEqual(SW.tripleKind(T('red4', 'blue5', 'green6'), P('sw_numrun')), 'power');
  assert.strictEqual(SW.tripleKind(T('red6', 'blue4', 'green5'), P('sw_numrun')), 'power');
  assert.strictEqual(SW.tripleKind(T('red4', 'blue5', 'green7'), P('sw_numrun')), null);
});
ok('number combos', () => {
  assert.strictEqual(SW.tripleKind(T('red1', 'blue6', 'green9'), P('sb_169')), 'power');
  assert.strictEqual(SW.tripleKind(T('red4', 'blue6', 'green8'), P('fn_468')), 'power');
  assert.strictEqual(SW.tripleKind(T('red1', 'blue3', 'green6'), P('md_136')), 'power');
  assert.strictEqual(SW.tripleKind(T('red2', 'blue4', 'green9'), P('ij_249')), 'power');
  assert.strictEqual(SW.tripleKind(T('red2', 'blue4', 'green8'), P('ij_249')), null);
});
ok('tri-colour and colour wilds from other editions', () => {
  assert.strictEqual(SW.tripleKind(T('blue2', 'yellow3', 'green9'), P('ij_bgy')), 'power');
  assert.strictEqual(SW.tripleKind(T('blue2', 'yellow3', 'red9'), P('ij_bgy')), null);
  // 5s = any COLOR: red4, red6 + a green 5 makes a red run
  assert.strictEqual(SW.tripleKind(T('red4', 'red6', 'green5'), P('md_fivecolor')), 'run');
  assert.strictEqual(SW.tripleKind(T('red4', 'red6', 'green5'), null), null);
  // red = any COLOR (Iron Man): red cards can join a blue run
  assert.strictEqual(SW.tripleKind(T('blue3', 'blue4', 'red5'), P('ir_redwild')), 'run');
  assert.strictEqual(SW.tripleKind(T('blue3', 'blue4', 'green5'), P('ir_redwild')), null);
});
ok('"any three cards" mode', () => {
  assert.strictEqual(SW.tripleKind(T('red1', 'blue5', 'green9'), { kind: 'score', mode: { type: 'any' } }), 'power');
});

// ---- swap variants
const mkState = (np, edition) => {
  const st = SW.newGame({ players: Array.from({ length: np }, (_, i) => ({ name: 'P' + i })), edition, seed: 21, first: 0 });
  st.players.forEach(p => { p.hand = []; p.tableau = []; p.powers = []; });
  st.mover = 0;
  return st;
};
ok('swap pairs: same number / higher / lower', () => {
  const st = mkState(2, 'indy');
  st.players[0].tableau = T('red5', 'blue2');
  st.players[1].tableau = T('green5', 'yellow7', 'purple1');
  const by = (power) => SW.swapPairs(st, 0, power).map(p => p.mine + '>' + p.theirs).sort();
  assert.deepStrictEqual(by({ by: 'number' }), ['red5>green5']);
  assert.deepStrictEqual(by({ by: 'higher' }), ['blue2>green5', 'blue2>yellow7', 'red5>yellow7']);
  assert.deepStrictEqual(by({ by: 'lower' }), ['blue2>purple1', 'red5>purple1']);
  assert.deepStrictEqual(by({}), []);   // no matching colours
  assert.strictEqual(SW.powerFeasibility(st, 0, P('ij_swaphigh')).ok, true);
  assert.strictEqual(SW.powerFeasibility(st, 0, P('ij_swap')).ok, false);
});

const scripted = over => Object.assign({
  choosePlay: (s, i) => s.players[i].hand[0].id, choosePower: () => null, chooseColor: () => 'red', chooseNumber: () => 1,
  chooseSwap: (s, i, pairs) => pairs[0], choosePassCard: (s, i, al) => (al || s.players[i].hand)[0].id,
  chooseDiscardPick: (s, i, pile) => pile[0].id, chooseTriple: () => 0,
  chooseDiscards: (s, i, k) => s.players[i].tableau.slice(0, k).map(c => c.id),
}, over || {});
const ids = a => a.map(c => c.id).sort();

(async () => {
  // swap higher: a real swap through runTurn
  let st = mkState(2, 'mando');
  st.center = P('md_swaphigh'); // blue
  st.players[0].hand = T('blue2'); st.players[0].tableau = T('red3');
  st.players[1].tableau = T('green8', 'yellow1'); st.deck = T('purple9');
  await SW.runTurn(st, [scripted({ choosePlay: () => 'blue2', choosePower: () => ({ id: 'md_swaphigh' }), chooseSwap: (s, i, pairs) => pairs.find(p => p.theirs === 'green8') }), scripted()]);
  assert.ok(st.players[0].tableau.some(c => c.id === 'green8') && st.players[1].tableau.some(c => c.id === 'red3')); n++;

  // Mystery Number: flip a 4 -> 4s in play become any number
  st = mkState(2, 'jurassic');
  st.center = P('jp_flipnum'); // yellow
  st.players[0].hand = T('yellow2'); st.players[0].tableau = T('red4', 'blue5');
  st.deck = T('green4', 'purple9'); // draw purple9... the human draws first: top is last
  st.deck = T('green4', 'red9');     // draw red9 into hand, flip green4
  let flips = [];
  await SW.runTurn(st, [scripted({ choosePlay: () => 'yellow2', choosePower: () => ({ id: 'jp_flipnum' }) }), scripted()], { event: (t, d) => { if (t === 'flip') flips.push(d.card.id); } });
  assert.deepStrictEqual(flips, ['green4']);
  // red4 (wild) + blue5 + yellow2: no set (2,5 differ... the 4 is wild so 2,5 differ) -> but make a set-able case below
  n++;
  st = mkState(2, 'jurassic');
  st.center = P('jp_flipnum');
  st.players[0].hand = T('yellow5'); st.players[0].tableau = T('red4', 'blue5');
  st.deck = T('green4', 'red9');
  await SW.runTurn(st, [scripted({ choosePlay: () => 'yellow5', choosePower: () => ({ id: 'jp_flipnum' }) }), scripted()]);
  assert.strictEqual(st.players[0].powers.length, 1); // 5, 5 and a wild 4 = a set of fives
  n++;
  // Mystery Color: flip a green -> green cards are any colour
  st = mkState(2, 'jurassic');
  st.center = P('jp_flipcolor'); // red
  st.players[0].hand = T('red6'); st.players[0].tableau = T('red4', 'green5');
  st.deck = T('green1', 'blue9');
  await SW.runTurn(st, [scripted({ choosePlay: () => 'red6', choosePower: () => ({ id: 'jp_flipcolor' }) }), scripted()]);
  assert.strictEqual(st.players[0].powers.length, 1); n++; // red 4-5-6 with the green 5 as red

  // Dig Deep: flip a card, then play any card from the discard pile (incl. the flipped one)
  st = mkState(2, 'fnaf');
  st.center = P('fn_digdeep'); // yellow
  st.players[0].hand = T('yellow2'); st.discard = T('red6'); st.deck = T('blue7', 'green9');
  let picked = null;
  await SW.runTurn(st, [scripted({ choosePlay: () => 'yellow2', choosePower: () => ({ id: 'fn_digdeep' }), chooseDiscardPick: (s, i, pile) => { picked = ids(pile); return 'blue7'; } }), scripted()]);
  assert.deepStrictEqual(picked, ['blue7', 'red6']);
  assert.ok(st.players[0].tableau.some(c => c.id === 'blue7')); n++;

  // Scare: a correct guess makes everyone else discard ANY card of their choice
  st = mkState(3, 'fnaf');
  st.center = P('fn_guesscolor'); // purple
  st.players[0].hand = T('purple2'); st.deck = T('blue4', 'red9');
  st.players[1].tableau = T('red1', 'green3'); st.players[2].tableau = T('yellow5');
  const given = [];
  await SW.runTurn(st, [scripted({ choosePlay: () => 'purple2', choosePower: () => ({ id: 'fn_guesscolor' }), chooseColor: () => 'blue' }),
    scripted({ chooseStrip: (s, i, c) => { given.push(c.slice()); return 'green3'; } }), scripted()]);
  assert.deepStrictEqual(given, [['red1', 'green3']]);
  assert.deepStrictEqual(ids(st.players[1].tableau), ['red1']);
  assert.strictEqual(st.players[2].tableau.length, 0);   // their only card
  assert.ok(st.discard.some(c => c.id === 'blue4')); n++;
  // ... a wrong guess does nothing
  st = mkState(3, 'fnaf');
  st.center = P('fn_guesscolor');
  st.players[0].hand = T('purple2'); st.deck = T('blue4', 'red9');
  st.players[1].tableau = T('red1'); st.players[2].tableau = T('yellow5');
  await SW.runTurn(st, [scripted({ choosePlay: () => 'purple2', choosePower: () => ({ id: 'fn_guesscolor' }), chooseColor: () => 'green' }), scripted(), scripted()]);
  assert.strictEqual(st.players[1].tableau.length, 1); assert.strictEqual(st.players[2].tableau.length, 1); n++;

  // Heavy Hitter: needs a 21+ triple; others discard
  st = mkState(2, 'ironman');
  st.center = P('ir_bigstrip'); // blue
  st.players[0].tableau = T('red9', 'green8'); st.players[0].hand = T('blue6');
  st.players[1].tableau = T('red1', 'green3'); st.deck = T('yellow2');
  assert.strictEqual(SW.powerFeasibility(st, 0, P('ir_bigstrip')).ok, false);   // 9+8 only two cards
  st.players[0].tableau.push(C('blue5'));  // 9+8+5 = 22
  assert.strictEqual(SW.powerFeasibility(st, 0, P('ir_bigstrip')).ok, true);
  await SW.runTurn(st, [scripted({ choosePlay: () => 'blue6', choosePower: () => ({ id: 'ir_bigstrip' }) }), scripted({ chooseStrip: () => 'red1' })]);
  assert.deepStrictEqual(ids(st.players[1].tableau), ['green3']); n++;

  // Trim and Draw: discard the 3 or the 8, then draw + play an extra card
  st = mkState(2, 'spongebob');
  st.center = P('sb_38'); // purple
  st.players[0].hand = T('purple2', 'red7'); st.players[0].tableau = T('green3', 'blue8');
  st.deck = T('yellow4', 'red9');
  assert.strictEqual(SW.powerFeasibility(st, 0, P('sb_38')).ok, true);
  let offered = null;
  await SW.runTurn(st, [scripted({ choosePlay: () => 'purple2', choosePower: () => ({ id: 'sb_38' }), chooseOwnDiscard: (s, i, c) => { offered = c.slice().sort(); return 'blue8'; }, chooseExtraPlay: () => 'yellow4' }), scripted()]);
  assert.deepStrictEqual(offered, ['blue8', 'green3']);
  assert.ok(!st.players[0].tableau.some(c => c.id === 'blue8') && st.players[0].tableau.some(c => c.id === 'yellow4')); n++;
  st.players[0].tableau = T('green3');
  assert.strictEqual(SW.powerFeasibility(st, 0, P('sb_38')).ok, false); n++;

  // Secret Santa: draw two, give a card from hand to another player
  st = mkState(2, 'peppermint');
  st.center = P('pl_secret'); // purple
  st.players[0].hand = T('purple2', 'red7'); st.deck = T('yellow4', 'green5', 'blue1'); // draws blue1, then green5 + yellow4 for the power
  await SW.runTurn(st, [scripted({ choosePlay: () => 'purple2', choosePower: () => ({ id: 'pl_secret' }), chooseGive: (s, i, req) => { assert.strictEqual(req.zone, 'hand'); assert.strictEqual(req.count, 1); return [{ id: 'red7', to: 1 }]; } }), scripted()]);
  assert.ok(st.players[1].hand.some(c => c.id === 'red7'));
  assert.strictEqual(st.players[0].hand.length, 3);  // 2 left + blue1 drawn at start + 2 drawn - 1 played - 1 given = 3
  n++;

  // Big Giveaway: give two cards in play, then ANY three cards score
  st = mkState(3, 'peppermint');
  st.center = P('pl_giveaway'); // blue
  st.players[0].hand = T('blue2'); st.players[0].tableau = T('red1', 'green5', 'yellow9', 'purple4');
  st.deck = T('red8');
  await SW.runTurn(st, [scripted({ choosePlay: () => 'blue2', choosePower: () => ({ id: 'pl_giveaway' }),
    chooseGive: () => [{ id: 'red1', to: 1 }, { id: 'purple4', to: 2 }] }), scripted(), scripted()]);
  assert.strictEqual(st.players[0].powers.length, 1);   // scored with the three left
  assert.ok(st.players[1].tableau.some(c => c.id === 'red1') && st.players[2].tableau.some(c => c.id === 'purple4')); n++;
  // illegal gifts are repaired (unknown card / unknown target)
  st = mkState(2, 'peppermint');
  st.center = P('pl_giveaway');
  st.players[0].hand = T('blue2'); st.players[0].tableau = T('red1', 'green5', 'yellow9');
  st.deck = T('red8');
  await SW.runTurn(st, [scripted({ choosePlay: () => 'blue2', choosePower: () => ({ id: 'pl_giveaway' }), chooseGive: () => [{ id: 'nope', to: 9 }] }), scripted()]);
  assert.strictEqual(st.players[1].tableau.length, 2); n++;

  // Pay It Forward: give one card in play, draw and play an extra card
  st = mkState(2, 'peppermint');
  st.center = P('pl_forward'); // purple
  st.players[0].hand = T('purple2'); st.players[0].tableau = T('red1'); st.deck = T('yellow4', 'green5');
  await SW.runTurn(st, [scripted({ choosePlay: () => 'purple2', choosePower: () => ({ id: 'pl_forward' }), chooseGive: () => [{ id: 'red1', to: 1 }], chooseExtraPlay: () => 'yellow4' }), scripted()]);
  assert.ok(st.players[1].tableau.some(c => c.id === 'red1'));
  assert.ok(st.players[0].tableau.some(c => c.id === 'yellow4') && st.players[0].tableau.some(c => c.id === 'purple2')); n++;

  // Mind Reader: a hit steals the card, and that player draws a replacement
  st = mkState(3, 'starwars');
  st.center = P('sw_peekcolor'); // yellow
  st.players[0].hand = T('yellow2'); st.players[1].hand = T('red7'); st.players[2].hand = T('blue3', 'blue4', 'blue5');
  st.deck = T('green1', 'green9');
  let tgt = null;
  await SW.runTurn(st, [scripted({ choosePlay: () => 'yellow2', choosePower: () => ({ id: 'sw_peekcolor' }), chooseTarget: (s, i, t) => { tgt = t.slice(); return 1; }, chooseColor: () => 'red' }), scripted(), scripted()]);
  assert.deepStrictEqual(tgt, [1, 2]);
  assert.ok(st.players[0].tableau.some(c => c.id === 'red7'));
  assert.strictEqual(st.players[1].hand.length, 1);   // took red7, drew a new card
  n++;
  // ...a miss changes nothing
  st = mkState(2, 'starwars');
  st.center = P('sw_peeknum');
  st.players[0].hand = T('purple2'); st.players[1].hand = T('red7'); st.deck = T('green1', 'green9');
  st.center = P('sw_peekcolor');   // purple is NOT sw_peekcolor's colour; give the player the power instead
  st.players[0].powers = [P('sw_peeknum')]; st.center = P('sw_blue3');
  st.mover = 0;
  await SW.runTurn(st, [scripted({ choosePlay: () => 'purple2', choosePower: () => ({ id: 'sw_peeknum' }), chooseNumber: () => 3 }), scripted()]);
  assert.strictEqual(st.players[0].tableau.length, 1);
  assert.deepStrictEqual(ids(st.players[1].hand), ['red7']); n++;

  // Sweep & sudden death: nothing left to flip must not crash
  st = mkState(2, 'mando');
  st.center = P('md_sweepcolor');
  st.players[0].hand = T('green2'); st.deck = []; st.discard = [];
  assert.strictEqual(SW.powerFeasibility(st, 0, P('md_sweepcolor')).ok, false); n++;

  // Pass the High/Low in Jurassic Park behave like Boba's
  st = mkState(2, 'jurassic');
  st.center = P('jp_passhigh');
  st.players[0].hand = T('purple1', 'blue9', 'green4'); st.deck = T('yellow5');
  st.players[1].hand = T('red2', 'green9', 'blue3');
  await SW.runTurn(st, [scripted({ choosePlay: () => 'purple1', choosePower: () => ({ id: 'jp_passhigh' }) }), scripted()]);
  assert.ok(st.players[0].hand.some(c => c.id === 'green9') && st.players[1].hand.some(c => c.id === 'blue9')); n++;

  console.log('edition 2 tests passed: ' + n);
})().catch(e => { console.error(e); process.exit(1); });
