export const N = 20; // 1 図形あたりの float 数

/** 図形をためる帳面。描き方 (WebGL2 / Canvas) には関わらない。 */
export class Strokes {
  constructor(cap = 4096) {
    this.max = cap;
    this.d = new Float32Array(cap * N);
    this.n = 0;
    this.flash = 0;
  }
  put(t, ax, ay, bx, by, cx, cy, dx, dy, r0, r1, ex, col, rim, irid) {
    if (this.n >= this.max) return;
    const d = this.d;
    let i = this.n++ * N;
    d[i++] = ax;
    d[i++] = ay;
    d[i++] = bx;
    d[i++] = by;
    d[i++] = cx;
    d[i++] = cy;
    d[i++] = dx;
    d[i++] = dy;
    d[i++] = t;
    d[i++] = r0;
    d[i++] = r1;
    d[i++] = ex;
    d[i++] = col[0];
    d[i++] = col[1];
    d[i++] = col[2];
    d[i++] = col[3] ?? 1;
    d[i++] = rim;
    d[i++] = irid;
    d[i++] = this.flash;
    d[i] = 0;
  }
  /** 太さの変わる丸棒 */
  cap(x0, y0, r0, x1, y1, r1, c, rim = 1, irid = 0) {
    this.put(0, x0, y0, x1, y1, 0, 0, 0, 0, r0, r1, 0, c, rim, irid);
  }
  circ(x, y, r, c, rim = 1, irid = 0) {
    this.put(0, x, y, x, y, 0, 0, 0, 0, r, r, 0, c, rim, irid);
  }
  quad(ax, ay, bx, by, cx, cy, dx, dy, r, c, rim = 1, irid = 0) {
    this.put(1, ax, ay, bx, by, cx, cy, dx, dy, r, 0, 0, c, rim, irid);
  }
  tri(ax, ay, bx, by, cx, cy, r, c, rim = 1, irid = 0) {
    this.put(1, ax, ay, bx, by, cx, cy, (ax + cx) / 2, (ay + cy) / 2, r, 0, 0, c, rim, irid);
  }
  /** 細長い結晶。(x0,y0) が根元、(x1,y1) が先端。 */
  shard(x0, y0, x1, y1, w, c, rim = 1, irid = 0) {
    const dx = x1 - x0,
      dy = y1 - y0,
      l = Math.hypot(dx, dy) || 1,
      mx = x0 + dx * 0.38,
      my = y0 + dy * 0.38,
      nx = (-dy / l) * w,
      ny = (dx / l) * w;
    this.put(2, x0, y0, mx + nx, my + ny, x1, y1, mx - nx, my - ny, 0.005, 0, 0, c, rim, irid);
  }
  ring(x, y, r, th, c, add = 0) {
    this.put(3, x, y, r, th, 0, 0, 0, 0, 0, 0, add, c, 0, 0);
  }
  glow(x, y, r, c, a = 1) {
    this.put(4, x, y, 0, 0, 0, 0, 0, 0, r, 0, 0, [c[0], c[1], c[2], a], 0, 0);
  }
  arc(x, y, r, a0, a1, th, c, add = 0) {
    this.put(5, x, y, r, th, a0, a1, 0, 0, 0, 0, add, c, 0, 0);
  }

  /** できあがった 1 図形をそのまま足す */
  raw(d) {
    if (this.n < this.max) this.d.set(d, this.n++ * N);
  }
  /** 別の帳面を重ねる。col を渡すと、その色一色の影絵にする。 */
  add(s, col = null, a = 1, flash = 0) {
    for (let i = 0; i < s.n && this.n < this.max; i++) {
      const o = this.n++ * N;
      this.d.set(s.d.subarray(i * N, i * N + N), o);
      if (col && this.d[o + 8] < 3) {
        for (let j = 0; j < 3; j++) this.d[o + 12 + j] = col[j];
        this.d[o + 16] = 0;
      }
      this.d[o + 15] *= a;
      if (flash) this.d[o + 18] = flash;
    }
  }

  begin() {
    this.n = 0;
    this.flash = 0;
  }
}
