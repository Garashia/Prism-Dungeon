import { clamp, damp } from '../core/util.js';

/** 旅人を追うカメラ。進行方向を少し先に見せ、部屋の端で止まる。 */
export class Camera {
  constructor() {
    this.x = 0;
    this.y = 0;
    this.vw = 29;
    this.vh = 16.5;
    this.lx = 0;
    this.ly = 0;
    this.room = null;
    this.zoom = 1;
    this.bw = 29;
    this.bh = 16.5;
  }
  size(aspect) {
    let vh = 16.5,
      vw = vh * aspect;
    if (vw < 17.5) {
      vw = 17.5;
      vh = vw / aspect;
    }
    if (vw > 38) {
      vw = 38;
      vh = vw / aspect;
    }
    this.bw = vw;
    this.bh = vh;
    this.vw = vw * this.zoom;
    this.vh = vh * this.zoom;
  }
  bound(v, half, size) {
    return size <= half * 2 ? size / 2 : clamp(v, half, size - half);
  }
  update(g, dt, time) {
    const p = g.p,
      r = g.room,
      a = g.boss?.e?.A;
    if (!r) return;
    const snap = this.room !== r.id || g.camSnap;
    this.room = r.id;
    g.camSnap = false;
    // ボス戦では少し引いて、相手を画面に収める
    const zt = a ? clamp((a.x1 - a.x0) / this.bw, 1, Math.max(1.24, 27 / this.bw)) : 1;
    // 話すあいだは二人に寄る
    const f = a ? null : g.focus;
    this.near = snap ? 0 : damp(this.near || 0, f ? 1 : 0, 3.4, dt);
    const zoom = zt * (1 - this.near * 0.2);
    this.zoom = snap ? zt : f || this.near > 0.02 ? zoom : damp(this.zoom, zt, 2.4, dt);
    this.vw = this.bw * this.zoom;
    this.vh = this.bh * this.zoom;
    const tl = p.face * 2.1 * (Math.abs(p.vx) > 1 || p.ride >= 0 ? 1 : 0.55),
      td = p.ground ? 0 : clamp(p.vy * 0.11, -0.8, 2.6);
    this.lx = damp(this.lx, tl, 2.2, dt);
    this.ly = damp(this.ly, td, 3, dt);
    let tx = p.x + this.lx,
      ty = p.y - 2.1 + this.ly;
    if (f) {
      tx = (p.x + f.x) / 2;
      ty = Math.min(p.y, f.y) - 1.2 + this.vh * 0.13;
      if (g.aside) {
        // 店や祠では、画面の空いている側に姿が来るようにずらす
        const tall = this.vh > this.vw;
        tx = f.x - (tall ? 0 : this.vw * 0.25);
        ty = f.y - 1.4 + this.vh * (tall ? (this.vh > this.vw * 1.4 ? 0.29 : 0.1) : 0.02);
      }
    }
    if (a) {
      const m = this.vw / 2 - 2.5,
        b = g.boss.e;
      tx = clamp(
        p.x + clamp((b.x - p.x) * 0.5, -m, m),
        a.x0 + this.vw / 2 - 4,
        Math.max(a.x0 + this.vw / 2 - 4, a.x1 - this.vw / 2 + 4),
      );
      tx = clamp(tx, p.x - m, p.x + m);
      ty = a.floor - this.vh * 0.36;
    }
    if (!(f && g.aside)) {
      tx = this.bound(tx, this.vw / 2, r.W);
      ty = this.bound(ty, this.vh / 2, r.H);
    }
    if (snap) {
      this.bx = tx;
      this.by = ty;
      this.lx = tl;
      this.ly = 0;
    } else {
      const far = p.ride >= 0 ? 12 : a ? 4 : 7;
      this.bx = damp(this.bx, tx, far, dt);
      this.by = damp(this.by, ty, p.ground ? 6 : 8.5, dt);
    }
    const s = g.shakeV * g.shakeV * (this.shakeScale ?? 1) * 0.55,
      n = (q) => Math.sin(time * 61 + q) * 0.6 + Math.sin(time * 97 + q * 3) * 0.4;
    this.x = this.bx + n(1) * s;
    this.y = this.by + n(5) * s;
  }
}
