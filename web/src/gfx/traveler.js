import { K, mix3, prism } from '../game/colors.js';
import { clamp, damp, lerp } from '../core/util.js';

/** 赤いマフラー。旅人の動きを一番よく語る部分。 */
export class Scarf {
  constructor() {
    this.n = 13;
    this.p = null;
  }
  reset(x, y) {
    this.p = Array.from({ length: this.n }, () => ({ x, y, ox: x, oy: y }));
  }
  update(p, dt, time) {
    const ax = p.x - p.face * 0.1,
      ay = p.y - 1.12;
    if (!this.p || Math.hypot(this.p[0].x - ax, this.p[0].y - ay) > 4) this.reset(ax, ay);
    const h = Math.min(dt, 0.033),
      seg = 0.135,
      q = this.p,
      wind = -p.face * (1.5 + Math.sin(time * 1.3) * 0.7);
    q[0].x = ax;
    q[0].y = ay;
    for (let i = 1; i < this.n; i++) {
      const a = q[i],
        vx = (a.x - a.ox) * 0.9,
        vy = (a.y - a.oy) * 0.9;
      a.ox = a.x;
      a.oy = a.y;
      a.x += vx + (wind * 3.2 + Math.sin(time * 5.2 - i * 0.7) * 3.4) * h * h * 6;
      a.y += vy + (7.5 + Math.cos(time * 4.1 - i * 0.6) * 8) * h * h * 3;
    }
    for (let k = 0; k < 5; k++)
      for (let i = 1; i < this.n; i++) {
        const a = q[i - 1],
          b = q[i],
          dx = b.x - a.x,
          dy = b.y - a.y,
          d = Math.hypot(dx, dy) || 1e-4,
          f = (d - seg) / d;
        if (i === 1) {
          b.x -= dx * f;
          b.y -= dy * f;
        } else {
          a.x += dx * f * 0.35;
          a.y += dy * f * 0.35;
          b.x -= dx * f * 0.65;
          b.y -= dy * f * 0.65;
        }
      }
  }
  draw(P, a = 1) {
    const q = this.p;
    for (let i = this.n - 1; i > 0; i--) {
      const t = i / (this.n - 1),
        w = lerp(0.115, 0.045, t);
      P.cap(
        q[i - 1].x,
        q[i - 1].y,
        w * 1.06,
        q[i].x,
        q[i].y,
        w,
        [...mix3(K.scarf, [0.72, 0.1, 0.3], t * 0.8 + 0.12 * Math.sin(i * 1.1)), a],
        0,
        0,
      );
    }
  }
}

let vis = { lean: 0, sq: 1 };

/** 旅人の影絵。フード・外套・細い脚・結晶の刃を部品で組む。 */
export function drawTraveler(P, g, scarf, time) {
  const p = g.p;
  if (p.dead) return;
  if (p.ride >= 0) {
    // 光に溶けている間
    const y = p.y - 0.75;
    P.glow(p.x, y, 2.6, K.violet, 0.9);
    P.glow(p.x, y, 1.2, K.white, 0.9);
    for (let i = 0; i < 4; i++) {
      const a = time * 9 + (i * Math.PI) / 4;
      P.shard(
        p.x - Math.cos(a) * 0.75,
        y - Math.sin(a) * 0.75,
        p.x + Math.cos(a) * 0.75,
        y + Math.sin(a) * 0.75,
        0.15,
        prism(i / 4 + time),
        0,
        0.5,
      );
    }
    scarf.draw(P, 0.7);
    return;
  }
  if (p.inv > 0 && p.hurtT <= 0 && !p.healing && Math.sin(time * 42) > 0.35 && p.inv < 5) {
    scarf.draw(P, 0.45);
    return;
  }
  const f = p.face,
    run = p.ground && Math.abs(p.vx) > 0.6,
    air = !p.ground,
    slide = p.wall && air && p.vy > 0 && g.has('claw') && p.wall === f;
  const st = p.runT * 2.35,
    dash = p.dashT > 0;
  const tl = dash ? 0.42 : run ? 0.16 * clamp(Math.abs(p.vx) / 7, 0, 1) : air ? clamp(-p.vy * 0.004, -0.06, 0.08) : 0;
  vis.lean = damp(vis.lean, tl, 18, 0.016);
  const tsq = p.landT > 0 ? 1 - p.landT * 1.4 : air ? 1 + clamp(Math.abs(p.vy) * 0.006, 0, 0.1) : 1;
  vis.sq = damp(vis.sq, tsq, 28, 0.016);
  const sq = vis.sq,
    x = p.x,
    y = p.y,
    br = !run && p.ground ? Math.sin(time * 2.4) * 0.018 : 0,
    sit = p.sit ? 0.32 : 0,
    L = vis.lean * f,
    bob = run ? Math.abs(Math.sin(st)) * 0.05 : 0;
  const hip = y - 0.5 * sq + sit - bob,
    neck = y - 1.08 * sq + sit - br - bob,
    hx = x + L * 1.1 + f * 0.03,
    hy = y - 1.27 * sq + sit - br * 1.4 - bob;
  P.glow(x, y - 0.8, 1.5, g.pal.light, 0.2);
  scarf.draw(P);
  const leg = (o, back) => {
    let ax, ay, kx, ky;
    if (sit) {
      ax = x + f * (0.32 + o * 0.08);
      ay = y;
      kx = x + f * 0.24;
      ky = y - 0.24;
    } else if (dash) {
      ax = x - f * (0.45 + o * 0.14);
      ay = y - 0.24 - o * 0.1;
      kx = x - f * 0.18;
      ky = y - 0.34;
    } else if (run) {
      const a = st + (back ? Math.PI : 0);
      ax = x + Math.cos(a) * 0.32 * f;
      ay = y - Math.max(0, Math.sin(a)) * 0.26;
      kx = x + Math.cos(a - 0.6) * 0.14 * f + f * 0.08;
      ky = y - 0.28;
    } else if (slide) {
      ax = x + f * (0.2 - o * 0.1);
      ay = y - 0.05 - o * 0.25;
      kx = x - f * 0.05;
      ky = y - 0.35 - o * 0.1;
    } else if (air) {
      const u = p.vy < 0 ? 1 : 0.4;
      ax = x - f * (0.05 + o * 0.2 * u);
      ay = y - 0.02 - (back ? 0.05 : 0.16 * u);
      kx = x + f * (0.1 - o * 0.08);
      ky = y - 0.3;
    } else {
      ax = x + (o - 0.5) * 0.22;
      ay = y;
      kx = x + (o - 0.5) * 0.17;
      ky = y - 0.27;
    }
    P.cap(x + (o - 0.5) * 0.12, hip, 0.075, kx, ky, 0.06, K.ink, 0.6, 0);
    P.cap(kx, ky, 0.06, ax, ay - 0.045, 0.045, K.ink, 0.6, 0);
  };
  leg(1, true);
  const w = Math.sin(time * 3) * 0.015,
    tail = clamp(-p.vx * 0.022, -0.2, 0.2),
    up = air ? clamp(p.vy * 0.012, -0.08, 0.16) : 0; // 外套
  P.quad(
    x - 0.29 + tail * 1.1 + w,
    y - 0.27 * sq + sit * 0.8 - up,
    x - 0.13 + L * 0.8,
    neck,
    x + 0.13 + L * 0.8,
    neck,
    x + 0.27 + tail + w,
    y - 0.31 * sq + sit * 0.8 - up,
    0.055,
    K.ink,
    1.25,
    0,
  );
  leg(0, false);
  P.circ(hx, hy, 0.225, K.ink, 1.3, 0);
  P.tri(
    hx - f * 0.14,
    hy - 0.17,
    hx - f * 0.36 - tail * 0.2,
    hy - 0.2 + Math.abs(tail) * 0.2,
    hx - f * 0.12,
    hy + 0.12,
    0.03,
    K.ink,
    1.1,
    0,
  );
  P.cap(x - f * 0.12 + L * 0.8, neck + 0.02, 0.085, x + f * 0.13 + L * 0.8, neck + 0.03, 0.085, K.scarf, 0.8, 0);
  const blink = Math.sin(time * 0.9) > 0.988 ? 0.2 : 1;
  P.glow(hx + f * 0.1, hy + 0.01, 0.42, [1, 0.94, 0.72], 0.75);
  P.cap(hx + f * 0.1, hy - 0.035 * blink, 0.036, hx + f * 0.1, hy + 0.045 * blink, 0.036, [1, 0.97, 0.85], 0, 0);
  // 腕と晶刃
  const at = p.atkT > 0 || p.atkCd > 0.16,
    sx = x + f * 0.08 + L * 0.8,
    sy = neck + 0.12;
  let a = 2.3,
    r = 0.3;
  if (at) {
    const u = clamp(1 - (p.atkCd - 0.16) / 0.15, 0, 1),
      s = p.atkAlt ? 1 : -1;
    a = (p.atkDir < 0 ? -1.57 : p.atkDir > 0 ? 1.57 : 0) + s * (-1.1 + u * 2.3);
    r = 0.42;
  } else if (p.healing) a = -1.2;
  else if (run) a = 2.45 + Math.sin(st) * 0.25;
  else if (air) a = 2.7;
  const ca = Math.cos(a) * f,
    sa = Math.sin(a),
    ex = sx + ca * r,
    ey = sy + sa * r;
  P.cap(sx, sy, 0.06, ex, ey, 0.045, K.ink, 0.8, 0);
  const col = [K.bone, mix3(K.bone, K.cyan, 0.4), mix3(K.bone, K.gold, 0.5)][clamp(g.save.blade, 0, 2)];
  P.shard(ex - ca * 0.16, ey - sa * 0.16, ex + ca * 0.92, ey + sa * 0.92, 0.062, col, 0.8, 0.55);
  if (p.healing) {
    P.glow(x, y - 0.8, 2.4, K.cyan, 0.35 + 0.15 * Math.sin(time * 14));
    P.ring(x, y - 0.75, 1.5 - p.healT * 1.1, 0.05, [...K.cyan, 0.7], 0.8);
  }
}
