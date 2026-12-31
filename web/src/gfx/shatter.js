import { Strokes, N } from './strokes.js';
import { mix3, prism } from '../game/colors.js';

const R = (a, b) => a + Math.random() * (b - a);

/**
 * 砕けて散る最期。いま描いている姿をそのまま写し取り、白く閃いたあと、
 * それぞれの部品があった場所から晶の欠片になってほどける。敵と旅人に使う。
 */
export class Shatter {
  /** s: Strokes, (cx,cy): 中心, (vx,vy): 押された向き, rise: 浮かび上がる強さ (負なら落ちる) */
  constructor(s, cx, cy, { vx = 0, vy = 0, life = 0.9, rise = 5, hold = 0.05, burst = 4.5, max = 90 } = {}) {
    this.t = -hold;
    this.hold = hold;
    this.life = life;
    this.rise = rise;
    this.x = cx;
    this.y = cy;
    this.s = new Strokes(s.n || 1);
    this.s.add(s);
    this.q = [];
    const D = s.d;
    let area = 0;
    const size = [];
    for (let i = 0; i < s.n; i++) {
      const o = i * N,
        t = D[o + 8],
        a = t > 2 ? 0 : t > 0 ? Math.hypot(D[o + 4] - D[o], D[o + 5] - D[o + 1]) * 0.12 : 0;
      size[i] =
        t > 2 ? 0 : t > 0 ? 0.03 + a : 0.02 + D[o + 9] * 0.7 + Math.hypot(D[o + 2] - D[o], D[o + 3] - D[o + 1]) * 0.08;
      area += size[i];
    }
    for (let i = 0; i < s.n; i++) {
      const o = i * N,
        n = Math.max(size[i] ? 1 : 0, Math.round((size[i] / area) * max));
      for (let j = 0; j < n && this.q.length < max * 1.6; j++) {
        // 図形の上のどこか一点
        let x, y;
        const u = Math.random(),
          v = Math.random();
        if (D[o + 8] > 0) {
          const a = D[o] + (D[o + 2] - D[o]) * u,
            b = D[o + 1] + (D[o + 3] - D[o + 1]) * u,
            c = D[o + 6] + (D[o + 4] - D[o + 6]) * u,
            d = D[o + 7] + (D[o + 5] - D[o + 7]) * u;
          x = a + (c - a) * v;
          y = b + (d - b) * v;
        } else {
          const r = D[o + 9] * 0.8 * Math.sqrt(v),
            a = Math.random() * Math.PI * 2;
          x = D[o] + (D[o + 2] - D[o]) * u + Math.cos(a) * r;
          y = D[o + 1] + (D[o + 3] - D[o + 1]) * u + Math.sin(a) * r;
        }
        const a = Math.atan2(y - cy, x - cx || 0.01) + R(-0.6, 0.6),
          p = R(0.3, 1) * burst;
        this.q.push({
          x,
          y,
          vx: Math.cos(a) * p + vx * R(0.4, 1),
          vy: Math.sin(a) * p + vy * R(0.4, 1),
          r: R(0, Math.PI),
          w: R(-7, 7),
          l: R(0.1, 0.24),
          c: [D[o + 12], D[o + 13], D[o + 14]],
          e: prism(Math.random()),
          late: R(0, 0.35),
        });
      }
    }
  }
  get done() {
    return this.t > this.life * 1.35;
  }
  update(dt) {
    this.t += dt;
    if (this.t < 0) return;
    const k = Math.exp(-2.8 * dt),
      up = this.rise * dt * Math.min(1, this.t * 2.2);
    for (const q of this.q) {
      q.vx *= k;
      q.vy = q.vy * k - up;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.r += q.w * dt * k;
      q.w *= k;
    }
  }
  draw(P) {
    if (this.t < 0) return P.add(this.s, null, 1, 1);
    const glow = 1 - this.t / 0.25;
    if (glow > 0) P.glow(this.x, this.y, 2.6, [1, 0.95, 1], glow * 0.8);
    for (const q of this.q) {
      const u = (this.t - q.late * this.life) / this.life;
      if (u >= 1) continue;
      const k = u < 0 ? 1 : (1 - u) ** 0.8,
        c = Math.cos(q.r) * q.l * k,
        s = Math.sin(q.r) * q.l * k,
        m = Math.min(1, 0.25 + this.t * 3.5);
      P.shard(q.x - c, q.y - s, q.x + c, q.y + s, q.l * 0.36 * k, mix3(q.c, q.e, m), 0.6, 0.35);
    }
  }
}
