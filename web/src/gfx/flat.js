import { FlatPen } from './flatpen.js';
import { Rock, film, fbm, paintStrips } from './rock.js';
import { backdrop, foreground, decorate } from './scenery.js';
import { Hero } from './hero.js';
import { drawFoe, drawShot } from './foes.js';
import { bodyDt } from './motion.js';
import { Rng, clamp, damp, smooth } from '../core/util.js';

const PAR = [0.24, 0.48, 0.76],
  FG = 1.28,
  SHARP = 22, // 岩の縁を描く細かさ (1 タイルあたり)
  ROUGH = 6, // 岩の奥と、仕上がるまでの下絵
  FAR = 9;

const sheet = (w, h) => {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
};
const rgba = (c, a) => `rgba(${c.map((v) => (clamp(v, 0, 1) * 255) | 0).join()},${a})`;

/**
 * WebGL2 を使えない端末のための描画。Renderer と同じ呼び方で動く。
 * 重い絵は部屋ごとに一度だけ作り、毎フレームは画像を重ねるだけにする。
 */
export class FlatRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    if (!this.ctx) throw new Error('Canvas も使えません');
    this.pen = new FlatPen();
    this.hero = new Hero();
    this.quality = 1;
    this.maxPixels = 1.3e6;
    this.cache = new Map();
    this.haze = sheet(72, 48);
    this.night = sheet(96, 64);
    this.vig = this.vignette();
    this.tick = 0;
  }
  get info() {
    return 'Canvas';
  }
  blank() {
    return false;
  }
  resize(w, h, dpr = 1) {
    this.cssW = w;
    this.cssH = h;
    this.dpr = dpr;
    const cap = Math.min(this.maxPixels, 1.3e6);
    let s = dpr * this.quality;
    if (w * h * s * s > cap) s = Math.sqrt(cap / (w * h));
    const W = Math.max(2, Math.round(w * s)),
      H = Math.max(2, Math.round(h * s));
    if (this.canvas.width === W && this.canvas.height === H && this.ready) return;
    this.ready = true;
    this.canvas.width = W;
    this.canvas.height = H;
  }
  adapt(ms) {
    if (ms > 100) return;
    this.avg = damp(this.avg || 16, ms, 1.2, ms / 1000);
    if (this.avg > 24 && this.quality > 0.45) {
      if ((this.slow = (this.slow || 0) + ms) > 1500) {
        this.quality *= 0.8;
        this.slow = 0;
        this.avg = 16;
        this.resize(this.cssW, this.cssH, this.dpr);
      }
    } else this.slow = 0;
  }
  vignette() {
    const c = sheet(64, 64),
      x = c.getContext('2d'),
      m = x.createImageData(64, 64);
    for (let i = 0; i < 4096; i++) {
      const u = ((i % 64) + 0.5) / 64 - 0.5,
        v = (((i / 64) | 0) + 0.5) / 64 - 0.5;
      m.data[i * 4 + 3] = 255 * 0.6 * smooth(0.3, 0.92, Math.hypot(u * 1.05, v));
    }
    x.putImageData(m, 0, 0);
    return c;
  }

  // ---- 部屋ごとの下ごしらえ ----
  layer(set, pal, def, p, scale, o) {
    // カメラが動く範囲だけを覆う
    const x0 = Math.min(0, -(1 - p) * 22) - 1,
      y0 = Math.min(0, -(1 - p) * 20) - 1,
      x1 = Math.max(def.W * p, def.W * p + (1 - p) * 22) + 1,
      y1 = Math.max(def.H * p, def.H * p + (1 - p) * 20) + 1,
      c = sheet((x1 - x0) * scale, (y1 - y0) * scale),
      x = c.getContext('2d');
    x.setTransform(scale, 0, 0, scale, -x0 * scale, -y0 * scale);
    paintStrips(x, set.strips, pal, { top: y0, height: y1 - y0, scale, ...o });
    return { c: o.soft ? this.blur(c, o.soft * scale * 0.45) : c, x0, y0, scale };
  }
  /** 帯の継ぎ目を溶かし、遠さを出す */
  blur(c, r) {
    const b = sheet(c.width, c.height),
      x = b.getContext('2d');
    if ('filter' in x) {
      x.filter = `blur(${r.toFixed(1)}px)`;
      x.drawImage(c, 0, 0);
    } else {
      // filter の無いブラウザでは、少しずらして重ねる
      x.globalAlpha = 1;
      x.drawImage(c, 0, 0);
      x.globalAlpha = 0.33;
      for (const [i, j] of [
        [0, -r],
        [0, r],
        [r, 0],
        [-r, 0],
      ])
        x.drawImage(c, i, j);
    }
    return b;
  }
  setRoom(def, pal, bloomed) {
    if (this.room === def.id) return;
    this.room = def.id;
    let R = this.cache.get(def.id);
    this.cache.delete(def.id);
    if (!R) {
      const irid = 0.72 + 0.28 * bloomed,
        d = decorate(def, pal, this.pen),
        rock = new Rock(def, pal, bloomed);
      R = {
        far: PAR.map((p, i) =>
          this.layer(backdrop(def, p, i), pal, def, p, FAR, {
            fog: [0.74, 0.6, 0.5][i],
            soft: [0.5, 0.24, 0.12][i],
            dim: [0, 0.06, 0.26][i],
            irid,
          }),
        ),
        back: this.layer(d.back, pal, def, 1, SHARP, { irid }),
        front: this.layer(d.front, pal, def, 1, SHARP, { irid }),
        fg: this.layer(foreground(def, FG), pal, def, FG, FAR, { dim: 0.93, soft: 0.25, irid: 0.6 }),
        glow: d.glow,
        spikes: d.spikes,
        rock,
        ray: this.raySheet(pal),
      };
      // 岩: まず粗い下絵を全面に置き、縁の区画だけを後から細かく描き直す
      const g = (R.ground = sheet(def.W * SHARP, def.H * SHARP)).getContext('2d'),
        lo = sheet(def.W * ROUGH, def.H * ROUGH),
        m = new ImageData(lo.width, lo.height);
      rock.paint(m, 0, 0, 1 / ROUGH);
      lo.getContext('2d').putImageData(m, 0, 0);
      g.imageSmoothingQuality = 'high';
      g.drawImage(lo, 0, 0, R.ground.width, R.ground.height);
      R.g = g;
      R.todo = [];
      for (let y = 0; y < def.H; y++)
        for (let x = 0; x < def.W; x++) {
          const v = rock.sd(x + 0.5, y + 0.5);
          if (v > -1.5 && v < 2) R.todo.push([x, y]);
        }
    }
    this.cache.set(def.id, R);
    if (this.cache.size > 3) this.cache.delete(this.cache.keys().next().value);
    this.R = R;
    this.sorted = false;
    const r = new Rng(def.id + 'dust');
    this.dust = Array.from({ length: 34 }, () => [r.next(), r.next(), r.range(0.35, 1.5), r.next(), r.range(0.6, 1.4)]);
  }
  /** 見えている所から順に、時間を決めて岩の縁を仕上げる */
  refine(cam, budget) {
    const R = this.R;
    if (!R.todo.length) return;
    if (!this.sorted || this.tick % 30 === 0) {
      const f = ([x, y]) => Math.max(Math.abs(x - cam.x) / cam.vw, Math.abs(y - cam.y) / cam.vh);
      R.todo.sort((a, b) => f(b) - f(a));
      this.sorted = true;
    }
    this.block ||= new ImageData(SHARP, SHARP);
    const end = performance.now() + budget;
    while (R.todo.length && performance.now() < end)
      for (let k = 0; k < 4 && R.todo.length; k++) {
        const [x, y] = R.todo.pop();
        R.rock.paint(this.block, x, y, 1 / SHARP);
        R.g.putImageData(this.block, x * SHARP, y * SHARP);
      }
  }
  raySheet(pal) {
    const c = sheet(72, 96),
      x = c.getContext('2d'),
      m = x.createImageData(72, 96);
    for (let j = 0; j < 96; j++)
      for (let i = 0; i < 72; i++) {
        // 下へ広がる光の帯 (幅 1 → 1.9)
        const v = (j + 0.5) / 96,
          X = -0.135 + ((i + 0.5) / 72) * 1.9,
          u = (X + 0.45 * v - 0.315 * v) / (1 + 0.9 * v);
        if (u < 0 || u > 1) continue;
        const e = Math.pow(1 - Math.abs(u * 2 - 1), 1.6),
          s = 0.55 + 0.45 * Math.sin(u * 21) * Math.cos(u * 11),
          f = smooth(0, 0.06, v) * Math.pow(1 - v, 0.8),
          o = (j * 72 + i) * 4;
        for (let k = 0; k < 3; k++) {
          const w = v * 0.55;
          m.data[o + k] = 255 * (pal.light[k] * (1 - w) + (pal.accent[k] * 0.5 + film(u * 0.7, k) * 0.5) * w);
        }
        m.data[o + 3] = 255 * e * s * f * 0.72;
      }
    x.putImageData(m, 0, 0);
    return c;
  }
  /** 霞。小さく計算して大きく伸ばすので、そのままぼけになる。 */
  sky(cam, time, pal, def) {
    const c = this.haze,
      x = c.getContext('2d'),
      m = (this.hazeImg ||= x.createImageData(c.width, c.height));
    for (let j = 0, o = 0; j < c.height; j++)
      for (let i = 0; i < c.width; i++, o += 4) {
        const sy = (j + 0.5) / c.height,
          u = (i + 0.5) / c.width,
          px = cam.x + (u - 0.5) * cam.vw,
          py = cam.y + (sy - 0.5) * cam.vh,
          a = fbm(px * 0.16 + time * 0.05 + 40, py * 0.16 - time * 0.02 + 400),
          b = fbm(px * 0.07 - time * 0.03 + 405, py * 0.07 + 45),
          t = smooth(-0.1, 1.05, sy * 0.72 + clamp(py / def.H, 0, 1) * 0.3 + (a - 0.5) * 0.5),
          l = 0.5 * smooth(0.38, 0.8, b) * (1 - sy * 0.7),
          ph = a * 1.1 + px * 0.012 + py * 0.02 + time * 0.01,
          k2 = 0.92 + 0.22 * (a - 0.5);
        for (let k = 0; k < 3; k++) {
          let q = pal.fogA[k] * (1 - t) + pal.fogB[k] * t;
          q += (pal.light[k] - q) * l;
          q += (film(ph, k) - q) * 0.13;
          m.data[o + k] = q * k2 * 255;
        }
        m.data[o + 3] = 255;
      }
    x.putImageData(m, 0, 0);
  }

  // ---- 毎フレーム ----
  /** 部屋の画像のうち、見えている部分だけを写す */
  blit(L, camx, camy, vw, vh) {
    const { c, x0, y0, scale } = L,
      ax = Math.max(0, (camx - vw / 2 - x0) * scale),
      ay = Math.max(0, (camy - vh / 2 - y0) * scale),
      bx = Math.min(c.width, (camx + vw / 2 - x0) * scale),
      by = Math.min(c.height, (camy + vh / 2 - y0) * scale);
    if (bx <= ax || by <= ay) return;
    const k = this.k,
      ox = (x0 - camx + vw / 2) * k,
      oy = (y0 - camy + vh / 2) * k,
      f = k / scale;
    this.ctx.drawImage(c, ax, ay, bx - ax, by - ay, ax * f + ox, ay * f + oy, (bx - ax) * f, (by - ay) * f);
  }
  rays(def, cam, time, K, p) {
    const x = this.ctx,
      k = this.k;
    x.globalCompositeOperation = 'lighter';
    def.rays.forEach((r, i) => {
      const h = Math.min(def.H, 34) + 4,
        w = r.w * (p === 1 ? 1 : 1.3),
        X = r.x * p + (p === 1 ? 0 : 9) - w / 2 - 0.135 * w;
      x.globalAlpha = clamp((r.k || 1) * K * (0.9 + 0.1 * Math.sin(time * 0.5 + i * 2)), 0, 1);
      x.drawImage(this.R.ray, (X - cam.x * p + cam.vw / 2) * k, (-3 - cam.y * p + cam.vh / 2) * k, w * 1.9 * k, h * k);
    });
    x.globalAlpha = 1;
    x.globalCompositeOperation = 'source-over';
  }
  draw(g, cam, time, dt, o = {}) {
    const body = bodyDt(g, dt);
    g.now = time;
    if (!g.room || !this.ready || !cam.vw) return;
    const x = this.ctx,
      def = g.room,
      pal = g.pal,
      { vw, vh } = cam,
      W = this.canvas.width,
      H = this.canvas.height,
      k = (this.k = H / vh),
      P = this.pen,
      view = { x0: cam.x - vw / 2, x1: cam.x + vw / 2, y0: cam.y - vh / 2, y1: cam.y + vh / 2 },
      world = () => x.setTransform(k, 0, 0, k, -view.x0 * k, -view.y0 * k),
      screen = () => x.setTransform(1, 0, 0, 1, 0, 0),
      fresh = this.room !== def.id;
    this.setRoom(def, pal, o.bloomed ?? 0.5);
    this.refine(cam, fresh ? 60 : 7);
    const R = this.R;
    if (fresh || this.tick++ % 4 === 0) this.sky(cam, time, pal, def);
    screen();
    x.imageSmoothingEnabled = true;
    x.drawImage(this.haze, 0, 0, W, H);
    PAR.forEach((p, i) => {
      this.blit(R.far[i], cam.x * p, cam.y * p, vw, vh);
      if (i === 1) this.rays(def, cam, time, 0.45, p);
    });
    this.rays(def, cam, time, 1, 1);
    this.blit(R.back, cam.x, cam.y, vw, vh);
    world();
    P.paint(x, R.glow, view, time, pal.light);
    P.paint(x, R.spikes, view, time, pal.light);
    screen();
    this.blit({ c: R.ground, x0: 0, y0: 0, scale: SHARP }, cam.x, cam.y, vw, vh);
    this.outside(def, view, k, pal);
    world();
    this.beams(g, time);
    P.begin();
    this.nodes(P, g, time);
    const near = (e) => Math.abs(e.x - cam.x) < vw * 0.6 + 6;
    for (const e of g.ents) if (near(e)) e.draw(P, g);
    for (const e of g.drops) e.draw(P, g);
    for (const f of g.foes)
      if (!f.asleep && near(f)) {
        drawFoe(P, f, g, body);
      }
    for (const z of g.zones) z.draw(P, g);
    for (const s of g.shots) drawShot(P, s, g, body);
    if (!o.noPlayer) {
      this.hero.update(g, dt, time);
      this.hero.draw(P, g, time);
    }
    this.motes(P, cam, time, pal);
    g.fx.draw(P);
    P.paint(x, P, view, time, pal.light);
    for (const w of def.waters) this.water(w, time, pal);
    screen();
    this.blit(R.front, cam.x, cam.y, vw, vh);
    this.blit(R.fg, cam.x * FG, cam.y * FG, vw, vh);
    if (def.dark) this.darkness(g, view, vw, vh, def.dark);
    x.drawImage(this.vig, 0, 0, W, H);
    this.overlay(g, view, k, o);
  }
  /** 部屋の外側 (画面が部屋より広い時) は岩の奥の色で埋める */
  outside(def, v, k, pal) {
    const x = this.ctx,
      W = this.canvas.width,
      H = this.canvas.height;
    x.fillStyle = rgba(pal.deep, 1);
    if (v.x0 < 0) x.fillRect(0, 0, -v.x0 * k + 1, H);
    if (v.x1 > def.W) x.fillRect((def.W - v.x0) * k - 1, 0, W, H);
    if (v.y0 < 0) x.fillRect(0, 0, W, -v.y0 * k + 1);
    if (v.y1 > def.H) x.fillRect(0, (def.H - v.y0) * k - 1, W, H);
  }
  beams(g, time) {
    const x = this.ctx,
      on = g.has('refract') ? 1 : 0.42;
    x.globalCompositeOperation = 'lighter';
    x.lineCap = x.lineJoin = 'round';
    for (const b of g.beams) {
      if (b.off) continue;
      const line = (w, c) => {
        x.lineWidth = w;
        x.strokeStyle = c;
        x.beginPath();
        for (const [px, py] of b.pts) x.lineTo(px, py);
        x.stroke();
      };
      const c = [0, 1, 2].map((i) => film(b.pts[0][0] * 0.045 - time * 0.22, i));
      line(1, rgba(c, 0.1 * on));
      line(0.55, rgba(c, 0.2 * on));
      line(0.2, rgba([0.95, 0.85, 1], 0.45 * on));
      line(0.08, rgba([1, 0.97, 1], 0.9 * on));
      x.setLineDash([0.7, 2.6]);
      x.lineDashOffset = -time * 6;
      line(0.16, rgba([1, 0.97, 1], 0.7 * on));
      x.setLineDash([]);
    }
    x.globalCompositeOperation = 'source-over';
  }
  nodes(P, g, time) {
    const on = g.has('refract');
    for (const b of g.beams)
      if (!b.off)
        b.pts.forEach(([x, y], i) => {
          const end = i === 0 || i === b.pts.length - 1,
            s = end ? 0.62 : 0.5;
          P.glow(x, y, 1.9, [0.8, 0.6, 1], on ? 0.6 : 0.25);
          for (let j = 0; j < 3; j++) {
            const a = time * (end ? 0.9 : -0.6) + i + (j * Math.PI) / 3,
              c = Math.cos(a) * s,
              q = Math.sin(a) * s;
            P.shard(x - c, y - q, x + c, y + q, 0.13, [0.93, 0.87, 1], 1, 0.8);
          }
        });
  }
  motes(P, cam, time, pal) {
    const wrap = (v, m) => ((v % m) + m) % m;
    for (const [a, b, s, h, k] of this.dust) {
      const W = cam.vw * 1.2,
        H = cam.vh * 1.2;
      P.glow(
        cam.x - W / 2 + wrap(a * W + time * 0.35 * s - cam.x * k, W),
        cam.y - H / 2 + wrap(b * H - time * 0.22 * s - cam.y * k + Math.sin(time * 0.6 + h * 9) * 0.6, H),
        0.13 * s + 0.07,
        h < 0.4 ? pal.accent : pal.light,
        0.35 + 0.3 * Math.sin(time * 1.3 + h * 20),
      );
    }
  }
  water(w, time, pal) {
    const x = this.ctx,
      top = (X) => w.y + 0.28 + Math.sin(X * 1.7 + time * 1.6) * 0.045 + Math.sin(X * 0.8 - time * 1.1) * 0.05,
      G = x.createLinearGradient(0, w.y, 0, w.y + Math.min(w.h, 1.8)),
      line = () => {
        x.beginPath();
        for (let X = w.x; X <= w.x + w.w + 0.01; X += 0.5) x.lineTo(X, top(X));
      };
    G.addColorStop(
      0,
      rgba(
        pal.accent.map((v) => v * 0.6),
        0.5,
      ),
    );
    G.addColorStop(
      1,
      rgba(
        pal.fogB.map((v) => v * 0.8),
        0.72,
      ),
    );
    x.fillStyle = G;
    line();
    x.lineTo(w.x + w.w, w.y + w.h);
    x.lineTo(w.x, w.y + w.h);
    x.fill();
    x.strokeStyle = rgba(pal.top, 0.75);
    x.lineWidth = 0.07;
    line();
    x.stroke();
  }
  darkness(g, view, vw, vh, dark) {
    const c = this.night,
      x = c.getContext('2d'),
      sx = c.width / vw,
      sy = c.height / vh,
      ls = [[g.p.x, g.p.y - 0.8, 5.6, 0.75], ...g.lights];
    for (const s of g.shots) ls.push([s.x, s.y, 3, 0.5]);
    for (const f of g.foes) if (!f.hidden) ls.push([f.x, f.y - 0.6, 1.6, 0.5]);
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.globalCompositeOperation = 'copy';
    x.fillStyle = `rgba(8,5,17,${0.95 * dark})`;
    x.fillRect(0, 0, c.width, c.height);
    x.globalCompositeOperation = 'destination-out';
    x.setTransform(sx, 0, 0, sy, -view.x0 * sx, -view.y0 * sy);
    for (const [lx, ly, r, a] of ls) {
      if (r <= 0 || lx < view.x0 - r || lx > view.x1 + r || ly < view.y0 - r || ly > view.y1 + r) continue;
      const G = x.createRadialGradient(lx, ly, 0, lx, ly, r);
      for (let i = 0; i <= 5; i++) G.addColorStop(i / 5, `rgba(0,0,0,${clamp(a, 0, 1) * Math.pow(1 - i / 5, 1.35)})`);
      x.fillStyle = G;
      x.fillRect(lx - r, ly - r, r * 2, r * 2);
    }
    this.ctx.drawImage(c, 0, 0, this.canvas.width, this.canvas.height);
  }
  overlay(g, view, k, o) {
    const x = this.ctx,
      fill = (c) => {
        x.fillStyle = c;
        x.fillRect(0, 0, this.canvas.width, this.canvas.height);
      },
      flash = clamp(g.flashV, 0, 0.9) * (o.flashScale ?? 1),
      hurt = clamp(g.p.hurtT * 4, 0, 1),
      fade = clamp(o.fade ?? g.fade, 0, 1);
    for (const s of g.fx.shocks) {
      x.strokeStyle = `rgba(255,245,250,${clamp((1 - s.t / 0.6) * s.a * 0.22, 0, 1)})`;
      x.lineWidth = 0.5 * k;
      x.beginPath();
      x.arc((s.x - view.x0) * k, (s.y - view.y0) * k, s.t * 13 * k, 0, 6.2832);
      x.stroke();
    }
    if (hurt > 0.01) fill(`rgba(255,60,90,${hurt * 0.16 * (o.flashScale ?? 1)})`);
    if (flash > 0.004) fill(`rgba(255,247,237,${flash})`);
    if (fade > 0.002) fill(`rgba(8,5,14,${fade})`);
  }
}
