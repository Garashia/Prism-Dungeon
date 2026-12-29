import { RoomDef } from './level.js';
import { FRAGMENTS } from './tuning.js';
import dawn from './rooms/dawn.js';
import coral from './rooms/coral.js';
import azure from './rooms/azure.js';
import amethyst from './rooms/amethyst.js';
import obsidian from './rooms/obsidian.js';
import crown from './rooms/crown.js';

// 配色は初代「虹晶の迷宮」のバイオームから受け継いだもの。
export const BIOMES = {
  dawn: {
    name: '暁の段丘',
    en: 'DAWN TERRACE',
    top: [1, 0.9, 0.76],
    mid: [0.89, 0.54, 0.74],
    deep: [0.12, 0.06, 0.17],
    accent: [0.34, 0.94, 0.88],
    fogA: [0.72, 0.47, 0.6],
    fogB: [0.2, 0.11, 0.36],
    light: [1, 0.86, 0.64],
    hue: 0.02,
  },
  coral: {
    name: '珊瑚の吹抜',
    en: 'CORAL ATRIUM',
    top: [1, 0.84, 0.68],
    mid: [0.95, 0.42, 0.52],
    deep: [0.15, 0.045, 0.12],
    accent: [1, 0.64, 0.4],
    fogA: [0.82, 0.42, 0.46],
    fogB: [0.26, 0.09, 0.28],
    light: [1, 0.8, 0.56],
    hue: 0.94,
  },
  azure: {
    name: '蒼雫の鍾乳洞',
    en: 'AZURE GROTTO',
    top: [0.8, 0.98, 0.98],
    mid: [0.28, 0.64, 0.9],
    deep: [0.035, 0.07, 0.17],
    accent: [0.42, 1, 0.84],
    fogA: [0.26, 0.55, 0.68],
    fogB: [0.07, 0.12, 0.34],
    light: [0.72, 0.98, 1],
    hue: 0.52,
  },
  amethyst: {
    name: '紫鏡の螺旋廊',
    en: 'AMETHYST HALLS',
    top: [0.98, 0.82, 0.97],
    mid: [0.64, 0.38, 0.95],
    deep: [0.09, 0.045, 0.18],
    accent: [0.94, 0.5, 0.95],
    fogA: [0.56, 0.36, 0.76],
    fogB: [0.14, 0.08, 0.36],
    light: [1, 0.82, 1],
    hue: 0.72,
  },
  obsidian: {
    name: '黒曜の根底',
    en: 'OBSIDIAN ROOTS',
    top: [0.8, 0.56, 0.78],
    mid: [0.44, 0.2, 0.54],
    deep: [0.035, 0.02, 0.06],
    accent: [0.26, 0.92, 0.76],
    fogA: [0.3, 0.15, 0.36],
    fogB: [0.055, 0.04, 0.14],
    light: [0.94, 0.52, 0.76],
    hue: 0.82,
  },
  crown: {
    name: '虹冠の聖域',
    en: 'CROWN SANCTUM',
    top: [1, 0.98, 0.88],
    mid: [0.92, 0.76, 0.94],
    deep: [0.16, 0.09, 0.24],
    accent: [1, 0.84, 0.5],
    fogA: [0.82, 0.6, 0.62],
    fogB: [0.3, 0.2, 0.54],
    light: [1, 0.9, 0.68],
    hue: 0.12,
  },
};

const rooms = {};
for (const [biome, set] of Object.entries({ dawn, coral, azure, amethyst, obsidian, crown }))
  for (const [id, def] of Object.entries(set)) rooms[id] = new RoomDef(id, { biome, ...def });

const cell = {};
for (const r of Object.values(rooms))
  for (let j = 0; j < r.ch; j++)
    for (let i = 0; i < r.cw; i++) {
      const k = `${r.cx + i},${r.cy + j}`;
      if (cell[k]) throw new Error(`部屋が重なっている: ${cell[k]} と ${r.id} (${k})`);
      cell[k] = r.id;
    }

/** 店の品。拾い物と同じ ID 体系で所持を管理する。 */
export const SHOP = [
  { kind: 'charm:calm', id: 'item:charm:calm', price: 90 },
  { kind: 'charm:thorn', id: 'item:charm:thorn', price: 140 },
  { kind: 'vessel', id: 'item:vessel4', price: 180 },
  { kind: 'heart', id: 'item:heart5', price: 260 },
];

const items = [];
for (const r of Object.values(rooms))
  for (const e of r.ents) {
    if (e.t === 'item') items.push({ id: e.id, kind: e.kind, room: r.id });
    if (e.t === 'boss') for (const k of e.drops) items.push({ id: 'item:' + k, kind: k, room: r.id });
  }
for (const s of SHOP) items.push({ id: s.id, kind: s.kind, room: 'D2' });

export const WORLD = { rooms, cell, items, list: Object.values(rooms), fragments: Object.keys(FRAGMENTS) };
