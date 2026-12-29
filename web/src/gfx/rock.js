import { NOISE, noiseData } from './noise.js';
import { RES, buildSdf } from './sdf.js';
import { clamp, smooth } from '../core/util.js';

// 岩肌と帯のシェーダー (shaders.js / ribbon.js) を CPU で計算し直したもの。
// 部屋に入った時に一度だけ画像にするので、毎フレームの負担にはならない。

let tex;
export function nz(x, y) {
  tex ||= noiseData();
  const u = x * 8 - 0.5,
    v = y * 8 - 0.5,
    i = Math.floor(u),
    j = Math.floor(v),
    a = u - i,
    b = v - j,
    m = NOISE - 1,
    y0 = (j & m) * NOISE,
    y1 = ((j + 1) & m) * NOISE,
    x0 = i & m,
    x1 = (i + 1) & m;
  return (
    ((tex[y0 + x0] * (1 - a) + tex[y0 + x1] * a) * (1 - b) + (tex[y1 + x0] * (1 - a) + tex[y1 + x1] * a) * b) / 255
  );
}
export const fbm = (x, y) =>
  nz(x, y) * 0.55 + nz(x * 2.1 + 7.3, y * 2.1 + 7.3) * 0.28 + nz(x * 4.3 + 3.1, y * 4.3 + 3.1) * 0.17;

const TAU = 6.2831853,
  P0 = [0.6, 0.48, 0.64],
  P1 = [0.4, 0.4, 0.34],
  P2 = [0, 0.22, 0.48];
/** シェーダーの prism() と同じ色 */
export const film = (t, k) => clamp(P0[k] + P1[k] * Math.cos(TAU * (t + P2[k])), 0, 1);

export class Rock {
  constructor(def, pal, bloomed) {
    const s = buildSdf(def);
    this.def = def;
    this.pal = pal;
    this.bloomed = bloomed;
    this.W = s.W;
    this.H = s.H;
    this.d = new Float32Array(s.W * s.H);
    for (let i = 0; i < this.d.length; i++) this.d[i] = s.data[i * 2];
  }
  sd(x, y) {
    const u = clamp(x * RES - 0.5, 0, this.W - 1.001),
      v = clamp(y * RES - 0.5, 0, this.H - 1.001),
      i = u | 0,
      j = v | 0,
      a = u - i,
      b = v - j,
      o = j * this.W + i,
      D = this.d;
    return (D[o] * (1 - a) + D[o + 1] * a) * (1 - b) + (D[o + this.W] * (1 - a) + D[o + this.W + 1] * a) * b;
  }
  /** (x0,y0) から w×h 標本を、1 標本 = step タイルで塗る */
  paint(img, x0, y0, step) {
    const { pal, bloomed } = this,
      px = img.data,
      soft = step * 0.75;
    for (let j = 0, o = 0; j < img.height; j++)
      for (let i = 0; i < img.width; i++, o += 4) {
        const x = x0 + (i + 0.5) * step,
          y = y0 + (j + 0.5) * step;
        let d = this.sd(x, y);
        if (d > 1.7) {
          px[o + 3] = 0;
          continue;
        }
        const E = 0.17,
          gy = this.sd(x, y + E) - this.sd(x, y - E),
          gx = this.sd(x + E, y) - this.sd(x - E, y),
          ny = gy / Math.max(Math.hypot(gx, gy), 1e-4),
          up = smooth(0.55, 0.95, -ny),
          down = smooth(0.3, 0.9, ny),
          side = Math.max(1 - up - down, 0),
          fine = nz(x * 3.2, y * 3.2);
        if (d > -1.7) {
          const rough = fbm(x * 0.9, y * 0.9),
            drip = Math.pow(nz(x * 1.15, 3), 3) * 1.25;
          d -=
            (down * (rough * 0.34 + drip) + side * (rough * 0.2 + fine * 0.05) + up * (0.03 + fine * 0.035)) *
            (1 - smooth(0.45, 1.35, d)) *
            (1 - smooth(0.15, 0.95, -d));
        }
        const cover = clamp(0.5 - d / (2 * soft), 0, 1),
          ao = Math.exp(-Math.max(d, 0) * 2.4) * 0.34,
          al = cover + (1 - cover) * ao;
        if (cover <= 0) {
          px[o] = px[o + 1] = px[o + 2] = 0;
          px[o + 3] = al * 255;
          continue;
        }
        const depth = Math.max(-d, 0),
          skin = 1 - smooth(0.15, 0.95, depth),
          upS = up * skin,
          f = fbm(x * 0.22 + 11, y * 0.22 + 11),
          f2 = fbm(x * 0.55, y * 0.55),
          ph = depth * 0.34 + f * 1.25 + f2 * 0.35 + x * 0.012 + pal.hue,
          band = 0.5 + 0.5 * Math.sin(depth * 8.5 + f * 13 + f2 * 4),
          thin = smooth(0.75, 1, 0.5 + 0.5 * Math.sin(depth * 17 + f * 22)),
          lit = clamp(Math.exp(-depth * (1.15 - 0.3 * upS)) * (0.62 + 0.38 * (upS + side * skin * 0.6)), 0, 1),
          vein = smooth(0.62, 0.9, fbm(x * 0.13 + 2.7, y * 0.13 + 2.7)) * 0.07 * smooth(0.4, 2.5, depth),
          edge = Math.exp(-depth * 5.5),
          sheen = up * (1 - smooth(0, 0.62, depth)) * 0.94,
          crest = (1 - smooth(0, 0.07, depth)) * (0.18 + 0.35 * up),
          mr = 0.5 + 0.18 * bloomed,
          tm = 0.28 + 0.25 * f2;
        for (let k = 0; k < 3; k++) {
          const r = film(ph, k),
            body = (pal.mid[k] * (1 - mr) + r * mr) * (0.24 + 0.5 * band) + r * thin * 0.16;
          let c = pal.deep[k] * (0.75 + 0.6 * f) * (1 - lit) + body * lit + r * vein;
          const t = (pal.top[k] * (1 - tm) + (r * 0.6 + pal.top[k] * 0.5) * tm) * (0.86 + 0.18 * fine);
          c += (t - c) * sheen;
          c += (r * 0.65 + pal.light[k] * 0.25) * edge * side * 0.85;
          c += (pal.accent[k] * 0.45 + r * 0.55) * edge * down * 0.55 + pal.top[k] * crest;
          px[o + k] = (clamp(c, 0, 1) * cover * 255) / al;
        }
        px[o + 3] = al * 255;
      }
  }
}

/** 帯 (筒・弧・枝) を 2D の文脈へ描く。幅方向を何本かに割り、丸みの陰影と虹色をつける。 */
export function paintStrips(
  ctx,
  strips,
  pal,
  { fog = 0, irid = 1, soft = 0, dim = 0, top = 0, height = 1, scale = 20 } = {},
) {
  for (const { pts, phase, shade, alpha } of strips) {
    const n = pts.length,
      wide = Math.max(...pts.map((p) => p[2])) * 2 * scale,
      K = clamp(Math.ceil(wide / 5), 1, soft > 0.2 ? 7 : 6), // 細い物は塗り分けても見えない
      nx = [],
      ny = [];
    for (let i = 0; i < n; i++) {
      const p = pts[Math.max(0, i - 1)],
        q = pts[Math.min(n - 1, i + 1)],
        l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      nx.push(-(q[1] - p[1]) / l);
      ny.push((q[0] - p[0]) / l);
    }
    for (let i = 1; i < n; i++) {
      const A = pts[i - 1],
        B = pts[i],
        x = (A[0] + B[0]) / 2,
        y = (A[1] + B[1]) / 2,
        ax = nx[i - 1],
        ay = ny[i - 1],
        bx = nx[i],
        by = ny[i],
        al = ((A[3] ?? 1) + (B[3] ?? 1)) * 0.5 * alpha,
        // 継ぎ目が透けないよう、次の区間へ少しだけ重ねる
        ex = al > 0.95 && i < n - 1 ? (B[0] - A[0]) * 0.06 : 0,
        ey = al > 0.95 && i < n - 1 ? (B[1] - A[1]) * 0.06 : 0,
        wave = Math.sin(x * 0.19) * Math.cos(y * 0.23 - x * 0.08) + 0.5 * Math.sin(x * 0.47 - y * 0.37),
        fy = smooth(0.1, 1.05, (y - top) / height);
      for (let j = 0; j < K; j++) {
        const v0 = -1 + (2 * j) / K,
          v1 = -1 + (2 * (j + (j < K - 1 && al > 0.95 ? 1.12 : 1))) / K,
          v = -1 + (2 * j + 1) / K,
          z = Math.sqrt(1 - v * v),
          Ny = (ay + by) * 0.5 * v,
          Nx = (ax + bx) * 0.5 * v,
          ndl = clamp((Nx * 0.301 - Ny * 0.854 + z * 0.422) * 0.62 + 0.38, 0, 1),
          up = Math.pow(clamp(-Ny, 0, 1), 2.6) * 0.72 * shade,
          ph = (1 - z) * 1.05 + wave * 0.26 + phase,
          ir = irid * (0.62 + 0.38 * Math.pow(1 - z, 1.5)),
          under = Math.pow(Math.max(-v * Math.sign(ay + by), 0), 5) * 0.16,
          c = [0, 0, 0];
        for (let k = 0; k < 3; k++) {
          const r = film(ph, k);
          let q = (pal.mid[k] * (1 - ir) + r * ir) * (0.26 + 0.8 * ndl) * shade;
          q += (pal.top[k] - q) * up;
          q += r * under;
          q += (pal.deep[k] - q) * dim;
          q += (pal.fogA[k] * (1 - fy) + pal.fogB[k] * fy - q) * fog;
          c[k] = (clamp(q, 0, 1) * 255) | 0;
        }
        const e = soft ? clamp((1 - Math.abs(v)) / soft, 0.12, 1) : 1;
        ctx.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${(al * e).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(A[0] + ax * A[2] * v0, A[1] + ay * A[2] * v0);
        ctx.lineTo(B[0] + bx * B[2] * v0 + ex, B[1] + by * B[2] * v0 + ey);
        ctx.lineTo(B[0] + bx * B[2] * v1 + ex, B[1] + by * B[2] * v1 + ey);
        ctx.lineTo(A[0] + ax * A[2] * v1, A[1] + ay * A[2] * v1);
        ctx.fill();
      }
    }
  }
}
