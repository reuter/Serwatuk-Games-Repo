// Original hand-crafted SVG artwork and iconography for Dungeon Pages.
// Illuminated Parchment & Ink style: bold ink outlines, warm heraldic fills,
// readable at both miniature dungeon tile scale and full Hero portrait scale.

const svg = (vb, body, cls = 'ico') =>
  `<svg class="${cls}" viewBox="${vb}" aria-hidden="true" focusable="false">${body}</svg>`;

export function dieFaceSvg(val, kind = 'good') {
  const pips = {
    1: [[16, 16]],
    2: [[9.5, 9.5], [22.5, 22.5]],
    3: [[9.5, 9.5], [16, 16], [22.5, 22.5]],
    4: [[9.5, 9.5], [22.5, 9.5], [9.5, 22.5], [22.5, 22.5]],
    5: [[9.5, 9.5], [22.5, 9.5], [16, 16], [9.5, 22.5], [22.5, 22.5]],
    6: [[9.5, 8.5], [22.5, 8.5], [9.5, 16], [22.5, 16], [9.5, 23.5], [22.5, 23.5]],
  }[val] || [];
  const fill = kind === 'evil' ? '#241f2a' : '#fffaf0';
  const stroke = kind === 'evil' ? '#5e516b' : '#2c2218';
  const pip = kind === 'evil' ? '#f7e5c3' : '#261b12';
  const dots = pips.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.6" fill="${pip}"/>`).join('');
  return svg(
    '0 0 32 32',
    `<rect x="2" y="2" width="28" height="28" rx="6" fill="${fill}" stroke="${stroke}" stroke-width="2.2"/>${dots}`,
    'die-svg'
  );
}

export function rangeArt(dir) {
  switch (dir) {
    case 'orthogonal':
      return svg('0 0 24 24', '<path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>');
    case 'diagonal':
      return svg('0 0 24 24', '<path d="M5 5l14 14M19 5L5 19M5 5h4M5 5v4M19 5h-4M19 5v4M5 19h4M5 19v-4M19 19h-4M19 19v-4" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>');
    case 'orthogonal_or_diagonal':
      return svg('0 0 24 24', '<path d="M12 3v18M3 12h18M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>');
    case 'straight_line':
      return svg('0 0 24 24', '<path d="M4 12h16M4 12l3-3M4 12l3 3M20 12l-3-3M20 12l-3 3M12 4v16" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>');
    case 'diagonal_line':
      return svg('0 0 24 24', '<path d="M5 19L19 5M19 5h-5M19 5v5M5 19h5M5 19v-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>');
    default:
      return '';
  }
}

export function itemArt(kind, amount = 1) {
  switch (kind) {
    case 'coin':
      if (amount > 1) {
        return svg('0 0 32 32', '<circle cx="12" cy="13" r="8" fill="#d99b26" stroke="#4a310a" stroke-width="2"/><circle cx="12" cy="13" r="4.8" fill="none" stroke="#fff0b8" stroke-width="1.3"/><circle cx="20" cy="20" r="8" fill="#f0b63a" stroke="#4a310a" stroke-width="2"/><circle cx="20" cy="20" r="4.8" fill="none" stroke="#fff3c4" stroke-width="1.3"/><text x="20" y="23.5" text-anchor="middle" font-size="9" font-weight="800" fill="#4a310a">2</text>');
      }
      return svg('0 0 32 32', '<circle cx="16" cy="16" r="10" fill="#eab035" stroke="#4a310a" stroke-width="2.2"/><circle cx="16" cy="16" r="6.4" fill="none" stroke="#fff1ba" stroke-width="1.5"/><path d="M16 11v10M13.5 13.5h5" stroke="#4a310a" stroke-width="1.8" stroke-linecap="round"/>');
    case 'key':
      return svg('0 0 32 32', '<circle cx="11" cy="13" r="6" fill="#eab035" stroke="#4a310a" stroke-width="2.2"/><circle cx="11" cy="13" r="2.2" fill="#fffaf0"/><path d="M15.5 17.5L26 28M21 23l3-3M24 26l3-3" fill="none" stroke="#4a310a" stroke-width="2.6" stroke-linecap="round"/>');
    case 'health_potion':
      return svg('0 0 32 32', '<rect x="13" y="4" width="6" height="4" rx="1" fill="#8b6240" stroke="#361c1c" stroke-width="1.6"/><path d="M13 8h6l1 4c4 1.8 6 5.4 6 9.5A6.5 6.5 0 0 1 19.5 28h-7A6.5 6.5 0 0 1 6 21.5c0-4.1 2-7.7 6-9.5z" fill="#d94662" stroke="#361c1c" stroke-width="2"/><path d="M16 15.5v7M12.5 19h7" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>');
    case 'poison_potion':
      return svg('0 0 32 32', '<rect x="13" y="4" width="6" height="4" rx="1" fill="#7c5d42" stroke="#18301d" stroke-width="1.6"/><path d="M13 8h6l1 4c4 1.8 6 5.4 6 9.5A6.5 6.5 0 0 1 19.5 28h-7A6.5 6.5 0 0 1 6 21.5c0-4.1 2-7.7 6-9.5z" fill="#3a9c59" stroke="#18301d" stroke-width="2"/><circle cx="13.5" cy="19" r="1.7" fill="#e9ffec"/><circle cx="18.5" cy="19" r="1.7" fill="#e9ffec"/><path d="M13.5 23.2h5" stroke="#e9ffec" stroke-width="1.8" stroke-linecap="round"/>');
    case 'teleport_potion':
      return svg('0 0 32 32', '<rect x="13" y="4" width="6" height="4" rx="1" fill="#7c5d42" stroke="#142b38" stroke-width="1.6"/><path d="M13 8h6l1 4c4 1.8 6 5.4 6 9.5A6.5 6.5 0 0 1 19.5 28h-7A6.5 6.5 0 0 1 6 21.5c0-4.1 2-7.7 6-9.5z" fill="#2b8ea8" stroke="#142b38" stroke-width="2"/><path d="M17 14l-4.5 5.5h4L15 25l4.5-5.5h-4z" fill="#e8fbff"/>');
    case 'intellect_potion':
      return svg('0 0 32 32', '<rect x="13" y="4" width="6" height="4" rx="1" fill="#7c5d42" stroke="#2a163d" stroke-width="1.6"/><path d="M13 8h6l1 4c4 1.8 6 5.4 6 9.5A6.5 6.5 0 0 1 19.5 28h-7A6.5 6.5 0 0 1 6 21.5c0-4.1 2-7.7 6-9.5z" fill="#7c42a8" stroke="#2a163d" stroke-width="2"/><path d="M16 14.5l1.3 3.2 3.2 1.3-3.2 1.3L16 23.5l-1.3-3.2-3.2-1.3 3.2-1.3z" fill="#fff0b3"/>');
    case 'speed_potion':
      return svg('0 0 32 32', '<rect x="13" y="4" width="6" height="4" rx="1" fill="#7c5d42" stroke="#452308" stroke-width="1.6"/><path d="M13 8h6l1 4c4 1.8 6 5.4 6 9.5A6.5 6.5 0 0 1 19.5 28h-7A6.5 6.5 0 0 1 6 21.5c0-4.1 2-7.7 6-9.5z" fill="#e08b26" stroke="#452308" stroke-width="2"/><path d="M17.5 13.5L13 19.5h3.5l-1.5 5 4.5-6H16z" fill="#fff6cc"/>');
    case 'strength_potion':
      return svg('0 0 32 32', '<rect x="13" y="4" width="6" height="4" rx="1" fill="#7c5d42" stroke="#26201c" stroke-width="1.6"/><path d="M13 8h6l1 4c4 1.8 6 5.4 6 9.5A6.5 6.5 0 0 1 19.5 28h-7A6.5 6.5 0 0 1 6 21.5c0-4.1 2-7.7 6-9.5z" fill="#7d6e63" stroke="#26201c" stroke-width="2"/><path d="M11 20c0-2.5 2-4 5-4s5 1.5 5 4M13 20v3.5M19 20v3.5M13 22h6" fill="none" stroke="#fff2d6" stroke-width="2" stroke-linecap="round"/>');
    default:
      return '';
  }
}

export function tileArt(type, trapId = '', extra = {}) {
  switch (type) {
    case 'door':
      return svg('0 0 32 32', '<path d="M7 28V14a9 9 0 0 1 18 0v14z" fill="#9a6436" stroke="#2c1d11" stroke-width="2.2"/><path d="M12 6.5V28M20 6.5V28M7 15h18M7 22h18" stroke="#2c1d11" stroke-width="1.4" opacity=".6"/><circle cx="21" cy="19" r="1.8" fill="#f3c64f"/>');
    case 'chest':
      return svg('0 0 32 32', '<rect x="4" y="10" width="24" height="17" rx="3" fill="#a8682c" stroke="#2e1b0b" stroke-width="2.2"/><path d="M4 16h24" stroke="#2e1b0b" stroke-width="2.2"/><rect x="13" y="13.5" width="6" height="6" rx="1.2" fill="#f4c542" stroke="#2e1b0b" stroke-width="1.6"/><path d="M8 10v17M24 10v17" stroke="#f4c542" stroke-width="1.6" opacity=".8"/>');
    case 'locked':
      return svg('0 0 32 32', '<path d="M11 14v-3.5a5 5 0 0 1 10 0V14" fill="none" stroke="#efe6d6" stroke-width="2.6" stroke-linecap="round"/><rect x="8" y="14" width="16" height="13" rx="2.5" fill="#d9cbb4" stroke="#2b211a" stroke-width="2"/><circle cx="16" cy="20" r="2" fill="#2b211a"/><path d="M16 21v3" stroke="#2b211a" stroke-width="2" stroke-linecap="round"/>');
    case 'combo_lock': {
      const req = Array.isArray(extra.comboReq) ? extra.comboReq.join('·') : '•';
      return svg(
        '0 0 32 32',
        `<path d="M11 12V9a5 5 0 0 1 10 0v3" fill="none" stroke="#f3e6cc" stroke-width="2.4" stroke-linecap="round"/><rect x="4" y="12" width="24" height="16" rx="3" fill="#c9a86a" stroke="#2b2012" stroke-width="2"/><text x="16" y="23.5" text-anchor="middle" font-size="10.5" font-weight="800" fill="#23170a">${req}</text>`
      );
    }
    case 'crushed':
      return svg('0 0 32 32', '<rect x="3" y="3" width="26" height="26" rx="3" fill="#4f463f" stroke="#211b17" stroke-width="2"/><path d="M8 8l16 16M24 8L8 24" stroke="#e8d7bd" stroke-width="3.2" stroke-linecap="round"/>');
    case 'chasm':
      if (extra.bridged) {
        return svg('0 0 32 32', '<path d="M3 7l6 6-4 7 6 7M21 5l5 7-4 8 6 7" stroke="#5b4837" stroke-width="1.6" fill="none" opacity=".45"/><rect x="5" y="10" width="22" height="12" rx="2" fill="#c79557" stroke="#3c2612" stroke-width="2"/><path d="M10 10v12M16 10v12M22 10v12" stroke="#3c2612" stroke-width="1.4"/>');
      }
      return svg('0 0 32 32', '<path d="M5 4l7 7-5 7 7 10M19 4l-4 8 6 6-5 10" fill="none" stroke="#4d3d35" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M11 10l4 3-3 5" fill="none" stroke="#857166" stroke-width="1.5"/>');
    case 'lever':
      return svg('0 0 32 32', '<rect x="7" y="21" width="18" height="6" rx="2" fill="#8b7d70" stroke="#2c2218" stroke-width="2"/><path d="M16 21L23 8" stroke="#3a2d22" stroke-width="3" stroke-linecap="round"/><circle cx="24" cy="7" r="3.5" fill="#d4523a" stroke="#2c2218" stroke-width="1.8"/>');
    case 'stairs':
      return svg('0 0 32 32', '<path d="M5 26h22V6h-5v5h-5v5h-5v5H5z" fill="#cbbca4" stroke="#30251b" stroke-width="2" stroke-linejoin="round"/><path d="M7 11l6-5m0 0H8m5 0v5" fill="none" stroke="#6d4c2a" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>');
    case 'tunnel':
      return svg('0 0 32 32', '<circle cx="16" cy="16" r="11" fill="#d6eef5" stroke="#2b6e87" stroke-width="2"/><path d="M16 9a7 7 0 1 1-6.5 9.5M16 12.5a3.5 3.5 0 1 1-3 5" fill="none" stroke="#2b6e87" stroke-width="2.1" stroke-linecap="round"/>');
    case 'plate':
      return svg('0 0 32 32', '<circle cx="16" cy="16" r="10.5" fill="none" stroke="#78528a" stroke-width="2.2"/><circle cx="16" cy="16" r="5.5" fill="none" stroke="#78528a" stroke-width="1.8" stroke-dasharray="3 2"/>');
    case 'chute':
      if (extra.blockedX) {
        return svg('0 0 32 32', '<rect x="4" y="4" width="24" height="24" rx="4" fill="#5e544b" stroke="#261f1a" stroke-width="2"/><path d="M9 9l14 14M23 9L9 23" stroke="#f5ead6" stroke-width="3.2" stroke-linecap="round"/>');
      }
      return svg('0 0 32 32', '<rect x="5" y="5" width="22" height="22" rx="3" fill="none" stroke="#78528a" stroke-width="2.2" stroke-dasharray="5 3"/>');
    case 'trap': {
      const base = (trapId || '').replace(/_(thorne|havington|hoggle|bordertown|filgan)$/, '');
      if (base === 'cursed_fog') {
        return svg('0 0 32 32', '<path d="M5 12c4-3 8 3 12 0s8 3 10 0M5 20c4-3 8 3 12 0s8 3 10 0" fill="none" stroke="#4b7b9e" stroke-width="2.4" stroke-linecap="round"/>');
      }
      if (base === 'poison_dart') {
        return svg('0 0 32 32', '<path d="M6 26L25 7M19 7h6v6M9 19l4 4" fill="none" stroke="#3f8054" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>');
      }
      if (base === 'spike_pit') {
        return svg('0 0 32 32', '<path d="M5 25L9 9l4 16M12 25l4-18 4 18M19 25l4-16 4 16M4 25h24" fill="none" stroke="#6c5a7a" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>');
      }
      if (base === 'underwater') {
        return svg('0 0 32 32', '<path d="M4 13c3-3 5-3 8 0s5 3 8 0 5-3 8 0M4 21c3-3 5-3 8 0s5 3 8 0 5-3 8 0" fill="none" stroke="#2c7fa3" stroke-width="2.4" stroke-linecap="round"/>');
      }
      if (base === 'shifting_tiles') {
        return svg('0 0 32 32', '<path d="M7 11h12v12M19 11l-4-4M19 11l-4 4M19 23l-4-4M19 23l4-4" fill="none" stroke="#5b6d8a" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>');
      }
      if (base === 'snap_trap') {
        return svg('0 0 32 32', '<path d="M5 17c0-6 5-10 11-10s11 4 11 10M5 17l3-3 3 3 2.5-3 2.5 3 2.5-3 2.5 3 3-3 3 3" fill="none" stroke="#9e2828" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="16" cy="22" r="4" fill="#d94646" stroke="#4a1111" stroke-width="1.8"/>');
      }
      if (base === 'cursed_rune') {
        return svg('0 0 32 32', '<path d="M16 5v22M10 10l6-5 6 5M10 22l12-10M10 12l12 10" fill="none" stroke="#5a4ba3" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>');
      }
      if (base === 'odd_statue') {
        return svg('0 0 32 32', '<path d="M10 27h12l-1-6 3-5c0-5-3.5-9-8-9s-8 4-8 9l3 5z" fill="#b3a796" stroke="#362c22" stroke-width="2" stroke-linejoin="round"/><circle cx="13.5" cy="14" r="1.5" fill="#7c42a8"/><circle cx="18.5" cy="14" r="1.5" fill="#7c42a8"/><path d="M13 19h6" stroke="#362c22" stroke-width="1.8" stroke-linecap="round"/>');
      }
      if (base === 'echo_chamber') {
        const rot = { R: 0, D: 90, L: 180, U: 270 }[extra.echoDir || 'R'] || 0;
        return svg('0 0 32 32', `<g transform="rotate(${rot} 16 16)"><circle cx="16" cy="16" r="11" fill="#dbe6f7" stroke="#3c6099" stroke-width="1.8"/><path d="M8 16h14M16 10l6 6-6 6" fill="none" stroke="#284c85" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M11 11.5a7 7 0 0 0 0 9" fill="none" stroke="#6286bd" stroke-width="1.8" stroke-linecap="round"/></g>`);
      }
      if (base === 'lightning_orb') {
        return svg('0 0 32 32', '<circle cx="16" cy="16" r="11" fill="#e6f0ff" stroke="#3d65a8" stroke-width="1.8"/><path d="M18 6l-7 11h5l-2 9 7-11h-5z" fill="#4f83d6" stroke="#1e3c70" stroke-width="1.4" stroke-linejoin="round"/>');
      }
      if (base === 'shallow_grave') {
        return svg('0 0 32 32', '<path d="M8 26V14a8 8 0 0 1 16 0v12z" fill="#b4b0c2" stroke="#3b364a" stroke-width="2"/><path d="M5 26h22M12 14h8M16 11v7" stroke="#3b364a" stroke-width="1.9" stroke-linecap="round"/>');
      }
      if (base === 'powderkeg') {
        return svg('0 0 32 32', '<path d="M9 11c-2 4-2 10 0 14h14c2-4 2-10 0-14z" fill="#a86d3b" stroke="#3b2312" stroke-width="1.9" stroke-linejoin="round"/><path d="M8.5 15h15M8.5 21h15" stroke="#4f4959" stroke-width="2"/><path d="M16 11c0-3 2-5 5-5" fill="none" stroke="#3b2312" stroke-width="1.8" stroke-linecap="round"/><circle cx="22.5" cy="6" r="2.8" fill="#e89a2c"/><circle cx="22.5" cy="6" r="1.4" fill="#d94e36"/>');
      }
      if (base === 'sliding_wall') {
        return svg('0 0 32 32', '<rect x="5" y="6" width="22" height="20" rx="2" fill="#d2d8e6" stroke="#485673" stroke-width="1.8"/><path d="M11 6l-3 20M17 6l-3 20M23 6l-3 20" stroke="#485673" stroke-width="2.2" stroke-linecap="round"/>');
      }
      if (base === 'swinging_log') {
        return svg('0 0 32 32', '<path d="M9 5v12M23 5v12" stroke="#5b667a" stroke-width="2" stroke-dasharray="2.5 2"/><rect x="5" y="16" width="22" height="9" rx="4" fill="#9e6d40" stroke="#3b2310" stroke-width="1.9"/><circle cx="9" cy="20.5" r="2.5" fill="#c99c6b" stroke="#3b2310" stroke-width="1.4"/><path d="M14 19h8M15 22h6" stroke="#5e3a1c" stroke-width="1.5" stroke-linecap="round"/>');
      }
      if (base === 'sticky_honey') {
        return svg('0 0 32 32', '<path d="M6 12c0-3 4-5 10-5s10 2 10 5c0 2-1.5 3.5-2 6s-1 7-3.5 7-2.5-4-4.5-4-2 5-4.5 5-3-5-3.5-8c-.5-2.5-2-4-2-6z" fill="#e6a629" stroke="#5c3908" stroke-width="1.9" stroke-linejoin="round"/><path d="M11 11c2-1 6-1 9 0" stroke="#fff0a6" stroke-width="1.8" stroke-linecap="round"/>');
      }
      if (base === 'rockslide') {
        return svg('0 0 32 32', '<path d="M5 24l4-8 6 2 3 6z" fill="#8b95a3" stroke="#2c3440" stroke-width="1.8" stroke-linejoin="round"/><path d="M14 15l5-7 7 3-2 7-7 1z" fill="#a8b2bf" stroke="#2c3440" stroke-width="1.8" stroke-linejoin="round"/><path d="M18 25l4-5 5 2-1 4z" fill="#737e8c" stroke="#2c3440" stroke-width="1.8" stroke-linejoin="round"/>');
      }
      return svg('0 0 32 32', '<path d="M16 6l10 20H6z" fill="none" stroke="#a04338" stroke-width="2.2"/>');
    }
    default:
      return '';
  }
}

export function monsterArt(defId) {
  const base = defId === 'vhor_gi_shan' ? defId : (defId || '').replace(/_(thorne|hoggle|shan|abyssal|storm|bakorio|lariss|filgan|tearburn|sunset|aqira|thatch)$/, '');
  switch (base) {
    case 'guardian':
      return svg('0 0 32 32', '<path d="M9 17a7 7 0 1 1 14 0v5l-2 3H11l-2-3z" fill="#467a8a" stroke="#182a30" stroke-width="2"/><circle cx="13" cy="16" r="2" fill="#fff7e6"/><circle cx="19" cy="16" r="2" fill="#fff7e6"/><path d="M13 22v3M16 22v3M19 22v3" stroke="#fff7e6" stroke-width="1.5"/>');
    case 'steadfast_orc':
    case 'orc':
      return svg('0 0 32 32', '<path d="M7 10l4 4M25 10l-4 4" stroke="#1b3026" stroke-width="2.6" stroke-linecap="round"/><rect x="8" y="10" width="16" height="15" rx="5" fill="#428268" stroke="#1b3026" stroke-width="2"/><circle cx="13" cy="16" r="1.8" fill="#fff5d6"/><circle cx="19" cy="16" r="1.8" fill="#fff5d6"/><path d="M11 22l2-3 2 3M17 22l2-3 2 3" fill="#fff5d6"/>');
    case 'berserk_dragon':
      return svg('0 0 48 48', '<path d="M9 10l9 7M39 10l-9 7" stroke="#2a1618" stroke-width="3.2" stroke-linecap="round"/><path d="M12 18c0-6 5-9 12-9s12 3 12 9l4 9-8 4-3 8H19l-3-8-8-4z" fill="#9c2e38" stroke="#2a1618" stroke-width="2.5" stroke-linejoin="round"/><path d="M17 21l5 2-3 3zM31 21l-5 2 3 3z" fill="#ffdf7a"/><path d="M18 33l3-4 3 4 3-4 3 4" fill="none" stroke="#fff3d6" stroke-width="2.2" stroke-linejoin="round"/>');
    case 'frozen_dragon':
      return svg('0 0 48 48', '<path d="M10 9l7 9M38 9l-7 9M24 5l-3 7h6z" fill="#a8e8ff" stroke="#133347" stroke-width="2.4" stroke-linejoin="round"/><path d="M12 19c0-6 5-9 12-9s12 3 12 9l4 8-8 5-3 8H19l-3-8-8-5z" fill="#3a8cb0" stroke="#133347" stroke-width="2.4" stroke-linejoin="round"/><path d="M17 22l5 2-3 3zM31 22l-5 2 3 3z" fill="#e8fbff"/><path d="M18 33l3-4 3 4 3-4 3 4" fill="none" stroke="#d8f5ff" stroke-width="2.2" stroke-linejoin="round"/>');
    case 'gargoyle':
      return svg('0 0 32 32', '<path d="M4 13c3-4 7-4 9 0h6c2-4 6-4 9 0l-4 8-8 5-8-5z" fill="#5b6f7a" stroke="#1c242b" stroke-width="2" stroke-linejoin="round"/><circle cx="13" cy="17" r="1.6" fill="#ffdf7a"/><circle cx="19" cy="17" r="1.6" fill="#ffdf7a"/>');
    case 'stone_gargoyle':
      return svg('0 0 32 32', '<path d="M3 12c3-5 8-4 10 0h6c2-4 7-5 10 0l-4 9-9 5-9-5z" fill="#7c8791" stroke="#222a33" stroke-width="2" stroke-linejoin="round"/><path d="M11 8l2 4M21 8l-2 4" stroke="#222a33" stroke-width="2.2" stroke-linecap="round"/><circle cx="13" cy="17" r="1.6" fill="#9cf2ff"/><circle cx="19" cy="17" r="1.6" fill="#9cf2ff"/>');
    case 'shade':
    case 'horror_shade':
      return svg('0 0 32 32', '<path d="M16 5c5.5 0 9 4.5 9 10.5V26l-3.5-2.5L18 26l-2-2.5L14 26l-3.5-2.5L7 26V15.5C7 9.5 10.5 5 16 5z" fill="#4f4875" stroke="#19162b" stroke-width="2" stroke-linejoin="round"/><circle cx="13" cy="14" r="2" fill="#e6f5ff"/><circle cx="19" cy="14" r="2" fill="#e6f5ff"/>');
    case 'stealing_shade':
      return svg('0 0 32 32', '<path d="M15 5c5.5 0 9 4 9 10v10l-3.5-2-3 2-2.5-2-2.5 2-3.5-2V15c0-6 3.5-10 9-10z" fill="#3a6875" stroke="#11242b" stroke-width="2" stroke-linejoin="round"/><circle cx="12.5" cy="13.5" r="1.7" fill="#fff2a6"/><circle cx="17.5" cy="13.5" r="1.7" fill="#fff2a6"/><circle cx="24" cy="21" r="4" fill="#e8ae38" stroke="#4f3306" stroke-width="1.5"/>');
    case 'shade_king':
      return svg('0 0 64 64', '<path d="M6 34C8 14 20 8 32 18 44 8 56 14 58 34c-6-8-12-8-16-2 0 10-4 18-10 22 4 4 9 4 12 2-4 5-12 6-17 1-3-3-1-9 2-12-7-4-11-10-11-15-4-6-10-6-12 2z" fill="#3d7380" stroke="#12272e" stroke-width="2.6" stroke-linejoin="round"/><path d="M24 14l4 8 4-5 4 5 4-8" fill="none" stroke="#12272e" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="27" cy="27" r="2.6" fill="#d6fcff"/><circle cx="37" cy="27" r="2.6" fill="#d6fcff"/>');
    case 'corrupt_rats':
      return svg('0 0 32 32', '<circle cx="10" cy="10" r="3.5" fill="#7a5e54" stroke="#241916" stroke-width="1.8"/><circle cx="22" cy="10" r="3.5" fill="#7a5e54" stroke="#241916" stroke-width="1.8"/><path d="M8 14c0-3 3.5-5 8-5s8 2 8 5l-3 9-5 4-5-4z" fill="#8f6c5e" stroke="#241916" stroke-width="2" stroke-linejoin="round"/><circle cx="13" cy="15" r="1.6" fill="#ff6666"/><circle cx="19" cy="15" r="1.6" fill="#ff6666"/><circle cx="16" cy="21" r="1.8" fill="#241916"/>');
    case 'thera':
      return svg('0 0 32 32', '<path d="M9 9l3 3 4-5 4 5 3-3v13l-7 5-7-5z" fill="#7c2838" stroke="#221018" stroke-width="2" stroke-linejoin="round"/><path d="M11 16h10M16 14v9" stroke="#f7d788" stroke-width="2.2" stroke-linecap="round"/>');
    case 'frozen_guardian':
      return svg('0 0 32 32', '<path d="M10 10l3-5 3 4 3-4 3 5" fill="#9ee3f7" stroke="#173847" stroke-width="1.8"/><path d="M9 17a7 7 0 1 1 14 0v5l-2 3H11l-2-3z" fill="#4a9bb5" stroke="#173847" stroke-width="2"/><circle cx="13" cy="17" r="1.9" fill="#e8fbff"/><circle cx="19" cy="17" r="1.9" fill="#e8fbff"/>');
    case 'hunting_spiders':
      return svg('0 0 32 32', '<path d="M5 10l6 4M4 17h7M6 24l5-4M27 10l-6 4M28 17h-7M26 24l-5-4" stroke="#2b1e29" stroke-width="2.1" stroke-linecap="round"/><ellipse cx="16" cy="14" rx="5.5" ry="5" fill="#6d3a5e" stroke="#2b1e29" stroke-width="2"/><circle cx="16" cy="21" r="4" fill="#4a2640" stroke="#2b1e29" stroke-width="2"/><circle cx="14.2" cy="19.5" r="1.1" fill="#ff7d7d"/><circle cx="17.8" cy="19.5" r="1.1" fill="#ff7d7d"/>');
    case 'stunning_spider':
      return svg('0 0 32 32', '<path d="M4 9l7 5M3 17h8M5 25l6-5M28 9l-7 5M29 17h-8M27 25l-6-5" stroke="#261a0e" stroke-width="2.2" stroke-linecap="round"/><ellipse cx="16" cy="14" rx="6" ry="5.5" fill="#c47d21" stroke="#261a0e" stroke-width="2"/><path d="M16 10l-2 4h3l-1 4" fill="none" stroke="#fff3b0" stroke-width="1.8" stroke-linecap="round"/><circle cx="16" cy="22" r="4" fill="#5e3269" stroke="#261a0e" stroke-width="2"/><circle cx="14" cy="21" r="1.2" fill="#ffe66d"/><circle cx="18" cy="21" r="1.2" fill="#ffe66d"/>');
    case 'bats':
      return svg('0 0 32 32', '<path d="M3 14c4-5 8-3 10 1l3-3 3 3c2-4 6-6 10-1-3 2-4 5-5 8-3-2-5-1-8 2-3-3-5-4-8-2-1-3-2-6-5-8z" fill="#524669" stroke="#1b1526" stroke-width="1.9" stroke-linejoin="round"/><circle cx="14.2" cy="15.5" r="1.2" fill="#ffd970"/><circle cx="17.8" cy="15.5" r="1.2" fill="#ffd970"/>');
    case 'horror_bats':
      return svg('0 0 32 32', '<path d="M3 12c4-5 8-3 10 2l3-4 3 4c2-5 6-7 10-2-3 3-4 6-5 9-3-2-5-1-8 3-3-4-5-5-8-3-1-3-2-6-5-9z" fill="#5a385e" stroke="#1f0e21" stroke-width="1.9" stroke-linejoin="round"/><circle cx="14" cy="16" r="1.5" fill="#ff6666"/><circle cx="18" cy="16" r="1.5" fill="#ff6666"/>');
    case 'grim_vampire':
    case 'horror_vampire':
      return svg('0 0 32 32', '<path d="M5 10l6 7v10h10V17l6-7-4 16H9z" fill="#6e1e2e" stroke="#210d14" stroke-width="1.9"/><circle cx="16" cy="15" r="6.5" fill="#e8ddd4" stroke="#210d14" stroke-width="2"/><circle cx="13.5" cy="14" r="1.5" fill="#b8162a"/><circle cx="18.5" cy="14" r="1.5" fill="#b8162a"/><path d="M13 18.5l1.2 2.4 1.2-2.4M16.6 18.5l1.2 2.4 1.2-2.4" fill="#fff"/>');
    case 'splatter_plant':
      return svg('0 0 32 32', '<path d="M16 27V15M16 21c-5 0-8-2-9-5 4-1 7 1 9 5zm0-2c5 0 8-2 9-5-4-1-7 1-9 5z" fill="#3a8a4c" stroke="#17331d" stroke-width="1.8"/><circle cx="16" cy="11" r="6.5" fill="#7a3b7d" stroke="#241026" stroke-width="2"/><circle cx="7" cy="7" r="1.8" fill="#6bd46e"/><circle cx="25" cy="8" r="1.8" fill="#6bd46e"/><path d="M12 10l4 4 4-4" fill="none" stroke="#ffeb99" stroke-width="2"/>');
    case 'werewolf':
      return svg('0 0 32 32', '<path d="M8 14L7 6l6 4h6l6-4-1 8-2 8-6 5-6-5z" fill="#6b5547" stroke="#241a14" stroke-width="2" stroke-linejoin="round"/><circle cx="13" cy="15" r="1.6" fill="#ffcf4a"/><circle cx="19" cy="15" r="1.6" fill="#ffcf4a"/><path d="M13 21l1.5-2 1.5 2 1.5-2 1.5 2" fill="none" stroke="#fff6e0" stroke-width="1.6"/>');
    case 'cultist':
      return svg('0 0 32 32', '<path d="M16 4l9 12-3 11H10L7 16z" fill="#3a6b6e" stroke="#14292b" stroke-width="2" stroke-linejoin="round"/><path d="M11 16h10l-5 6z" fill="#14292b"/><circle cx="14" cy="17.5" r="1.3" fill="#9cf2e6"/><circle cx="18" cy="17.5" r="1.3" fill="#9cf2e6"/>');
    case 'steadfast_cultist':
      return svg('0 0 32 32', '<path d="M16 4l9 11-3 12H10L7 15z" fill="#5e3a4c" stroke="#24111b" stroke-width="2" stroke-linejoin="round"/><path d="M11 15h10v6l-5 4-5-4z" fill="#b09c84" stroke="#24111b" stroke-width="1.6"/><circle cx="14" cy="17.5" r="1.3" fill="#ffe680"/><circle cx="18" cy="17.5" r="1.3" fill="#ffe680"/>');
    case 'gareth':
      return svg('0 0 32 32', '<path d="M4 13h24l-5-6H9z" fill="#4f3723" stroke="#1f140b" stroke-width="2" stroke-linejoin="round"/><circle cx="16" cy="19" r="7" fill="#7d4a2d" stroke="#1f140b" stroke-width="2"/><circle cx="13.5" cy="18" r="1.4" fill="#ffe066"/><circle cx="18.5" cy="18" r="1.4" fill="#ffe066"/><path d="M12 22.5l2-1.5 2 1.5 2-1.5 2 1.5" fill="none" stroke="#f7e8d0" stroke-width="1.6"/>');
    case 'serpent':
      return svg('0 0 32 32', '<path d="M8 25c0-5 14-3 14-9 0-5-10-4-10-9 0-2 3-3 6-2" fill="none" stroke="#3c8a4b" stroke-width="4.5" stroke-linecap="round"/><circle cx="19" cy="7" r="3.2" fill="#3c8a4b" stroke="#16331b" stroke-width="1.6"/><path d="M22 7h4M26 7l2-2M26 7l2 2" stroke="#cc3333" stroke-width="1.4" stroke-linecap="round"/><circle cx="19.5" cy="6.2" r="1" fill="#ffe866"/>');
    case 'vilsa_lapree':
      return svg('0 0 32 32', '<path d="M6 12c2-4 5-6 10-6s8 2 10 6M4 18c2-2 4-2 5 1M28 18c-2-2-4-2-5 1M7 7l3 4M25 7l-3 4" fill="none" stroke="#2d7a66" stroke-width="2.2" stroke-linecap="round"/><circle cx="16" cy="18" r="7.5" fill="#4e9482" stroke="#14332b" stroke-width="2"/><circle cx="13.2" cy="17" r="1.5" fill="#ffeb80"/><circle cx="18.8" cy="17" r="1.5" fill="#ffeb80"/><path d="M13 21.5c2 1.4 4 1.4 6 0" fill="none" stroke="#14332b" stroke-width="1.6" stroke-linecap="round"/>');
    case 'berserk_piranha':
      return svg('0 0 32 32', '<path d="M5 16c3-7 10-9 17-7l5-4-2 11 2 11-5-4c-7 2-14 0-17-7z" fill="#3c8c9e" stroke="#123038" stroke-width="2" stroke-linejoin="round"/><circle cx="11" cy="13.5" r="1.6" fill="#ffeb78"/><path d="M6 17l3-2 2 2 2-2 2 2" fill="none" stroke="#fff" stroke-width="1.6"/>');
    case 'corrupt_whelk':
      return svg('0 0 56 56', '<path d="M14 42c-6-9-4-23 6-30 11-7 25-3 29 9 3 9-2 19-11 22-8 2-15-3-16-10-1-5 3-10 8-10 4 0 7 3 6 7" fill="#5e99a6" stroke="#16333b" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M14 42l-6 9M20 44l-3 9M26 45l1 8M33 44l5 8" stroke="#16333b" stroke-width="2.6" stroke-linecap="round"/>');
    case 'hornet':
      return svg('0 0 32 32', '<ellipse cx="13" cy="11" rx="5" ry="3" transform="rotate(-25 13 11)" fill="#d8f0ff" stroke="#1f3640" stroke-width="1.5"/><ellipse cx="19" cy="11" rx="5" ry="3" transform="rotate(25 19 11)" fill="#d8f0ff" stroke="#1f3640" stroke-width="1.5"/><ellipse cx="16" cy="18" rx="6.5" ry="5" fill="#e6aa29" stroke="#2e1e06" stroke-width="2"/><path d="M11 16h10M11 20h10" stroke="#2e1e06" stroke-width="2"/><path d="M16 23l0 4" stroke="#2e1e06" stroke-width="2" stroke-linecap="round"/>');
    case 'swarming_nest':
      return svg('0 0 32 32', '<ellipse cx="16" cy="17" rx="10" ry="9" fill="#d9a84e" stroke="#3b2608" stroke-width="2"/><path d="M7 13h18M6.5 17h19M7.5 21h17" stroke="#6b440e" stroke-width="1.8"/><circle cx="16" cy="19" r="2.6" fill="#2b1904"/>');
    case 'commanding_queen':
      return svg('0 0 32 32', '<path d="M10 9l2-4 4 3 4-3 2 4z" fill="#f0c23a" stroke="#382304" stroke-width="1.6"/><ellipse cx="9" cy="14" rx="5" ry="3" transform="rotate(-25 9 14)" fill="#e8f7ff" stroke="#1c3540" stroke-width="1.5"/><ellipse cx="23" cy="14" rx="5" ry="3" transform="rotate(25 23 14)" fill="#e8f7ff" stroke="#1c3540" stroke-width="1.5"/><ellipse cx="16" cy="19" rx="6.5" ry="6" fill="#c97a1e" stroke="#381d04" stroke-width="2"/><path d="M10.5 17h11M11 21h10" stroke="#381d04" stroke-width="2"/>');
    case 'raven':
      return svg('0 0 32 32', '<path d="M10 25l3-8c0-6 3-10 8-10 2 0 4 1 5 3l3 1-3 2c-1 5-4 9-9 12z" fill="#3a4c5e" stroke="#121a21" stroke-width="2" stroke-linejoin="round"/><circle cx="21" cy="11" r="1.4" fill="#ffdf78"/>');
    case 'frozen_orc':
      return svg('0 0 32 32', '<path d="M7 9l4 4M25 9l-4 4" stroke="#123040" stroke-width="2.6" stroke-linecap="round"/><rect x="8" y="10" width="16" height="15" rx="5" fill="#4f99b8" stroke="#123040" stroke-width="2"/><circle cx="13" cy="16" r="1.8" fill="#e6fbff"/><circle cx="19" cy="16" r="1.8" fill="#e6fbff"/><path d="M11 22l2-3 2 3M17 22l2-3 2 3" fill="#e6fbff"/>');
    case 'twin_griffins':
      return svg('0 0 32 32', '<path d="M4 13c4-5 9-5 12-1 3-4 8-4 12 1l-5 8-7 5-7-5z" fill="#b8843b" stroke="#332008" stroke-width="2" stroke-linejoin="round"/><path d="M13 15l3 5 3-5z" fill="#f5d15b" stroke="#332008" stroke-width="1.5"/><circle cx="12.5" cy="13.5" r="1.4" fill="#fff7d6"/><circle cx="19.5" cy="13.5" r="1.4" fill="#fff7d6"/>');
    case 'dire_golem':
      return svg('0 0 64 64', '<path d="M10 14l14-6 18 3 12 11-3 28-14 8-22-2-9-16z" fill="#739ca6" stroke="#1c2f36" stroke-width="3" stroke-linejoin="round"/><path d="M18 14l6 11M46 16l-8 9M30 8l2 10" stroke="#1c2f36" stroke-width="2.5" stroke-linecap="round"/><path d="M17 31l10 3-4 5zM47 31l-10 3 4 5z" fill="#fff2b2" stroke="#1c2f36" stroke-width="2"/><path d="M22 47h20M26 44v6M32 44v6M38 44v6" stroke="#1c2f36" stroke-width="2.4" stroke-linecap="round"/>');
    case 'berserk_troll':
      return svg('0 0 32 32', '<rect x="7" y="8" width="18" height="17" rx="5" fill="#7c6342" stroke="#261c10" stroke-width="2"/><path d="M10 12l4 2M22 12l-4 2" stroke="#261c10" stroke-width="2.2" stroke-linecap="round"/><circle cx="13" cy="16" r="1.7" fill="#ff7340"/><circle cx="19" cy="16" r="1.7" fill="#ff7340"/><path d="M10 23l2-4 2 4M18 23l2-4 2 4" fill="#fff3d6"/>');
    case 'horror_mummy':
      return svg('0 0 32 32', '<rect x="8" y="6" width="16" height="20" rx="6" fill="#d9cbb0" stroke="#362b1c" stroke-width="2"/><path d="M8 11l16 2M8 17l16-2M8 21l16 2" stroke="#7d6c52" stroke-width="1.6"/><rect x="10.5" y="12.5" width="11" height="4" rx="1.5" fill="#2b2116"/><circle cx="13.5" cy="14.5" r="1.3" fill="#ffcf4a"/><circle cx="18.5" cy="14.5" r="1.3" fill="#ffcf4a"/>');
    case 'vhor_gi_shan':
      return svg('0 0 32 32', '<path d="M7 11l3-6h12l3 6-2 15-7 3-7-3z" fill="#c9962b" stroke="#2e2008" stroke-width="2" stroke-linejoin="round"/><path d="M9 11h14M10 16h12M11 21h10" stroke="#264b73" stroke-width="2"/><circle cx="13.5" cy="15" r="1.6" fill="#80f0ff"/><circle cx="18.5" cy="15" r="1.6" fill="#80f0ff"/><path d="M16 5v5" stroke="#2e2008" stroke-width="2.2"/>');
    case 'abyssal_outsider':
      return svg('0 0 32 32', '<path d="M16 4c6 0 10 5 10 12l-3 11H9L6 16C6 9 10 4 16 4z" fill="#3a285c" stroke="#140c24" stroke-width="2"/><ellipse cx="16" cy="14" rx="5.5" ry="3.5" fill="#d9b3ff" stroke="#140c24" stroke-width="1.6"/><circle cx="16" cy="14" r="2" fill="#4f1475"/><path d="M11 22c3-2 7-2 10 0" fill="none" stroke="#b380ff" stroke-width="1.8"/>');
    case 'eye_of_the_abyss':
      return svg('0 0 48 48', '<path d="M8 12l7 6M40 12l-7 6M8 36l7-6M40 36l-7-6M24 5v7M24 43v-7" stroke="#361c54" stroke-width="3" stroke-linecap="round"/><ellipse cx="24" cy="24" rx="18" ry="12" fill="#4a2673" stroke="#170a26" stroke-width="2.6"/><ellipse cx="24" cy="24" rx="12" ry="8.5" fill="#f5e6ff" stroke="#170a26" stroke-width="1.8"/><circle cx="24" cy="24" r="5.5" fill="#9c2463"/><circle cx="24" cy="24" r="2.4" fill="#170a26"/><circle cx="26" cy="22" r="1.4" fill="#fff"/>');
    case 'corrupt_merfolk':
      return svg('0 0 32 32', '<path d="M16 6c5 0 8 4 8 9 0 6-4 11-8 12-4-1-8-6-8-12 0-5 3-9 8-9z" fill="#2c848a" stroke="#123033" stroke-width="2"/><path d="M6 12l3 4-3 3M26 12l-3 4 3 3" fill="none" stroke="#123033" stroke-width="2" stroke-linecap="round"/><circle cx="13" cy="15" r="1.6" fill="#ffdf78"/><circle cx="19" cy="15" r="1.6" fill="#ffdf78"/>');
    case 'king_tritus':
      return svg('0 0 32 32', '<path d="M9 11l3-5 4 4 4-4 3 5z" fill="#eab035" stroke="#2e2108" stroke-width="1.8"/><circle cx="16" cy="19" r="8" fill="#1f6d7a" stroke="#0f2d33" stroke-width="2"/><circle cx="13" cy="18" r="1.6" fill="#ffeb99"/><circle cx="19" cy="18" r="1.6" fill="#ffeb99"/><path d="M12 22.5c2 1.8 6 1.8 8 0" fill="none" stroke="#9ef0e6" stroke-width="1.8"/>');
    case 'plant':
      return svg('0 0 32 32', '<path d="M16 27V15M16 20c-5 0-8-2-9-5 4-1 7 1 9 5zm0-2c5 0 8-2 9-5-4-1-7 1-9 5z" fill="#3a8a4c" stroke="#17331d" stroke-width="1.8"/><circle cx="16" cy="11" r="6" fill="#4aa65d" stroke="#17331d" stroke-width="2"/><path d="M12 10l4 4 4-4" fill="none" stroke="#fff2b2" stroke-width="2"/>');
    case 'stealing_thieves':
      return svg('0 0 32 32', '<circle cx="16" cy="16" r="9.5" fill="#4b5a6b" stroke="#192028" stroke-width="2"/><rect x="8.5" y="12.5" width="15" height="5.5" rx="2.5" fill="#1d2229"/><circle cx="13" cy="15.2" r="1.5" fill="#ffdf7a"/><circle cx="19" cy="15.2" r="1.5" fill="#ffdf7a"/>');
    case 'vodan':
      return svg('0 0 32 32', '<rect x="7" y="9" width="18" height="16" rx="4" fill="#635378" stroke="#1f1829" stroke-width="2"/><circle cx="12.5" cy="16" r="3.4" fill="#f0c869" stroke="#1f1829" stroke-width="1.8"/><circle cx="19.5" cy="16" r="3.4" fill="#f0c869" stroke="#1f1829" stroke-width="1.8"/><path d="M12 22h8" stroke="#f0c869" stroke-width="2" stroke-linecap="round"/>');
    case 'slime':
      return svg('0 0 32 32', '<path d="M6 19c0-7 4-11 10-11s10 4 10 11v5c-2 2-3.5 0-5 2-2-2-3 0-5 1-2-1-3-3-5-1-1.5-2-3 0-5-2z" fill="#4aa68a" stroke="#16382e" stroke-width="2" stroke-linejoin="round"/><circle cx="12.5" cy="16" r="1.7" fill="#fff7d6"/><circle cx="19.5" cy="16" r="1.7" fill="#fff7d6"/>');
    case 'stunning_bats':
      return svg('0 0 32 32', '<path d="M3 13c4-5 8-3 10 1l3-3 3 3c2-4 6-6 10-1-3 2-4 5-5 8-3-2-5-1-8 2-3-3-5-4-8-2-1-3-2-6-5-8z" fill="#3a7a8c" stroke="#132c36" stroke-width="1.9" stroke-linejoin="round"/><circle cx="14" cy="15.5" r="1.4" fill="#ffe66d"/><circle cx="18" cy="15.5" r="1.4" fill="#ffe66d"/>');
    case 'the_maestro':
      return svg('0 0 32 32', '<path d="M8 10h16v12l-8 5-8-5z" fill="#e6ddd0" stroke="#261a24" stroke-width="2" stroke-linejoin="round"/><path d="M10 10c2-4 10-4 12 0" fill="#4a2340" stroke="#261a24" stroke-width="1.8"/><circle cx="13" cy="16" r="1.5" fill="#261a24"/><circle cx="19" cy="16" r="1.5" fill="#261a24"/><path d="M11 21c2 2 3-1 5 0 2-1 3 2 5 0" fill="none" stroke="#4a2340" stroke-width="2" stroke-linecap="round"/>');
    case 'spiders':
    case 'spider':
      return svg('0 0 32 32', '<path d="M5 10l6 4M4 17h7M6 24l5-4M27 10l-6 4M28 17h-7M26 24l-5-4" stroke="#24292b" stroke-width="2.1" stroke-linecap="round"/><ellipse cx="16" cy="14" rx="5.5" ry="5" fill="#467a82" stroke="#17282b" stroke-width="2"/><circle cx="16" cy="21" r="4" fill="#325961" stroke="#17282b" stroke-width="2"/><circle cx="14.2" cy="19.5" r="1.1" fill="#ffdf78"/><circle cx="17.8" cy="19.5" r="1.1" fill="#ffdf78"/>');
    case 'berserk_rats':
    case 'rats':
      return svg('0 0 32 32', '<circle cx="10" cy="10" r="3.4" fill="#6b7f82" stroke="#1e2729" stroke-width="1.8"/><circle cx="22" cy="10" r="3.4" fill="#6b7f82" stroke="#1e2729" stroke-width="1.8"/><path d="M8 14c0-3 3.5-5 8-5s8 2 8 5l-3 9-5 4-5-4z" fill="#7c9499" stroke="#1e2729" stroke-width="2" stroke-linejoin="round"/><circle cx="13" cy="15" r="1.5" fill="#ffdf78"/><circle cx="19" cy="15" r="1.5" fill="#ffdf78"/><circle cx="16" cy="21" r="1.7" fill="#1e2729"/>');
    case 'corrupt_dragon':
      return svg('0 0 48 48', '<path d="M9 10l9 7M39 10l-9 7" stroke="#22112b" stroke-width="3.2" stroke-linecap="round"/><path d="M12 18c0-6 5-9 12-9s12 3 12 9l4 9-8 4-3 8H19l-3-8-8-4z" fill="#5e3a7d" stroke="#22112b" stroke-width="2.5" stroke-linejoin="round"/><path d="M17 21l5 2-3 3zM31 21l-5 2 3 3z" fill="#80ffdb"/><path d="M18 33l3-4 3 4 3-4 3 4" fill="none" stroke="#f0d9ff" stroke-width="2.2" stroke-linejoin="round"/>');
    case 'teracrab':
      return svg('0 0 48 48', '<path d="M12 20c-6-5-7-11-2-14 2 4 4 4 6 2M36 20c6-5 7-11 2-14-2 4-4 4-6 2" fill="#d96b38" stroke="#36180a" stroke-width="2.4" stroke-linejoin="round"/><ellipse cx="24" cy="27" rx="14" ry="10" fill="#c95628" stroke="#36180a" stroke-width="2.5"/><path d="M10 31l-4 7M16 35l-2 7M38 31l4 7M32 35l2 7" stroke="#36180a" stroke-width="2.6" stroke-linecap="round"/><circle cx="19" cy="23" r="2.2" fill="#fff3c4"/><circle cx="29" cy="23" r="2.2" fill="#fff3c4"/>');
    case 'steadfast_merfolk':
      return svg('0 0 32 32', '<path d="M16 5c5 0 8 4 8 9 0 6-4 11-8 13-4-2-8-7-8-13 0-5 3-9 8-9z" fill="#2d7a78" stroke="#102e2d" stroke-width="2"/><path d="M5 11l4 4-3 4M27 11l-4 4 3 4M11 8l5-4 5 4" fill="none" stroke="#102e2d" stroke-width="2" stroke-linecap="round"/><circle cx="13" cy="15" r="1.6" fill="#e0fff9"/><circle cx="19" cy="15" r="1.6" fill="#e0fff9"/>');
    case 'hin_vaka':
      return svg('0 0 32 32', '<path d="M8 10l8-5 8 5v10l-8 7-8-7z" fill="#3a5e78" stroke="#12212e" stroke-width="2" stroke-linejoin="round"/><path d="M10 15h12M16 11v12" stroke="#dcefff" stroke-width="2.2" stroke-linecap="round"/><path d="M7 9l4 3M25 9l-4 3" stroke="#f0c869" stroke-width="2.2" stroke-linecap="round"/>');
    case 'linemen_goblin':
      return svg('0 0 32 32', '<path d="M4 12l6 2 6-5 6 5 6-2-4 7-3 7H11l-3-7z" fill="#5d8c4a" stroke="#1c2e16" stroke-width="2" stroke-linejoin="round"/><circle cx="13" cy="16" r="1.7" fill="#fff0a6"/><circle cx="19" cy="16" r="1.7" fill="#fff0a6"/><path d="M12 22h8" stroke="#fff0a6" stroke-width="1.8" stroke-linecap="round"/>');
    case 'faz_dinder':
      return svg('0 0 32 32', '<rect x="6" y="7" width="20" height="18" rx="6" fill="#c28d2c" stroke="#362408" stroke-width="2"/><path d="M10 13l4 2M22 13l-4 2" stroke="#362408" stroke-width="2.2" stroke-linecap="round"/><circle cx="12.5" cy="16.5" r="1.6" fill="#fff5cc"/><circle cx="19.5" cy="16.5" r="1.6" fill="#fff5cc"/><path d="M11 23l2-3 3 2 3-2 2 3" fill="none" stroke="#fff5cc" stroke-width="1.8"/>');
    case 'poison_serpent':
      return svg('0 0 32 32', '<path d="M8 25c0-5 14-3 14-9 0-5-10-4-10-9 0-2 3-3 6-2" fill="none" stroke="#629c3a" stroke-width="4.5" stroke-linecap="round"/><circle cx="19" cy="7" r="3.4" fill="#629c3a" stroke="#1c330f" stroke-width="1.6"/><path d="M22 7h4M26 7l2-2M26 7l2 2" stroke="#b336b8" stroke-width="1.6" stroke-linecap="round"/><circle cx="19.5" cy="6.2" r="1.1" fill="#f0ff66"/>');
    case 'koraviss':
      return svg('0 0 32 32', '<path d="M16 4c7 0 11 5 11 12 0 5-3 9-7 11H12c-4-2-7-6-7-11 0-7 4-12 11-12z" fill="#3a7d5c" stroke="#102e1f" stroke-width="2"/><path d="M11 14c0-3 2-5 5-5s5 2 5 5l-2 9h-6z" fill="#c9a838" stroke="#102e1f" stroke-width="1.8"/><circle cx="13.8" cy="14" r="1.4" fill="#ff5555"/><circle cx="18.2" cy="14" r="1.4" fill="#ff5555"/><path d="M14 21l2 3 2-3" fill="none" stroke="#fff" stroke-width="1.5"/>');
    case 'steadfast_dragons':
      return svg('0 0 48 48', '<path d="M9 10l9 7M39 10l-9 7" stroke="#122e22" stroke-width="3.2" stroke-linecap="round"/><path d="M12 18c0-6 5-9 12-9s12 3 12 9l4 9-8 4-3 8H19l-3-8-8-4z" fill="#2f8564" stroke="#122e22" stroke-width="2.5" stroke-linejoin="round"/><path d="M17 21l5 2-3 3zM31 21l-5 2 3 3z" fill="#ffe878"/><path d="M18 33l3-4 3 4 3-4 3 4" fill="none" stroke="#e8fff3" stroke-width="2.2" stroke-linejoin="round"/>');
    default:
      return svg('0 0 32 32', '<circle cx="16" cy="16" r="9" fill="#557" stroke="#222" stroke-width="2"/>');
  }
}

export function heroPortraitSvg(heroId) {
  const base = (heroId || '').split('_')[0];
  switch (base) {
    case 'zafinn':
      return svg('0 0 64 64', '<rect width="64" height="64" rx="12" fill="#e7eff7"/><circle cx="32" cy="32" r="24" fill="#2a5a8a" opacity=".16"/><path d="M18 49L44 15" stroke="#5c3d22" stroke-width="4.5" stroke-linecap="round"/><circle cx="44" cy="17" r="9" fill="#46a3db" stroke="#1b3a5c" stroke-width="2.5"/><path d="M44 10v14M37 17h14" stroke="#fff6d6" stroke-width="2" stroke-linecap="round"/><path d="M18 32c3-8 10-13 18-13" fill="none" stroke="#2a5a8a" stroke-width="2.4" stroke-dasharray="4 3"/>', 'portrait');
    case 'gloria':
      return svg('0 0 64 64', '<rect width="64" height="64" rx="12" fill="#f7e8e6"/><circle cx="32" cy="32" r="24" fill="#8f2930" opacity=".15"/><path d="M22 50L44 14" stroke="#7d252c" stroke-width="5" stroke-linecap="round"/><path d="M22 39l11 7" stroke="#d9a438" stroke-width="4.5" stroke-linecap="round"/><path d="M15 24c4-5 10-5 13 0 2 3 1 7-2 9-4-1-8-4-11-9z" fill="#29242e" stroke="#141118" stroke-width="1.8"/><circle cx="23" cy="24" r="1.4" fill="#ffdf7a"/>', 'portrait');
    case 'sygrid':
      return svg('0 0 64 64', '<rect width="64" height="64" rx="12" fill="#e5f2ef"/><circle cx="32" cy="32" r="24" fill="#2c6b63" opacity=".16"/><path d="M20 50L42 14" stroke="#6b4423" stroke-width="4.5" stroke-linecap="round"/><path d="M35 15c8 2 14 9 13 18-6-2-11-2-16 2-1-8 0-14 3-20z" fill="#8aa3ad" stroke="#1c363a" stroke-width="2.5" stroke-linejoin="round"/><path d="M15 22c4-3 10-3 14 0" fill="none" stroke="#2c6b63" stroke-width="3" stroke-linecap="round"/>', 'portrait');
    case 'amador':
      return svg('0 0 64 64', '<rect width="64" height="64" rx="12" fill="#faf1df"/><circle cx="32" cy="28" r="18" fill="#f3c64f" opacity=".32"/><path d="M32 52V28" stroke="#6b4b1e" stroke-width="5" stroke-linecap="round"/><circle cx="32" cy="23" r="10" fill="#eab035" stroke="#52340b" stroke-width="2.5"/><path d="M32 7v4M32 35v4M16 23h4M44 23h4M20 12l3 3M41 12l-3 3" stroke="#9c6b17" stroke-width="2.4" stroke-linecap="round"/>', 'portrait');
    case 'mira':
      return svg('0 0 64 64', '<rect width="64" height="64" rx="12" fill="#e7f3e9"/><circle cx="32" cy="32" r="24" fill="#2e6b3e" opacity=".15"/><path d="M20 15c16 6 16 28 0 34" fill="none" stroke="#664023" stroke-width="4" stroke-linecap="round"/><path d="M20 15v34" stroke="#8a7a68" stroke-width="1.6"/><path d="M16 32h32M48 32l-7-5M48 32l-7 5" fill="none" stroke="#2e6b3e" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>', 'portrait');
    case 'flynn':
      return svg('0 0 64 64', '<rect width="64" height="64" rx="12" fill="#efeaf7"/><circle cx="32" cy="32" r="24" fill="#634385" opacity=".16"/><circle cx="32" cy="28" r="13" fill="#463360" stroke="#1f142e" stroke-width="2.5"/><circle cx="27" cy="27" r="4" fill="#f0c869" stroke="#1f142e" stroke-width="1.8"/><circle cx="37" cy="27" r="4" fill="#f0c869" stroke="#1f142e" stroke-width="1.8"/><path d="M22 47h20l-4-8H26z" fill="#f6f1e7" stroke="#1f142e" stroke-width="2.2" stroke-linejoin="round"/>', 'portrait');
    case 'drok':
      return svg('0 0 64 64', '<rect width="64" height="64" rx="12" fill="#f7ede0"/><circle cx="32" cy="32" r="24" fill="#a35b1c" opacity=".16"/><path d="M20 49L41 18" stroke="#6b4423" stroke-width="5.5" stroke-linecap="round"/><path d="M36 14c7-2 13 3 12 10-4 2-8 2-12 0l-4-4z" fill="#efe3cb" stroke="#3d2410" stroke-width="2.4" stroke-linejoin="round"/><path d="M12 46l6-5 6 5 6-5 6 5" fill="none" stroke="#a35b1c" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>', 'portrait');
    case 'krete':
      return svg('0 0 64 64', '<rect width="64" height="64" rx="12" fill="#faece3"/><circle cx="32" cy="32" r="24" fill="#a84e24" opacity=".16"/><ellipse cx="26" cy="40" rx="11" ry="13" fill="#c7793a" stroke="#3d1e0c" stroke-width="2.4"/><path d="M33 30L49 14" stroke="#5c3114" stroke-width="4.2" stroke-linecap="round"/><circle cx="26" cy="40" r="3.5" fill="#3d1e0c"/><rect x="37" y="34" width="13" height="17" rx="2.5" fill="#fffaf0" stroke="#8f2930" stroke-width="2"/><path d="M43.5 39l3 3.5-3 3.5-3-3.5z" fill="#8f2930"/>', 'portrait');
    case 'valensi':
      return svg('0 0 64 64', '<rect width="64" height="64" rx="12" fill="#e5f0f4"/><circle cx="32" cy="32" r="24" fill="#2c5c6e" opacity=".18"/><path d="M14 44c2-12 8-22 18-24 10 2 16 12 18 24-6-4-12-4-18 0-6-4-12-4-18 0z" fill="#3a2f5c" stroke="#18122b" stroke-width="2.2" stroke-linejoin="round"/><path d="M22 31a10 10 0 1 1 20 0v6l-3 4H25l-3-4z" fill="#c9f2f7" stroke="#183842" stroke-width="2.2"/><circle cx="28" cy="31" r="2.2" fill="#183842"/><circle cx="36" cy="31" r="2.2" fill="#183842"/><path d="M28 38v3M32 38v3M36 38v3" stroke="#183842" stroke-width="1.8"/>', 'portrait');
    default:
      return '';
  }
}

export function uiIcon(name) {
  switch (name) {
    case 'wandering':
      return svg('0 0 24 24', '<path d="M12 2l2.5 5.5L20 6l-2.5 5.5L22 15l-6 1.5L15 22l-3-4.5L9 22l-1-5.5L2 15l4.5-3.5L4 6l5.5 1.5z" fill="currentColor"/>');
    case 'heart':
      return svg('0 0 24 24', '<path d="M12 4v16M4 12h16" stroke="currentColor" stroke-width="3.6" stroke-linecap="round"/>');
    case 'shield':
      return svg('0 0 24 24', '<path d="M12 3l8 3v6c0 5-3.5 8-8 9.5C7.5 20 4 17 4 12V6z" fill="currentColor"/>');
    case 'star':
      return svg('0 0 24 24', '<path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.3 6.1 20.5l1.2-6.5-4.8-4.6 6.6-.9z" fill="currentColor"/>');
    case 'bolt':
      return svg('0 0 24 24', '<path d="M13 2L4 14h7l-1 8 10-12h-7z" fill="currentColor"/>');
    case 'undo':
      return svg('0 0 24 24', '<path d="M9 7L4 12l5 5M4 12h10a5 5 0 1 1 0 10h-2" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>');
    case 'book':
      return svg('0 0 24 24', '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22zM4 5.5V20" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M8 7h8M8 11h8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>');
    case 'trophy':
      return svg('0 0 24 24', '<path d="M7 4h10v6a5 5 0 0 1-10 0zM7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3M12 15v4M8 20h8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>');
    case 'skull':
      return svg('0 0 24 24', '<path d="M6 12a6 6 0 1 1 12 0v3.5L16.5 18h-9L6 15.5zM9 18v2.5M12 18v2.5M15 18v2.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="9.5" cy="12" r="1.4" fill="currentColor"/><circle cx="14.5" cy="12" r="1.4" fill="currentColor"/>');
    default:
      return '';
  }
}
