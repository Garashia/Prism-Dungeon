import { CELL_W, CELL_H } from './tuning.js';

export const T = { AIR: 0, SOLID: 1, ONEWAY: 2, GATE: 4, VEIL: 5 };

/**
 * 部屋の設計図。全面が岩の状態から air() で掘り、足場や仕掛けを置いていく。
 * 座標は部屋の左上を (0,0) とするタイル座標。立ち物の y は「足が着く面の行」。
 */
export class RoomDef {
  constructor(id, o) {
    this.id = id;
    this.name = o.name;
    this.biome = o.biome;
    [this.cx, this.cy] = o.at;
    [this.cw, this.ch] = o.size;
    this.W = this.cw * CELL_W;
    this.H = this.ch * CELL_H;
    this.x0 = this.cx * CELL_W;
    this.y0 = this.cy * CELL_H;
    this.dark = o.dark || 0;
    this.boss = o.boss || null;
    this.secret = !!o.secret;
    this.tiles = new Uint8Array(this.W * this.H).fill(T.SOLID);
    this.ents = [];
    this.spikes = [];
    this.waters = [];
    this.beams = [];
    this.rays = [];
    this.uid = 0;
    o.build(this);
  }
  key(tag) {
    return `${this.id}:${tag}`;
  }
  fill(x, y, w, h, v) {
    for (let j = Math.max(0, y); j < Math.min(this.H, y + h); j++)
      for (let i = Math.max(0, x); i < Math.min(this.W, x + w); i++) this.tiles[j * this.W + i] = v;
    return this;
  }
  air(x, y, w, h) {
    return this.fill(x, y, w, h, T.AIR);
  }
  rock(x, y, w, h) {
    return this.fill(x, y, w, h, T.SOLID);
  }
  /** 下から抜けられる橋 */
  plat(x, y, w) {
    this.ents.push({ t: 'bridge', x, y, w });
    return this.fill(x, y, w, 1, T.ONEWAY);
  }
  add(t, x, y, o = {}) {
    this.ents.push({ t, x, y, id: this.key(this.uid++), ...o });
    return this;
  }
  foe(kind, x, y, o = {}) {
    return this.add('foe', x, y, { kind, ...o });
  }
  /** dir: up = 床から生える / down = 天井 / left,right = 壁から */
  spike(x, y, w, dir = 'up', h = 1) {
    this.spikes.push({ x, y, w, h, dir });
    return this;
  }
  // 出入り口の規格: 横の扉は各セルの 10〜13 行 (床 14 行)、縦の穴は各セルの 14〜17 列。
  left(c = 0) {
    return this.air(0, c * CELL_H + 10, 3, 4);
  }
  right(c = 0) {
    return this.air(this.W - 3, c * CELL_H + 10, 3, 4);
  }
  up(c = 0) {
    return this.air(c * CELL_W + 14, 0, 4, 3);
  }
  down(c = 0) {
    return this.air(c * CELL_W + 14, this.H - 4, 4, 4);
  }
  hint(x, w, text) {
    this.ents.push({ t: 'hint', x, w, text });
    return this;
  }
  item(kind, x, y, o = {}) {
    return this.add('item', x, y, { kind, ...o, id: `item:${o.id || kind}` });
  }
  /** 仕切り。kind: latch(片側レバー) crack(割れる壁) veil(紫の帳) boss rainbow arena */
  gate(kind, x, y, w, h, o = {}) {
    return this.add('gate', x, y, { kind, w, h, ...o, id: `gate:${o.id || this.key('g' + this.uid)}` });
  }
  lever(gate, x, y, o = {}) {
    return this.add('lever', x, y, { gate: `gate:${gate}`, ...o });
  }
  shrine(x, y) {
    return this.add('shrine', x, y);
  }
  stele(x, y, text) {
    return this.add('stele', x, y, { text });
  }
  /** 光の道。頂点列をなぞって移動できる。 */
  beam(pts, o = {}) {
    this.beams.push({ pts, id: o.id || null, off: !!o.off });
    return this;
  }
  ray(x, w, o = {}) {
    this.rays.push({ x, w, ...o });
    return this;
  }
  water(x, y, w, h) {
    this.waters.push({ x, y, w, h });
    return this;
  }
}

export const blocks = (t, veil) => t === T.SOLID || t === T.GATE || (t === T.VEIL && !veil);

/** 実行中の部屋の衝突グリッド */
export class Grid {
  constructor(def) {
    this.W = def.W;
    this.H = def.H;
    this.t = def.tiles.slice();
  }
  at(x, y) {
    // 部屋の外は端のタイルを延長したものとして扱う (出入り口を自然につなぐため)
    x = x < 0 ? 0 : x >= this.W ? this.W - 1 : x;
    y = y < 0 ? 0 : y >= this.H ? this.H - 1 : y;
    return this.t[y * this.W + x];
  }
  set(x, y, w, h, v) {
    for (let j = y; j < y + h; j++)
      for (let i = x; i < x + w; i++) if (i >= 0 && j >= 0 && i < this.W && j < this.H) this.t[j * this.W + i] = v;
  }
  solid(x, y) {
    return blocks(this.at(Math.floor(x), Math.floor(y)), false);
  }
  /** 足場 (岩・橋) かどうか */
  floor(x, y) {
    const t = this.at(Math.floor(x), Math.floor(y));
    return t !== T.AIR;
  }
  boxFree(x, y, hw, h, veil = false) {
    const E = 1e-4;
    for (let j = Math.floor(y - h + E); j <= Math.floor(y - E); j++)
      for (let i = Math.floor(x - hw + E); i <= Math.floor(x + hw - E); i++)
        if (blocks(this.at(i, j), veil)) return false;
    return true;
  }
  lineFree(x0, y0, x1, y1) {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 3) + 1;
    for (let i = 0; i <= n; i++) if (this.solid(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n)) return false;
    return true;
  }
}

const EPS = 1e-4;

/** b: {x, y(足元), hw, h}。ぶつかったら 0 以外を返す。1 ステップの移動量は 1 タイル未満が前提。 */
export function moveX(g, b, dx, veil = false) {
  if (dx === 0) return 0;
  const s = dx > 0 ? 1 : -1;
  const nx = b.x + dx;
  const tx = Math.floor(nx + s * (b.hw + EPS));
  const j0 = Math.floor(b.y - b.h + EPS),
    j1 = Math.floor(b.y - EPS);
  for (let j = j0; j <= j1; j++) {
    if (blocks(g.at(tx, j), veil)) {
      b.x = s > 0 ? tx - b.hw - EPS * 2 : tx + 1 + b.hw + EPS * 2;
      return s;
    }
  }
  b.x = nx;
  return 0;
}

export function moveY(g, b, dy, drop = false, veil = false) {
  if (dy === 0) return 0;
  const i0 = Math.floor(b.x - b.hw + EPS),
    i1 = Math.floor(b.x + b.hw - EPS);
  const ny = b.y + dy;
  if (dy > 0) {
    const ty = Math.floor(ny + EPS);
    for (let i = i0; i <= i1; i++) {
      const t = g.at(i, ty);
      if (blocks(t, veil) || (t === T.ONEWAY && !drop && b.y <= ty + EPS * 2)) {
        b.y = ty;
        return 1;
      }
    }
  } else {
    const ty = Math.floor(ny - b.h - EPS);
    for (let i = i0; i <= i1; i++)
      if (blocks(g.at(i, ty), veil)) {
        b.y = ty + 1 + b.h + EPS * 2;
        return -1;
      }
  }
  b.y = ny;
  return 0;
}
