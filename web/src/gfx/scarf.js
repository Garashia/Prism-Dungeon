import { K, mix3 } from '../game/colors.js';
import { lerp } from '../core/util.js';

/** 紅い襟巻。長短二本の帯を、点の連なりとして揺らす。旅人の動きをいちばんよく語る部分。 */
export class Scarf {
  constructor() {
    this.tails = [
      { n: 14, seg: 0.128, w: 0.115, k: 0 },
      { n: 9, seg: 0.105, w: 0.082, k: 2.1 },
    ];
  }
  reset(x, y) {
    for (const s of this.tails) s.p = Array.from({ length: s.n }, () => ({ x, y, ox: x, oy: y }));
  }
  /** neck: 結び目の位置。limp のときは風が止み、静かに落ちる。 */
  update(neck, p, turn, dt, time, limp = false) {
    const [ax, ay] = neck,
      q0 = this.tails[0].p;
    if (!q0 || Math.hypot(q0[0].x - ax, q0[0].y - ay) > 4) this.reset(ax, ay);
    this.t = time;
    if (dt <= 0) return;
    const steps = Math.max(1, Math.round(dt * 60)),
      h = Math.min(dt / steps, 0.02);
    for (const s of this.tails)
      for (let n = 0; n < steps; n++) {
        const q = s.p,
          k = s.k,
          wind = limp ? 0 : -turn * (1.6 + Math.sin(time * 1.3 + k) * 0.8),
          fl = limp ? 0.25 : 1,
          keep = limp ? 0.93 : 0.9;
        if (!limp || q[0].free === undefined) {
          q[0].x = ax;
          q[0].y = ay;
        } else {
          q[0].x += Math.sin(time * 2.1) * 0.004;
          q[0].y += h * 1.1;
        }
        if (limp) q[0].free = 1;
        for (let i = 1; i < s.n; i++) {
          const a = q[i],
            vx = (a.x - a.ox) * keep,
            vy = (a.y - a.oy) * keep;
          a.ox = a.x;
          a.oy = a.y;
          a.x += vx + (wind * 3.4 + Math.sin(time * 5.2 - i * 0.7 + k) * 3.6 * fl) * h * h * 6;
          a.y += vy + ((limp ? 3 : 7.5) + Math.cos(time * 4.1 - i * 0.6 + k) * 8 * fl) * h * h * 3;
        }
        for (let c = 0; c < 5; c++)
          for (let i = 1; i < s.n; i++) {
            const a = q[i - 1],
              b = q[i],
              dx = b.x - a.x,
              dy = b.y - a.y,
              d = Math.hypot(dx, dy) || 1e-4,
              f = (d - s.seg) / d,
              m = i === 1 ? 0 : 0.35;
            a.x += dx * f * m;
            a.y += dy * f * m;
            b.x -= dx * f * (1 - m);
            b.y -= dy * f * (1 - m);
          }
      }
  }
  draw(P, a = 1) {
    for (const s of [this.tails[1], this.tails[0]]) {
      const q = s.p;
      if (!q) continue;
      for (let i = s.n - 1; i > 0; i--) {
        const t = i / (s.n - 1),
          // 帯がねじれて、表と裏が交互に見える
          tw = Math.sin(i * 0.85 - this.t * 4.6 + s.k),
          w = lerp(s.w, s.w * 0.42, t) * (0.86 + 0.18 * tw),
          c = mix3(K.scarf, [0.62, 0.07, 0.27], t * 0.55 + 0.3 - 0.26 * tw + (s.k ? 0.18 : 0));
        P.cap(q[i - 1].x, q[i - 1].y, w * 1.04, q[i].x, q[i].y, w, [...c, a], 0, 0);
      }
    }
  }
}
