import { K, prism, mix3 } from './colors.js';
import { TAU, clamp, lerp } from '../core/util.js';
import { crescent, outCubic } from '../gfx/motion.js';
import { Strokes } from '../gfx/strokes.js';
import { Shatter } from '../gfx/shatter.js';

const R = (a, b) => a + Math.random() * (b - a);
const MAX = 520;

/** 見た目だけの粒子と閃き。ゲームの判定には影響しない。 */
export class Fx {
  constructor() {
    this.p = [];
    this.arcs = [];
    this.ghosts = [];
    this.rings = [];
    this.shocks = [];
    this.cue = { shot: 9, up: false }; // 旅人の姿勢に伝える合図 (経った秒数)
    this.husks = [];
  }
  clear() {
    this.p.length = this.arcs.length = this.ghosts.length = this.rings.length = 0;
    this.husks.length = 0;
  }

  add(x, y, vx, vy, life, size, col, o) {
    if (this.p.length >= MAX) this.p.splice(0, 30);
    const q = { x, y, vx, vy, life, max: life, size, col, k: 0, g: 0, drag: 2, rot: R(0, TAU), spin: R(-8, 8) };
    if (o) Object.assign(q, o);
    this.p.push(q);
  }
  ring(x, y, r, v, life, col, th = 0.1) {
    this.rings.push({ x, y, r, v, life, max: life, col, th });
  }
  shock(x, y, a = 1) {
    this.shocks.push({ x, y, t: 0, a });
    if (this.shocks.length > 4) this.shocks.shift();
  }

  update(dt) {
    this.cue.shot += dt;
    for (const h of this.husks) h.update(dt);
    this.husks = this.husks.filter((h) => !h.done);
    for (const q of this.p) {
      q.life -= dt;
      q.vy += q.g * dt;
      const d = Math.exp(-q.drag * dt);
      q.vx *= d;
      q.vy *= d;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.rot += q.spin * dt;
    }
    this.p = this.p.filter((q) => q.life > 0);
    for (const a of this.arcs) a.t += dt;
    this.arcs = this.arcs.filter((a) => a.t < a.life);
    for (const a of this.ghosts) a.life -= dt;
    this.ghosts = this.ghosts.filter((a) => a.life > 0);
    for (const a of this.rings) {
      a.life -= dt;
      a.r += a.v * dt;
    }
    this.rings = this.rings.filter((a) => a.life > 0);
    for (const s of this.shocks) s.t += dt;
    this.shocks = this.shocks.filter((s) => s.t < 0.6);
  }

  // ---- 汎用 ----
  burst(x, y, col, n) {
    for (let i = 0; i < n; i++) {
      const a = R(0, TAU),
        s = R(2, 9);
      this.add(
        x,
        y,
        Math.cos(a) * s,
        Math.sin(a) * s,
        R(0.25, 0.6),
        R(0.06, 0.16),
        mix3(col, prism(Math.random()), 0.35),
        { drag: 4 },
      );
    }
    this.ring(x, y, 0.2, 9, 0.25, col);
  }
  shatter(x, y, col, n) {
    for (let i = 0; i < n; i++)
      this.add(
        x + R(-0.3, 0.3),
        y + R(-0.3, 0.3),
        R(-5, 5),
        R(-8, 1),
        R(0.35, 0.8),
        R(0.08, 0.2),
        mix3(col, prism(Math.random()), 0.3),
        { k: 1, g: 28, drag: 0.6 },
      );
  }
  spark(x, y, col) {
    this.add(x, y, R(-1.5, 1.5), R(-1.5, 1.5), R(0.15, 0.4), R(0.05, 0.12), col);
  }
  mote(x, y, col) {
    this.add(x, y, R(-0.3, 0.3), R(-1.2, -0.4), R(0.6, 1.3), R(0.04, 0.09), col, { drag: 0.5 });
  }
  dust(x, y, dt) {
    if (Math.random() < dt * 34)
      this.puff(x + R(-0.3, 0.3), y - 0.06, R(-1.5, 1.5), R(-2, -0.3), R(0.12, 0.24), R(0.3, 0.55));
  }

  /** 淡くふくらんで消える土煙 */
  puff(x, y, vx, vy, size, life = 0.4, a = 0.34) {
    this.add(x, y, vx, vy, life, size, this.dustCol || K.bone, { k: 3, a, drag: 4.5 });
  }

  // ---- 旅人 ----
  step(p) {
    for (let i = 0; i < 2; i++)
      this.puff(p.x - p.face * R(0, 0.2), p.y - 0.06, -p.face * R(0.6, 2.4), R(-1, -0.2), R(0.09, 0.15), R(0.22, 0.36));
  }
  jump(p) {
    for (let i = 0; i < 6; i++) {
      const s = i % 2 ? 1 : -1;
      this.puff(p.x + s * R(0, 0.25), p.y - 0.04, s * R(1, 3.6) - p.vx * 0.1, R(-0.9, 0), R(0.1, 0.19), R(0.25, 0.42));
    }
  }
  wallJump(p) {
    for (let i = 0; i < 8; i++)
      this.add(p.x - p.face * 0.35, p.y - R(0, 1), p.face * R(0, 4), R(-2, 2), R(0.2, 0.4), R(0.06, 0.13), K.mint);
    this.ring(p.x - p.face * 0.3, p.y - 0.4, 0.1, 5, 0.22, K.mint, 0.07);
  }
  wing(p) {
    for (let i = 0; i < 14; i++) {
      const s = i % 2 ? 1 : -1;
      this.add(
        p.x + s * R(0.1, 0.4),
        p.y - 0.8,
        s * R(2, 7),
        R(-1, 4),
        R(0.25, 0.55),
        R(0.08, 0.18),
        prism(0.5 + i * 0.03),
        { k: 1, drag: 4 },
      );
    }
    this.arcs.push({ x: p.x, y: p.y - 0.9, wing: 1, t: 0, life: 0.28, col: K.aqua });
  }
  land(p, v) {
    const n = clamp(v * 0.55, 4, 12);
    for (let i = 0; i < n; i++) {
      const s = i % 2 ? 1 : -1;
      this.puff(
        p.x + s * R(0, 0.4),
        p.y - 0.05,
        s * R(1, v * 0.36),
        R(-1.3, -0.1),
        R(0.11, 0.13 + v * 0.007),
        R(0.28, 0.55),
      );
    }
    if (v > 20) {
      this.ring(p.x, p.y, 0.3, 14, 0.3, K.foeHot, 0.12);
      this.shock(p.x, p.y, 0.6);
    }
  }
  slide(p, dt) {
    if (Math.random() < dt * 25)
      this.add(p.x + p.face * 0.33, p.y - 0.2, R(-0.5, 0.5), R(-2, 0), 0.3, 0.08, K.mint, { a: 0.6 });
  }
  dash(p) {
    for (let i = 0; i < 12; i++)
      this.add(
        p.x,
        p.y - R(0.2, 1.4),
        -p.dashDir * R(2, 11),
        R(-0.6, 0.6),
        R(0.2, 0.45),
        R(0.06, 0.15),
        prism(i / 12),
        { k: 1, drag: 4, rot: 0, spin: 0 },
      );
    this.ring(p.x, p.y - 0.75, 0.2, 7, 0.22, K.scarf, 0.08);
  }
  slash(p, dir, long) {
    this.arcs = this.arcs.filter((a) => !a.own);
    this.arcs.push({
      own: p,
      dir,
      face: p.face,
      alt: p.atkAlt,
      t: 0,
      life: 0.2,
      r: long ? 2.6 : 2.05,
      w: 1,
      hue: Math.random(),
    });
  }
  foeArc(x, y, r, f) {
    this.arcs.push({ x, y, dir: 0, face: f, alt: true, t: 0, life: 0.21, r, w: 1.15, foe: 1 });
  }
  foeTrail(o) {
    const a = o.ani;
    if (a?.s.n && a.clock - (a.trailAt ?? -1) > 0.035) {
      a.trailAt = a.clock;
      const s = new Strokes(a.s.n);
      s.add(a.s);
      this.ghosts.push({ s, life: 0.24, max: 0.24, col: mix3(K.foe, K.violet, Math.random()) });
    }
    if (Math.random() < 0.6)
      this.add(o.x, o.y - R(0.2, 1.7), 0, R(-0.4, 0.4), 0.3, R(0.08, 0.2), mix3(K.foe, K.violet, Math.random()), {
        k: 1,
        rot: 0,
        spin: 0,
      });
  }
  hit(x, y, dx, dy) {
    const b = Math.atan2(dy, dx || (dy ? 0 : R(-1, 1)));
    for (let i = 0; i < 13; i++) {
      const a = b + R(-0.85, 0.85),
        s = R(5, 18);
      this.add(x, y, Math.cos(a) * s, Math.sin(a) * s, R(0.16, 0.4), R(0.07, 0.17), prism(Math.random()), {
        k: 1,
        drag: 5.5,
      });
    }
    // 斬り口: 振った向きへ一筋の閃きが抜ける
    this.add(x, y, 0, 0, 0.13, 1.9, K.white, { k: 4, rot: b + R(-0.5, 0.5), spin: 0 });
    this.add(x, y, 0, 0, 0.09, 0.8, K.white, { k: 2, rot: R(0, TAU), spin: 0 });
    this.ring(x, y, 0.25, 11, 0.15, K.bone, 0.09);
  }
  clink(x, y) {
    for (let i = 0; i < 9; i++) this.add(x, y, R(-7, 7), R(-7, 3), R(0.15, 0.35), R(0.05, 0.1), K.gold, { g: 20 });
    this.ring(x, y, 0.1, 8, 0.16, K.bone, 0.06);
  }
  death(x, y, s) {
    for (let i = 0; i < 9 + s * 7; i++) {
      const a = R(0, TAU),
        v = R(2, 11);
      this.add(
        x + Math.cos(a) * s * 0.3,
        y + Math.sin(a) * s * 0.3,
        Math.cos(a) * v,
        Math.sin(a) * v,
        R(0.4, 1),
        R(0.08, 0.24),
        prism(Math.random()),
        { k: 1, drag: 3 },
      );
    }
    this.ring(x, y, 0.3, 13 + s * 3, 0.32, K.bone, 0.14);
    this.shock(x, y, Math.min(1.2, 0.3 + s * 0.25));
  }
  /** 倒れた敵の姿を、そのまま晶の欠片にほどく */
  husk(f, p, k = 1) {
    const s = f.ani?.s;
    if (!s?.n) return;
    const d = Math.sign(f.x - p.x) || 1;
    this.husks.push(
      new Shatter(s, f.x, f.y - f.h / 2, {
        vx: d * 5,
        vy: -1.5,
        life: 0.75,
        rise: 3,
        hold: 0.045,
        burst: 5.5,
        max: 34 + f.h * 22,
      }),
    );
  }
  hurt(p) {
    for (let i = 0; i < 22; i++) {
      const a = R(0, TAU),
        s = R(3, 13);
      this.add(p.x, p.y - 0.8, Math.cos(a) * s, Math.sin(a) * s, R(0.3, 0.7), R(0.08, 0.2), i % 3 ? K.scarf : K.bone, {
        k: 1,
        drag: 3,
      });
    }
    this.shock(p.x, p.y - 0.8, 0.9);
  }
  focus(p, k, dt) {
    if (Math.random() < dt * 50) {
      const a = R(0, TAU),
        r = R(1.4, 2.4);
      this.add(
        p.x + Math.cos(a) * r,
        p.y - 0.8 + Math.sin(a) * r,
        -Math.cos(a) * r * 3,
        -Math.sin(a) * r * 3,
        0.32,
        R(0.05, 0.13),
        prism(Math.random()),
        { drag: 0 },
      );
    }
  }
  heal(p) {
    this.ring(p.x, p.y - 0.8, 0.3, 9, 0.35, K.cyan, 0.12);
    this.burst(p.x, p.y - 0.8, K.cyan, 18);
  }
  muzzle(p, up) {
    this.cue.shot = 0;
    this.cue.up = up;
    this.burst(p.x + (up ? 0 : p.face * 0.8), p.y - (up ? 1.7 : 0.85), K.gold, 8);
  }
  rideStart(p) {
    this.burst(p.x, p.y - 0.75, K.violet, 20);
    this.shock(p.x, p.y - 0.75, 0.8);
  }
  refract(p) {
    this.burst(p.x, p.y - 0.75, K.white, 14);
    this.shock(p.x, p.y - 0.75, 0.6);
  }
  rideTrail(p, dx, dy) {
    for (let i = 0; i < 2; i++)
      this.add(
        p.x - dx * R(0, 0.5),
        p.y - 0.75 - dy * R(0, 0.5),
        R(-1, 1) - dx * 2,
        R(-1, 1) - dy * 2,
        R(0.2, 0.5),
        R(0.08, 0.22),
        prism(Math.random()),
        { drag: 3 },
      );
  }
  rideEnd(p) {
    this.burst(p.x, p.y - 0.75, K.violet, 18);
  }

  draw(p) {
    for (const h of this.husks) h.draw(p);
    for (const g of this.ghosts) p.add(g.s, g.col, (g.life / g.max) ** 1.4 * 0.42);
    for (const q of this.p) {
      const f = q.life / q.max,
        a = (q.a ?? 1) * Math.min(1, f * 2.2);
      if (q.k === 0) {
        p.glow(q.x, q.y, q.size * 3.4, q.col, 0.55 * a);
        p.circ(q.x, q.y, q.size * f * 0.75, [...q.col, a], 0, 0);
      } else if (q.k === 1) {
        const sp = Math.hypot(q.vx, q.vy),
          l = q.size * (1.3 + sp * 0.09),
          an = sp > 2 && q.g === 0 ? Math.atan2(q.vy, q.vx) : q.rot,
          c = Math.cos(an) * l,
          s = Math.sin(an) * l;
        p.shard(q.x - c, q.y - s, q.x + c, q.y + s, q.size * 0.5 * (0.3 + f * 0.7), [...q.col, a], 0.5, 0.2);
      } else if (q.k === 4) {
        const l = q.size * (1.25 - f * 0.45),
          c = Math.cos(q.rot) * l,
          s = Math.sin(q.rot) * l;
        p.shard(q.x, q.y, q.x + c, q.y + s, 0.15 * f, K.white, 0, 0);
        p.shard(q.x, q.y, q.x - c, q.y - s, 0.15 * f, K.white, 0, 0);
        p.glow(q.x, q.y, l, K.bone, f * 0.7);
      } else if (q.k === 3) {
        p.circ(q.x, q.y, q.size * (1.75 - f), [...q.col, (q.a ?? 0.3) * f], 0, 0);
      } else {
        const l = q.size * (1.6 - f * 0.5);
        for (const o of [0, Math.PI / 2]) {
          const c = Math.cos(q.rot + o) * l,
            s = Math.sin(q.rot + o) * l;
          p.shard(q.x - c, q.y - s, q.x + c, q.y + s, 0.09, [1, 1, 1, f], 0, 0);
        }
        p.glow(q.x, q.y, l * 1.6, K.bone, f);
      }
    }
    for (const r of this.rings) {
      const f = r.life / r.max;
      p.ring(r.x, r.y, r.r, r.th * f, [...r.col, f], 0.8);
    }
    for (const a of this.arcs) this.drawArc(p, a);
  }
  drawArc(p, a) {
    const u = a.t / a.life,
      f = 1 - u;
    if (a.wing) {
      for (const s of [-1, 1])
        for (let i = 0; i < 4; i++) {
          const an = -0.5 + i * 0.36;
          p.shard(
            a.x + s * 0.2,
            a.y,
            a.x + s * (0.4 + Math.cos(an) * 1.5 * (0.5 + u)),
            a.y + Math.sin(an) * 1.4 - 0.25,
            0.17 * f,
            [...prism(0.45 + i * 0.09), f],
            0.5,
            0.5,
          );
        }
      return;
    }
    // 刃の先頭が先に走り抜け、尾が追いかけて細く消える
    const own = a.own,
      x = own ? own.x + (a.dir ? 0 : a.face * 0.1) : a.x,
      y = own ? own.y - 0.78 : a.y,
      base = a.dir < 0 ? -Math.PI / 2 : a.dir > 0 ? Math.PI / 2 : a.face > 0 ? 0 : Math.PI,
      d = (a.alt ? 1 : -1) * (a.face || 1),
      S = 1.62,
      head = -S + 2 * S * outCubic(Math.min(1, (a.t + 0.012) / 0.085)),
      tail = -S + 2 * S * clamp((a.t - 0.05) / (a.life - 0.045), 0, 1) ** 1.15,
      k = f ** 0.55,
      flat = a.alt ? 0.72 : 0.56,
      c = a.foe ? K.foe : mix3(K.bone, prism(a.hue + u * 0.35), 0.75),
      hot = a.foe ? K.foeHot : [1, 1, 1];
    crescent(p, x, y, a.r * 1.03, base, d * tail, d * head, 1.15 * k * a.w, [...c, 0.42], 0.3, flat);
    crescent(p, x, y, a.r, base, d * lerp(tail, head, 0.12), d * head, 0.42 * k * a.w, hot, 0, flat);
    crescent(p, x, y, a.r * 1.13, base, d * (tail - 0.12), d * (head - 0.35), 0.05 * k, [...c, 0.9], 0, flat);
    const q = d * head,
      lx = Math.cos(q) * a.r * 0.9,
      ly = Math.sin(q) * a.r * 0.9 * flat,
      cb = Math.cos(base),
      sb = Math.sin(base);
    p.glow(x + lx * cb - ly * sb, y + lx * sb + ly * cb, 1.3 * k, c, 0.5 * f);
  }
}
