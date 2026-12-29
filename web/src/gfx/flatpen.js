import { Strokes, N } from './pen.js';
import { film } from './rock.js';

const css = (r, g, b, a = 1) => `rgba(${(r * 255) | 0},${(g * 255) | 0},${(b * 255) | 0},${a.toFixed(3)})`;
const cap1 = (v) => (v > 1 ? 1 : v < 0 ? 0 : v);

/** pen.js の図形を Canvas で描く筆 */
export class FlatPen extends Strokes {
  constructor() {
    super();
    this.sprites = new Map();
  }
  bake() {
    const o = { d: this.d.slice(0, this.n * N), n: this.n };
    this.n = 0;
    return o;
  }
  /** 光だまりの画像を色ごとに使い回す */
  sprite(r, g, b) {
    const k = ((r * 15 + 0.5) << 8) | ((g * 15 + 0.5) << 4) | (b * 15 + 0.5);
    let s = this.sprites.get(k);
    if (!s) {
      s = document.createElement('canvas');
      s.width = s.height = 64;
      const c = s.getContext('2d'),
        G = c.createRadialGradient(32, 32, 0, 32, 32, 32);
      for (let i = 0; i <= 8; i++) {
        const q = 1 - i / 8;
        G.addColorStop(i / 8, css(cap1(r), cap1(g), cap1(b), q * q * (0.35 + 0.65 * q)));
      }
      c.fillStyle = G;
      c.fillRect(0, 0, 64, 64);
      if (this.sprites.size > 400) this.sprites.clear();
      this.sprites.set(k, s);
    }
    return s;
  }
  /** view: 見えている範囲 {x0,y0,x1,y1} */
  paint(ctx, { d, n }, view, time, rim) {
    let add = false;
    const mode = (a) => {
      if (a !== add) ctx.globalCompositeOperation = (add = a) ? 'lighter' : 'source-over';
    };
    ctx.lineJoin = 'round';
    for (let q = 0, i = 0; q < n; q++, i += N) {
      const x = d[i],
        y = d[i + 1],
        t = d[i + 8];
      if (x < view.x0 - 5 || x > view.x1 + 5 || y < view.y0 - 5 || y > view.y1 + 5) continue;
      const A = d[i + 15];
      if (t === 4) {
        const r = d[i + 9];
        mode(true);
        ctx.globalAlpha = cap1(A);
        ctx.drawImage(this.sprite(d[i + 12], d[i + 13], d[i + 14]), x - r, y - r, r * 2, r * 2);
        ctx.globalAlpha = 1;
        continue;
      }
      let r = d[i + 12],
        g = d[i + 13],
        b = d[i + 14];
      const irid = d[i + 17],
        fl = d[i + 18],
        rm = d[i + 16] * 0.4;
      if (irid > 0) {
        const ph = x * 0.09 + y * 0.13 + time * 0.05,
          l = 0.3 + (r + g + b) * 0.4;
        r += (r * 0.35 + film(ph, 0) * l - r) * irid;
        g += (g * 0.35 + film(ph, 1) * l - g) * irid;
        b += (b * 0.35 + film(ph, 2) * l - b) * irid;
      }
      if (fl > 0) {
        r += (1 - r) * fl;
        g += (0.96 - g) * fl;
        b += (0.92 - b) * fl;
      }
      const base = css(cap1(r), cap1(g), cap1(b), A),
        edge = rm > 0.02 ? css(cap1(r + rim[0] * rm), cap1(g + rim[1] * rm), cap1(b + rim[2] * rm), A) : null;
      if (t === 3 || t === 5) {
        mode(d[i + 11] > 0.5);
        if (t === 3) {
          ctx.strokeStyle = base;
          ctx.lineWidth = d[i + 3];
          ctx.beginPath();
          ctx.arc(x, y, Math.max(0, d[i + 2]), 0, 6.2832);
          ctx.stroke();
        } else this.crescent(ctx, x, y, d[i + 2], d[i + 3], d[i + 4], d[i + 5], base);
        continue;
      }
      mode(false);
      if (t === 0) {
        const x1 = d[i + 2],
          y1 = d[i + 3],
          r0 = d[i + 9],
          r1 = d[i + 10],
          h = Math.min(0.03, r0 * 0.3, r1 * 0.3);
        if (edge && Math.max(r0, r1) > 0.045) {
          this.rod(ctx, x, y, r0, x1, y1, r1, edge);
          this.rod(ctx, x, y + h, r0 - h, x1, y1 + h, r1 - h, base);
        } else this.rod(ctx, x, y, r0, x1, y1, r1, base);
        continue;
      }
      // 四角形と結晶
      const cx = (x + d[i + 2] + d[i + 4] + d[i + 6]) / 4,
        cy = (y + d[i + 3] + d[i + 5] + d[i + 7]) / 4,
        size = Math.hypot(x - cx, y - cy);
      this.poly(ctx, d, i, cx, cy, 1, 0, edge || base, A > 0.95 ? d[i + 9] : 0);
      if (edge && size > 0.12) this.poly(ctx, d, i, cx, cy, 1 - 0.035 / size, 0.02, base, 0);
      if (t === 2) {
        ctx.fillStyle = 'rgba(255,255,255,.13)';
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(d[i + 2], d[i + 3]);
        ctx.lineTo(d[i + 4], d[i + 5]);
        ctx.fill();
      }
    }
    mode(false);
  }
  rod(ctx, x0, y0, r0, x1, y1, r1, color) {
    const L = Math.hypot(x1 - x0, y1 - y0);
    ctx.fillStyle = color;
    ctx.beginPath();
    if (L <= Math.abs(r0 - r1) + 1e-4) {
      if (r0 > r1) ctx.arc(x0, y0, Math.max(r0, 0), 0, 6.2832);
      else ctx.arc(x1, y1, Math.max(r1, 0), 0, 6.2832);
    } else {
      const a = Math.atan2(y1 - y0, x1 - x0),
        p = Math.acos((r0 - r1) / L);
      ctx.arc(x0, y0, Math.max(r0, 0), a + p, a - p + 6.28318);
      ctx.arc(x1, y1, Math.max(r1, 0), a - p, a + p);
    }
    ctx.fill();
  }
  poly(ctx, d, i, cx, cy, k, oy, color, r) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let j = 0; j < 8; j += 2) ctx.lineTo(cx + (d[i + j] - cx) * k, cy + (d[i + j + 1] - cy) * k + oy);
    ctx.closePath();
    ctx.fill();
    if (r > 0.008) {
      ctx.strokeStyle = color;
      ctx.lineWidth = r * 2;
      ctx.stroke();
    }
  }
  /** 端へ細くなる弧 (斬撃) */
  crescent(ctx, x, y, r, th, a0, a1, color) {
    const S = 14;
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let j = -S; j <= S; j++) {
      const out = j <= 0,
        t = out ? (j + S) / S : 1 - j / S,
        w = th * 0.5 * Math.sqrt(Math.max(0, 1 - Math.abs(t * 2 - 1))),
        a = a0 + (a1 - a0) * t,
        q = r + (out ? w : -w);
      ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
    }
    ctx.fill();
  }
}
