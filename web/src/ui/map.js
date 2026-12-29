import { WORLD, BIOMES } from '../game/world.js';
import { T } from '../game/level.js';
import { CELL_W, CELL_H } from '../game/tuning.js';
import { ABIL_COL, FRAG_COL } from '../game/colors.js';

const S = 6; // 下書きの解像度 (px / タイル)
const css = (c, a = 1) => `rgba(${c.map((v) => Math.round(v * 255)).join(',')},${a})`;
const GATE_COL = { latch: [0.55, 0.95, 0.95], crack: [1, 0.94, 0.84], veil: ABIL_COL.refract, rainbow: [1, 0.86, 0.5] };

/** 訪れた部屋を、実際の地形のまま描く地図 */
export class MapView {
  constructor(canvas) {
    this.c = canvas;
    this.x = canvas.getContext('2d');
    this.cache = new Map();
    this.z = 4;
    this.cx = 0;
    this.cy = 0;
    this.g = null;
    let last = null;
    const pts = new Map();
    canvas.addEventListener('pointerdown', (e) => {
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      last = null;
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        /* 合成イベント */
      }
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) return;
      const o = pts.get(e.pointerId);
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 1) {
        this.cx -= (e.clientX - o[0]) / this.z;
        this.cy -= (e.clientY - o[1]) / this.z;
        this.draw();
      } else if (pts.size === 2) {
        const [a, b] = [...pts.values()],
          d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (last) this.zoom(d / last);
        last = d;
      }
    });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'])
      canvas.addEventListener(t, (e) => {
        pts.delete(e.pointerId);
        last = null;
      });
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.zoom(e.deltaY < 0 ? 1.12 : 1 / 1.12);
      },
      { passive: false },
    );
  }
  open(g) {
    this.g = g;
    const r = this.c.getBoundingClientRect(),
      d = Math.min(2, devicePixelRatio || 1);
    this.w = r.width;
    this.h = r.height;
    this.d = d;
    this.c.width = r.width * d;
    this.c.height = r.height * d;
    const b = this.bounds();
    this.fit = Math.min((this.w - 40) / (b.x1 - b.x0), (this.h - 40) / (b.y1 - b.y0));
    this.z = Math.min(7, Math.max(this.fit, 2.6));
    this.cx = g.room.x0 + g.p.x;
    this.cy = g.room.y0 + g.p.y;
    if (this.z === this.fit || this.fit >= 2.6) {
      this.cx = (b.x0 + b.x1) / 2;
      this.cy = (b.y0 + b.y1) / 2;
    }
    this.draw();
  }
  bounds() {
    const b = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 };
    for (const r of WORLD.list)
      if (this.g.save.visited[r.id]) {
        b.x0 = Math.min(b.x0, r.x0);
        b.y0 = Math.min(b.y0, r.y0);
        b.x1 = Math.max(b.x1, r.x0 + r.W);
        b.y1 = Math.max(b.y1, r.y0 + r.H);
      }
    return b;
  }
  zoom(k) {
    this.z = Math.min(12, Math.max(Math.min(this.fit, 2) * 0.8, this.z * k));
    this.draw();
  }
  pan(dx, dy) {
    this.cx += (dx * 46) / this.z;
    this.cy += (dy * 46) / this.z;
    this.draw();
  }

  /** 部屋の形: 空いている所を塗り、岩との境を光らせる */
  shape(r) {
    if (this.cache.has(r.id)) return this.cache.get(r.id);
    const c = document.createElement('canvas');
    c.width = r.W * S;
    c.height = r.H * S;
    const x = c.getContext('2d'),
      p = BIOMES[r.biome],
      t = (i, j) => (i < 0 || j < 0 || i >= r.W || j >= r.H ? -1 : r.tiles[j * r.W + i]);
    const gr = x.createLinearGradient(0, 0, 0, c.height);
    gr.addColorStop(0, css(p.mid, 0.5));
    gr.addColorStop(
      1,
      css(
        p.fogB.map((v) => v * 1.5 + 0.05),
        0.62,
      ),
    );
    x.fillStyle = gr;
    for (let j = 0; j < r.H; j++) for (let i = 0; i < r.W; i++) if (t(i, j) !== T.SOLID) x.fillRect(i * S, j * S, S, S);
    x.fillStyle = 'rgba(120,220,255,.28)';
    for (const w of r.waters) x.fillRect(w.x * S, w.y * S, w.w * S, w.h * S);
    x.fillStyle = css(p.top, 0.95);
    for (let j = 0; j < r.H; j++)
      for (let i = 0; i < r.W; i++) {
        const v = t(i, j);
        if (v === T.SOLID) continue;
        if (v === T.ONEWAY && t(i, j - 1) !== T.ONEWAY) x.fillRect(i * S, j * S, S, 2);
        if (t(i, j - 1) === T.SOLID) x.fillRect(i * S, j * S, S, 1.6);
        if (t(i, j + 1) === T.SOLID) x.fillRect(i * S, j * S + S - 1.6, S, 1.6);
        if (t(i - 1, j) === T.SOLID) x.fillRect(i * S, j * S, 1.6, S);
        if (t(i + 1, j) === T.SOLID) x.fillRect(i * S + S - 1.6, j * S, 1.6, S);
      }
    this.cache.set(r.id, c);
    return c;
  }
  /** 訪れた部屋から、まだ見ぬ部屋へ開いている口 */
  exits(r, vis) {
    const o = [],
      look = (wx, wy, dx, dy, x, y) => {
        const n = WORLD.cell[`${Math.floor(wx / CELL_W)},${Math.floor(wy / CELL_H)}`];
        if (n && !vis[n]) o.push([x, y, dx, dy]);
      },
      open = (i, j) => r.tiles[j * r.W + i] !== T.SOLID;
    for (let c = 0; c < r.ch; c++) {
      const j = c * CELL_H + 11;
      if (open(0, j)) look(r.x0 - 1, r.y0 + j, -1, 0, r.x0, r.y0 + j + 1);
      if (open(r.W - 1, j)) look(r.x0 + r.W + 1, r.y0 + j, 1, 0, r.x0 + r.W, r.y0 + j + 1);
    }
    for (let c = 0; c < r.cw; c++) {
      const i = c * CELL_W + 15;
      if (open(i, 0)) look(r.x0 + i, r.y0 - 1, 0, -1, r.x0 + i + 1, r.y0);
      if (open(i, r.H - 1)) look(r.x0 + i, r.y0 + r.H + 1, 0, 1, r.x0 + i + 1, r.y0 + r.H);
    }
    return o;
  }
  draw() {
    const g = this.g,
      x = this.x;
    if (!g) return;
    const s = g.save,
      z = this.z;
    x.setTransform(this.d, 0, 0, this.d, 0, 0);
    x.clearRect(0, 0, this.w, this.h);
    const X = (v) => (v - this.cx) * z + this.w / 2,
      Y = (v) => (v - this.cy) * z + this.h / 2;
    x.imageSmoothingEnabled = true;
    for (const r of WORLD.list)
      if (s.visited[r.id]) {
        if (r.id === g.room.id) {
          x.save();
          x.shadowColor = css(BIOMES[r.biome].top, 0.9);
          x.shadowBlur = 16;
        }
        x.drawImage(this.shape(r), X(r.x0), Y(r.y0), r.W * z, r.H * z);
        if (r.id === g.room.id) x.restore();
      }
    const u = Math.max(5.6, Math.min(9, z * 1.5));
    for (const r of WORLD.list) {
      if (!s.visited[r.id]) continue;
      for (const [ex, ey, dx, dy] of this.exits(r, s.visited)) {
        const px = X(ex) + dx * u,
          py = Y(ey) + dy * u;
        x.fillStyle = 'rgba(255,240,215,.9)';
        x.beginPath();
        x.moveTo(px + dx * u, py + dy * u);
        x.lineTo(px - dx * u * 0.4 + dy * u * 0.8, py - dy * u * 0.4 + dx * u * 0.8);
        x.lineTo(px - dx * u * 0.4 - dy * u * 0.8, py - dy * u * 0.4 - dx * u * 0.8);
        x.fill();
      }
      for (const e of r.ents) {
        const mx = X(r.x0 + e.x),
          my = Y(r.y0 + e.y);
        if (
          e.t === 'gate' &&
          GATE_COL[e.kind] &&
          s.seen[e.id] &&
          !s.flags[e.id] &&
          !(e.kind === 'veil' && s.abil.refract)
        ) {
          x.fillStyle = css(GATE_COL[e.kind]);
          x.fillRect(mx - 1, my - 1, Math.max(3, e.w * z) + 2, Math.max(3, e.h * z) + 2);
        }
        if (e.t === 'item' && s.seen[e.id] && !s.got[e.id]) {
          x.fillStyle = '#fff6df';
          x.beginPath();
          x.moveTo(mx, my - z - u);
          x.lineTo(mx + u * 0.7, my - z);
          x.lineTo(mx, my - z + u);
          x.lineTo(mx - u * 0.7, my - z);
          x.fill();
        }
        if (e.t === 'npc') {
          x.fillStyle = '#9ff5e9';
          x.beginPath();
          x.arc(mx, my - z, u * 0.62, 0, 7);
          x.fill();
          x.strokeStyle = '#140b1e';
          x.lineWidth = 1.5;
          x.stroke();
        }
        if (e.t === 'shrine') {
          const on = s.shrines[r.id];
          x.fillStyle = on ? '#ffd98a' : 'rgba(255,217,138,.35)';
          x.beginPath();
          x.moveTo(mx, my - u * 2.6);
          x.quadraticCurveTo(mx + u * 1.5, my - u, mx, my);
          x.quadraticCurveTo(mx - u * 1.5, my - u, mx, my - u * 2.6);
          x.fill();
          x.strokeStyle = '#140b1e';
          x.lineWidth = 1.5;
          x.stroke();
        }
        if (e.t === 'boss' && !s.bosses[e.kind] && s.seen['boss:' + e.kind]) {
          x.strokeStyle = '#ff5a78';
          x.lineWidth = 2;
          x.beginPath();
          x.arc(mx, my - z * 2, u * 1.1, 0, 7);
          x.moveTo(mx - u * 0.5, my - z * 2 - u * 0.5);
          x.lineTo(mx + u * 0.5, my - z * 2 + u * 0.5);
          x.moveTo(mx + u * 0.5, my - z * 2 - u * 0.5);
          x.lineTo(mx - u * 0.5, my - z * 2 + u * 0.5);
          x.stroke();
        }
      }
    }
    const px = X(g.room.x0 + g.p.x),
      py = Y(g.room.y0 + g.p.y - 0.8);
    x.save();
    x.shadowColor = '#fff';
    x.shadowBlur = 10;
    x.fillStyle = '#e4394f';
    x.strokeStyle = '#fff';
    x.lineWidth = 2;
    x.beginPath();
    x.moveTo(px, py - u * 1.35);
    x.lineTo(px + u * 0.95, py);
    x.lineTo(px, py + u * 1.35);
    x.lineTo(px - u * 0.95, py);
    x.closePath();
    x.fill();
    x.stroke();
    x.restore();
  }
}
export { FRAG_COL, css };
