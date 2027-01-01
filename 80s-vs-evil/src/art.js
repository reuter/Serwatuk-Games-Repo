// Original 80s VHS / comic-zine inline SVG art & icons for The 80s vs Evil.

export function iconSvg(name, cls = 'ico') {
  const s = (body, vb = '0 0 24 24') =>
    `<svg class="${cls}" viewBox="${vb}" aria-hidden="true" focusable="false">${body}</svg>`;

  switch (name) {
    case 'door':
      return s(
        `<rect x="5" y="3" width="14" height="19" rx="1.5" fill="currentColor" opacity=".16" stroke="currentColor" stroke-width="2"/>
         <path d="M5 3h10v19H5z" fill="currentColor" opacity=".28"/>
         <circle cx="15.5" cy="12.5" r="1.4" fill="currentColor"/>
         <path d="M3 22h18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`
      );
    case 'health':
      return s(
        `<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6V3z" fill="currentColor" stroke="var(--ink-stroke,#16141f)" stroke-width="1.4" stroke-linejoin="round"/>`
      );
    case 'stamina':
      return s(
        `<path d="M13.5 2L4.5 13.5h6.5L9.5 22l9.5-12h-6.5L13.5 2z" fill="currentColor" stroke="var(--ink-stroke,#16141f)" stroke-width="1.3" stroke-linejoin="round"/>`
      );
    case 'focus':
      return s(
        `<path d="M12 2.4l2.9 6.1 6.7.9-4.9 4.7 1.2 6.6L12 17.5l-5.9 3.2 1.2-6.6-4.9-4.7 6.7-.9L12 2.4z" fill="currentColor" stroke="var(--ink-stroke,#16141f)" stroke-width="1.3" stroke-linejoin="round"/>`
      );
    case 'song':
      return s(
        `<path d="M9 17.5a2.5 2.5 0 1 1-2.5-2.5c.5 0 1 .15 1.4.4V6l11-2v10.5a2.5 2.5 0 1 1-2.5-2.5c.5 0 1 .15 1.4.4V7.8L10.4 9.1v8.4z" fill="currentColor"/>`
      );
    case 'plot':
      return s(
        `<circle cx="11" cy="14" r="6.5" fill="none" stroke="currentColor" stroke-width="2.2"/>
         <circle cx="11" cy="14" r="2.6" fill="currentColor"/>
         <path d="M11 7.5V3h6l-1.5 2.5L17 8h-6" fill="currentColor" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>`
      );
    case 'time':
      return s(
        `<circle cx="12" cy="13" r="8" fill="none" stroke="currentColor" stroke-width="2.2"/>
         <path d="M12 8.5V13l3.2 2" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
         <path d="M9.5 2.5h5M12 2.5V5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`
      );
    case 'shadow_agent':
      return s(
        `<path d="M3 10.5c3-1.2 15-1.2 18 0l-1.5 1.3c-4-.9-11-.9-15 0L3 10.5z" fill="currentColor"/>
         <path d="M7 9.8L8.6 4.5h6.8L17 9.8z" fill="currentColor"/>
         <rect x="6.8" y="12.2" width="4.4" height="2.6" rx="1" fill="currentColor"/>
         <rect x="12.8" y="12.2" width="4.4" height="2.6" rx="1" fill="currentColor"/>
         <path d="M11.2 13.2h1.6M7 18.2c1.5 2 8.5 2 10 0l-2-2.2H9l-2 2.2z" fill="currentColor" stroke="currentColor" stroke-width="1.2"/>`
      );
    case 'furkill':
      return s(
        `<path d="M12 3l2.4 2.8 3.6-1.3-.3 3.7 3.3 2-2.2 3.1 1.7 3.5-3.8.5-1.2 3.6L12 19.2 8.5 20.9l-1.2-3.6-3.8-.5 1.7-3.5-2.2-3.1 3.3-2-.3-3.7 3.6 1.3L12 3z" fill="currentColor"/>
         <circle cx="9.2" cy="10.8" r="1.4" fill="#fff"/>
         <circle cx="14.8" cy="10.8" r="1.4" fill="#fff"/>
         <path d="M8.5 14.8l1.2 1.4 1.2-1.4 1.1 1.4 1.1-1.4 1.2 1.4 1.2-1.4" fill="none" stroke="#fff" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>`
      );
    case 'wolfman':
      return s(
        `<path d="M2 12C5.2 6.5 9.2 4.5 12 4.5s6.8 2 10 7.5c-3.2 5.5-7.2 7.5-10 7.5S5.2 17.5 2 12z" fill="currentColor"/>
         <circle cx="12" cy="12" r="4.5" fill="#fff"/>
         <ellipse cx="12" cy="12" rx="1.6" ry="3.8" fill="currentColor"/>
         <circle cx="13.4" cy="10.4" r="1" fill="#fff"/>`
      );
    case 'bad_luck':
      return s(
        `<path d="M5 19v-5.5c0-3 2.5-5.5 5.5-5.5h2c2.5 0 4.5 2 4.5 4.5V19h-2.2v-4.2h-7.6V19H5z" fill="currentColor"/>
         <path d="M14.5 9.5L15.5 5l2.2 2.2L20 5l-.2 4.8a3.2 3.2 0 0 1-5.3-.3z" fill="currentColor"/>
         <path d="M5.5 12.5C3.5 11.5 3 8.5 5 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
         <circle cx="16.4" cy="8.7" r=".8" fill="#fff"/>
         <circle cx="18.6" cy="8.7" r=".8" fill="#fff"/>`
      );
    case 'crossbow':
      return s(
        `<path d="M4 13c3-6 13-6 16 0" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>
         <path d="M4 13l8 3 8-3" fill="none" stroke="currentColor" stroke-width="1.4"/>
         <path d="M12 4v17M9.5 6.5L12 4l2.5 2.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`
      );
    case 'smoke_bomb':
      return s(
        `<circle cx="11" cy="14.5" r="6.5" fill="currentColor"/>
         <path d="M13.5 8.5l2-2.5M15.5 6c1.5-1.5 3.5-1 4 .5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
         <circle cx="19.5" cy="7.5" r="1.5" fill="currentColor"/>
         <path d="M8 13.5a3 3 0 0 1 3-3" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>`
      );
    case 'bear_trap':
      return s(
        `<path d="M3 16c0-5 4-9 9-9s9 4 9 9" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>
         <path d="M5 16l2-4 2 4 3-5 3 5 2-4 2 4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>
         <path d="M2 18h20" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>`
      );
    case 'final_countdown':
      return s(
        `<rect x="3" y="7" width="18" height="12" rx="2.5" fill="none" stroke="currentColor" stroke-width="2.1"/>
         <circle cx="8" cy="13" r="2.7" fill="currentColor"/>
         <circle cx="16" cy="13" r="2.7" fill="currentColor"/>
         <path d="M8 7V4.5h8V7M11 11h2v4h-2z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>`
      );
    case 'alien_drone':
      return s(
        `<path d="M12 2.5C6.8 2.5 4 6.5 4 11.2c0 4.8 4.4 9.8 8 10.3 3.6-.5 8-5.5 8-10.3C20 6.5 17.2 2.5 12 2.5z" fill="currentColor"/>
         <ellipse cx="8.6" cy="11.4" rx="2.7" ry="1.8" transform="rotate(22 8.6 11.4)" fill="#fff"/>
         <ellipse cx="15.4" cy="11.4" rx="2.7" ry="1.8" transform="rotate(-22 15.4 11.4)" fill="#fff"/>
         <path d="M10.4 16.8c1 .7 2.2.7 3.2 0" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round"/>`
      );
    case 'alien_invader':
      return s(
        `<path d="M2 12C5.2 6.5 9.2 4.5 12 4.5s6.8 2 10 7.5c-3.2 5.5-7.2 7.5-10 7.5S5.2 17.5 2 12z" fill="currentColor"/>
         <circle cx="12" cy="12" r="4.8" fill="#fff"/>
         <circle cx="12" cy="12" r="2.6" fill="currentColor"/>
         <circle cx="13.2" cy="10.8" r="1" fill="#fff"/>`
      );
    case 'silver_bullet':
      return s(
        `<path d="M17.8 3.2c1.2 1.2 2.2 3.2 1.2 4.6l-8.4 8.4-4.2-4.2 8.4-8.4c1.4-1 2-.6 3-.4z" fill="currentColor"/>
         <path d="M5.4 13L3 19.6l6.6-2.4-4.2-4.2z" fill="currentColor" opacity=".65"/>
         <path d="M5 5l1.5 1.5M19 16l1.5 1.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`
      );
    case 'oil_slick':
      return s(
        `<path d="M4 15.5c0-2.6 2.8-3.8 5.2-3.5 1.4-2.5 5.4-3 7.6-1.2 2 .4 3.7 1.9 3.7 4 0 2.5-2.6 4.2-6 4.2-2.4 0-3.5-.8-5.5-.8-2.6 0-5-.8-5-2.7z" fill="currentColor"/>
         <circle cx="18.5" cy="7.5" r="2" fill="currentColor"/>
         <circle cx="7.5" cy="8.5" r="1.4" fill="currentColor"/>`
      );
    case 'steel_cage':
      return s(
        `<path d="M4 11a8 8 0 0 1 16 0v9H4v-9z" fill="none" stroke="currentColor" stroke-width="2.1"/>
         <path d="M8 4.4V20M12 3V20M16 4.4V20M4 13h16M2.5 20h19" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>`
      );
    case 'pump_up_the_jam':
      return s(
        `<rect x="2.5" y="7" width="19" height="12" rx="2.5" fill="none" stroke="currentColor" stroke-width="2.1"/>
         <circle cx="7.5" cy="13" r="3" fill="currentColor"/>
         <circle cx="16.5" cy="13" r="3" fill="currentColor"/>
         <path d="M7 7V4.5h10V7M11 10.5h2v5h-2z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>
         <path d="M1 10c-.6 1.8-.6 4.2 0 6M23 10c.6 1.8.6 4.2 0 6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>`
      );
    case 'bully':
      return s(
        `<path d="M5 9.5L7.5 4l2.5 3.2L12 3.5l2 3.7L16.5 4 19 9.5v4c0 4-3.2 7-7 7s-7-3-7-7v-4z" fill="currentColor"/>
         <path d="M7.5 11.5l3 1.2-3 .8zM16.5 11.5l-3 1.2 3 .8z" fill="#fff"/>
         <path d="M8.5 16.5c2-1.4 5-1.4 7 0" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>`
      );
    case 'ghoul':
      return s(
        `<path d="M4 9.5L6.5 5l3 2.5h5l3-2.5L20 9.5l-1.5 2.5c0 4.5-3 8-6.5 9-3.5-1-6.5-4.5-6.5-9L4 9.5z" fill="currentColor"/>
         <circle cx="9.2" cy="11.5" r="1.6" fill="#fff"/>
         <circle cx="14.8" cy="11.5" r="1.6" fill="#fff"/>
         <path d="M8.8 15.6h6.4M9.8 15.6l.8 2.2.8-2.2M12.6 15.6l.8 2.2.8-2.2" fill="#fff" stroke="#fff" stroke-width="1.1" stroke-linejoin="round"/>`
      );
    case 'dracula':
      return s(
        `<path d="M2 12C5.2 6.5 9.2 4.5 12 4.5s6.8 2 10 7.5c-3.2 5.5-7.2 7.5-10 7.5S5.2 17.5 2 12z" fill="currentColor"/>
         <circle cx="12" cy="12" r="4.6" fill="#fff"/>
         <circle cx="12" cy="12" r="2.2" fill="currentColor"/>
         <path d="M7.5 19.5l1.5 2.5 1.5-2.5M13.5 19.5l1.5 2.5 1.5-2.5" fill="currentColor"/>`
      );
    case 'can_swing':
      return s(
        `<path d="M6 8h10l-1.2 12H7.2L6 8z" fill="currentColor" opacity=".22" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>
         <path d="M5 8h12M9 8V5.5a2 2 0 0 1 4 0V8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
         <path d="M16 4c3 1 5 4 5 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-dasharray="2.5 2.5"/>`
      );
    case 'strobe_lights':
      return s(
        `<path d="M7 18h10l-1.2-7.5a3.8 3.8 0 0 0-7.6 0L7 18z" fill="currentColor"/>
         <rect x="5" y="18" width="14" height="3" rx="1" fill="currentColor"/>
         <path d="M12 2.5v3M4.5 6.5l2.2 1.8M19.5 6.5l-2.2 1.8M2.5 12h3M18.5 12h3" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`
      );
    case 'trip_wire':
      return s(
        `<path d="M5 5v15M19 5v15" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>
         <path d="M5 13h14" stroke="currentColor" stroke-width="2" stroke-dasharray="3 2"/>
         <circle cx="12" cy="13" r="2.2" fill="currentColor"/>`
      );
    case 'new_wave':
      return s(
        `<rect x="3" y="8" width="18" height="11" rx="2.2" fill="none" stroke="currentColor" stroke-width="2.1"/>
         <circle cx="8" cy="13.5" r="2.5" fill="currentColor"/>
         <circle cx="16" cy="13.5" r="2.5" fill="currentColor"/>
         <path d="M7 5l2-2 1 3M17 5l-2-2-1 3M12 2.5v3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`
      );
    case 'spiderbot':
      return s(
        `<circle cx="12" cy="11" r="4.5" fill="currentColor"/>
         <circle cx="10.4" cy="10.4" r="1.1" fill="#fff"/>
         <circle cx="13.6" cy="10.4" r="1.1" fill="#fff"/>
         <path d="M8 9L3.5 6.5M16 9l4.5-2.5M7.5 12L3 13M16.5 12l4.5 1M8.5 14.5L5 19.5M15.5 14.5L19 19.5M10.5 15.2L9 20.5M13.5 15.2L15 20.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>`
      );
    case 'robot_hunter':
      return s(
        `<path d="M6 7l3-3h6l3 3v8l-3 4H9l-3-4V7z" fill="currentColor"/>
         <rect x="7.5" y="9" width="9" height="3" rx="1.2" fill="#fff"/>
         <path d="M9.5 15h5M5 10H3M21 10h-2" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>`
      );
    case 'mecha_doom':
      return s(
        `<path d="M2 12C5.2 6.5 9.2 4.5 12 4.5s6.8 2 10 7.5c-3.2 5.5-7.2 7.5-10 7.5S5.2 17.5 2 12z" fill="currentColor"/>
         <polygon points="12,7.2 16.5,12 12,16.8 7.5,12" fill="#fff"/>
         <circle cx="12" cy="12" r="2.2" fill="currentColor"/>`
      );
    case 'jingle_bells':
      return s(
        `<path d="M12 4a6 6 0 0 1 6 6v4.5l2 2.5H4l2-2.5V10a6 6 0 0 1 6-6z" fill="currentColor"/>
         <circle cx="12" cy="19.5" r="2" fill="currentColor"/>
         <path d="M9.5 3.5c1-1 4-1 5 0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>`
      );
    case 'marbles':
      return s(
        `<circle cx="8.5" cy="14.5" r="4.5" fill="none" stroke="currentColor" stroke-width="2.1"/>
         <path d="M6.5 13c1.5-1.5 3-1 4 1" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>
         <circle cx="16" cy="9.5" r="4.2" fill="currentColor"/>
         <path d="M14.2 8.2c1-.8 2.2-.6 3 .6" fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/>`
      );
    case 'zap_pool':
      return s(
        `<ellipse cx="12" cy="17.5" rx="9" ry="3.5" fill="currentColor" opacity=".25" stroke="currentColor" stroke-width="1.9"/>
         <path d="M12.5 3L7.5 11.5h4.2L10.5 17.5l6.5-8.5h-4.2L12.5 3z" fill="currentColor"/>`
      );
    case 'power_ballads':
      return s(
        `<rect x="3" y="9" width="18" height="11" rx="2.2" fill="none" stroke="currentColor" stroke-width="2"/>
         <circle cx="8" cy="14.5" r="2.4" fill="currentColor"/>
         <circle cx="16" cy="14.5" r="2.4" fill="currentColor"/>
         <path d="M12 7.5c-1.8-2-4.5-1-4.5 1 0 1.4 1.5 2.4 4.5 4.2 3-1.8 4.5-2.8 4.5-4.2 0-2-2.7-3-4.5-1z" fill="currentColor"/>`
      );
    case 'flare':
      return s(
        `<path d="M5 19l9-9 2.5 2.5-9 9H5v-2.5z" fill="currentColor"/>
         <path d="M15 3v4M21 9h-4M19.5 4.5l-2.8 2.8M11 4.5l1.8 2.2M19.5 13l-2.2-1.8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`
      );
    case 'undo':
      return s(
        `<path d="M9 14L4 9l5-5" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>
         <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/>`
      );
    default:
      return s(`<circle cx="12" cy="12" r="8" fill="currentColor"/>`);
  }
}

export function dieSvg(value, kind = 'good', cls = 'die-svg') {
  const pipsMap = {
    1: [[18, 18]],
    2: [[11, 11], [25, 25]],
    3: [[11, 11], [18, 18], [25, 25]],
    4: [[11, 11], [25, 11], [11, 25], [25, 25]],
    5: [[11, 11], [25, 11], [18, 18], [11, 25], [25, 25]],
    6: [[11, 10], [25, 10], [11, 18], [25, 18], [11, 26], [25, 26]],
  };
  const pips = (pipsMap[value] || [])
    .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.1" class="pip"/>`)
    .join('');
  return `<svg class="${cls} die-${kind}" viewBox="0 0 36 36" aria-hidden="true" focusable="false">
    <rect x="2" y="2" width="32" height="32" rx="7" class="die-face"/>
    ${pips}
  </svg>`;
}

// Original comic-zine SVG portraits (zero copied art from published PDFs)
export function portraitSvg(id, cls = 'portrait') {
  const wrap = (bg, body) =>
    `<svg class="${cls}" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <rect width="64" height="64" rx="10" fill="${bg}"/>
      ${body}
    </svg>`;

  switch (id) {
    case 'weird_guy':
      return wrap(
        '#0ea5e9',
        `<path d="M0 44h64v20H0z" fill="#0369a1" opacity=".35"/>
         <path d="M14 64c2-11 8-16 18-16s16 5 18 16z" fill="#f97316" stroke="#16141f" stroke-width="2.5"/>
         <path d="M26 48l6 10 6-10" fill="#fef08a" stroke="#16141f" stroke-width="2"/>
         <path d="M18 28c-2-10 4-19 14-19s16 8 14 19l3-3-1-10-6-7-10-2-10 3-6 7-1 9z" fill="#3f2e26" stroke="#16141f" stroke-width="2.4" stroke-linejoin="round"/>
         <ellipse cx="32" cy="31" rx="12" ry="13.5" fill="#fde6c9" stroke="#16141f" stroke-width="2.4"/>
         <path d="M21 36c2 6 6 9 11 9s9-3 11-9c-3 2-7 3-11 3s-8-1-11-3z" fill="#523a2e" stroke="#16141f" stroke-width="2"/>
         <rect x="21" y="25" width="9.5" height="6.5" rx="2" fill="#e0f2fe" stroke="#16141f" stroke-width="2.2"/>
         <rect x="33.5" y="25" width="9.5" height="6.5" rx="2" fill="#e0f2fe" stroke="#16141f" stroke-width="2.2"/>
         <path d="M30.5 28h3" stroke="#16141f" stroke-width="2.2"/>
         <circle cx="25.8" cy="28.3" r="1.5" fill="#16141f"/>
         <circle cx="38.2" cy="28.3" r="1.5" fill="#16141f"/>
         <path d="M17 24c0-9 6-16 15-16s15 7 15 16" fill="none" stroke="#e11d74" stroke-width="3.2"/>
         <rect x="13" y="23" width="5" height="10" rx="2.5" fill="#16141f"/>
         <rect x="46" y="23" width="5" height="10" rx="2.5" fill="#16141f"/>
         <path d="M28 38.5h8" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/>`
      );
    case 'jock':
      return wrap(
        '#38bdf8',
        `<path d="M10 64c2-13 9-18 22-18s20 5 22 18z" fill="#dc2626" stroke="#16141f" stroke-width="2.5"/>
         <path d="M10 64l5-14 6 2-3 12zM54 64l-5-14-6 2 3 12z" fill="#f8fafc" stroke="#16141f" stroke-width="2"/>
         <text x="38" y="59" font-family="Impact,sans-serif" font-size="11" fill="#fef08a" stroke="#16141f" stroke-width=".6">H</text>
         <rect x="27" y="40" width="10" height="8" fill="#fbd7b5" stroke="#16141f" stroke-width="2"/>
         <rect x="20" y="16" width="24" height="26" rx="9" fill="#fbd7b5" stroke="#16141f" stroke-width="2.4"/>
         <path d="M19 23c1-10 7-13 13-13 8 0 13 4 13 13-4-4-8-5-13-4-4 .8-8 2-13 4z" fill="#7c4a27" stroke="#16141f" stroke-width="2.2"/>
         <circle cx="27" cy="28" r="1.8" fill="#16141f"/>
         <circle cx="37" cy="28" r="1.8" fill="#16141f"/>
         <path d="M27 35c2.5 2.5 7.5 2.5 10 0" fill="none" stroke="#16141f" stroke-width="2.2" stroke-linecap="round"/>`
      );
    case 'reporter':
      return wrap(
        '#2dd4bf',
        `<path d="M11 64c2-12 9-17 21-17s19 5 21 17z" fill="#f59e0b" stroke="#16141f" stroke-width="2.5"/>
         <path d="M28 48l4 14 4-14z" fill="#e11d74" stroke="#16141f" stroke-width="1.8"/>
         <rect x="40" y="51" width="10" height="7" rx="1.5" fill="#fff" stroke="#16141f" stroke-width="1.8"/>
         <ellipse cx="32" cy="29" rx="12" ry="13.5" fill="#fbd7b5" stroke="#16141f" stroke-width="2.4"/>
         <path d="M18 23c2-9 9-14 17-12 7 1 10 6 10 12-5-3-11-4-17-3-4 .6-7 1.8-10 3z" fill="#fde047" stroke="#16141f" stroke-width="2.2"/>
         <path d="M21 25h10v6H21zM33 25h10v6H33z" fill="#1e1b4b" stroke="#16141f" stroke-width="2"/>
         <path d="M22 26l4 2M34 26l4 2" stroke="#38bdf8" stroke-width="1.5" stroke-linecap="round"/>
         <path d="M27 36.5c3 2 7 2 10 0" fill="none" stroke="#16141f" stroke-width="2.2" stroke-linecap="round"/>
         <rect x="6" y="18" width="12" height="9" rx="2" fill="#334155" stroke="#16141f" stroke-width="2"/>
         <circle cx="10" cy="22.5" r="2.2" fill="#ef4444"/>`
      );
    case 'popular_girl':
      return wrap(
        '#f472b6',
        `<path d="M11 38c-2-16 6-28 21-28s23 12 21 28c-4 6-8 8-12 8H23c-4 0-8-2-12-8z" fill="#fde047" stroke="#16141f" stroke-width="2.4"/>
         <path d="M12 64c2-12 9-17 20-17s18 5 20 17z" fill="#fb923c" stroke="#16141f" stroke-width="2.5"/>
         <path d="M24 48h16l-2 16H26z" fill="#06b6d4" stroke="#16141f" stroke-width="2"/>
         <ellipse cx="32" cy="30" rx="11.5" ry="12.5" fill="#fde2c8" stroke="#16141f" stroke-width="2.3"/>
         <path d="M20 24c4-5 11-7 18-5 3 1 5 2 6 5-5-2-11-3-16-1-3 1-5 1-8 1z" fill="#facc15" stroke="#16141f" stroke-width="2"/>
         <circle cx="27.5" cy="29" r="1.7" fill="#16141f"/>
         <circle cx="36.5" cy="29" r="1.7" fill="#16141f"/>
         <path d="M28 35.5c2.2 2.2 5.8 2.2 8 0" fill="none" stroke="#e11d74" stroke-width="2.4" stroke-linecap="round"/>
         <path d="M17 34l2 4-2 4-2-4zM47 34l2 4-2 4-2-4z" fill="#2dd4bf" stroke="#16141f" stroke-width="1.5"/>`
      );
    case 'wolfman':
      return wrap(
        '#3b0764',
        `<path d="M10 64c2-14 10-20 22-20s20 6 22 20z" fill="#4c1d95" stroke="#16141f" stroke-width="2.4"/>
         <path d="M14 26L11 8l13 10 8-4 8 4 13-10-3 18 4 8-5 10-17 7-17-7-5-10z" fill="#5b3a29" stroke="#16141f" stroke-width="2.4" stroke-linejoin="round"/>
         <path d="M21 29l7 3-7 2zM43 29l-7 3 7 2z" fill="#facc15" stroke="#16141f" stroke-width="1.4"/>
         <path d="M28 36l4 3 4-3z" fill="#16141f"/>
         <path d="M22 42h20l-3 6H25z" fill="#991b1b" stroke="#16141f" stroke-width="2"/>
         <path d="M25 42l2 4 2-4M35 42l2 4 2-4" fill="#fff" stroke="#16141f" stroke-width="1.2"/>
         <path d="M18 19h28" stroke="#e11d74" stroke-width="3.2" stroke-linecap="round"/>`
      );
    case 'rocker':
      return wrap(
        '#6366f1',
        `<path d="M12 36c-2-15 6-26 20-26s22 11 20 26l4 10H8l4-10z" fill="#1e1b2e" stroke="#16141f" stroke-width="2.4"/>
         <path d="M10 64c2-13 9-18 22-18s20 5 22 18z" fill="#2563eb" stroke="#16141f" stroke-width="2.5"/>
         <path d="M22 46l10 18 10-18z" fill="#16141f"/>
         <path d="M28 53l4-4 4 4-4 5z" fill="#facc15"/>
         <ellipse cx="32" cy="30" rx="11.5" ry="13" fill="#fbd7b5" stroke="#16141f" stroke-width="2.3"/>
         <path d="M20 25c3-8 9-11 16-10 4 1 7 3 8 8-4-3-8-4-13-3-4 1-7 2-11 5z" fill="#1e1b2e" stroke="#16141f" stroke-width="2"/>
         <circle cx="27.5" cy="29.5" r="1.7" fill="#16141f"/>
         <circle cx="36.5" cy="29.5" r="1.7" fill="#16141f"/>
         <path d="M27 36c3 2.5 7 2.5 10 0" fill="none" stroke="#16141f" stroke-width="2.2" stroke-linecap="round"/>
         <path d="M16 48l16 14" stroke="#e11d74" stroke-width="3.5" stroke-linecap="round"/>`
      );
    case 'arcade_kid':
      return wrap(
        '#22d3ee',
        `<path d="M11 64c2-12 9-17 21-17s19 5 21 17z" fill="#ef4444" stroke="#16141f" stroke-width="2.5"/>
         <path d="M17 48h7v16h-7zM40 48h7v16h-7z" fill="#0f766e" stroke="#16141f" stroke-width="2"/>
         <path d="M28 53h8v4h-8z" fill="#facc15"/>
         <ellipse cx="32" cy="30" rx="11.5" ry="12.5" fill="#fbd7b5" stroke="#16141f" stroke-width="2.3"/>
         <path d="M19 25c1-10 7-14 13-14s12 4 13 14c-4-4-8-5-13-5s-9 1-13 5z" fill="#6b3e26" stroke="#16141f" stroke-width="2.1"/>
         <rect x="19" y="19" width="26" height="5" rx="2" fill="#fff" stroke="#16141f" stroke-width="1.8"/>
         <circle cx="32" cy="21.5" r="1.6" fill="#ef4444"/>
         <circle cx="27.5" cy="30" r="1.7" fill="#16141f"/>
         <circle cx="36.5" cy="30" r="1.7" fill="#16141f"/>
         <path d="M27.5 36.5c2.5 2.4 6.5 2.4 9 0" fill="none" stroke="#16141f" stroke-width="2.2" stroke-linecap="round"/>`
      );
    case 'monster_kid':
      return wrap(
        '#34d399',
        `<path d="M10 64c2-12 9-17 22-17s20 5 22 17z" fill="#a8a29e" stroke="#16141f" stroke-width="2.5"/>
         <path d="M23 47h18v17H23z" fill="#44403c" stroke="#16141f" stroke-width="2"/>
         <circle cx="32" cy="54" r="3.5" fill="#facc15" stroke="#16141f" stroke-width="1.6"/>
         <ellipse cx="32" cy="30" rx="12" ry="12.5" fill="#fbd7b5" stroke="#16141f" stroke-width="2.3"/>
         <path d="M18 28c0-11 6-17 14-17s14 6 14 17c-4-5-9-7-14-7s-10 2-14 7z" fill="#18181b" stroke="#16141f" stroke-width="2.2"/>
         <circle cx="27.5" cy="30" r="1.8" fill="#16141f"/>
         <circle cx="36.5" cy="30" r="1.8" fill="#16141f"/>
         <path d="M27.5 36.5c2.5 2.2 6.5 2.2 9 0" fill="none" stroke="#16141f" stroke-width="2.2" stroke-linecap="round"/>`
      );
    case 'alien_invader':
      return wrap(
        '#14532d',
        `<path d="M12 64c2-13 9-18 20-18s18 5 20 18z" fill="#475569" stroke="#16141f" stroke-width="2.4"/>
         <path d="M22 48h20v6H22z" fill="#a3e635" stroke="#16141f" stroke-width="2"/>
         <path d="M32 10c-10 0-15 7-15 16 0 10 8 18 15 19 7-1 15-9 15-19 0-9-5-16-15-16z" fill="#84cc16" stroke="#16141f" stroke-width="2.4"/>
         <ellipse cx="25.5" cy="27" rx="5.2" ry="3.2" transform="rotate(24 25.5 27)" fill="#16141f"/>
         <ellipse cx="38.5" cy="27" rx="5.2" ry="3.2" transform="rotate(-24 38.5 27)" fill="#16141f"/>
         <circle cx="24.5" cy="26" r="1.2" fill="#fff"/>
         <circle cx="37.5" cy="26" r="1.2" fill="#fff"/>
         <path d="M28.5 37c2 1.2 5 1.2 7 0" fill="none" stroke="#16141f" stroke-width="2" stroke-linecap="round"/>`
      );
    case 'rebel':
      return wrap(
        '#f43f5e',
        `<path d="M10 64c2-13 9-18 22-18s20 5 22 18z" fill="#18181b" stroke="#16141f" stroke-width="2.5"/>
         <path d="M23 46l9 14 9-14z" fill="#f8fafc" stroke="#16141f" stroke-width="2"/>
         <path d="M16 49l5 6M48 49l-5 6" stroke="#e2e8f0" stroke-width="2.2" stroke-linecap="round"/>
         <path d="M16 25L12 12l9 5 4-10 7 8 7-8 4 10 9-5-4 13z" fill="#84cc16" stroke="#16141f" stroke-width="2.3" stroke-linejoin="round"/>
         <ellipse cx="32" cy="31" rx="11.5" ry="12.5" fill="#fbd7b5" stroke="#16141f" stroke-width="2.3"/>
         <path d="M24 27l5 2M40 27l-5 2" stroke="#16141f" stroke-width="2.2" stroke-linecap="round"/>
         <circle cx="27.5" cy="30.5" r="1.7" fill="#16141f"/>
         <circle cx="36.5" cy="30.5" r="1.7" fill="#16141f"/>
         <path d="M27.5 37.5c3 1.5 6.5 1 9.5-1" fill="none" stroke="#16141f" stroke-width="2.2" stroke-linecap="round"/>`
      );
    case 'brain':
      return wrap(
        '#38bdf8',
        `<path d="M11 64c2-12 9-17 21-17s19 5 21 17z" fill="#2563eb" stroke="#16141f" stroke-width="2.5"/>
         <path d="M24 47h16v17H24z" fill="#f59e0b" stroke="#16141f" stroke-width="2"/>
         <circle cx="20" cy="24" r="9" fill="#3b261d" stroke="#16141f" stroke-width="2.2"/>
         <circle cx="44" cy="24" r="9" fill="#3b261d" stroke="#16141f" stroke-width="2.2"/>
         <circle cx="32" cy="17" r="10" fill="#3b261d" stroke="#16141f" stroke-width="2.2"/>
         <ellipse cx="32" cy="31" rx="11.5" ry="12" fill="#8d5524" stroke="#16141f" stroke-width="2.3"/>
         <rect x="21" y="20" width="22" height="4" rx="2" fill="#fde047" stroke="#16141f" stroke-width="1.6"/>
         <circle cx="27.5" cy="30.5" r="1.7" fill="#16141f"/>
         <circle cx="36.5" cy="30.5" r="1.7" fill="#16141f"/>
         <path d="M28 36.5c2.2 2 5.8 2 8 0" fill="none" stroke="#16141f" stroke-width="2.1" stroke-linecap="round"/>`
      );
    case 'cop':
      return wrap(
        '#60a5fa',
        `<path d="M10 64c2-12 9-17 22-17s20 5 22 17z" fill="#d6c6a5" stroke="#16141f" stroke-width="2.5"/>
         <path d="M29 47h6v17h-6z" fill="#475569"/>
         <circle cx="41" cy="54" r="3.4" fill="#facc15" stroke="#16141f" stroke-width="1.6"/>
         <ellipse cx="32" cy="32" rx="11.5" ry="12" fill="#7c4a27" stroke="#16141f" stroke-width="2.3"/>
         <path d="M12 22c6-2 34-2 40 0l-3 3c-9-1.5-25-1.5-34 0l-3-3z" fill="#8c7853" stroke="#16141f" stroke-width="2.2"/>
         <path d="M20 21l3-10h18l3 10z" fill="#8c7853" stroke="#16141f" stroke-width="2.2"/>
         <rect x="22" y="27" width="8.5" height="5" rx="1.5" fill="#16141f"/>
         <rect x="33.5" y="27" width="8.5" height="5" rx="1.5" fill="#16141f"/>
         <path d="M27.5 37.5h9" stroke="#16141f" stroke-width="2.4" stroke-linecap="round"/>`
      );
    case 'weird_guy_ally':
      return portraitSvg('weird_guy', cls);
    case 'dracula':
      return wrap(
        '#450a0a',
        `<path d="M8 64L16 36l16 14 16-14 8 28z" fill="#18181b" stroke="#16141f" stroke-width="2.4"/>
         <path d="M18 44l14 20 14-20z" fill="#dc2626" stroke="#16141f" stroke-width="2"/>
         <ellipse cx="32" cy="30" rx="11.5" ry="13" fill="#e2e8f0" stroke="#16141f" stroke-width="2.3"/>
         <path d="M20 24c1-10 7-14 12-14s11 4 12 14l-6-4-6 5-6-5-6 4z" fill="#18181b" stroke="#16141f" stroke-width="2.1" stroke-linejoin="round"/>
         <circle cx="27.5" cy="29" r="2" fill="#dc2626"/>
         <circle cx="36.5" cy="29" r="2" fill="#dc2626"/>
         <path d="M25 36.5h14" stroke="#16141f" stroke-width="2.2" stroke-linecap="round"/>
         <path d="M27.5 36.5l1.3 3.5 1.3-3.5M33.9 36.5l1.3 3.5 1.3-3.5" fill="#fff" stroke="#16141f" stroke-width="1"/>`
      );
    case 'lil_sister':
      return wrap(
        '#ec4899',
        `<circle cx="15" cy="22" r="8" fill="#ea580c" stroke="#16141f" stroke-width="2.2"/>
         <circle cx="49" cy="22" r="8" fill="#ea580c" stroke="#16141f" stroke-width="2.2"/>
         <circle cx="20" cy="20" r="3" fill="#2dd4bf" stroke="#16141f" stroke-width="1.5"/>
         <circle cx="44" cy="20" r="3" fill="#2dd4bf" stroke="#16141f" stroke-width="1.5"/>
         <path d="M12 64c2-11 9-16 20-16s18 5 20 16z" fill="#2dd4bf" stroke="#16141f" stroke-width="2.4"/>
         <path d="M22 48h20v16H22z" fill="#fde047" stroke="#16141f" stroke-width="2"/>
         <ellipse cx="32" cy="31" rx="11.5" ry="12" fill="#fde2c8" stroke="#16141f" stroke-width="2.3"/>
         <path d="M20 26c2-9 7-13 12-13s10 4 12 13c-4-3-8-4-12-4s-8 1-12 4z" fill="#ea580c" stroke="#16141f" stroke-width="2.1"/>
         <circle cx="27.5" cy="30" r="1.8" fill="#16141f"/>
         <circle cx="36.5" cy="30" r="1.8" fill="#16141f"/>
         <path d="M26.5 36.5c2.5 3 8.5 3 11 0" fill="none" stroke="#16141f" stroke-width="2.2" stroke-linecap="round"/>`
      );
    case 'bmx_kid':
      return wrap(
        '#06b6d4',
        `<path d="M11 64c2-12 9-17 21-17s19 5 21 17z" fill="#7c3aed" stroke="#16141f" stroke-width="2.4"/>
         <path d="M18 52h28l-2 5H20z" fill="#a3e635" stroke="#16141f" stroke-width="1.8"/>
         <path d="M18 28c-1-12 6-19 14-19s15 7 14 19l4 6-6-2H20l-6 2z" fill="#18181b" stroke="#16141f" stroke-width="2.2" stroke-linejoin="round"/>
         <ellipse cx="32" cy="31" rx="11.5" ry="12" fill="#fbd7b5" stroke="#16141f" stroke-width="2.3"/>
         <rect x="20" y="18" width="24" height="4.5" rx="2" fill="#e11d74" stroke="#16141f" stroke-width="1.8"/>
         <circle cx="27.5" cy="30.5" r="1.7" fill="#16141f"/>
         <circle cx="36.5" cy="30.5" r="1.7" fill="#16141f"/>
         <path d="M27.5 37c2.8 2 6.8 1.5 9.5-.5" fill="none" stroke="#16141f" stroke-width="2.2" stroke-linecap="round"/>`
      );
    case 'clerk':
      return wrap(
        '#14b8a6',
        `<path d="M10 64c2-12 9-17 22-17s20 5 22 17z" fill="#1e293b" stroke="#16141f" stroke-width="2.4"/>
         <path d="M26 47h12v17H26z" fill="#f8fafc" stroke="#16141f" stroke-width="2"/>
         <rect x="39" y="52" width="11" height="6" rx="1.5" fill="#facc15" stroke="#16141f" stroke-width="1.6"/>
         <path d="M17 34c-2-14 5-23 15-23s17 9 15 23l3 8H14z" fill="#18181b" stroke="#16141f" stroke-width="2.2"/>
         <ellipse cx="32" cy="31" rx="11.5" ry="12" fill="#f3c6a5" stroke="#16141f" stroke-width="2.3"/>
         <path d="M21 25c4-4 10-5 17-3 3 1 5 2 6 4-5-2-10-2-16-1-3 .5-5 1-7 0z" fill="#18181b" stroke="#16141f" stroke-width="1.8"/>
         <circle cx="27.5" cy="30.5" r="1.7" fill="#16141f"/>
         <circle cx="36.5" cy="30.5" r="1.7" fill="#16141f"/>
         <path d="M27.5 37h9" stroke="#16141f" stroke-width="2.2" stroke-linecap="round"/>`
      );
    case 'grandma':
      return wrap(
        '#a855f7',
        `<path d="M10 64c2-12 9-17 22-17s20 5 22 17z" fill="#6366f1" stroke="#16141f" stroke-width="2.4"/>
         <path d="M26 48l6 12 6-12z" fill="#f472b6" stroke="#16141f" stroke-width="1.8"/>
         <circle cx="32" cy="14" r="7" fill="#cbd5e1" stroke="#16141f" stroke-width="2.1"/>
         <path d="M18 30c0-11 6-17 14-17s14 6 14 17c-4-4-9-6-14-6s-10 2-14 6z" fill="#e2e8f0" stroke="#16141f" stroke-width="2.2"/>
         <ellipse cx="32" cy="32" rx="11.5" ry="12" fill="#fde2c8" stroke="#16141f" stroke-width="2.3"/>
         <circle cx="27" cy="31" r="4.2" fill="#fff" opacity=".7" stroke="#e11d74" stroke-width="2"/>
         <circle cx="37" cy="31" r="4.2" fill="#fff" opacity=".7" stroke="#e11d74" stroke-width="2"/>
         <path d="M31.2 31h1.6" stroke="#e11d74" stroke-width="2"/>
         <circle cx="27" cy="31" r="1.4" fill="#16141f"/>
         <circle cx="37" cy="31" r="1.4" fill="#16141f"/>
         <path d="M28 38c2.2 2 5.8 2 8 0" fill="none" stroke="#16141f" stroke-width="2.1" stroke-linecap="round"/>`
      );
    case 'cheerleader':
      return wrap(
        '#f59e0b',
        `<path d="M11 64c2-12 9-17 21-17s19 5 21 17z" fill="#0f766e" stroke="#16141f" stroke-width="2.4"/>
         <path d="M24 47l8 10 8-10" fill="none" stroke="#facc15" stroke-width="3" stroke-linejoin="round"/>
         <circle cx="11" cy="54" r="6" fill="#facc15" stroke="#16141f" stroke-width="2"/>
         <circle cx="53" cy="54" r="6" fill="#facc15" stroke="#16141f" stroke-width="2"/>
         <path d="M16 32c-2-13 5-21 16-21s18 8 16 21l2 6H14z" fill="#92400e" stroke="#16141f" stroke-width="2.2"/>
         <ellipse cx="32" cy="31" rx="11" ry="12" fill="#fde2c8" stroke="#16141f" stroke-width="2.3"/>
         <circle cx="27.5" cy="30" r="1.7" fill="#16141f"/>
         <circle cx="36.5" cy="30" r="1.7" fill="#16141f"/>
         <path d="M26.5 36.5c2.8 2.8 8.2 2.8 11 0" fill="none" stroke="#16141f" stroke-width="2.2" stroke-linecap="round"/>`
      );
    case 'mallrat':
      return wrap(
        '#84cc16',
        `<path d="M10 64c2-12 9-17 22-17s20 5 22 17z" fill="#16a34a" stroke="#16141f" stroke-width="2.4"/>
         <path d="M20 52h24M24 57h16" stroke="#fde047" stroke-width="2.6" stroke-linecap="round"/>
         <path d="M20 24c0-9 5-14 12-14s12 5 12 14l2-4-4-8-10-3-10 3-4 8z" fill="#18181b" stroke="#16141f" stroke-width="2.2"/>
         <ellipse cx="32" cy="31" rx="11.5" ry="12" fill="#8d5524" stroke="#16141f" stroke-width="2.3"/>
         <circle cx="27.5" cy="30" r="1.7" fill="#16141f"/>
         <circle cx="36.5" cy="30" r="1.7" fill="#16141f"/>
         <path d="M26.5 36.5c2.8 2.6 8.2 2.6 11 0" fill="none" stroke="#fff" stroke-width="2.3" stroke-linecap="round"/>`
      );
    case 'mecha_doom':
      return wrap(
        '#312e81',
        `<path d="M10 64l4-18 18-6 18 6 4 18z" fill="#475569" stroke="#16141f" stroke-width="2.4"/>
         <path d="M22 48h20l-3 16H25z" fill="#6366f1" stroke="#16141f" stroke-width="2"/>
         <path d="M15 24l6-14 6 8h10l6-8 6 14-3 16-14 6-14-6z" fill="#64748b" stroke="#16141f" stroke-width="2.4" stroke-linejoin="round"/>
         <polygon points="21,27 43,27 39,34 25,34" fill="#16141f"/>
         <polygon points="24,29 40,29 37,32 27,32" fill="#a3e635"/>
         <path d="M25 39h14" stroke="#16141f" stroke-width="2.2" stroke-linecap="round"/>`
      );
    default:
      return wrap('#94a3b8', `<circle cx="32" cy="32" r="14" fill="#fff"/>`);
  }
}

export function logoSvg() {
  return `<svg class="brand-logo" viewBox="0 0 320 92" role="img" aria-label="The 80s vs Evil">
    <defs>
      <linearGradient id="g80" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#bef264"/>
        <stop offset="100%" stop-color="#84cc16"/>
      </linearGradient>
      <linearGradient id="gevil" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#ff4d9e"/>
        <stop offset="100%" stop-color="#e11d74"/>
      </linearGradient>
    </defs>
    <g transform="rotate(-4 160 46)">
      <rect x="10" y="10" width="300" height="72" rx="12" fill="#16141f"/>
      <rect x="14" y="14" width="292" height="64" rx="9" fill="#1e1b2e" stroke="#2dd4bf" stroke-width="2.5"/>
      <text x="26" y="34" font-family="Impact,'Arial Black',sans-serif" font-size="14" fill="#2dd4bf" letter-spacing="2">THE</text>
      <text x="58" y="64" font-family="Impact,'Arial Black',sans-serif" font-size="50" fill="url(#g80)" stroke="#16141f" stroke-width="3">80s</text>
      <rect x="138" y="32" width="38" height="24" rx="6" fill="#2dd4bf" stroke="#16141f" stroke-width="2.5"/>
      <text x="157" y="49" text-anchor="middle" font-family="Impact,'Arial Black',sans-serif" font-size="16" fill="#16141f">VS</text>
      <text x="184" y="64" font-family="Impact,'Arial Black',sans-serif" font-size="50" fill="url(#gevil)" stroke="#16141f" stroke-width="3">EVIL</text>
    </g>
  </svg>`;
}
