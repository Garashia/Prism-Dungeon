import { Game, NO_INPUT } from '../game/game.js';
import { RoomDef, T } from '../game/level.js';
import { FlatPen } from '../gfx/flatpen.js';
import { Hero } from '../gfx/hero.js';
import { drawShot } from '../gfx/foes.js';
import { K } from '../game/colors.js';
import { clamp } from '../core/util.js';

const room = (build) => new RoomDef('demo', { name: '', biome: 'dawn', at: [0, 0], size: [1, 1], build });
const FLAT = room((r) => r.air(0, 0, 32, 14));

/*
 * 技の見本。映像ではなく、ゲーム本体の旅人に短い台本どおりの入力を渡して動かすので、
 * 実際の操作と必ず同じ動きになる。
 * at: 始める位置 / view: 映す中心と幅 / len: 秒 / keys: [押す, 離す, 動作]
 */
export const DEMOS = {
  idle: { room: FLAT, at: [16, 14], view: [16, 12.75, 5.6], len: 1e9, keys: [] },
  move: { room: FLAT, at: [11, 14], view: [16, 12, 13], len: 2.6, keys: [[0.4, 1.5, 'right']] },
  jump: {
    room: room((r) => r.air(0, 0, 32, 14).rock(17, 11, 8, 3)),
    at: [11.5, 14],
    view: [16, 10.6, 13],
    len: 2.6,
    keys: [
      [0.3, 1.25, 'right'],
      [0.62, 1, 'jump'],
    ],
  },
  attack: {
    room: FLAT,
    at: [15.4, 14],
    view: [16.4, 12.4, 8],
    len: 2.8,
    keys: [
      [0.4, 0.5, 'attack'],
      [0.75, 0.85, 'attack'],
      [1.5, 1.9, 'up'],
      [1.55, 1.65, 'attack'],
    ],
  },
  pogo: {
    room: room((r) => r.air(0, 0, 32, 15).rock(0, 14, 13, 1).rock(20, 14, 12, 1).spike(13, 14, 7)),
    at: [10.4, 14],
    view: [16.4, 11.6, 13],
    len: 3.1,
    keys: [
      [0.3, 1.79, 'right'],
      [0.72, 0.92, 'jump'],
      [0.8, 1.89, 'down'],
      [1.14, 1.22, 'attack'],
      [1.42, 1.5, 'attack'],
    ],
  },
  heal: { room: FLAT, at: [16, 14], view: [16, 12.4, 7], len: 2.6, keys: [[0.5, 1.75, 'light']], hp: 3 },
  dash: {
    room: room((r) => r.air(0, 0, 32, 17).rock(0, 14, 13, 3).rock(22, 14, 10, 3)),
    abil: ['dash'],
    at: [10, 14],
    view: [16.8, 11.2, 14],
    len: 2.4,
    keys: [
      [0.3, 1.55, 'right'],
      [0.45, 0.71, 'jump'],
      [0.9, 0.98, 'dash'],
    ],
  },
  claw: {
    room: room((r) => r.air(0, 0, 32, 14).rock(18, 5, 14, 9)),
    abil: ['claw'],
    at: [14.8, 14],
    view: [17, 9, 12],
    len: 2.8,
    keys: [
      [0.3, 2.25, 'right'],
      [0.37, 0.74, 'jump'],
      [0.78, 1.03, 'jump'],
      [1.32, 1.75, 'jump'],
    ],
  },
  shot: {
    room: FLAT,
    abil: ['shot'],
    at: [11.6, 14],
    view: [16, 12, 12],
    len: 2.4,
    keys: [
      [0.5, 0.58, 'light'],
      [1.3, 1.38, 'light'],
    ],
  },
  refract: {
    room: room((r) =>
      r
        .air(0, 0, 32, 14)
        .rock(20, 6, 12, 8)
        .beam([
          [14, 11.6],
          [18, 8],
          [22, 4.4],
        ]),
    ),
    abil: ['dash', 'refract'],
    at: [10.2, 14],
    view: [17, 8.4, 14],
    len: 2.8,
    keys: [
      [0.3, 1.19, 'right'],
      [0.4, 0.6, 'jump'],
      [0.46, 0.65, 'dash'],
    ],
  },
  wing: {
    room: room((r) => r.air(0, 0, 32, 14).rock(18, 8, 14, 6)),
    abil: ['wing'],
    at: [14, 14],
    view: [17, 10.2, 12],
    len: 2.6,
    keys: [
      [0.37, 1.32, 'right'],
      [0.51, 0.83, 'jump'],
      [0.68, 1.06, 'jump'],
    ],
  },
};
const EDGE = { jump: 'jumpP', attack: 'atkP', dash: 'dashP', light: 'lightP', down: 'dropP' };

/** 小さな舞台。背景を持たず、旅人と足場だけを描く。 */
export class Stage {
  constructor(canvas) {
    this.c = canvas;
    this.x = canvas.getContext('2d');
    this.pen = new FlatPen();
    this.time = 0;
    this.show('idle');
  }
  show(name) {
    if (this.name === name) return;
    this.name = name;
    this.d = DEMOS[name];
    this.reset();
  }
  reset() {
    const d = this.d,
      g = (this.g = new Game());
    for (const a of d.abil || []) g.save.abil[a] = 1;
    g.mode = 'demo';
    g.enter(d.room, d.at[0], d.at[1]);
    g.p.face = 1;
    g.p.light = 100;
    g.p.hp = d.hp ?? 5;
    this.hero = new Hero();
    this.t = 0;
    this.stop = 0;
    this.pan = null;
  }
  input(t, dt) {
    const o = { ...NO_INPUT };
    for (const [a, b, k] of this.d.keys) {
      if (t < a || t >= b) continue;
      if (k === 'left' || k === 'right') o.x = k === 'left' ? -1 : 1;
      else if (k === 'up' || k === 'down') o.y = k === 'up' ? -1 : 1;
      else o[k] = true;
      if (t - dt < a && EDGE[k]) o[EDGE[k]] = true;
    }
    return o;
  }
  /** いま押している動作。見本の下に刻印を光らせる */
  held() {
    return this.d.keys.filter(([a, b]) => this.t >= a && this.t < Math.max(b, a + 0.16)).map((k) => k[2]);
  }
  frame(dt) {
    const g = this.g,
      h = 1 / 120;
    this.time += dt;
    for (let left = Math.min(dt, 0.05); left > 1e-6; left -= h) {
      const q = Math.min(h, left);
      if (g.stop > 0) {
        g.stop -= q;
        continue;
      }
      g.p.step(q, this.input(this.t, q), g);
      g.p.x = clamp(g.p.x, 0.5, 31.5);
      for (const s of g.shots) s.update?.(q, g);
      g.shots = g.shots.filter((s) => !s.dead && !s.gone);
      g.fx.update(q);
      this.t += q;
    }
    if (this.t > this.d.len) this.reset();
    this.draw(dt);
  }
  draw(dt) {
    const c = this.c,
      x = this.x,
      r = Math.min(2, devicePixelRatio || 1),
      w = c.clientWidth,
      h = c.clientHeight;
    if (!w || !h) return;
    if (c.width !== Math.round(w * r) || c.height !== Math.round(h * r)) {
      c.width = Math.round(w * r);
      c.height = Math.round(h * r);
    }
    const [cx, cy, vw0] = this.d.view,
      // 縦に長い枠では、横幅ではなく高さを基準に収める
      k = Math.max(c.width / vw0, c.height / (vw0 * 0.86)) * (c.height > c.width ? 0.82 : 1),
      kk = Math.min(k, c.height / (vw0 * 0.5)),
      vw = c.width / kk,
      vh = c.height / kk,
      // 低い枠でも足もとは切らない
      base = Math.max(cy + vh * 0.44, this.d.at[1] + Math.max(0.18, vh * 0.07)),
      // 旅人が枠の端へ寄ったら、追いかけて映す
      p = this.g.p,
      mx = vw * 0.17,
      left = cx - vw / 2,
      to = [
        Math.max(0, p.x + mx - left - vw) - Math.max(0, left + mx - p.x),
        Math.min(0, p.y - 1.9 - (base - vh + 0.35)),
      ],
      e = this.pan ? 1 - Math.exp(-9 * dt) : 1,
      o = (this.pan ||= [0, 0]);
    o[0] += (to[0] - o[0]) * e;
    o[1] += (to[1] - o[1]) * e;
    const v = { x0: left + o[0], y0: base - vh + o[1], x1: left + vw + o[0], y1: base + o[1] },
      g = this.g,
      P = this.pen,
      def = g.room;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.globalCompositeOperation = 'source-over';
    x.clearRect(0, 0, c.width, c.height);
    x.globalAlpha = this.d.len > 1e6 ? 1 : clamp(Math.min(this.t / 0.25, (this.d.len - this.t) / 0.25), 0, 1);
    x.setTransform(kk, 0, 0, kk, -v.x0 * kk, -v.y0 * kk);
    this.ground(def, v);
    P.n = 0;
    for (const b of g.beams)
      b.pts.forEach((q, i) => {
        const n = b.pts[i + 1];
        if (n) P.cap(q[0], q[1], 0.05, n[0], n[1], 0.05, [0.9, 0.8, 1], 0, 0);
        P.glow(q[0], q[1], 1.1, K.violet, 0.7);
        for (let j = 0; j < 3; j++) {
          const a = this.time + (j * Math.PI) / 3;
          P.shard(
            q[0] - Math.cos(a) * 0.4,
            q[1] - Math.sin(a) * 0.4,
            q[0] + Math.cos(a) * 0.4,
            q[1] + Math.sin(a) * 0.4,
            0.1,
            K.bone,
            1,
            0.8,
          );
        }
      });
    for (const s of def.spikes)
      for (let i = 0; i < s.w * 2; i++)
        P.shard(s.x + 0.25 + i * 0.5, s.y + 1, s.x + 0.25 + i * 0.5, s.y + 0.1 + (i % 2) * 0.2, 0.17, K.foe, 0.6, 0.2);
    for (const s of g.shots) drawShot(P, s, g, dt);
    g.now = this.time;
    this.hero.update(g, g.stop > 0 ? dt * 0.04 : dt, this.time);
    this.hero.draw(P, g, this.time);
    g.fx.draw(P);
    P.paint(x, P, v, this.time, [1, 0.92, 0.82]);
    x.globalAlpha = 1;
    x.globalCompositeOperation = 'source-over';
  }
  ground(def, v) {
    const x = this.x,
      at = (i, j) => def.tiles[clamp(j, 0, def.H - 1) * def.W + clamp(i, 0, def.W - 1)] === T.SOLID;
    x.fillStyle = 'rgba(253,241,226,.09)';
    x.beginPath();
    const a = Math.max(0, Math.floor(v.x0)),
      b = Math.min(def.W, Math.ceil(v.x1)),
      top = Math.max(0, Math.floor(v.y0)),
      bot = Math.min(def.H, Math.ceil(v.y1));
    for (let i = a; i < b; i++) for (let j = top; j < bot; j++) if (at(i, j)) x.rect(i, j, 1.01, 1.01);
    x.fill();
    x.strokeStyle = 'rgba(253,241,226,.55)';
    x.lineWidth = 0.045;
    x.beginPath();
    for (let j = top; j < bot; j++)
      for (let i = a; i < b; i++) {
        if (!at(i, j)) continue;
        if (!at(i, j - 1)) (x.moveTo(i, j), x.lineTo(i + 1, j));
        if (!at(i - 1, j)) (x.moveTo(i, j), x.lineTo(i, j + 1));
        if (!at(i + 1, j)) (x.moveTo(i + 1, j), x.lineTo(i + 1, j + 1));
      }
    x.stroke();
  }
}
