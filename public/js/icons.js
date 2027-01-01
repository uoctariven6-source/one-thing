// icons.js — 1.5px 인라인 SVG 아이콘 모음 (UI에 유니코드 이모지 사용 안 함)
const P = {
  sun: '<circle cx="12" cy="12" r="3.8"/><path d="M12 2.6v2.2M12 19.2v2.2M4.5 4.5l1.6 1.6M17.9 17.9l1.6 1.6M2.6 12h2.2M19.2 12h2.2M4.5 19.5l1.6-1.6M17.9 6.1l1.6-1.6"/>',
  moon: '<path d="M20 14.4A8.2 8.2 0 0 1 9.6 4a8.2 8.2 0 1 0 10.4 10.4z"/>',
  user: '<circle cx="12" cy="8.2" r="3.6"/><path d="M4.8 20c.8-3.6 3.6-5.6 7.2-5.6s6.4 2 7.2 5.6"/>',
  logout: '<path d="M9.5 4H5v16h4.5"/><path d="M15 8l4 4-4 4"/><path d="M19 12H9.5"/>',
  undo: '<path d="M9 7L4 12l5 5"/><path d="M4 12h10a5 5 0 0 1 0 10h-1.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  check: '<path d="M4.8 12.6l4.4 4.4L19.2 6.8"/>',
  lock: '<rect x="5.2" y="10.5" width="13.6" height="9.5"/><path d="M8.2 10.5V7.8a3.8 3.8 0 0 1 7.6 0v2.7"/><circle cx="12" cy="15.2" r="1.2" fill="currentColor" stroke="none"/>',
  trash: '<path d="M4.5 6.5h15M9.5 6.5V4h5v2.5M6.5 6.5l.8 13h9.4l.8-13"/><path d="M10 10.5v5.5M14 10.5v5.5"/>',
  chevronDown: '<path d="M6 9.5l6 6 6-6"/>',
  chevronRight: '<path d="M9.5 6l6 6-6 6"/>',
  arrowRight: '<path d="M4 12h15"/><path d="M13 6l6 6-6 6"/>',
  arrowUp: '<path d="M12 20V5"/><path d="M6 11l6-6 6 6"/>',
  play: '<path d="M8 5.2v13.6L19 12z"/>',
  pause: '<path d="M8.5 5v14M15.5 5v14"/>',
  stop: '<rect x="6" y="6" width="12" height="12"/>',
  clock: '<circle cx="12" cy="12" r="8.4"/><path d="M12 7.6V12l3 1.9"/>',
  timer: '<circle cx="12" cy="13.2" r="7.2"/><path d="M12 9.6v3.6l2.4 1.6"/><path d="M9.5 3.2h5M12 3.2v2.8"/>',
  phone: '<rect x="7" y="3" width="10" height="18" rx="1.2"/><path d="M10.5 17.8h3"/>',
  target: '<rect x="3.5" y="3.5" width="17" height="17"/><circle cx="12" cy="12" r="4.6"/><circle cx="12" cy="12" r="1.1" fill="currentColor" stroke="none"/>',
  layers: '<path d="M12 3.5l8.5 4.5L12 12.5 3.5 8z"/><path d="M3.5 12.5L12 17l8.5-4.5"/><path d="M3.5 16.5L12 21l8.5-4.5"/>',
  why: '<circle cx="12" cy="12" r="8.5"/><path d="M9.4 9.4a2.7 2.7 0 1 1 3.9 2.4c-.9.5-1.3 1-1.3 2"/><circle cx="12" cy="16.8" r="0.9" fill="currentColor" stroke="none"/>',
  calc: '<rect x="5" y="3" width="14" height="18"/><rect x="8" y="6" width="8" height="3"/><path d="M8.2 12.5h1.6M11.2 12.5h1.6M14.2 12.5h1.6M8.2 15.5h1.6M11.2 15.5h1.6M14.2 15.5h1.6M8.2 18.2h4.6"/>',
  chart: '<path d="M4 20h16"/><rect x="6" y="12" width="3" height="8"/><rect x="10.5" y="8" width="3" height="12"/><rect x="15" y="4" width="3" height="16"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5"/><path d="M3.5 9.8h17M8 3v4M16 3v4"/>',
  download: '<path d="M12 4v11"/><path d="M7.5 10.5L12 15l4.5-4.5"/><path d="M4.5 19.5h15"/>',
  upload: '<path d="M12 15.5V4.5"/><path d="M7.5 9L12 4.5 16.5 9"/><path d="M4.5 19.5h15"/>',
  flag: '<path d="M5.5 21V4"/><path d="M5.5 4.5h12l-2.5 4 2.5 4h-12"/>',
  edit: '<path d="M4 20h4l10.5-10.5-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  expand: '<path d="M4.5 9.5v-5h5M19.5 9.5v-5h-5M4.5 14.5v5h5M19.5 14.5v5h-5"/>',
  dot: '<circle cx="12" cy="12" r="2.4" fill="currentColor" stroke="none"/>',
  home: '<path d="M4 11l8-6.5 8 6.5"/><path d="M6 9.8V20h12V9.8"/>',
  spark: '<path d="M12 3v5M12 16v5M3 12h5M16 12h5"/><path d="M12 9.5L14.5 12 12 14.5 9.5 12z"/>',
};

export function icon(name, size = 18) {
  const d = P[name] || P.dot;
  return `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true">${d}</svg>`;
}
