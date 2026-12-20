// 线条图标（跟着文字颜色走）
const svg = (d, w = 22) => `<svg viewBox="0 0 24 24" width="${w}" height="${w}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

export const ICON = {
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
};

export const LOGO = `<svg viewBox="0 0 32 32" aria-hidden="true"><rect x="1.5" y="1.5" width="29" height="29" rx="4" class="lg-bg"/><path d="M8.5 8.5h15v15h-15zM16 8.5v15M8.5 16h15" class="lg-tx"/></svg>`;
