// 线条图标（跟着文字颜色走）
const svg = (d, w = 22) => `<svg viewBox="0 0 24 24" width="${w}" height="${w}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

export const ICON = {
  menu: svg('<path d="M4 7h16M4 12h16M4 17h10"/>', 20),
  today: svg('<path d="M5 4h14v16H5z"/><path d="M12 4v16M5 12h14"/>', 18),
  flame: svg('<path d="M12 21a6 6 0 0 0 6-6c0-5-5-6-5-12-3 2-7 6-7 11.5a6 6 0 0 0 6 6.5z"/>', 18),
  cal: svg('<path d="M4 6h16v14H4zM4 10.5h16M8 3v4M16 3v4"/>', 18),
  stamp: svg('<path d="M9 13c1-3-1-4-1-6a4 4 0 0 1 8 0c0 2-2 3-1 6"/><path d="M5 13h14v4H5zM5 20.5h14"/>', 18),
  grid: svg('<path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/>', 18),
  sync: svg('<path d="M4 11a8 8 0 0 1 14-4.5L20 9M20 4v5h-5M20 13a8 8 0 0 1-14 4.5L4 15M4 20v-5h5"/>', 18),
  gear: svg('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>', 18),
  left: svg('<path d="M15 5l-7 7 7 7"/>'),
  right: svg('<path d="M9 5l7 7-7 7"/>'),
  x: svg('<path d="M6 6l12 12M18 6L6 18"/>', 18),
  plus: svg('<path d="M12 5v14M5 12h14"/>', 18),
  camera: svg('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>', 18),
  meals: svg('<path d="M3 12h18a9 8 0 0 1-18 0z"/><path d="M8 21h8"/><path d="M13 3l-2 8M19 3.5l-5.5 7.5"/>'),
  timeline: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>'),
  notes: svg('<path d="M4 5h16v10H10l-5 4v-4H4z"/><path d="M8.5 10h.01M12 10h.01M15.5 10h.01"/>'),
  gratitude: svg('<path d="M12 21V10"/><path d="M12 14c-4.5 0-7-2.5-7-7 4.5 0 7 2.5 7 7z"/><path d="M12 11c0-4.5 2.5-7 7-7 0 4.5-2.5 7-7 7z"/>'),
  jar: svg('<path d="M8 3h8M9 3v3c-2.5 1-4 3-4 6v6a3 3 0 0 0 3 3h8a3 3 0 0 0 3-3v-6c0-3-1.5-5-4-6V3"/><path d="M9 13h6"/>'),
  download: svg('<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>', 18),
  upload: svg('<path d="M12 20V9M7 14l5-5 5 5M5 4h14"/>', 18),
  mic: svg('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/>'),
  sparkle: svg('<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>', 18),
  bell: svg('<path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9z"/><path d="M10 20a2 2 0 0 0 4 0"/>', 18),
  mute: svg('<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9.5l5 5M22 9.5l-5 5"/>', 18),
  sound: svg('<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>', 18),
};

export const LOGO = `<svg viewBox="0 0 32 32" aria-hidden="true"><rect x="1.5" y="1.5" width="29" height="29" rx="4" class="lg-bg"/><path d="M8.5 8.5h15v15h-15zM16 8.5v15M8.5 16h15" class="lg-tx"/></svg>`;
