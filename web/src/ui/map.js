import { WORLD, BIOMES } from '../game/world.js';
import { T } from '../game/level.js';
import { CELL_W, CELL_H } from '../game/tuning.js';
import { ABIL_COL } from '../game/colors.js';
import { clamp, damp, smooth } from '../core/util.js';

const S = 6; // 下書きの解像度 (px / タイル)
const css = (c, a = 1) => `rgba(${c.map((v) => Math.round(v * 255)).join(',')},${a})`;
const GATE_COL = { latch: [0.55, 0.95, 0.95], crack: [1, 0.94, 0.84], veil: ABIL_COL.refract, rainbow: [1, 0.86, 0.5] };
const INK = '#140b1e';
/** 目印の形。同じ所をもう一度押すと次の形になり、最後に消える。 */
const PINS = [
  { c: '#ffd58c', d: 'flag' },
  { c: '#7ff3ea', d: '?' },
  { c: '#ff8f9f', d: '!' },
];

/** 訪れた部屋を、実際の地形のまま描く地図。動かす・寄る・目印を置く。 */
export class MapView {
  /** o.still: 指で動かさない (灯渡り) / o.onRoom(r) / o.onPin(kind) */
  constructor(canvas, o = {}) {
    this.c = canvas;
    this.o = o;
    this.x = canvas.getContext('2d');
    this.cache = new Map();
    // いまの見え方と、向かう先。差をなめらかに詰める
    this.v = { x: 0, y: 0, z: 4 };
    this.to = { x: 0, y: 0, z: 4 };
    this.slide = [0, 0];
    this.t = 0;
    this.g = null;
    if (!o.still) this.bind(canvas);
  }
  bind(canvas) {
    const pts = new Map();
    let last = null,
      from = null,
      hold = 0;
    const drop = () => clearTimeout(hold);
    canvas.addEventListener('pointerdown', (e) => {
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      last = null;
      this.slide = [0, 0];
      drop();
      from = pts.size === 1 ? [e.clientX, e.clientY] : null;
      if (from)
        hold = setTimeout(() => {
          if (from) this.pin(...this.at(...from));
          from = null;
        }, 460);
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        /* 合成イベント */
      }
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) return;
      const o = pts.get(e.pointerId);
      if (from && Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 9) {
        from = null;
        drop();
      }
      if (from) return;
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 1) {
        const dx = (e.clientX - o[0]) / this.v.z,
          dy = (e.clientY - o[1]) / this.v.z;
        this.v.x = this.to.x -= dx;
        this.v.y = this.to.y -= dy;
        this.slide = [this.slide[0] * 0.6 - dx * 24, this.slide[1] * 0.6 - dy * 24];
        this.moved = performance.now();
      } else if (pts.size === 2) {
        const [a, b] = [...pts.values()],
          d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (last) {
          this.zoom(d / last, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
          this.v.z = this.to.z;
          this.v.x = this.to.x;
          this.v.y = this.to.y;
        }
        last = d;
      }
    });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'])
      canvas.addEventListener(t, (e) => {
        if (!pts.delete(e.pointerId)) return;
        drop();
        last = null;
        if (from && t === 'pointerup') this.tap(...this.at(...from));
        else if (performance.now() - (this.moved || 0) < 60) {
          this.to.x += this.slide[0] * 0.35;
          this.to.y += this.slide[1] * 0.35;
        }
        from = null;
        this.hold();
      });
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.zoom(e.deltaY < 0 ? 1.18 : 1 / 1.18, e.clientX, e.clientY);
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
    const b = (this.b = this.bounds());
    this.fit = Math.min((this.w - 60) / (b.x1 - b.x0), (this.h - 90) / (b.y1 - b.y0));
    this.home(true);
    this.v = { ...this.to, z: this.to.z * 0.92 };
    this.t = 0;
  }
  /** いまいる所へ */
  home(first) {
    const g = this.g,
      b = this.b,
      z = clamp(this.fit, 2.8, 7);
    this.to = { x: g.room.x0 + g.p.x, y: g.room.y0 + g.p.y, z: first ? z : Math.max(this.to.z, z) };
    if (first && this.fit >= 2.8) {
      this.to.x = (b.x0 + b.x1) / 2;
      this.to.y = (b.y0 + b.y1) / 2;
    }
    this.pick = null;
  }
  fly(r, [x, y]) {
    this.mark = r.id;
    this.to = { x: r.x0 + x, y: r.y0 + y - 2, z: clamp(this.w / 70, 3.6, 7) };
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
  /** 見失わないよう、行ける範囲を地図の縁までにする */
  hold() {
    this.to.x = clamp(this.to.x, this.b.x0, this.b.x1);
    this.to.y = clamp(this.to.y, this.b.y0, this.b.y1);
  }
  zoom(k, px, py) {
    const z = clamp(this.to.z * k, Math.min(this.fit, 2) * 0.85, 13);
    if (px !== undefined) {
      // 指やポインタの下の場所が動かないように寄る
      const [wx, wy] = this.at(px, py),
        r = this.c.getBoundingClientRect();
      this.to.x = wx - (px - r.left - this.w / 2) / z;
      this.to.y = wy - (py - r.top - this.h / 2) / z;
    }
    this.to.z = z;
    this.hold();
  }
  /** 全体 → 部屋のまわり → 細部 */
  cycle() {
    const L = [Math.min(this.fit, 3), 4.4, 8];
    this.to.z = L.find((z) => z > this.to.z + 0.3) ?? L[0];
  }
  nudge([dx, dy], held) {
    const s = (held ? 84 : 58) / this.to.z;
    this.to.x += dx * s;
    this.to.y += dy * s;
    this.pick = null;
    this.hold();
  }
  /** 画面上の点 → 迷宮の座標 */
  at(px, py) {
    const r = this.c.getBoundingClientRect();
    return [this.v.x + (px - r.left - this.w / 2) / this.v.z, this.v.y + (py - r.top - this.h / 2) / this.v.z];
  }
  roomAt(x, y) {
    return WORLD.list.find(
      (r) => this.g.save.visited[r.id] && x >= r.x0 && x < r.x0 + r.W && y >= r.y0 && y < r.y0 + r.H,
    );
  }
  tap(x, y) {
    if (this.near(x, y)) return this.pin(x, y);
    this.pick = this.roomAt(x, y) || null;
  }
  near(x, y) {
    const R = 16 / this.v.z;
    return this.g.save.pins.find((p) => Math.hypot(p[0] - x, p[1] - y) < R);
  }
  pin(x = this.to.x, y = this.to.y) {
    const P = this.g.save.pins,
      p = this.near(x, y);
    if (!p) {
      if (P.length >= 40) P.shift();
      P.push([Math.round(x * 2) / 2, Math.round(y * 2) / 2, 0]);
      this.pinT = this.t;
      this.o.onPin?.('on');
    } else if (++p[2] >= PINS.length) {
      P.splice(P.indexOf(p), 1);
      this.o.onPin?.('off');
    } else {
      this.pinT = this.t;
      this.o.onPin?.('next');
    }
  }
  frame(dt) {
    if (!this.g) return;
    this.t += dt;
    const v = this.v,
      q = this.to,
      go = Math.abs(v.x - q.x) + Math.abs(v.y - q.y) + Math.abs(v.z - q.z) > 0.01;
    v.x = damp(v.x, q.x, 11, dt);
    v.y = damp(v.y, q.y, 11, dt);
    v.z = damp(v.z, q.z, 10, dt);
    const r = this.pick || this.roomAt(v.x, v.y);
    if (r !== this.seen) this.o.onRoom?.((this.seen = r));
    // 止まっているあいだは、明滅だけなので一枚おきに描く
    if (go || this.t < 0.9 || (this.skip = !this.skip)) this.draw();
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
      x = this.x,
      s = g.save,
      { x: cx, y: cy, z } = this.v,
      t = this.t,
      me = [g.room.x0 + g.p.x, g.room.y0 + g.p.y - 0.8],
      X = (v) => (v - cx) * z + this.w / 2,
      Y = (v) => (v - cy) * z + this.h / 2,
      beat = 0.5 + 0.5 * Math.sin(t * 3);
    x.setTransform(this.d, 0, 0, this.d, 0, 0);
    x.clearRect(0, 0, this.w, this.h);
    x.imageSmoothingEnabled = true;
    const rooms = WORLD.list.filter((r) => s.visited[r.id]);
    // 開いた時は、いまいる部屋から外へ向かって現れる
    const seen = (r) => {
      const d = Math.hypot(r.x0 + r.W / 2 - me[0], r.y0 + r.H / 2 - me[1]);
      return smooth(0, 0.28, t - d * 0.0032);
    };
    for (const r of rooms) {
      x.globalAlpha = seen(r) * (this.mark && this.mark !== r.id ? 0.55 : 1);
      x.drawImage(this.shape(r), X(r.x0), Y(r.y0), r.W * z, r.H * z);
      if (r.id === (this.mark || this.pick?.id || g.room.id)) {
        x.globalCompositeOperation = 'lighter';
        x.globalAlpha *= 0.32 + 0.22 * beat;
        x.drawImage(this.shape(r), X(r.x0), Y(r.y0), r.W * z, r.H * z);
        x.globalCompositeOperation = 'source-over';
      }
    }
    x.globalAlpha = 1;
    this.names(rooms, X, Y, z);
    const u = clamp(z * 1.5, 6, 10);
    for (const r of rooms) {
      x.globalAlpha = seen(r);
      this.marks(r, X, Y, z, u, beat);
    }
    x.globalAlpha = 1;
    if (!this.o.still)
      for (const p of s.pins) this.flag(X(p[0]), Y(p[1]), p[2], p === s.pins.at(-1) ? t - (this.pinT ?? -9) : 9);
    // 旅人
    const px = X(me[0]),
      py = Y(me[1]),
      k = (t * 0.7) % 1;
    x.strokeStyle = `rgba(255,255,255,${(1 - k) * 0.7})`;
    x.lineWidth = 1.5;
    x.beginPath();
    x.arc(px, py, u * (1 + k * 2.4), 0, 7);
    x.stroke();
    x.fillStyle = '#e4394f';
    x.strokeStyle = '#fff';
    x.lineWidth = 2;
    this.gem(px, py, u * 0.95, u * 1.35);
    x.fill();
    x.stroke();
  }
  gem(x, y, w, h) {
    const c = this.x;
    c.beginPath();
    c.moveTo(x, y - h);
    c.lineTo(x + w, y);
    c.lineTo(x, y + h);
    c.lineTo(x - w, y);
    c.closePath();
  }
  /** 土地の名。引いて見るときだけ、部屋の上に薄く重ねる */
  names(rooms, X, Y, z) {
    const x = this.x,
      a = 1 - smooth(4.6, 6, z);
    if (a <= 0) return;
    const L = {};
    for (const r of rooms) {
      const q = (L[r.biome] ||= [0, 0, 0]),
        w = r.W * r.H;
      q[0] += (r.x0 + r.W / 2) * w;
      q[1] += (r.y0 + r.H / 2) * w;
      q[2] += w;
    }
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.font = `700 ${clamp(z * 6.4, 15, 26)}px ${getComputedStyle(this.c).fontFamily}`;
    x.lineWidth = 5;
    x.lineJoin = 'round';
    for (const b in L) {
      const [sx, sy, w] = L[b];
      x.globalAlpha = a * smooth(0.3, 0.7, this.t);
      x.strokeStyle = 'rgba(16,9,26,.7)';
      x.strokeText(BIOMES[b].name, X(sx / w), Y(sy / w));
      x.fillStyle = css(BIOMES[b].top);
      x.fillText(BIOMES[b].name, X(sx / w), Y(sy / w));
    }
    x.globalAlpha = 1;
  }
  marks(r, X, Y, z, u, beat) {
    const x = this.x,
      s = this.g.save;
    for (const [ex, ey, dx, dy] of this.exits(r, s.visited)) {
      const px = X(ex) + dx * u * (1 + beat * 0.45),
        py = Y(ey) + dy * u * (1 + beat * 0.45);
      x.fillStyle = `rgba(255,240,215,${0.55 + 0.45 * beat})`;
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
        this.gem(mx, my - z, u * 0.7, u);
        x.fill();
      }
      if (e.t === 'npc') {
        x.fillStyle = '#9ff5e9';
        x.strokeStyle = INK;
        x.lineWidth = 1.5;
        x.beginPath();
        x.arc(mx, my - z * 1.6, u * 0.46, 0, 7);
        x.moveTo(mx - u * 0.75, my);
        x.quadraticCurveTo(mx, my - z * 1.5 - u * 0.4, mx + u * 0.75, my);
        x.closePath();
        x.stroke();
        x.fill();
      }
      if (e.t === 'shrine') {
        const on = s.shrines[r.id],
          w = u * (this.mark === r.id ? 1.35 : 1);
        x.fillStyle = on ? '#ffd98a' : 'rgba(255,217,138,.35)';
        x.beginPath();
        x.moveTo(mx, my - w * 2.6);
        x.quadraticCurveTo(mx + w * 1.5, my - w, mx, my);
        x.quadraticCurveTo(mx - w * 1.5, my - w, mx, my - w * 2.6);
        x.fill();
        x.strokeStyle = INK;
        x.lineWidth = 1.5;
        x.stroke();
      }
      if (e.t === 'boss' && !s.bosses[e.kind] && s.seen['boss:' + e.kind]) {
        const by = my - z * 2;
        x.strokeStyle = '#ff5a78';
        x.lineWidth = 2;
        x.beginPath();
        x.arc(mx, by, u * 1.1, 0, 7);
        x.moveTo(mx - u * 0.5, by - u * 0.5);
        x.lineTo(mx + u * 0.5, by + u * 0.5);
        x.moveTo(mx + u * 0.5, by - u * 0.5);
        x.lineTo(mx - u * 0.5, by + u * 0.5);
        x.stroke();
      }
    }
  }
  /** 目印: 置いた瞬間に、上から刺さって揺れる */
  flag(px, py, kind, age) {
    const x = this.x,
      P = PINS[kind] || PINS[0],
      k = clamp(age / 0.16, 0, 1),
      dy = -26 * (1 - k * k);
    x.save();
    x.translate(px, py + dy);
    x.rotate(Math.exp(-age * 6) * Math.sin(age * 34) * 0.35);
    x.globalAlpha = k;
    x.strokeStyle = INK;
    x.lineWidth = 5;
    x.lineCap = x.lineJoin = 'round';
    x.beginPath();
    x.moveTo(0, 0);
    x.lineTo(0, -22);
    x.stroke();
    x.strokeStyle = P.c;
    x.lineWidth = 2;
    x.stroke();
    x.fillStyle = P.c;
    x.strokeStyle = INK;
    x.lineWidth = 1.5;
    x.beginPath();
    if (P.d === 'flag') {
      x.moveTo(0, -23);
      x.lineTo(14, -23);
      x.lineTo(9.5, -17.5);
      x.lineTo(14, -12);
      x.lineTo(0, -12);
    } else x.arc(0, -23, 8.5, 0, 7);
    x.closePath();
    x.stroke();
    x.fill();
    if (P.d !== 'flag') {
      x.fillStyle = INK;
      x.font = '700 13px sans-serif';
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.fillText(P.d, 0, -22.5);
    }
    x.restore();
  }
}
