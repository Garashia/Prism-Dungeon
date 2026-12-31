// 操作の表記。いま手に持っている機器の刻印と同じ絵を出す。
const svg = (d) => `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${d}"/></svg>`;
const PS = [
  svg('M4 4l8 8M12 4l-8 8'),
  svg('M8 3a5 5 0 1 0 .01 0z'),
  svg('M3.6 3.6h8.8v8.8H3.6z'),
  svg('M8 2.8 13.4 12.4H2.6z'),
];
const FACE = { xbox: ['A', 'B', 'X', 'Y'], ps: PS, nin: ['B', 'A', 'Y', 'X'] };
const SIDE = {
  xbox: { 4: 'LB', 5: 'RB', 8: 'View', 9: 'Menu' },
  ps: { 4: 'L1', 5: 'R1', 8: 'Create', 9: 'Options' },
  nin: { 4: 'L', 5: 'R', 8: '−', 9: '+' },
};
const PAD = { jump: 0, back: 1, ok: 0, attack: 2, light: 3, dash: 5, tabL: 4, tabR: 5, map: 8, pause: 9 };
const KEY = {
  move: '← →',
  jump: 'Space',
  attack: 'X',
  dash: 'C',
  light: 'V',
  use: 'E',
  map: 'M',
  pause: 'Esc',
  up: '↑',
  down: '↓',
  ok: 'Enter',
  back: 'Esc',
  tabL: '',
  tabR: 'Tab',
};
const TOUCH = {
  move: '左の輪',
  jump: '跳',
  attack: '斬',
  dash: '駆',
  light: '光',
  use: '触れる',
  map: '地図',
  pause: 'Ⅱ',
  up: '上',
  down: '下',
};

/** 動作 k の刻印。無ければ空文字。 */
export function glyph(k, device, kind = 'xbox') {
  if (device === 'touch') {
    const t = TOUCH[k];
    return t ? `<kbd class="${t.length === 1 ? 'round ' + 'g-' + k : ''}">${t}</kbd>` : '';
  }
  if (device === 'pad') {
    if (k === 'move') return '<kbd class="round">L</kbd>';
    if (k === 'up' || k === 'use') return '<kbd>↑</kbd>';
    if (k === 'down') return '<kbd>↓</kbd>';
    const i = PAD[k];
    if (i === undefined) return '';
    return i < 4 ? `<kbd class="round">${FACE[kind][i]}</kbd>` : `<kbd class="side">${SIDE[kind][i]}</kbd>`;
  }
  return KEY[k] ? `<kbd>${KEY[k]}</kbd>` : '';
}
export const esc = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
