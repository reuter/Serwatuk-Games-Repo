/* Something Wild! - rules engine (Spider-Man, Baby Groot and Boba Fett editions).
   Pure logic, no DOM. Works in browsers (global SW) and Node (require). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SW = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const RULES = { HAND: 3, MAX_TABLEAU: 5, WIN: 3 };
  const COLORS = ['red', 'blue', 'green', 'yellow', 'purple'];
  const COLOR_LABEL = { red: 'Red', blue: 'Blue', green: 'Green', yellow: 'Yellow', purple: 'Purple' };

  /* ---- Editions & Power cards ---------------------------------------------
     Every edition (Spider-Man, Baby Groot, Boba Fett...) uses the same 45 character cards;
     only the ten Power cards and the little figure (the "Mover") change.
     Each edition has 10 Powers, 2 per colour. The rulebooks list the 10 effects but the colour of
     each Power card is only visible on the physical cards, so wherever the rulebook doesn't show it
     the colour below is an ASSUMPTION - edit the `color` fields to match your cards.

     Power kinds:
       wild        wild:{by:'color'|'num', value, as:'num'|'color'}  cards in play count as any number / any colour
       score       mode:{type:'color3'|'nums'|'sum'|'colors', ...}    an extra way to score three cards
       guess       guess:'color'|'number'                             guess the top card of the deck, play it if right
       strip       by:'color'|'number'                                flip the top card; everyone else discards a match
       swap                                                           swap one of your cards with a same-colour card
       discardplay cond:{num}|{color}                                 play a card from the discard pile
       extra       cond:{num}                                         draw and play an extra card
       pass        pick:'any'|'high'|'low'                            everyone passes a card to the previous player */
  const P = (id, color, name, kind, extra, text) => Object.assign({ id, color, name, kind, text }, extra);
  const SPIDERMAN_POWERS = [
    P('blue3', 'blue', 'Blue Trio', 'score', { mode: { type: 'color3', color: 'blue' } }, 'With three BLUE cards in play, you may score with them.'),
    P('red3', 'red', 'Red Trio', 'score', { mode: { type: 'color3', color: 'red' } }, 'With three RED cards in play, you may score with them.'),
    P('n268', 'green', '2-6-8', 'score', { mode: { type: 'nums', nums: [2, 6, 8] } }, 'With a 2, a 6 and an 8 in play, you may score with them.'),
    P('redwild', 'red', 'Red Is Wild', 'wild', { wild: { by: 'color', value: 'red', as: 'num' } }, 'Treat RED cards in play as any NUMBER.'),
    P('threewild', 'blue', 'Threes Wild', 'wild', { wild: { by: 'num', value: 3, as: 'num' } }, 'Treat 3s in play as any NUMBER.'),
    P('guesscolor', 'purple', 'Guess a Color', 'guess', { guess: 'color' }, 'Guess a COLOR. Discard the top card of the deck. If it matches, play the card.'),
    P('guessnum', 'purple', 'Guess a Number', 'guess', { guess: 'number' }, 'Guess a NUMBER. Discard the top card of the deck. If it matches, play the card.'),
    P('swap', 'yellow', 'Swap', 'swap', {}, 'Swap a card in play with another player’s card of the same COLOR.'),
    P('seven', 'yellow', 'Lucky Sevens', 'discardplay', { cond: { num: 7 } }, 'If you have any 7s in play, play a card from the discard pile.'),
    P('pass', 'green', 'Pass It On', 'pass', { pick: 'any' }, 'All players pass a card from their hand to the previous player.'),
  ];
  const GROOT_POWERS = [
    P('g_sweepcolor', 'red', 'Color Sweep', 'strip', { by: 'color' }, 'Discard the top card of the deck. All other players discard a card in play that matches that card’s COLOR, if possible.'),
    P('g_sweepnum', 'green', 'Number Sweep', 'strip', { by: 'number' }, 'Discard the top card of the deck. All other players discard a card in play that matches that card’s NUMBER, if possible.'),
    P('g_ninewild', 'yellow', 'Nines Are Wild', 'wild', { wild: { by: 'num', value: 9, as: 'color' } }, 'Treat 9s in play as any COLOR.'),
    P('g_greenwild', 'green', 'Green Is Wild', 'wild', { wild: { by: 'color', value: 'green', as: 'num' } }, 'Treat GREEN cards in play as any NUMBER.'),
    P('g_purple', 'purple', 'Second Chance', 'discardplay', { cond: { color: 'purple' } }, 'If you have any PURPLE cards in play, play a card from the discard pile.'),
    P('g_twos', 'blue', 'Double Time', 'extra', { cond: { num: 2 } }, 'If you have any 2s in play, draw and play an extra card.'),
    P('g_red3', 'red', 'Red Trio', 'score', { mode: { type: 'color3', color: 'red' } }, 'With three RED cards in play, you may score with them.'),
    P('g_358', 'blue', '3-5-8', 'score', { mode: { type: 'nums', nums: [3, 5, 8] } }, 'With a 3, a 5 and an 8 in play, you may score with them.'),
    P('g_sum12', 'yellow', 'Twelve Exactly', 'score', { mode: { type: 'sum', total: 12 } }, 'With three cards in play that total exactly 12, you may score with them.'),
    P('g_pass', 'purple', 'Pass It On', 'pass', { pick: 'any' }, 'All players pass a card from their hand to the previous player.'),
  ];
  const BOBA_POWERS = [
    P('b_bluewild', 'blue', 'Blue Is Wild', 'wild', { wild: { by: 'color', value: 'blue', as: 'num' } }, 'Treat BLUE cards in play as any NUMBER.'),
    P('b_greenwild', 'green', 'Green Chameleon', 'wild', { wild: { by: 'color', value: 'green', as: 'color' } }, 'Treat GREEN cards in play as any COLOR.'),
    P('b_oneswild', 'yellow', 'Ones Are Wild', 'wild', { wild: { by: 'num', value: 1, as: 'num' } }, 'Treat 1s in play as any NUMBER.'),
    P('b_swap', 'purple', 'Swap', 'swap', {}, 'Swap one of your cards in play with another player’s card of the same COLOR.'),
    P('b_sixes', 'blue', 'Sixes Bonus', 'extra', { cond: { num: 6 } }, 'If you have any 6s in play, draw and play an extra card.'),
    P('b_sum16', 'green', 'Sweet Sixteen', 'score', { mode: { type: 'sum', total: 16 } }, 'With three cards in play that total exactly 16, you may score with them.'),
    P('b_yellow3', 'yellow', 'Yellow Trio', 'score', { mode: { type: 'color3', color: 'yellow' } }, 'With three YELLOW cards in play, you may score with them.'),
    P('b_bgr', 'red', 'Tri-Color', 'score', { mode: { type: 'colors', colors: ['blue', 'green', 'red'] } }, 'With a BLUE, a GREEN and a RED card in play, you may score with them.'),
    P('b_passhigh', 'red', 'Pass the High', 'pass', { pick: 'high' }, 'All players pass the highest-numbered card from their hand to the previous player.'),
    P('b_passlow', 'purple', 'Pass the Low', 'pass', { pick: 'low' }, 'All players pass the lowest-numbered card from their hand to the previous player.'),
  ];
  const IRONMAN_POWERS = [
    P('ir_ninewild', 'purple', 'Nines Are Wild', 'wild', { wild: { by: 'num', value: 9, as: 'num' } }, 'Treat 9s in play as any NUMBER.'),
    P('ir_sevenwild', 'green', 'Sevens Are Wild', 'wild', { wild: { by: 'num', value: 7, as: 'num' } }, 'Treat 7s in play as any NUMBER.'),
    P('ir_redwild', 'red', 'Red Is Wild', 'wild', { wild: { by: 'color', value: 'red', as: 'color' } }, 'Treat RED cards in play as any COLOR.'),
    P('ir_swap', 'yellow', 'Swap', 'swap', { by: 'color' }, 'Swap a card in play with another player’s card of the same COLOR.'),
    P('ir_yellow3', 'yellow', 'Yellow Trio', 'score', { mode: { type: 'color3', color: 'yellow' } }, 'With three YELLOW cards in play, you may score with them.'),
    P('ir_358', 'blue', '3-5-8', 'score', { mode: { type: 'nums', nums: [3, 5, 8] } }, 'With a 3, a 5 and an 8 in play, you may score with them.'),
    P('ir_sum21', 'red', 'Twenty-One Plus', 'score', { mode: { type: 'sum', min: 21 } }, 'With three cards in play that total 21 or more, you may score with them.'),
    P('ir_bigstrip', 'blue', 'Heavy Hitter', 'bigstrip', { min: 21 }, 'If you have three cards in play that total 21 or more, all other players discard a card in play.'),
    P('ir_ones', 'purple', 'Ones Bonus', 'extra', { cond: { num: 1 } }, 'If you have any 1s in play, draw and play an extra card.'),
    P('ir_sixes', 'green', 'Sixes Bonus', 'extra', { cond: { num: 6 } }, 'If you have any 6s in play, draw and play an extra card.'),
  ];
  const STARWARS_POWERS = [
    P('sw_blue3', 'blue', 'Blue Trio', 'score', { mode: { type: 'color3', color: 'blue' } }, 'With three BLUE cards in play, you may score with them.'),
    P('sw_red3', 'red', 'Red Trio', 'score', { mode: { type: 'color3', color: 'red' } }, 'With three RED cards in play, you may score with them.'),
    P('sw_numrun', 'green', 'Number Order', 'score', { mode: { type: 'numrun' } }, 'With three cards in number order in play (any colors), you may score with them.'),
    P('sw_guesscolor', 'purple', 'Guess a Color', 'guess', { guess: 'color', on: 'play' }, 'Guess a COLOR. Discard the top card of the deck. If it matches, play the card.'),
    P('sw_seven', 'red', 'Sevens Bonus', 'extra', { cond: { num: 7 } }, 'If you have any 7s in play, draw and play an extra card.'),
    P('sw_three', 'blue', 'Threes Bonus', 'extra', { cond: { num: 3 } }, 'If you have any 3s in play, draw and play an extra card.'),
    P('sw_fourwild', 'yellow', 'Fours Are Wild', 'wild', { wild: { by: 'num', value: 4, as: 'num' } }, 'Treat 4s in play as any NUMBER.'),
    P('sw_greenwild', 'green', 'Green Is Wild', 'wild', { wild: { by: 'color', value: 'green', as: 'color' } }, 'Treat GREEN cards in play as any COLOR.'),
    P('sw_peeknum', 'purple', 'Mind Reader #', 'peek', { guess: 'number' }, 'Guess a NUMBER. Look at a random card from another player’s hand. If it matches, take the card and play it. That player draws a new card.'),
    P('sw_peekcolor', 'yellow', 'Mind Reader', 'peek', { guess: 'color' }, 'Guess a COLOR. Look at a random card from another player’s hand. If it matches, take the card and play it. That player draws a new card.'),
  ];
  const MANDO_POWERS = [
    P('md_purple3', 'purple', 'Purple Trio', 'score', { mode: { type: 'color3', color: 'purple' } }, 'With three PURPLE cards in play, you may score with them.'),
    P('md_136', 'red', '1-3-6', 'score', { mode: { type: 'nums', nums: [1, 3, 6] } }, 'With a 1, a 3 and a 6 in play, you may score with them.'),
    P('md_swaphigh', 'blue', 'Swap Up', 'swap', { by: 'higher' }, 'Swap one of your cards in play with another player’s higher-numbered card.'),
    P('md_swaplow', 'yellow', 'Swap Down', 'swap', { by: 'lower' }, 'Swap one of your cards in play with another player’s lower-numbered card.'),
    P('md_ones', 'green', 'Ones Revival', 'discardplay', { cond: { num: 1 } }, 'If you have any 1s in play, play a card from the discard pile.'),
    P('md_nines', 'purple', 'Nines Revival', 'discardplay', { cond: { num: 9 } }, 'If you have any 9s in play, play a card from the discard pile.'),
    P('md_fivenum', 'red', 'Fives Are Wild', 'wild', { wild: { by: 'num', value: 5, as: 'num' } }, 'Treat 5s in play as any NUMBER.'),
    P('md_fivecolor', 'blue', 'Fives Are Colorful', 'wild', { wild: { by: 'num', value: 5, as: 'color' } }, 'Treat 5s in play as any COLOR.'),
    P('md_sweepcolor', 'green', 'Color Sweep', 'strip', { by: 'color' }, 'Discard the top card of the deck. All other players discard a card in play that matches that card’s COLOR, if possible.'),
    P('md_sweepnum', 'yellow', 'Number Sweep', 'strip', { by: 'number' }, 'Discard the top card of the deck. All other players discard a card in play that matches that card’s NUMBER, if possible.'),
  ];
  const INDY_POWERS = [
    P('ij_249', 'red', '2-4-9', 'score', { mode: { type: 'nums', nums: [2, 4, 9] } }, 'With a 2, a 4 and a 9 in play, you may score with them.'),
    P('ij_bgy', 'blue', 'Tri-Color', 'score', { mode: { type: 'colors', colors: ['blue', 'yellow', 'green'] } }, 'With a BLUE, a YELLOW and a GREEN card in play, you may score with them.'),
    P('ij_sum10', 'green', 'Ten Exactly', 'score', { mode: { type: 'sum', total: 10 } }, 'With three cards in play that total exactly 10, you may score with them.'),
    P('ij_swap', 'yellow', 'Swap', 'swap', { by: 'color' }, 'Swap one of your cards in play with another player’s card of the same COLOR.'),
    P('ij_swaphigh', 'purple', 'Swap Up', 'swap', { by: 'higher' }, 'Swap one of your cards in play with another player’s higher-numbered card.'),
    P('ij_swaplow', 'red', 'Swap Down', 'swap', { by: 'lower' }, 'Swap one of your cards in play with another player’s lower-numbered card.'),
    P('ij_sixwild', 'blue', 'Sixes Are Colorful', 'wild', { wild: { by: 'num', value: 6, as: 'color' } }, 'Treat 6s in play as any COLOR.'),
    P('ij_threewild', 'green', 'Threes Are Wild', 'wild', { wild: { by: 'num', value: 3, as: 'num' } }, 'Treat 3s in play as any NUMBER.'),
    P('ij_fives', 'yellow', 'Fives Bonus', 'extra', { cond: { num: 5 } }, 'If you have any 5s in play, draw and play an extra card.'),
    P('ij_fours', 'purple', 'Fours Revival', 'discardplay', { cond: { num: 4 } }, 'If you have any 4s in play, play a card from the discard pile.'),
  ];
  const JURASSIC_POWERS = [
    P('jp_ones', 'red', 'Ones Bonus', 'extra', { cond: { num: 1 } }, 'If you have any 1s in play, draw and play an extra card.'),
    P('jp_eights', 'blue', 'Eights Bonus', 'extra', { cond: { num: 8 } }, 'If you have any 8s in play, draw and play an extra card.'),
    P('jp_sum7', 'purple', 'Seven Exactly', 'score', { mode: { type: 'sum', total: 7 } }, 'With three cards in play that total exactly 7, you may score with them.'),
    P('jp_gb3', 'green', 'Green or Blue Trio', 'score', { mode: { type: 'color3', color: ['green', 'blue'] } }, 'With three GREEN cards or three BLUE cards in play, you may score with them.'),
    P('jp_yellowwild', 'yellow', 'Yellow Is Wild', 'wild', { wild: { by: 'color', value: 'yellow', as: 'num' } }, 'Treat YELLOW cards in play as any NUMBER.'),
    P('jp_bluewild', 'blue', 'Blue Is Colorful', 'wild', { wild: { by: 'color', value: 'blue', as: 'color' } }, 'Treat BLUE cards in play as any COLOR.'),
    P('jp_flipnum', 'yellow', 'Mystery Number', 'flipwild', { flip: 'number' }, 'Discard the top card of the deck. Treat cards of this NUMBER in play as any NUMBER.'),
    P('jp_flipcolor', 'red', 'Mystery Color', 'flipwild', { flip: 'color' }, 'Discard the top card of the deck. Treat cards of this COLOR in play as any COLOR.'),
    P('jp_passlow', 'green', 'Pass the Low', 'pass', { pick: 'low' }, 'All players pass a lowest-numbered card from their hand to the previous player.'),
    P('jp_passhigh', 'purple', 'Pass the High', 'pass', { pick: 'high' }, 'All players pass a highest-numbered card from their hand to the previous player.'),
  ];
  const SPONGE_POWERS = [
    P('sb_oneswild', 'red', 'Ones Are Wild', 'wild', { wild: { by: 'num', value: 1, as: 'num' } }, 'Treat 1s in play as any NUMBER.'),
    P('sb_greenwild', 'green', 'Green Is Wild', 'wild', { wild: { by: 'color', value: 'green', as: 'num' } }, 'Treat GREEN cards in play as any NUMBER.'),
    P('sb_yellowwild', 'yellow', 'Yellow Is Colorful', 'wild', { wild: { by: 'color', value: 'yellow', as: 'color' } }, 'Treat YELLOW cards in play as any COLOR.'),
    P('sb_pass', 'green', 'Pass It On', 'pass', { pick: 'any' }, 'All players pass a card from their hand to the previous player.'),
    P('sb_yellow3', 'yellow', 'Yellow Trio', 'score', { mode: { type: 'color3', color: 'yellow' } }, 'With three YELLOW cards in play, you may score with them.'),
    P('sb_sum18', 'blue', 'Eighteen Plus', 'score', { mode: { type: 'sum', min: 18 } }, 'With three cards in play that total 18 or more, you may score with them.'),
    P('sb_169', 'purple', '1-6-9', 'score', { mode: { type: 'nums', nums: [1, 6, 9] } }, 'With a 1, a 6 and a 9 in play, you may score with them.'),
    P('sb_38', 'purple', 'Trim and Draw', 'dropextra', { nums: [3, 8] }, 'If you have a 3 and an 8 in play, discard one of them. Draw and play an extra card.'),
    P('sb_swaplow', 'red', 'Swap Down', 'swap', { by: 'lower' }, 'Swap one of your cards in play with another player’s lower-numbered card.'),
    P('sb_swaphigh', 'blue', 'Swap Up', 'swap', { by: 'higher' }, 'Swap one of your cards in play with another player’s higher-numbered card.'),
  ];
  const FNAF_POWERS = [
    P('fn_guesscolor', 'purple', 'Color Scare', 'guess', { guess: 'color', on: 'strip' }, 'Guess a COLOR. Discard the top card of the deck. If it matches, all other players discard a card in play.'),
    P('fn_guessnum', 'purple', 'Number Scare', 'guess', { guess: 'number', on: 'strip' }, 'Guess a NUMBER. Discard the top card of the deck. If it matches, all other players discard a card in play.'),
    P('fn_sweepcolor', 'blue', 'Color Sweep', 'strip', { by: 'color' }, 'Discard the top card of the deck. All other players discard a card in play that matches that card’s COLOR, if possible.'),
    P('fn_digdeep', 'yellow', 'Dig Deep', 'flipplay', {}, 'Discard the top card of the deck. Play a card from the discard pile.'),
    P('fn_red', 'red', 'Red Revival', 'discardplay', { cond: { color: 'red' } }, 'If you have any RED cards in play, play a card from the discard pile.'),
    P('fn_gb3', 'green', 'Green or Blue Trio', 'score', { mode: { type: 'color3', color: ['green', 'blue'] } }, 'With three GREEN cards or three BLUE cards in play, you may score with them.'),
    P('fn_twowild', 'red', 'Twos Are Wild', 'wild', { wild: { by: 'num', value: 2, as: 'num' } }, 'Treat 2s in play as any NUMBER.'),
    P('fn_ninewild', 'green', 'Nines Are Wild', 'wild', { wild: { by: 'num', value: 9, as: 'num' } }, 'Treat 9s in play as any NUMBER.'),
    P('fn_159', 'yellow', '1-5-9', 'score', { mode: { type: 'nums', nums: [1, 5, 9] } }, 'With a 1, a 5 and a 9 in play, you may score with them.'),
    P('fn_468', 'blue', '4-6-8', 'score', { mode: { type: 'nums', nums: [4, 6, 8] } }, 'With a 4, a 6 and an 8 in play, you may score with them.'),
  ];
  const PEPPERMINT_POWERS = [
    P('pl_secret', 'purple', 'Secret Santa', 'drawgive', {}, 'Draw two cards. Give a card in your hand to another player.'),
    P('pl_swap', 'yellow', 'Swap', 'swap', { by: 'color' }, 'Swap one of your cards in play with another player’s card of the same COLOR.'),
    P('pl_holly', 'red', 'Holly Trio', 'score', { mode: { type: 'color3', color: ['red', 'green'] } }, 'With three RED cards or three GREEN cards in play, you may score with them.'),
    P('pl_greenwild', 'green', 'Green Is Colorful', 'wild', { wild: { by: 'color', value: 'green', as: 'color' } }, 'Treat GREEN cards in play as any COLOR.'),
    P('pl_giveaway', 'blue', 'Big Giveaway', 'give2', {}, 'Give two of your cards in play to other player(s). You may score with any three cards.'),
    P('pl_numswap', 'blue', 'Number Swap', 'swap', { by: 'number' }, 'Swap one of your cards in play with another player’s card of the same NUMBER.'),
    P('pl_sum12', 'yellow', 'Twelve Exactly', 'score', { mode: { type: 'sum', total: 12 } }, 'With three cards in play that total exactly 12, you may score with them.'),
    P('pl_twowild', 'red', 'Twos Are Colorful', 'wild', { wild: { by: 'num', value: 2, as: 'color' } }, 'Treat 2s in play as any COLOR.'),
    P('pl_forward', 'purple', 'Pay It Forward', 'giveextra', {}, 'Give one of your cards in play to another player. Draw a card. Play an extra card.'),
    P('pl_ninewild', 'green', 'Nines Are Wild', 'wild', { wild: { by: 'num', value: 9, as: 'num' } }, 'Treat 9s in play as any NUMBER.'),
  ];
  const EDITIONS = {
    spiderman: { id: 'spiderman', name: 'Spider-Man', blurb: 'Swing for sets and runs. Guess, swap and pass.', moverWord: 'Mover', powers: SPIDERMAN_POWERS },
    groot: { id: 'groot', name: 'Baby Groot', blurb: 'Sweep rivals’ cards and bend colors.', moverWord: 'Mover', powers: GROOT_POWERS },
    boba: { id: 'boba', name: 'Boba Fett', blurb: 'Wild colors, swaps and sneaky passes.', moverWord: 'Figure', powers: BOBA_POWERS },
    ironman: { id: 'ironman', name: 'Iron Man', blurb: 'Big totals, wild numbers and extra plays.', moverWord: 'Mover', powers: IRONMAN_POWERS },
    starwars: { id: 'starwars', name: 'Star Wars', blurb: 'Number order scoring and mind-reading guesses.', moverWord: 'Figure', powers: STARWARS_POWERS },
    mando: { id: 'mando', name: 'The Mandalorian', blurb: 'Swap up or down, and sweep the table.', moverWord: 'Figure', powers: MANDO_POWERS },
    indy: { id: 'indy', name: 'Indiana Jones', blurb: 'Swap higher or lower, dig through the discards.', moverWord: 'Figure', powers: INDY_POWERS },
    jurassic: { id: 'jurassic', name: 'Jurassic Park', blurb: 'Mystery wilds and high/low passes.', moverWord: 'Figure', powers: JURASSIC_POWERS },
    spongebob: { id: 'spongebob', name: 'SpongeBob', blurb: 'Big totals, wild yellows and trade-ups.', moverWord: 'Figure', powers: SPONGE_POWERS },
    fnaf: { id: 'fnaf', name: 'Five Nights at Freddy’s', blurb: 'Spooky guesses that wipe the table.', moverWord: 'Figure', powers: FNAF_POWERS },
    peppermint: { id: 'peppermint', name: 'Peppermint Lane', blurb: 'Holiday gifts: give cards away, then score.', moverWord: 'Figure', powers: PEPPERMINT_POWERS },
  };
  const EDITION_LIST = ['spiderman', 'groot', 'boba', 'ironman', 'starwars', 'mando', 'indy', 'jurassic', 'spongebob', 'fnaf', 'peppermint'].map(k => EDITIONS[k]);
  const POWERS = SPIDERMAN_POWERS; // default edition (kept for older callers)
  const ALL_POWERS = EDITION_LIST.reduce((a, e) => a.concat(e.powers), []);
  const POWER_BY_ID = {};
  ALL_POWERS.forEach(p => (POWER_BY_ID[p.id] = p));
  const editionOf = state => EDITIONS[(state && state.edition) || 'spiderman'];

  /* ---- Cards ------------------------------------------------------------ */
  const ALL_CARDS = [];
  COLORS.forEach(color => { for (let n = 1; n <= 9; n++) ALL_CARDS.push({ id: color + n, color, num: n }); });
  const CARD_BY_ID = {};
  ALL_CARDS.forEach(c => (CARD_BY_ID[c.id] = c));
  const cardName = c => COLOR_LABEL[c.color] + ' ' + c.num;
  const hasMoverSymbol = c => c.num === 1; // the five 1s carry the "take a mover" symbol

  /* ---- Utilities -------------------------------------------------------- */
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(arr, rng) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }
  function combos3(arr) {
    const out = [];
    for (let i = 0; i < arr.length; i++)
      for (let j = i + 1; j < arr.length; j++)
        for (let k = j + 1; k < arr.length; k++) out.push([arr[i], arr[j], arr[k]]);
    return out;
  }
  function removeById(arr, id) {
    const i = arr.findIndex(c => c.id === id);
    if (i < 0) throw new Error('card not found: ' + id);
    return arr.splice(i, 1)[0];
  }

  /* ---- Scoring logic ----------------------------------------------------- */
  const NEVER = () => false;
  /** Which cards in play does this Power make wild? { num: fn, col: fn } */
  function wildFns(power) {
    const out = { num: NEVER, col: NEVER };
    if (power && power.kind === 'wild') {
      const w = power.wild;
      const f = w.by === 'color' ? c => c.color === w.value : c => c.num === w.value;
      out[w.as === 'color' ? 'col' : 'num'] = f;
    }
    return out;
  }
  function isSet(cards, wn) {
    wn = wn || NEVER;
    const nums = new Set();
    for (const c of cards) if (!wn(c)) nums.add(c.num);
    return nums.size <= 1;
  }
  function isRun(cards, wn, wc) {
    wn = wn || NEVER; wc = wc || NEVER;
    const cols = new Set(cards.filter(c => !wc(c)).map(c => c.color));
    if (cols.size > 1) return false;
    const fixed = cards.filter(c => !wn(c)).map(c => c.num);
    if (new Set(fixed).size !== fixed.length) return false;
    if (fixed.length === 0) return true;
    const mn = Math.min(...fixed), mx = Math.max(...fixed);
    if (mx - mn > 2) return false;
    return Math.max(1, mx - 2) <= Math.min(7, mn);
  }
  function powerModeMatch(cards, power) {
    if (!power || power.kind !== 'score') return false;
    const m = power.mode;
    switch (m.type) {
      case 'color3': {
        const set = [].concat(m.color);
        return cards.every(c => c.color === cards[0].color) && set.includes(cards[0].color);
      }
      case 'nums': {
        const a = cards.map(c => c.num).sort((x, y) => x - y), b = m.nums.slice().sort((x, y) => x - y);
        return a.length === b.length && a.every((v, i) => v === b[i]);
      }
      case 'sum': {
        const t = cards.reduce((x, c) => x + c.num, 0);
        return m.min != null ? t >= m.min : t === m.total;
      }
      case 'numrun': {
        const a = cards.map(c => c.num).sort((x, y) => x - y);
        return a[1] === a[0] + 1 && a[2] === a[1] + 1;
      }
      case 'any': return true;
      case 'colors': {
        const a = cards.map(c => c.color).sort(), b = m.colors.slice().sort();
        return a.length === b.length && a.every((v, i) => v === b[i]);
      }
      default: return false;
    }
  }
  /** What kind of score is this triple? returns 'set' | 'run' | 'power' | null */
  function tripleKind(cards, power) {
    const w = wildFns(power);
    if (isSet(cards, w.num)) return 'set';
    if (isRun(cards, w.num, w.col)) return 'run';
    if (powerModeMatch(cards, power)) return 'power';
    return null;
  }
  const isScoringTriple = (cards, power) => tripleKind(cards, power) !== null;
  /** All scoring triples in a tableau given the Power used this turn (or null). */
  function findTriples(tableau, power) {
    return combos3(tableau).filter(t => isScoringTriple(t, power));
  }
  /** Does the condition {num} / {color} hold for any card in play? */
  const condMet = (cond, tab) => tab.some(c => (cond.num != null ? c.num === cond.num : c.color === cond.color));
  const condText = cond => (cond.num != null ? `a ${cond.num}` : `a ${COLOR_LABEL[cond.color].toLowerCase()} card`);

  /* ---- Power feasibility ------------------------------------------------- */
  /** Legal swaps. `power.by`: 'color' (default) = same colour, 'number' = same number,
      'higher' / 'lower' = their card's number is higher / lower than the one you give. */
  function swapOk(by, mine, theirs) {
    switch (by) {
      case 'number': return theirs.num === mine.num;
      case 'higher': return theirs.num > mine.num;
      case 'lower': return theirs.num < mine.num;
      default: return theirs.color === mine.color;
    }
  }
  function swapPairs(state, pi, power) {
    const me = state.players[pi];
    const by = (power && power.by) || 'color';
    const pairs = [];
    me.tableau.forEach(mine => {
      state.players.forEach((o, oi) => {
        if (oi === pi) return;
        o.tableau.forEach(theirs => {
          if (swapOk(by, mine, theirs)) pairs.push({ mine: mine.id, theirs: theirs.id, other: oi });
        });
      });
    });
    return pairs;
  }
  const swapReason = by => ({ number: 'No matching numbers to swap', higher: 'No higher-numbered card to swap for', lower: 'No lower-numbered card to swap for' }[by] || 'No matching colors to swap');
  const sumOf = cs => cs.reduce((t, c) => t + c.num, 0);
  const bigTriples = (tab, min) => combos3(tab).filter(t => sumOf(t) >= min);
  function powerFeasibility(state, pi, power) {
    const me = state.players[pi];
    const others = state.players.filter((_, i) => i !== pi);
    const cardsLeft = state.deck.length + state.discard.length > 0;
    switch (power.kind) {
      case 'guess':
      case 'strip':
      case 'flipwild':
        return cardsLeft ? { ok: true } : { ok: false, reason: 'No cards left to reveal' };
      case 'swap':
        return swapPairs(state, pi, power).length ? { ok: true } : { ok: false, reason: swapReason(power.by) };
      case 'discardplay':
        if (!condMet(power.cond, me.tableau)) return { ok: false, reason: `You have no ${condText(power.cond).replace(/^a /, '')} in play` };
        if (!state.discard.length) return { ok: false, reason: 'Discard pile is empty' };
        return { ok: true };
      case 'flipplay':
        return cardsLeft ? { ok: true } : { ok: false, reason: 'No cards left to reveal' };
      case 'extra':
        if (!condMet(power.cond, me.tableau)) return { ok: false, reason: `You have no ${condText(power.cond).replace(/^a /, '')} in play` };
        return cardsLeft ? { ok: true } : { ok: false, reason: 'No cards left to draw' };
      case 'dropextra': {
        const have = power.nums.every(n => me.tableau.some(c => c.num === n));
        return have ? { ok: true } : { ok: false, reason: `You need a ${power.nums.join(' and a ')} in play` };
      }
      case 'bigstrip':
        return bigTriples(me.tableau, power.min).length ? { ok: true } : { ok: false, reason: `No three cards in play total ${power.min}+` };
      case 'pass':
        return state.players.every(p => p.hand.length > 0) ? { ok: true } : { ok: false, reason: 'Nobody has cards to pass' };
      case 'peek':
        return others.some(o => o.hand.length > 0) ? { ok: true } : { ok: false, reason: 'Nobody has cards in hand' };
      case 'drawgive':
        return cardsLeft || me.hand.length ? { ok: true } : { ok: false, reason: 'No cards to draw or give' };
      case 'giveextra':
        return me.tableau.length >= 1 ? { ok: true } : { ok: false, reason: 'You have no cards in play to give' };
      case 'give2':
        return me.tableau.length >= 2 ? { ok: true } : { ok: false, reason: 'You need two cards in play to give' };
      default:
        return { ok: true };
    }
  }
  /** Powers the player may use right now (needs the mover). */
  function usablePowers(state, pi) {
    if (state.mover !== pi) return [];
    const me = state.players[pi];
    const list = [];
    me.powers.forEach(p => list.push({ power: p, source: 'own' }));
    if (state.center) list.push({ power: state.center, source: 'center' });
    return list.map(o => {
      const f = powerFeasibility(state, pi, o.power);
      let scores = false;
      if (o.power.kind === 'wild' || o.power.kind === 'score')
        scores = findTriples(me.tableau, o.power).length > 0;
      return { power: o.power, source: o.source, feasible: f.ok, reason: f.reason, scores };
    });
  }

  /* ---- Game setup --------------------------------------------------------- */
  function newGame(opts) {
    const seed = opts.seed != null ? opts.seed : (Math.random() * 4294967296) >>> 0;
    const rng = mulberry32(seed);
    const players = opts.players.map((p, i) => ({
      id: i, name: p.name, human: !!p.human, level: p.level || null,
      hand: [], tableau: [], powers: [],
    }));
    const deck = shuffle(ALL_CARDS.slice(), rng);
    for (let r = 0; r < RULES.HAND; r++) players.forEach(p => p.hand.push(deck.pop()));
    const edition = EDITIONS[opts.edition || 'spiderman'];
    if (!edition) throw new Error('unknown edition ' + opts.edition);
    const powerPile = shuffle(edition.powers.slice(), rng);
    const center = powerPile.pop();
    const first = opts.first == null || opts.first === 'random' ? Math.floor(rng() * players.length) : opts.first;
    return { players, deck, discard: [], powerPile, center, mover: null, current: first,
      turnNo: 0, winner: null, rng, turn: null, seed, edition: edition.id };
  }

  async function emit(hooks, type, data) {
    if (hooks && hooks.event) await hooks.event(type, data || {});
  }
  async function drawCard(state, hooks) {
    if (state.deck.length === 0 && state.discard.length > 0) {
      state.deck = shuffle(state.discard.splice(0), state.rng);
      await emit(hooks, 'reshuffle', {});
    }
    return state.deck.pop() || null;
  }

  /* ---- Power effects -------------------------------------------------------- */
  const fallbackAgent = (ag, name, dflt) => (ag[name] ? ag[name].bind(ag) : dflt);

  /** Opponents (in turn order) each discard a card in play. `pick(card)` limits which cards count;
      the victim chooses when several qualify. Returns [{player, card}]. */
  async function stripOthers(state, pi, agents, info, pick) {
    const n = state.players.length, hits = [];
    for (let k = 1; k < n; k++) {
      const oi = (pi + k) % n, o = state.players[oi];
      const match = o.tableau.filter(pick);
      if (!match.length) continue;
      const ag2 = agents[oi];
      let id = match.length === 1 || !ag2.chooseStrip ? match[0].id
        : await ag2.chooseStrip(state, oi, match.map(x => x.id), Object.assign({ player: pi }, info));
      if (!match.some(x => x.id === id)) id = match[0].id;
      hits.push({ player: oi, card: removeById(o.tableau, id) });
    }
    hits.forEach(h => state.discard.push(h.card));
    return hits;
  }
  /** Draw a card, then play a card from hand (the "extra card"). */
  async function extraCard(state, pi, agents, hooks) {
    const p = state.players[pi], ag = agents[pi];
    const c = await drawCard(state, hooks);
    if (c) p.hand.push(c);
    await emit(hooks, 'draw', { player: pi, card: c, extra: true });
    if (!p.hand.length) return;
    let id = await (ag.chooseExtraPlay || ag.choosePlay).call(ag, state, pi);
    if (!p.hand.some(x => x.id === id)) id = p.hand[0].id;
    const played = removeById(p.hand, id);
    p.tableau.push(played);
    await emit(hooks, 'play', { player: pi, card: played, extra: true });
  }
  /** Ask the agent to give `count` cards (from hand or from play) to other players. */
  async function giveCards(state, pi, agents, hooks, zone, count) {
    const p = state.players[pi], ag = agents[pi];
    const targets = state.players.map((_, i) => i).filter(i => i !== pi);
    const src = () => (zone === 'hand' ? p.hand : p.tableau);
    let picks = (await (ag.chooseGive ? ag.chooseGive(state, pi, { zone, count, targets }) : null)) || [];
    const moves = [];
    const used = new Set();
    for (let k = 0; k < count; k++) {
      let pk = picks[k];
      if (!pk || used.has(pk.id) || !src().some(c => c.id === pk.id)) {
        const c = src().find(x => !used.has(x.id)); if (!c) break;
        pk = { id: c.id, to: pk && targets.includes(pk.to) ? pk.to : targets[0] };
      }
      if (!targets.includes(pk.to)) pk.to = targets[0];
      used.add(pk.id);
      moves.push({ from: pi, to: pk.to, card: src().find(c => c.id === pk.id), zone });
    }
    moves.forEach(m => {
      removeById(src(), m.card.id);
      (zone === 'hand' ? state.players[m.to].hand : state.players[m.to].tableau).push(m.card);
    });
    await emit(hooks, 'give', { player: pi, zone, moves });
    return moves;
  }

  async function applyPower(state, pi, power, agents, hooks) {
    const p = state.players[pi];
    const ag = agents[pi];
    state.turn.power = power;
    await emit(hooks, 'power-use', { player: pi, power });
    switch (power.kind) {
      case 'wild':
      case 'score':
        break; // takes effect at the scoring step
      case 'guess': {
        const guess = power.guess === 'color' ? await ag.chooseColor(state, pi) : await ag.chooseNumber(state, pi);
        const c = await drawCard(state, hooks);
        if (!c) break;
        const match = power.guess === 'color' ? c.color === guess : c.num === guess;
        if (power.on === 'strip') {
          state.discard.push(c);
          await emit(hooks, 'guess', { player: pi, type: power.guess, guess, card: c, match, on: 'strip' });
          if (match) {
            const hits = await stripOthers(state, pi, agents, { by: 'any', power }, () => true);
            await emit(hooks, 'strip', { player: pi, by: 'any', card: null, hits });
          }
          break;
        }
        if (match) p.tableau.push(c); else state.discard.push(c);
        await emit(hooks, 'guess', { player: pi, type: power.guess, guess, card: c, match });
        break;
      }
      case 'peek': {
        // guess what is in another player's hand; a hit steals the card and plays it
        const targets = state.players.map((_, i) => i).filter(i => i !== pi && state.players[i].hand.length > 0);
        let t = targets.length === 1 ? targets[0] : await (ag.chooseTarget ? ag.chooseTarget(state, pi, targets, { why: 'peek' }) : targets[0]);
        if (!targets.includes(t)) t = targets[0];
        const guess = power.guess === 'color' ? await ag.chooseColor(state, pi) : await ag.chooseNumber(state, pi);
        const th = state.players[t].hand;
        const c = th[Math.floor(state.rng() * th.length)];
        const match = power.guess === 'color' ? c.color === guess : c.num === guess;
        await emit(hooks, 'peek', { player: pi, target: t, type: power.guess, guess, card: c, match });
        if (match) {
          removeById(th, c.id);
          p.tableau.push(c);
          const nc = await drawCard(state, hooks);
          if (nc) th.push(nc);
          await emit(hooks, 'peek-take', { player: pi, target: t, card: c });
        }
        break;
      }
      case 'strip': {
        // flip the top card; every other player (in turn order) discards a card in play that matches it
        const c = await drawCard(state, hooks);
        if (!c) break;
        state.discard.push(c);
        await emit(hooks, 'strip-reveal', { player: pi, by: power.by, card: c });
        const hits = await stripOthers(state, pi, agents, { by: power.by, card: c },
          x => (power.by === 'color' ? x.color === c.color : x.num === c.num));
        await emit(hooks, 'strip', { player: pi, by: power.by, card: c, hits });
        break;
      }
      case 'bigstrip': {
        const hits = await stripOthers(state, pi, agents, { by: 'any', power }, () => true);
        await emit(hooks, 'strip', { player: pi, by: 'any', card: null, hits });
        break;
      }
      case 'flipwild': {
        // flip the top card; cards in play of its number / colour become wild for this turn
        const c = await drawCard(state, hooks);
        if (!c) break;
        state.discard.push(c);
        const eff = Object.assign({}, power, { kind: 'wild', flipped: c,
          wild: power.flip === 'number' ? { by: 'num', value: c.num, as: 'num' } : { by: 'color', value: c.color, as: 'color' } });
        state.turn.power = eff;
        await emit(hooks, 'flip', { player: pi, card: c, power: eff });
        break;
      }
      case 'swap': {
        const pairs = swapPairs(state, pi, power);
        let ch = await ag.chooseSwap(state, pi, pairs, power);
        if (!ch || !pairs.some(x => x.mine === ch.mine && x.theirs === ch.theirs)) ch = pairs[0];
        const other = state.players[ch.other !== undefined ? ch.other : pairs.find(x => x.theirs === ch.theirs).other];
        const mi = p.tableau.findIndex(c => c.id === ch.mine);
        const oi = other.tableau.findIndex(c => c.id === ch.theirs);
        const mine = p.tableau[mi], theirs = other.tableau[oi];
        p.tableau[mi] = theirs; other.tableau[oi] = mine;
        await emit(hooks, 'swap', { player: pi, other: other.id, mine, theirs });
        break;
      }
      case 'pass': {
        const n = state.players.length;
        const given = [];
        for (let i = 0; i < n; i++) {
          const hand = state.players[i].hand;
          let allowed = hand;
          if (power.pick === 'high' || power.pick === 'low') {
            const t = (power.pick === 'high' ? Math.max : Math.min)(...hand.map(c => c.num));
            allowed = hand.filter(c => c.num === t);
          }
          let id = allowed.length === 1 ? allowed[0].id : await agents[i].choosePassCard(state, i, allowed.slice());
          if (!allowed.some(c => c.id === id)) id = allowed[0].id;
          given[i] = id;
        }
        const cards = given.map((id, i) => removeById(state.players[i].hand, id));
        const moves = [];
        for (let i = 0; i < n; i++) {
          const to = (i - 1 + n) % n;
          state.players[to].hand.push(cards[i]);
          moves.push({ from: i, to, card: cards[i] });
        }
        await emit(hooks, 'pass', { player: pi, moves, pick: power.pick });
        break;
      }
      case 'discardplay':
      case 'flipplay': {
        if (power.kind === 'flipplay') {
          const c = await drawCard(state, hooks);
          if (c) { state.discard.push(c); await emit(hooks, 'flip', { player: pi, card: c, power }); }
        }
        const pile = state.discard.slice();
        if (!pile.length) break;
        let id = await ag.chooseDiscardPick(state, pi, pile);
        if (!pile.some(c => c.id === id)) id = pile[pile.length - 1].id;
        const c = removeById(state.discard, id);
        p.tableau.push(c);
        await emit(hooks, 'discard-pick', { player: pi, card: c });
        break;
      }
      case 'extra':
        await extraCard(state, pi, agents, hooks);
        break;
      case 'dropextra': {
        // discard one of the named numbers from play, then draw and play an extra card
        const ids = p.tableau.filter(c => power.nums.includes(c.num)).map(c => c.id);
        let id = ids.length === 1 ? ids[0] : await (ag.chooseOwnDiscard ? ag.chooseOwnDiscard(state, pi, ids, { power }) : ids[0]);
        if (!ids.includes(id)) id = ids[0];
        const gone = removeById(p.tableau, id);
        state.discard.push(gone);
        await emit(hooks, 'self-discard', { player: pi, card: gone });
        await extraCard(state, pi, agents, hooks);
        break;
      }
      case 'drawgive': {
        for (let k = 0; k < 2; k++) {
          const c = await drawCard(state, hooks);
          if (c) p.hand.push(c);
          await emit(hooks, 'draw', { player: pi, card: c, extra: true });
        }
        if (p.hand.length) await giveCards(state, pi, agents, hooks, 'hand', 1);
        break;
      }
      case 'giveextra':
        await giveCards(state, pi, agents, hooks, 'play', 1);
        await extraCard(state, pi, agents, hooks);
        break;
      case 'give2': {
        await giveCards(state, pi, agents, hooks, 'play', Math.min(2, p.tableau.length));
        // afterwards ANY three cards in play may score
        state.turn.power = Object.assign({}, power, { kind: 'score', mode: { type: 'any' } });
        break;
      }
    }
  }

  /* ---- A full turn ------------------------------------------------------------- */
  async function runTurn(state, agents, hooks) {
    const pi = state.current;
    const p = state.players[pi];
    const ag = agents[pi];
    state.turn = { power: null };
    await emit(hooks, 'turn-start', { player: pi });

    // 1. Draw
    const drawn = await drawCard(state, hooks);
    if (drawn) p.hand.push(drawn);
    await emit(hooks, 'draw', { player: pi, card: drawn });

    // 2. Play
    if (p.hand.length === 0) throw new Error('player has no cards');
    let id = await ag.choosePlay(state, pi);
    if (!p.hand.some(c => c.id === id)) id = p.hand[0].id;
    const played = removeById(p.hand, id);
    p.tableau.push(played);
    await emit(hooks, 'play', { player: pi, card: played });

    // 3. Take the mover
    const matches = state.center && played.color === state.center.color;
    if ((matches || hasMoverSymbol(played)) && state.mover !== pi) {
      const from = state.mover;
      state.mover = pi;
      await emit(hooks, 'mover', { player: pi, from, reason: hasMoverSymbol(played) && !matches ? 'symbol' : 'color' });
    }

    // 4. Use a Power (needs the mover)
    if (state.mover === pi) {
      const opts = usablePowers(state, pi);
      if (opts.some(o => o.feasible)) {
        const choice = await ag.choosePower(state, pi, opts);
        if (choice) {
          const opt = opts.find(o => o.power.id === choice.id && o.feasible);
          if (opt) await applyPower(state, pi, opt.power, agents, hooks);
        }
      }
    } else {
      await emit(hooks, 'no-mover', { player: pi });
    }

    // 5. Score
    const triples = findTriples(p.tableau, state.turn.power);
    if (triples.length) {
      let ti = triples.length === 1 ? 0 : await ag.chooseTriple(state, pi, triples);
      if (!(ti >= 0 && ti < triples.length)) ti = 0;
      const triple = triples[ti];
      const kind = tripleKind(triple, state.turn.power);
      triple.forEach(c => state.discard.push(removeById(p.tableau, c.id)));
      const gained = state.center;
      p.powers.push(gained);
      state.center = state.powerPile.pop() || null;
      await emit(hooks, 'score', { player: pi, cards: triple, kind, power: gained, next: state.center });
      if (p.powers.length >= RULES.WIN) {
        state.winner = pi;
        await emit(hooks, 'win', { player: pi });
        return;
      }
    }

    // 6. Discard down to five
    if (p.tableau.length > RULES.MAX_TABLEAU) {
      const n = p.tableau.length - RULES.MAX_TABLEAU;
      let ids = await ag.chooseDiscards(state, pi, n);
      ids = (ids || []).filter((x, i, a) => a.indexOf(x) === i && p.tableau.some(c => c.id === x)).slice(0, n);
      while (ids.length < n) {
        const extra = p.tableau.find(c => !ids.includes(c.id));
        ids.push(extra.id);
      }
      const gone = ids.map(x => removeById(p.tableau, x));
      gone.forEach(c => state.discard.push(c));
      await emit(hooks, 'discard', { player: pi, cards: gone });
    }

    state.turn = null;
    state.current = (state.current + 1) % state.players.length;
    state.turnNo++;
  }

  async function playGame(state, agents, hooks, maxTurns) {
    const cap = maxTurns || 600;
    while (state.winner == null && state.turnNo < cap) await runTurn(state, agents, hooks);
    return state;
  }

  return {
    RULES, COLORS, COLOR_LABEL, POWERS, ALL_POWERS, EDITIONS, EDITION_LIST, editionOf, POWER_BY_ID, ALL_CARDS, CARD_BY_ID,
    cardName, hasMoverSymbol, mulberry32, shuffle, combos3, removeById,
    isSet, isRun, wildFns, condMet, condText, powerModeMatch, tripleKind, isScoringTriple, findTriples,
    swapPairs, powerFeasibility, usablePowers,
    newGame, drawCard, applyPower, runTurn, playGame,
  };
});
