// Original artwork, all drawn in code: card pictures, portraits, suits and badges.
const svg = (vb, body, cls = '') => `<svg viewBox="${vb}" class="${cls}" aria-hidden="true">${body}</svg>`;
const I = 'var(--ink)', R = '#d3323f', Y = '#ffc233', G = '#3f8a72', V = '#8a5ba6', W = '#fff', B = '#a4633a', S = '#9fd0da';
const st = `stroke="${I}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"`;
const pistol = (fill) => `<path d="M4 17h31v-3h3v3h4v7H27l-2 4h-7l-5 13H4l4-15c-3-1-4-4-4-9z" fill="${fill}" ${st}/><circle cx="19" cy="21" r="3" fill="${W}" ${st}/>`;
const rifle = (fill, wood) => `<path d="M3 30l12-7 6 0 0 6-8 2-7 8z" fill="${wood}" ${st}/><path d="M18 21h27v4H31v3H18z" fill="${fill}" ${st}/><path d="M22 28c0 5 6 5 6 0" fill="none" ${st}/>`;
const ART = {
  bang: `<path d="M24 3l5 10 10-5-3 11 10 4-10 5 4 11-11-4-5 10-5-10-11 4 4-11-10-5 10-4-3-11 10 5z" fill="${R}" ${st}/><path d="M24 14l3 6 6 3-6 3-3 7-3-7-6-3 6-3z" fill="${Y}"/>`,
  missed: `<path d="M3 38c10-2 14-9 18-15" fill="none" ${st} stroke-dasharray="4 5"/><path d="M8 42h32" ${st}/><path d="M22 42l3-9 6 9z" fill="${B}" ${st}/><path d="M31 21l9-9c4 0 5 2 5 5l-9 9z" fill="${Y}" ${st}/><path d="M22 25l-5-3M25 19l-3-5M31 31l5 3" ${st}/>`,
  beer: `<path d="M34 19h5c5 0 5 15 0 15h-5" fill="none" ${st}/><path d="M11 16h23v25H11z" fill="${Y}" ${st}/><path d="M9 16c-2-6 4-9 7-6 2-5 10-5 12 0 5-2 9 2 7 7-3 3-6 0-7 0-2 4-6 3-7 0-3 3-9 3-12-1z" fill="${W}" ${st}/><path d="M18 26v9M26 26v9" ${st}/>`,
  panic: `<rect x="23" y="7" width="19" height="27" rx="3" fill="${S}" ${st} transform="rotate(12 32 20)"/><path d="M6 41v-9c0-5 3-8 8-8h14c4 0 4 5 0 5h-7 11c4 0 4 5 0 5h-3c3 1 2 5-1 5H20c-2 2-4 3-7 3z" fill="${Y}" ${st}/>`,
  cat: `<rect x="14" y="17" width="20" height="27" rx="3" fill="${S}" ${st}/><path d="M24 3c2 6 13 9 9 20-2 5-6 6-9 6s-8-2-9-7c-1-4 2-6 3-9 2 2 2 3 3 4 2-4 4-8 3-14z" fill="${R}" ${st}/><path d="M24 16c1 3 5 5 3 9-1 3-6 3-7 0s3-5 4-9z" fill="${Y}"/>`,
  duel: `<g transform="translate(-2 1) scale(.8)">${pistol(R)}</g><g transform="translate(50 20) scale(-.8 .8)">${pistol(V)}</g>`,
  indians: `<g ${st} fill="none"><path d="M8 42L38 10M4 26L26 4M22 44l22-22"/></g><path d="M41 6l-1 9-8-7zM29 1l-1 8-7-6zM47 19l-1 8-7-6z" fill="${R}" ${st}/><path d="M8 42l-4 1 0-6 5-5 1 6zM22 44l-4 1 0-5 5-5 1 5z" fill="${Y}" ${st}/>`,
  store: `<path d="M8 20h32v22H8z" fill="${W}" ${st}/><path d="M5 9h38l3 11H2z" fill="${R}" ${st}/><path d="M14 9l-2 11h8V9zM28 9v11h8L34 9z" fill="${W}" ${st}/><path d="M13 42V28h9v14z" fill="${B}" ${st}/><path d="M27 27h9v8h-9z" fill="${S}" ${st}/>`,
  stage: `<circle cx="24" cy="24" r="19" fill="${B}" ${st}/><circle cx="24" cy="24" r="13" fill="${W}" ${st}/><path d="M24 11v26M11 24h26M15 15l18 18M33 15L15 33" ${st}/><circle cx="24" cy="24" r="4.5" fill="${Y}" ${st}/>`,
  wells: `<path d="M5 20c0-14 38-14 38 0z" fill="${V}" ${st}/><path d="M5 20h38v20H5z" fill="${V}" ${st}/><path d="M12 11v29M36 11v29" stroke="${Y}" stroke-width="4"/><path d="M5 20h38" ${st}/><rect x="19" y="16" width="10" height="11" rx="2" fill="${Y}" ${st}/><path d="M24 21v3" ${st}/>`,
  gatling: `<circle cx="24" cy="24" r="17" fill="${G}" ${st}/>${[0, 60, 120, 180, 240, 300].map((a) => `<circle cx="24" cy="13.5" r="3.7" fill="${I}" transform="rotate(${a} 24 24)"/>`).join('')}<circle cx="24" cy="24" r="4" fill="${Y}" ${st}/><path d="M24 2v3M24 43v3M2 24h3M43 24h3M8 8l2 2M38 38l2 2M40 8l-2 2M8 40l2-2" ${st}/>`,
  saloon: `<path d="M4 6h40v38h-5V12H9v32H4z" fill="${B}" ${st}/><path d="M9 20c5-3 9-2 14 2v16H9zM39 20c-5-3-9-2-14 2v16h14z" fill="${R}" ${st}/><path d="M13 27h6M13 32h6M29 27h6M29 32h6" ${st}/>`,
  jail: `<rect x="6" y="6" width="36" height="36" rx="3" fill="${S}" ${st}/><path d="M14 30c0-14 20-14 20 0v12H14z" fill="${V}" ${st}/><path d="M13 6v36M20.500 6v36M28 6v36M35 6v36" stroke="${I}" stroke-width="3.400"/><rect x="6" y="6" width="36" height="36" rx="3" fill="none" ${st}/>`,
  mustang: `<path d="M9 42L6 41c-4-19 0-36 18-36s22 17 18 36l-3 1-6-2c3-14 2-25-9-25s-12 11-9 25z" fill="${Y}" ${st}/>${[[10, 32], [11, 22], [16, 13], [32, 13], [37, 22], [38, 32]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.700" fill="${I}"/>`).join('')}`,
  barrel: `<path d="M12 5h24c7 13 7 25 0 38H12C5 30 5 18 12 5z" fill="${B}" ${st}/><path d="M9 14h30M9 34h30" stroke="${Y}" stroke-width="4"/><path d="M19 5c-3 13-3 25 0 38M29 5c3 13 3 25 0 38" fill="none" ${st}/>`,
  appaloosa: `<path d="M17 4l5 6c10 1 14 8 16 17 1 4 4 7 4 11 0 5-6 6-9 3l-5-7c-2 2-3 5-2 10H7c-2-13 1-25 8-32z" fill="${W}" ${st}/><path d="M15 12C7 18 4 30 7 44" stroke="${V}" stroke-width="5" fill="none"/><circle cx="28" cy="20" r="2" fill="${I}"/><g fill="${V}"><circle cx="17" cy="26" r="2.200"/><circle cx="14" cy="35" r="2.600"/><circle cx="22" cy="33" r="1.800"/><circle cx="21" cy="17" r="1.500"/></g><circle cx="37" cy="37" r="1.400" fill="${I}"/>`,
  dynamite: `<path d="M27 15c0-9 9-3 11-10" fill="none" ${st}/><path d="M38 1l1 3 4-1-2 3 3 3-4 0-2 3-1-4-3-1 3-2z" fill="${Y}" ${st}/><rect x="8" y="16" width="10" height="27" rx="2" fill="${R}" ${st}/><rect x="28" y="16" width="10" height="27" rx="2" fill="${R}" ${st}/><rect x="18" y="14" width="10" height="29" rx="2" fill="${R}" ${st}/><path d="M7 27h32" stroke="${Y}" stroke-width="5"/>`,
  volcanic: pistol(R), schofield: pistol(S), remington: pistol(Y), carabine: rifle(S, B), winchester: rifle(Y, R),
};
export const cardArt = (k) => svg('0 0 48 48', ART[k]);

const SUIT = { H: 'M12 21C2 13 3 5 8 4c2 0 4 2 4 4 0-2 2-4 4-4 5 1 6 9-4 17z', D: 'M12 2l7 10-7 10-7-10z', S: 'M12 2c9 7 9 10 8 13-2 3-5 2-7 1l1 5h-4l1-5c-2 1-5 2-7-1-1-3-1-6 8-13z', C: 'M12 2c5 0 6 5 3 8 4-1 7 2 6 5-1 4-6 4-8 1l1 5h-4l1-5c-2 3-7 3-8-1-1-3 2-6 6-5-3-3-2-8 3-8z' };
export const suitIcon = (x) => svg('0 0 24 24', `<path d="${SUIT[x]}" fill="${x === 'H' || x === 'D' ? 'var(--red)' : 'var(--ink)'}"/>`, 'suit');
export const SUIT_NAME = { H: 'Hearts', D: 'Diamonds', S: 'Spades', C: 'Clubs' };

const BADGE = {
  sheriff: [Y, '<path d="M12 2l2.600 6 6.400.500-4.900 4.200 1.600 6.300L12 15.600 6.300 19l1.600-6.300L3 8.500 9.400 8z"/>'],
  deputy: [S, '<path d="M12 3l7 3v6c0 5-3 8-7 9-4-1-7-4-7-9V6z"/>'],
  outlaw: ['#f0626d', '<path d="M3 9h18l-3 6c-3 1-4 4-6 6-2-2-3-5-6-6z"/>'],
  renegade: ['#b98bd1', '<path d="M12 3c2 5 9 5 9 10s-5 4-6 3l1 5H8l1-5c-1 1-6 2-6-3s7-5 9-10z"/>'],
};
export const roleIcon = (r) => (r ? svg('0 0 24 24', `<g fill="${BADGE[r][0]}" stroke="${I}" stroke-width="1.800" stroke-linejoin="round">${BADGE[r][1]}</g>`, 'role') : svg('0 0 24 24', `<circle cx="12" cy="12" r="9" fill="var(--panel)" stroke="${I}" stroke-width="1.800"/><path d="M9 9.500c0-4 6-4 6 0 0 2.500-3 2-3 4.500M12 17v.200" fill="none" stroke="${I}" stroke-width="2" stroke-linecap="round"/>`, 'role'));

/* ---------- portraits: flat poster heads built from parts ---------- */
const hats = {
  wide: (c, b) => `<path d="M7 25c9-5 41-5 50 0-9 5-41 5-50 0z" fill="${c}"/><path d="M19 23c0-19 5-14 13-12 8-2 13-7 13 12z" fill="${c}"/><path d="M19 19h26v4H19z" fill="${b}"/>`,
  curl: (c, b) => `<path d="M4 17c6 8 12 9 28 9s22-1 28-9c0 9-6 13-28 13S4 26 4 17z" fill="${c}"/><path d="M19 26c-1-20 6-19 13-15 7-4 14-5 13 15z" fill="${c}"/><path d="M19 21h26v4H19z" fill="${b}"/>`,
  bowler: (c, b) => `<path d="M12 24c8-3 32-3 40 0 0 4-40 4-40 0z" fill="${c}"/><path d="M17 23C16 3 48 3 47 23z" fill="${c}"/><path d="M17 19h30v4H17z" fill="${b}"/>`,
  flat: (c, b) => `<path d="M8 23h48v5H8z" fill="${c}"/><path d="M18 11h28v13H18z" fill="${c}"/><path d="M18 19h28v4H18z" fill="${b}"/>`,
  straw: (c, b) => `<path d="M3 27C14 19 50 19 61 27c-12 4-46 4-58 0z" fill="${c}"/><path d="M20 23c0-15 24-15 24 0z" fill="${c}"/><path d="M20 19h24v4H20z" fill="${b}"/>`,
  feather: (c, b) => `${hats.flat(c, b)}<path d="M43 22c1-11 6-17 13-19 0 9-4 15-11 20z" fill="${b}"/>`,
  scarf: (c) => `<path d="M16 28C15 6 49 6 48 28c-8-6-24-6-32 0z" fill="${c}"/><path d="M47 25l10 5-4 5-8-5z" fill="${c}"/><g fill="#fff"><circle cx="25" cy="17" r="1.800"/><circle cx="33" cy="14" r="1.800"/><circle cx="41" cy="18" r="1.800"/></g>`,
  none: () => '',
};
const hairs = {
  short: (h) => `<path d="M17 34c-2-22 32-22 30 0l-3-8H20z" fill="${h}"/>`,
  long: (h) => `<path d="M16 30c0-22 32-22 32 0 2 10 1 18 5 24H40V30H24v24H11c4-6 3-14 5-24z" fill="${h}"/>`,
  braid: (h) => `<path d="M17 32c-1-22 31-22 30 0l-4-7H21z" fill="${h}"/><path d="M15 32c5 4 4 8 1 11 4 3 3 7-1 11-5-4-5-8-2-11-3-4-3-8 2-11zM49 32c-5 4-4 8-1 11-4 3-3 7 1 11 5-4 5-8 2-11 3-4 3-8-2-11z" fill="${h}"/>`,
  curly: (h) => `<g fill="${h}"><circle cx="18" cy="24" r="8"/><circle cx="27" cy="17" r="8"/><circle cx="38" cy="17" r="8"/><circle cx="46" cy="24" r="8"/><circle cx="15" cy="34" r="6"/><circle cx="49" cy="34" r="6"/></g>`,
  none: () => '',
};
const faces = {
  none: () => '',
  tache: (h) => `<path d="M32 40c-3-3-10-2-12 4 5 0 9 0 12-2 3 2 7 2 12 2-2-6-9-7-12-4z" fill="${h}"/>`,
  handle: (h) => `<path d="M32 40c-4-2-10 0-12 2-3 1-4-1-4-3-3 6 6 9 16 4 10 5 19 2 16-4 0 2-1 4-4 3-2-2-8-4-12-2z" fill="${h}"/>`,
  beard: (h) => `<path d="M18 34c0 6 5 5 8 5h12c3 0 8 1 8-5 2 14-4 22-14 22S16 48 18 34z" fill="${h}"/><path d="M28 44h8" stroke="#fff" stroke-width="2"/>`,
  big: (h) => `<path d="M17 33c0 6 6 6 9 5h12c3 1 9 1 9-5 5 18-4 29-15 29S12 51 17 33z" fill="${h}"/><path d="M28 44h8" stroke="#23203f" stroke-width="2"/>`,
  goat: (h) => `<path d="M27 47h10l-5 11z" fill="${h}"/><path d="M27 43h10" stroke="${h}" stroke-width="2.500"/>`,
  mask: (h) => `<path d="M17 38c10 3 20 3 30 0-1 11-7 19-15 19s-14-8-15-19z" fill="${h}"/>`,
  lips: () => '<path d="M28 45c2-2 3-1 4 0 1-1 2-2 4 0-2 3-6 3-8 0z" fill="#d3323f"/>',
  scar: () => '<path d="M41 28l4 9M40 32l4-1M41 35l4-1" stroke="#a03038" stroke-width="1.600"/>',
};
const skins = ['#f6cfa8', '#e0a878', '#b87a4e', '#8a5636'];
// background, skin, hat, hat colour, band, hair, hair colour, face, face colour, coat, extra
const LOOK = {
  bart: ['#9fd0da', 0, 'flat', '#23203f', R, 'short', '#8c4a22', 'scar', '', '#8a5ba6'],
  black: ['#f0626d', 1, 'bowler', '#23203f', '#fff', 'none', '', 'goat', '#23203f', '#23203f', '<path d="M27 58l5-4 5 4v6H27z" fill="#fff"/><path d="M32 57l3 3-3 4-3-4z" fill="#d3323f"/>'],
  calamity: [Y, 1, 'curl', '#a4633a', '#fff', 'braid', '#c46a2b', 'lips', '', '#3f8a72'],
  gringo: ['#a9d3b5', 2, 'none', '', '', 'long', '#23203f', 'tache', '#23203f', '#d3323f', '<path d="M12 60l40-6v5l-40 7z" fill="#ffc233"/>'],
  jesse: ['#c9a9dc', 2, 'wide', '#3f8a72', Y, 'none', '', 'mask', '#d3323f', '#23203f'],
  jourdonnais: ['#9fd0da', 3, 'scarf', '#3f8a72', '', 'none', '', 'beard', '#23203f', '#a4633a'],
  kit: ['#ffc233', 0, 'feather', '#8a5ba6', '#d3323f', 'long', '#d9d6df', 'tache', '#d9d6df', '#a4633a'],
  lucky: ['#a9d3b5', 0, 'bowler', '#3f8a72', '#ffc233', 'short', '#c46a2b', 'none', '', '#ffc233', '<g fill="#3f8a72" stroke="#23203f"><circle cx="44" cy="56" r="3"/><circle cx="48" cy="59" r="3"/><circle cx="43" cy="61" r="3"/></g>'],
  paul: ['#f0a8ae', 0, 'none', '', '', 'curly', '#6b6480', 'none', '', '#8a5ba6', '<g fill="none" stroke="#23203f" stroke-width="2"><circle cx="25" cy="34" r="5"/><circle cx="39" cy="34" r="5"/><path d="M30 34h4"/></g>'],
  pedro: ['#ffc233', 2, 'straw', '#fff1b8', '#d3323f', 'none', '', 'handle', '#23203f', '#fff'],
  rose: ['#9fd0da', 1, 'none', '', '', 'curly', '#d3323f', 'lips', '', '#23203f', '<path d="M45 14c4-4 9 0 6 5s-10 1-6-5z" fill="#ffc233" stroke="#23203f"/>'],
  sid: ['#c9a9dc', 1, 'flat', '#a4633a', '#ffc233', 'none', '', 'big', '#8c4a22', '#3f8a72'],
  slab: ['#f0626d', 0, 'none', '', '', 'none', '', 'scar', '', '#23203f', '<path d="M22 27l8 3M42 27l-8 3" stroke="#23203f" stroke-width="3"/>'],
  suzy: ['#a9d3b5', 3, 'wide', '#d3323f', '#fff', 'long', '#23203f', 'lips', '', '#ffc233'],
  sam: ['#d9d6df', 0, 'none', '', '', 'none', '', 'none', '', '#23203f', '<path d="M8 54c6-9 14-6 24 2 10-8 18-11 24-2v10H8z" fill="#fff" stroke="#23203f" stroke-width="2"/><path d="M30 34h5l1 9-7-2z" fill="#e0a878" stroke="#23203f" stroke-width="1.500"/>'],
  willy: ['#ffc233', 0, 'wide', '#9fd0da', '#23203f', 'short', '#e2a93b', 'none', '', '#d3323f', '<g fill="#c98a5a"><circle cx="24" cy="39" r="1"/><circle cx="27" cy="41" r="1"/><circle cx="40" cy="39" r="1"/><circle cx="37" cy="41" r="1"/></g>'],
  claus: ['#a9d3b5', 0, 'curl', '#d3323f', '#fff', 'none', '', 'big', '#fff', '#d3323f'],
  johnny: ['#9fd0da', 1, 'bowler', '#8a5ba6', '#d3323f', 'short', '#23203f', 'handle', '#23203f', '#ffc233'],
  will: ['#f0a8ae', 0, 'none', '', '', 'none', '', 'big', '#d9d6df', '#fff', '<path d="M18 27c3-4 25-4 28 0" stroke="#3f8a72" stroke-width="5" fill="none"/>'],
};
export function portrait(id) {
  const [bg, sk, hat, hc, band, hair, hcol, face, fcol, coat, more = ''] = LOOK[id];
  const line = 'stroke="#23203f" stroke-width="1.800" stroke-linejoin="round"';
  return `<svg viewBox="0 0 64 64" class="face" aria-hidden="true"><rect width="64" height="64" fill="${bg}"/><g ${line}>${hair === 'long' || hair === 'curly' ? hairs[hair](hcol) : ''}<path d="M7 66c0-12 11-14 25-14s25 2 25 14z" fill="${coat}"/><path d="M27 45h10v10c-3 3-7 3-10 0z" fill="${skins[sk]}"/><path d="M18 27c0-16 28-16 28 0v10c0 9-7 14-14 14s-14-5-14-14z" fill="${skins[sk]}"/>${hair !== 'long' && hair !== 'curly' ? hairs[hair](hcol) : ''}</g><circle cx="26" cy="34" r="1.900" fill="#23203f"/><circle cx="38" cy="34" r="1.900" fill="#23203f"/>${face === 'none' ? '<path d="M28 44c3 1 5 1 8-1" stroke="#23203f" stroke-width="1.800" fill="none"/>' : ''}<g ${face === 'scar' ? '' : line}>${faces[face](fcol)}</g>${face === 'scar' ? '<path d="M27 45h10" stroke="#23203f" stroke-width="1.800"/>' : ''}<g ${line}>${hats[hat](hc, band)}</g>${more}</svg>`;
}
export const scene = () => `<svg viewBox="0 0 400 210" preserveAspectRatio="xMidYMax slice" class="scene" aria-hidden="true"><rect width="400" height="210" fill="var(--sky)"/><circle cx="200" cy="78" r="56" fill="var(--sun)"/><path d="M0 150h36l8-52h58l9 34h34l7 18h96l10-40h20l5-28h62l8 40h47v90H0z" fill="var(--mesa)"/><path d="M44 98h58l3 11H42zM283 82h62l2 11h-66z" fill="var(--mesa2)"/><path d="M0 162c90-16 300-16 400 0v48H0z" fill="var(--sand)"/><g fill="none" stroke="var(--sage)" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"><path d="M352 186v-68M352 156h-19v-19M352 148h18v-17"/></g></svg>`;
