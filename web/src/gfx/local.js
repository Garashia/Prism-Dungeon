import { clamp, damp, smooth } from '../core/util.js';
import { Spring, joint, outBack } from './motion.js';
import { Strokes } from './strokes.js';

/**
 * 体の座標で描くための筆。足もとが原点、x は向いている側が正、y は上が正。
 * 向き・傾き・伸び縮み・全体の大きさは、ここでまとめて掛かる。
 */
export class Local {
  set(P, x, y, { turn = 1, rot = 0, sx = 1, sy = 1, k = 1, pivot = 0 } = {}) {
    this.P = P;
    this.x = x;
    this.y = y;
    this.t = turn;
    this.s = turn < 0 ? -1 : 1;
    this.sx = sx * k;
    this.sy = sy * k;
    this.k = k;
    this.pv = pivot;
    this.c = Math.cos(rot * this.s);
    this.n = Math.sin(rot * this.s);
    return this;
  }
  at(x, y) {
    const u = x * this.t * this.sx,
      v = (y - this.pv) * this.sy;
    return [this.x + u * this.c + v * this.n, this.y - this.pv * this.k - v * this.c + u * this.n];
  }
  cap(x0, y0, r0, x1, y1, r1, c, rim = 1, irid = 0) {
    const a = this.at(x0, y0),
      b = this.at(x1, y1);
    this.P.cap(a[0], a[1], r0 * this.k, b[0], b[1], r1 * this.k, c, rim, irid);
  }
  circ(x, y, r, c, rim = 1, irid = 0) {
    const a = this.at(x, y);
    this.P.circ(a[0], a[1], r * this.k, c, rim, irid);
  }
  quad(x0, y0, x1, y1, x2, y2, x3, y3, r, c, rim = 1, irid = 0) {
    this.P.quad(...this.at(x0, y0), ...this.at(x1, y1), ...this.at(x2, y2), ...this.at(x3, y3), r, c, rim, irid);
  }
  tri(x0, y0, x1, y1, x2, y2, r, c, rim = 1, irid = 0) {
    this.P.tri(...this.at(x0, y0), ...this.at(x1, y1), ...this.at(x2, y2), r, c, rim, irid);
  }
  shard(x0, y0, x1, y1, w, c, rim = 1, irid = 0) {
    this.P.shard(...this.at(x0, y0), ...this.at(x1, y1), w * this.k, c, rim, irid);
  }
  glow(x, y, r, c, a = 1) {
    const p = this.at(x, y);
    this.P.glow(p[0], p[1], r * this.k, c, a);
  }
  /** 二関節の手足。先端の位置を決めれば、曲がる所は勝手に決まる。 */
  limb(x0, y0, x1, y1, l1, l2, bend, r, c, rim = 1) {
    const j = joint(x0, y0, x1, y1, l1, l2, bend);
    this.cap(x0, y0, r[0], j[0], j[1], r[1], c, rim, 0);
    this.cap(j[0], j[1], r[1], j[2], j[3], r[2], c, rim, 0);
    return j;
  }
}

/** 歩みの足先。ph が 0 から .55 までは地に着いたまま後ろへ流れ、残りで前へ運ぶ。 */
export function foot(ph, stride, lift) {
  ph -= Math.floor(ph);
  if (ph < 0.55) return [stride * (1 - (2 * ph) / 0.55), 0];
  const q = (ph - 0.55) / 0.45;
  return [stride * (2 * smooth(0, 1, q) - 1), lift * Math.sin(Math.PI * q)];
}
export const stepLen = (stride) => (2 * stride) / 0.55;

/** 敵の体の「揺れ」。考える側 (Foe) には触れず、動きから見た目の遅れを作る。 */
export class Motion {
  constructor(f) {
    this.turn = f.face;
    this.sq = new Spring(300, 15);
    this.lean = new Spring(170, 12);
    this.lag = new Spring(120, 9);
    this.push = new Spring(260, 17);
    this.arm = new Spring(420, 26, 0.9);
    this.v = {};
    this.grow = 1;
    this.dist = Math.random() * 3;
    this.age = 0;
    this.st = f.st;
    this.stT = 9;
    this.hurt = 9;
    this.vx = f.vx;
    this.vy = f.vy;
    this.ground = f.ground;
    this.flash = 0;
    this.clock = Math.random() * 9;
    this.s = new Strokes(220);
    this.blink = 2;
    this.lk = [0, 0];
  }
  /** 値をなめらかに追う。名前ごとに覚える。 */
  to(name, v, rate) {
    const o = this.v[name] ?? v;
    return (this.v[name] = damp(o, v, rate, this.dt));
  }
  update(f, g, dt) {
    this.dt = dt;
    this.age += dt;
    this.clock += dt;
    this.stT += dt;
    this.hurt += dt;
    this.changed = false;
    // 呼び出された敵は、晶が育つように現れる
    this.grow = f.spawned && this.age < 0.3 ? Math.max(0.05, outBack(this.age / 0.3)) : 1;
    if (this.st !== f.st) {
      this.prev = this.st;
      this.st = f.st;
      this.stT = 0;
      this.changed = true;
    }
    const hit = f.flash > 0.85 && this.flash <= 0.85;
    this.flash = f.flash;
    if (hit) {
      const d = Math.sign(f.x - g.p.x) || 1,
        k = f.boss ? 0.42 : 1 / Math.sqrt(f.weight > 20 ? 1.6 : f.weight);
      this.hurt = 0;
      this.push.kick(d * 7.5 * k);
      this.lean.kick(d * f.face * 9 * k);
      this.sq.kick(-3.6 * k);
      this.lag.kick(8 * k);
    }
    if (f.ground && !this.ground && this.vy > 6) this.sq.kick(-0.36 * this.vy);
    if (!f.ground && this.ground && f.vy < -6) this.sq.kick(3.2);
    this.turn = damp(this.turn, f.face, 17, dt);
    if (Math.abs(this.turn - f.face) < 0.03) this.turn = f.face;
    const v = f.vx * f.face,
      ax = dt > 0.002 ? clamp((f.vx - this.vx) / dt, -90, 90) * f.face : 0;
    this.dist += v * dt;
    this.sq.step(dt);
    this.lean.step(dt, 0, ax * 0.1);
    this.push.step(dt);
    this.lag.step(dt, clamp(-v * 0.03, -0.4, 0.4), -ax * 0.1);
    this.vx = f.vx;
    this.vy = f.vy;
    this.ground = f.ground;
    if ((this.blink -= dt) < -0.12) this.blink = 1.4 + Math.random() * 3;
    // 旅人のいる方。瞳や茎が追う。
    const dx = g.p.x - f.x,
      dy = g.p.y - 0.8 - (f.y - f.h / 2),
      d = Math.hypot(dx, dy) || 1;
    this.lk[0] = damp(this.lk[0], dx / d, 7, dt);
    this.lk[1] = damp(this.lk[1], dy / d, 7, dt);
  }
  /** 構えの進み具合 0→1 */
  wind(f) {
    return clamp(1 - f.k / (f.k0 || 1), 0, 1);
  }
  /** 振り向く途中で薄くなりすぎない幅 */
  get tw() {
    const t = this.turn;
    return (t < 0 ? -1 : 1) * Math.max(0.3, Math.abs(t));
  }
  pose(o = {}) {
    const q = clamp(this.sq.v, -0.4, 0.35);
    return {
      turn: this.tw,
      rot: clamp(this.lean.v, -0.5, 0.5) + (o.rot || 0),
      sx: (1 - q * 0.6) * (o.sx || 1),
      sy: (1 + q) * (o.sy || 1),
      k: o.k ?? this.grow,
      pivot: o.pivot || 0,
    };
  }
}
