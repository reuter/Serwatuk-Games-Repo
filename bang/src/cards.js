// Card data, transcribed from Andy's printed copy. ids are positions in CARDS (0-79).
export const KINDS = {
  bang: { name: 'BANG!', text: 'Shoot a player within your weapon’s range. They lose 1 life unless they play a Missed! card. One per turn.' },
  missed: { name: 'Missed!', text: 'Cancels a BANG! or Gatling shot aimed at you. You can only play it when you’re being shot at.' },
  beer: { name: 'Beer', text: 'Regain 1 life. You can also drink it the moment you’d be knocked out. No effect once only 2 players are left.' },
  panic: { name: 'Panic!', text: 'Take a card from a player at distance 1: a random one from their hand, or any card in front of them.' },
  cat: { name: 'Cat Balou', text: 'Make any player discard a card: a random one from their hand, or any card in front of them.' },
  duel: { name: 'Duel', text: 'Challenge anyone. They discard a BANG!, then you, and so on. Whoever can’t loses 1 life.' },
  indians: { name: 'Indians!', text: 'Every other player discards a BANG! or loses 1 life. Missed! and Barrel don’t help.' },
  store: { name: 'General Store', text: 'Turn up one card per player. Starting with you, everyone takes one.' },
  stage: { name: 'Stagecoach', text: 'Draw 2 cards.' },
  wells: { name: 'Wells Fargo', text: 'Draw 3 cards.' },
  gatling: { name: 'Gatling', text: 'Shoot every other player, at any distance. Doesn’t count as your BANG! for the turn.' },
  saloon: { name: 'Saloon', text: 'Every player regains 1 life, including you.' },
  jail: { name: 'Jail', blue: 1, text: 'Lock up any player except the Sheriff. On their turn they flip a card: a Heart frees them, anything else skips the turn.' },
  mustang: { name: 'Mustang', blue: 1, text: 'Other players see you 1 further away.' },
  barrel: { name: 'Barrel', blue: 1, text: 'When you’re shot at, flip a card. A Heart counts as a Missed!' },
  appaloosa: { name: 'Appaloosa', blue: 1, text: 'You see other players 1 closer.' },
  dynamite: { name: 'Dynamite', blue: 1, text: 'At the start of your next turn, flip a card. Spades 2 to 9: lose 3 life. Otherwise it moves to the next player.' },
  volcanic: { name: 'Volcanic', blue: 1, range: 1, text: 'Weapon, range 1. Play any number of BANG! cards.' },
  schofield: { name: 'Schofield', blue: 1, range: 2, text: 'Weapon, range 2.' },
  remington: { name: 'Remington', blue: 1, range: 3, text: 'Weapon, range 3.' },
  carabine: { name: 'Rev. Carabine', blue: 1, range: 4, text: 'Weapon, range 4.' },
  winchester: { name: 'Winchester', blue: 1, range: 5, text: 'Weapon, range 5.' },
};
const LIST = {
  bang: 'DA D2 D3 D4 D5 D6 D7 D8 D9 D10 DJ DQ DK C2 C3 C4 C5 C6 C7 C8 C9 HQ HK HA SA',
  missed: 'S2 S3 S4 S5 S6 S7 S8 C10 CJ CQ CK CA',
  beer: 'H6 H7 H8 H9 H10 HJ', panic: 'HJ HQ HA D8', cat: 'HK D9 D10 DJ', duel: 'DQ SJ C8',
  indians: 'DK DA', store: 'C9 SQ', stage: 'S9 S9', wells: 'H3', gatling: 'H10', saloon: 'H5',
  jail: 'H4 S10 SJ', mustang: 'H8 H9', barrel: 'SQ SK', appaloosa: 'SA', dynamite: 'H2',
  volcanic: 'S10 C10', schofield: 'CJ CQ SK', remington: 'CK', carabine: 'CA', winchester: 'S8',
};
export const CARDS = [];
for (const k of Object.keys(LIST)) for (const c of LIST[k].split(' ')) {
  const r = c.slice(1);
  CARDS.push({ k, suit: c[0], rank: r, n: { J: 11, Q: 12, K: 13, A: 14 }[r] || +r });
}
export const kindOf = (id) => CARDS[id].k;
export const isWeapon = (k) => !!KINDS[k].range;

export const CHARS = {
  bart: { name: 'Bart Cassidy', hp: 4, text: 'Draws a card each time he loses a life.' },
  black: { name: 'Black Jack', hp: 4, text: 'Shows the second card he draws each turn. On a Heart or Diamond, he draws one more.' },
  calamity: { name: 'Calamity Janet', hp: 4, text: 'Can use BANG! cards as Missed! and Missed! cards as BANG!' },
  gringo: { name: 'El Gringo', hp: 3, text: 'Each time a player’s card costs him a life, he takes a random card from that player’s hand.' },
  jesse: { name: 'Jesse Jones', hp: 4, text: 'May draw his first card from another player’s hand.' },
  jourdonnais: { name: 'Jourdonnais', hp: 4, text: 'Always counts as having a Barrel. He can add a real one for a second try.' },
  kit: { name: 'Kit Carlson', hp: 4, text: 'Looks at the top 3 cards and keeps 2 of them.' },
  lucky: { name: 'Lucky Duke', hp: 4, text: 'Whenever he flips a card for luck, he flips two and picks one.' },
  paul: { name: 'Paul Regret', hp: 3, text: 'Other players always see him 1 further away.' },
  pedro: { name: 'Pedro Ramirez', hp: 4, text: 'May draw his first card from the discard pile.' },
  rose: { name: 'Rose Doolan', hp: 4, text: 'Always sees other players 1 closer.' },
  sid: { name: 'Sid Ketchum', hp: 4, text: 'May discard 2 cards to regain 1 life, as often as he likes.' },
  slab: { name: 'Slab the Killer', hp: 4, text: 'It takes 2 Missed! cards to cancel his BANG!' },
  suzy: { name: 'Suzy Lafayette', hp: 4, text: 'Draws a card as soon as her hand is empty.' },
  sam: { name: 'Vulture Sam', hp: 4, text: 'Takes all the cards of any player who is knocked out.' },
  willy: { name: 'Willy the Kid', hp: 4, text: 'Can play any number of BANG! cards.' },
  claus: { name: 'Claus “The Saint”', hp: 3, extra: 1, text: 'Each turn he draws one card more than the number of players, keeps 2 and gives 1 to everyone else.' },
  johnny: { name: 'Johnny Kisch', hp: 4, extra: 1, text: 'When he puts a card into play, every other card in play with the same name is discarded.' },
  will: { name: 'Uncle Will', hp: 4, extra: 1, text: 'Once per turn, he may play any card as a General Store.' },
};
export const ROLES = {
  sheriff: { name: 'Sheriff', goal: 'Knock out every Outlaw and the Renegade.' },
  deputy: { name: 'Deputy', goal: 'Keep the Sheriff alive until the Outlaws and Renegade are gone.' },
  outlaw: { name: 'Outlaw', goal: 'Knock out the Sheriff.' },
  renegade: { name: 'Renegade', goal: 'Be the last one standing. The Sheriff has to go last.' },
};
export const ROLE_SETS = {
  4: ['sheriff', 'renegade', 'outlaw', 'outlaw'],
  5: ['sheriff', 'renegade', 'outlaw', 'outlaw', 'deputy'],
  6: ['sheriff', 'renegade', 'outlaw', 'outlaw', 'outlaw', 'deputy'],
  7: ['sheriff', 'renegade', 'outlaw', 'outlaw', 'outlaw', 'deputy', 'deputy'],
};
