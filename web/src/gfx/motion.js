import { clamp } from '../core/util.js';

/** ばね。value は今の値、k は硬さ、c は減衰。行き過ぎてから落ち着く動きを作る。 */
export class Spring {
  constructor(k = 260, c = 16, v = 0) {
    this.k = k;
    this.c = c;
    this.v = v;
    this.s = 0;
  }
  kick(s) {
    this.s += s;
  }
  step(dt, to = 0, push = 0) {
    for (let n = Math.max(1, Math.ceil(dt * 120)), h = dt / n; n > 0; n--) {
      this.s += ((to - this.v) * this.k - this.s * this.c + push) * h;
      this.v += this.s * h;
    }
    return this.v;
  }
}

/**
 * 二関節の逆算。付け根 (ax,ay) と先端 (tx,ty) から、曲がる所を返す。
 * bend は曲げる向き。届かないときは先端を引き寄せる。[関節x, 関節y, 先端x, 先端y]
 */
export function joint(ax, ay, tx, ty, l1, l2, bend) {
  let dx = tx - ax,
    dy = ty - ay,
    d = Math.hypot(dx, dy) || 1e-4;
  const m = (l1 + l2) * 0.998;
  if (d > m) {
    tx = ax + (dx *= m / d);
    ty = ay + (dy *= m / d);
    d = m;
  }
  const u = clamp((l1 * l1 - l2 * l2 + d * d) / (2 * d), -l1, l1),
    h = Math.sqrt(Math.max(0, l1 * l1 - u * u)) * bend;
  return [ax + (dx * u - dy * h) / d, ay + (dy * u + dx * h) / d, tx, ty];
}

/** 周期 1 の折れ線をなめらかに通る曲線。keys: [[位相, ...値], ...] */
export function cycle(keys, t, i) {
  t -= Math.floor(t);
  const n = keys.length;
  let a = n - 1;
  while (a > 0 && keys[a][0] > t) a--;
  const K = (j) => keys[((j % n) + n) % n],
    k1 = K(a),
    k2 = K(a + 1),
    t2 = k2[0] + (a + 1 >= n ? 1 : 0),
    u = (t - k1[0]) / (t2 - k1[0]),
    p0 = K(a - 1)[i],
    p1 = k1[i],
    p2 = k2[i],
    p3 = K(a + 2)[i];
  return (
    0.5 * (2 * p1 + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (3 * p1 - p0 - 3 * p2 + p3) * u ** 3)
  );
}

/** 時刻つきの鍵を順にたどる。[[t, 値, 緩急], ...] 緩急は次の鍵へ向かう曲げ方 (1=等速, >1=溜め, <1=抜き) */
export function track(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++)
    if (t < keys[i][0]) {
      const [t0, a, e = 1] = keys[i - 1],
        [t1, b] = keys[i];
      return a + (b - a) * ((t - t0) / (t1 - t0)) ** e;
    }
  return keys[keys.length - 1][1];
}

export const outCubic = (t) => 1 - (1 - t) ** 3;
export const outBack = (t, s = 1.7) => 1 + (s + 1) * (t - 1) ** 3 + s * (t - 1) ** 2;
export const wrap = (a) => a - Math.round(a / (Math.PI * 2)) * Math.PI * 2;

/**
 * 先頭が太く、尾へ細る三日月。斬撃の軌跡に使う。
 * base の向きを正面として a0 から a1 へ走る。flat は横幅のつぶれ (奥へ倒した弧に見せる)。
 */
export function crescent(P, x, y, r, base, a0, a1, w, col, irid = 0.35, flat = 1) {
  if (w < 0.012 || Math.abs(a1 - a0) < 0.05) return;
  const n = Math.max(5, Math.ceil(Math.abs(a1 - a0) * 8)),
    fat = (col[3] ?? 1) > 0.95 ? 0.013 : 0.004, // 不透明な芯は少し膨らませて継ぎ目を隠す
    cb = Math.cos(base),
    sb = Math.sin(base);
  let px, py, qx, qy;
  for (let i = 0; i <= n; i++) {
    const t = i / n,
      k = w * Math.min(1, t * 1.15) ** 0.8 * Math.min(1, (1 - t) * 7) ** 0.6,
      a = a0 + (a1 - a0) * t,
      c = Math.cos(a),
      s = Math.sin(a) * flat,
      f = (c * cb - s * sb) * r,
      g = (c * sb + s * cb) * r,
      m = 1 - k / r,
      ox = x + f,
      oy = y + g,
      ix = x + f * m,
      iy = y + g * m;
    if (i) P.quad(px, py, ox, oy, ix, iy, qx, qy, fat, col, 0, irid);
    px = ox;
    py = oy;
    qx = ix;
    qy = iy;
  }
}

/** 危険の合図。武器や核がきらりと光る。u は 0→1。 */
export function glint(P, x, y, u, s = 1, col = [1, 0.72, 0.68]) {
  if (u <= 0 || u >= 1) return;
  const l = s * Math.sin(Math.PI * u ** 0.6),
    a = u * 0.9;
  for (let i = 0; i < 2; i++) {
    const c = Math.cos(a + (i * Math.PI) / 2) * l * (i ? 0.62 : 1),
      q = Math.sin(a + (i * Math.PI) / 2) * l * (i ? 0.62 : 1);
    P.shard(x, y, x + c, y + q, 0.07 * s, [1, 1, 1], 0, 0);
    P.shard(x, y, x - c, y - q, 0.07 * s, [1, 1, 1], 0, 0);
  }
  P.glow(x, y, l * 1.7, col, 0.9);
}

/** 体の時間。当たりの瞬間は止まり、決着の瞬間は遅くなる。画面を開いているあいだは進まない。 */
export const bodyDt = (g, dt) =>
  g.ui?.busy?.() ? 0 : Math.min(dt, 0.05) * (g.stop > 0 ? 0.04 : g.slowT > 0 ? g.slowK : 1);
