import { program, texture, Target, FULL_VS } from './gl.js';
import { NOISE, noiseData } from './noise.js';
import { Pen } from './pen.js';
import { Ribbons } from './ribbon.js';
import { buildSdf } from './sdf.js';
import { backdrop, foreground, decorate } from './scenery.js';
import * as S from './shaders.js';
import { Hero } from './hero.js';
import { drawFoe, drawShot } from './foes.js';
import { bodyDt } from './motion.js';
import { Rng, clamp, damp } from '../core/util.js';

const PAR = [0.24, 0.48, 0.76],
  FG = 1.28;

export class Renderer {
  /** onFail(理由): 途中で描き続けられなくなった時に呼ばれる */
  constructor(canvas, onFail) {
    this.canvas = canvas;
    this.onFail = onFail;
    this.gl = this.open(canvas);
    this.quality = 1;
    this.maxPixels = 2.1e6;
    this.cache = new Map();
    this.slow = 0;
    this.losses = 0;
    this.init();
    if (this.gl.isContextLost()) throw new Error('準備の途中で GPU との接続が切れました');
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.lost = true;
      // 何度も切れる、または戻ってこないなら、この端末では続けられない
      if (++this.losses > 2) this.fail('GPU との接続が繰り返し切れました');
      else this.wait = setTimeout(() => this.fail('GPU との接続が切れたまま戻りません'), 2500);
    });
    canvas.addEventListener('webglcontextrestored', () => {
      clearTimeout(this.wait);
      if (this.dead) return;
      try {
        this.cache.clear();
        this.scene = null;
        this.init();
        this.resize(this.cssW, this.cssH, this.dpr);
        this.lost = false;
        this.room = null;
      } catch (err) {
        this.fail(err.message);
      }
    });
  }
  /** 端末によって受け付ける条件が違うので、望ましい順に試す */
  open(canvas) {
    let why = '';
    const note = (e) => (why = e.statusMessage || why);
    canvas.addEventListener('webglcontextcreationerror', note);
    const base = { alpha: false, antialias: false };
    for (const o of [{ ...base, powerPreference: 'high-performance' }, base, undefined]) {
      const gl = canvas.getContext('webgl2', o);
      if (gl) {
        canvas.removeEventListener('webglcontextcreationerror', note);
        return gl;
      }
    }
    throw new Error('WebGL2 を使えません' + (why ? ': ' + why : ''));
  }
  fail(why) {
    clearTimeout(this.wait);
    if (this.dead) return;
    this.dead = this.lost = true;
    this.onFail?.(why);
  }
  /** 使っている GPU の名前 (不具合の報告用) */
  get info() {
    const e = this.gl.getExtension('WEBGL_debug_renderer_info');
    return 'WebGL2 ' + ((e && this.gl.getParameter(e.UNMASKED_RENDERER_WEBGL)) || '');
  }
  /** 描いた直後に呼ぶ。命令は通っても何も映らない端末を見つける。 */
  blank() {
    const gl = this.gl,
      w = this.canvas.width,
      h = this.canvas.height,
      row = new Uint8Array(w * 4);
    if (this.lost || !this.scene || gl.isContextLost()) return false;
    let lo = 255,
      hi = 0;
    for (const y of [0.2, 0.4, 0.6, 0.8]) {
      gl.readPixels(0, (h * y) | 0, w, 1, gl.RGBA, gl.UNSIGNED_BYTE, row);
      for (let i = 0; i < row.length; i++)
        if (i % 4 < 3) {
          lo = Math.min(lo, row[i]);
          hi = Math.max(hi, row[i]);
        }
    }
    return hi - lo < 12;
  }
  init() {
    const gl = this.gl;
    this.pen = new Pen(gl);
    this.rib = new Ribbons(gl);
    this.empty = gl.createVertexArray();
    this.sky = program(gl, 'sky', FULL_VS, S.SKY_FS);
    this.ter = program(gl, 'terrain', FULL_VS, S.TERRAIN_FS);
    this.ray = program(gl, 'ray', S.QUAD_VS, S.RAY_FS);
    this.wat = program(gl, 'water', S.QUAD_VS, S.WATER_FS);
    this.beam = program(gl, 'beam', S.QUAD_VS, S.BEAM_FS);
    this.bri = program(gl, 'bright', FULL_VS, S.BRIGHT_FS);
    this.blu = program(gl, 'blur', FULL_VS, S.BLUR_FS);
    this.post = program(gl, 'post', FULL_VS, S.POST_FS);
    this.noise = texture(gl, NOISE, NOISE, { data: noiseData(), int: gl.R8, fmt: gl.RED, wrap: gl.REPEAT });
    this.hero = new Hero();
  }
  resize(w, h, dpr = 1) {
    this.cssW = w;
    this.cssH = h;
    this.dpr = dpr;
    let s = dpr * this.quality;
    const px = w * h * s * s;
    if (px > this.maxPixels) s *= Math.sqrt(this.maxPixels / px);
    const W = Math.max(2, Math.round(w * s)),
      H = Math.max(2, Math.round(h * s));
    if (this.scene && this.scene.w === W && this.scene.h === H) return;
    this.canvas.width = W;
    this.canvas.height = H;
    const gl = this.gl;
    for (const t of ['scene', 'back', 'b1', 'b1b', 'b2', 'b2b']) this[t]?.free();
    this.scene = new Target(gl, W, H);
    const q = (k) => new Target(gl, Math.max(2, Math.round(W / k)), Math.max(2, Math.round(H / k)));
    this.back = q(2);
    this.b1 = q(4);
    this.b1b = q(4);
    this.b2 = q(12);
    this.b2b = q(12);
  }
  /** 端末が重そうなら解像度を自動で落とす */
  adapt(ms) {
    if (ms > 100) return;
    this.avg = damp(this.avg || 16, ms, 1.2, ms / 1000);
    if (this.avg > 22 && this.quality > 0.5) {
      if ((this.slow += ms) > 1500) {
        this.quality *= 0.82;
        this.slow = 0;
        this.avg = 16;
        this.resize(this.cssW, this.cssH, this.dpr);
      }
    } else this.slow = 0;
  }

  setRoom(def, pal) {
    if (this.room === def.id) return;
    this.room = def.id;
    if (!this.cache.has(def.id)) {
      const gl = this.gl,
        s = buildSdf(def),
        R = {
          sdf: texture(gl, s.W, s.H, { data: s.data, int: gl.RG16F, fmt: gl.RG, type: gl.FLOAT }),
          layers: PAR.map((p, i) => this.rib.bake(backdrop(def, p, i))),
          fg: this.rib.bake(foreground(def, FG)),
        };
      const d = decorate(def, pal, this.pen);
      R.back = this.rib.bake(d.back);
      R.front = this.rib.bake(d.front);
      R.glow = d.glow;
      R.spikes = d.spikes;
      this.cache.set(def.id, R);
      if (this.cache.size > 7) {
        const [k, o] = this.cache.entries().next().value;
        this.cache.delete(k);
        gl.deleteTexture(o.sdf);
        [...o.layers, o.fg, o.back, o.front].forEach((q) => this.rib.free(q));
        this.pen.freeBaked(o.glow);
        this.pen.freeBaked(o.spikes);
      }
    } else {
      const o = this.cache.get(def.id);
      this.cache.delete(def.id);
      this.cache.set(def.id, o);
    }
    this.R = this.cache.get(def.id);
    const r = new Rng(def.id + 'dust');
    this.dust = Array.from({ length: 46 }, () => [r.next(), r.next(), r.range(0.35, 1.5), r.next(), r.range(0.6, 1.4)]);
  }
  full(pr) {
    const gl = this.gl;
    gl.useProgram(pr.p);
    gl.bindVertexArray(this.empty);
  }
  tex(u, i, t) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.uniform1i(u, i);
  }

  /** g: Game, cam: {x,y,vw,vh}, o: 表示オプション */
  draw(g, cam, time, dt, o = {}) {
    const body = bodyDt(g, dt);
    g.now = time;
    if (this.lost || !g.room || !this.scene) return;
    const gl = this.gl,
      def = g.room,
      pal = g.pal;
    this.setRoom(def, pal);
    const { vw, vh } = cam,
      sx = 2 / vw,
      sy = 2 / vh,
      view = [cam.x, cam.y, sx, sy],
      px = vh / this.scene.h,
      C = [cam.x, cam.y],
      R = this.R,
      bloomed = o.bloomed ?? 0.5,
      irid = 0.72 + 0.28 * bloomed;
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    // ---- 遠景 (半解像度 = 自然なぼけ) ----
    this.back.bind();
    gl.disable(gl.BLEND);
    this.full(this.sky);
    let u = this.sky.u;
    gl.uniform4fv(u.uView, view);
    gl.uniform1f(u.uTime, time);
    gl.uniform3fv(u.uFogA, pal.fogA);
    gl.uniform3fv(u.uFogB, pal.fogB);
    gl.uniform3fv(u.uLight, pal.light);
    gl.uniform2f(u.uRoom, def.W, def.H);
    this.tex(u.uNoise, 0, this.noise);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.BLEND);
    PAR.forEach((p, i) => {
      const v = [cam.x * p, cam.y * p, sx, sy];
      this.rib.draw(R.layers[i], v, C, time, pal, {
        fog: [0.74, 0.6, 0.5][i],
        soft: [0.5, 0.24, 0.12][i],
        irid,
        dim: [0, 0.06, 0.26][i],
      });
      if (i === 1) this.rays(def, view, time, pal, 0.45, p);
    });
    // ---- 近景 ----
    this.scene.bind();
    gl.disable(gl.BLEND);
    this.full(this.blu);
    gl.uniform2f(this.blu.u.uDir, 0, 0);
    this.tex(this.blu.u.uTex, 0, this.back.tex);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.BLEND);
    this.rays(def, view, time, pal, 1, 1);
    const rim = pal.light;
    this.rib.draw(R.back, view, C, time, pal, { irid });
    this.pen.drawBaked(R.glow, view, px, time, rim);
    this.pen.drawBaked(R.spikes, view, px, time, rim);
    this.full(this.ter);
    u = this.ter.u;
    gl.uniform4fv(u.uView, view);
    gl.uniform1f(u.uTime, time);
    gl.uniform1f(u.uPx, px * 0.9);
    gl.uniform1f(u.uHue, pal.hue);
    gl.uniform1f(u.uBloomed, bloomed);
    gl.uniform2f(u.uRoom, def.W, def.H);
    gl.uniform2fv(u.uCam, C);
    gl.uniform3fv(u.uTop, pal.top);
    gl.uniform3fv(u.uMid, pal.mid);
    gl.uniform3fv(u.uDeep, pal.deep);
    gl.uniform3fv(u.uAccent, pal.accent);
    gl.uniform3fv(u.uLight, pal.light);
    this.tex(u.uSdf, 0, R.sdf);
    this.tex(u.uNoise, 1, this.noise);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.beams(g, view, time);
    const P = this.pen;
    P.begin();
    for (const e of g.ents) if (Math.abs(e.x - cam.x) < vw * 0.6 + 6) e.draw(P, g);
    for (const e of g.drops) e.draw(P, g);
    for (const f of g.foes)
      if (!f.asleep && Math.abs(f.x - cam.x) < vw * 0.6 + 6) {
        drawFoe(P, f, g, body);
      }
    for (const z of g.zones) z.draw(P, g);
    for (const s of g.shots) drawShot(P, s, g, body);
    if (!o.noPlayer) {
      this.hero.update(g, dt, time);
      this.hero.draw(P, g, time);
    }
    this.motes(P, cam, time, pal, def);
    g.fx.draw(P);
    P.end(view, px, time, rim);
    for (const w of def.waters)
      this.quad(this.wat, view, [w.x, w.y, w.w, w.h], (q) => {
        gl.uniform1f(q.uTime, time);
        gl.uniform3fv(q.uAccent, pal.accent);
        gl.uniform3fv(q.uFogB, pal.fogB);
        gl.uniform3fv(q.uTop, pal.top);
        this.tex(q.uNoise, 0, this.noise);
      });
    this.rib.draw(R.front, view, C, time, pal, { irid });
    this.rib.draw(R.fg, [cam.x * FG, cam.y * FG, sx, sy], C, time, pal, { dim: 0.93, soft: 0.25, irid: 0.6 });
    this.finish(g, view, cam, time, o);
  }
  quad(pr, view, rect, set, skew = 0) {
    const gl = this.gl;
    this.full(pr);
    gl.uniform4fv(pr.u.uView, view);
    gl.uniform4fv(pr.u.uRect, rect);
    gl.uniform1f(pr.u.uSkew, skew);
    set(pr.u);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  rays(def, view, time, pal, k, p) {
    const gl = this.gl,
      v = p === 1 ? view : [view[0] * p, view[1] * p, view[2], view[3]];
    def.rays.forEach((r, i) => {
      const h = Math.min(def.H, 34) + 4,
        x = r.x * p + (p === 1 ? 0 : 9),
        w = r.w * (p === 1 ? 1 : 1.3);
      this.quad(
        this.ray,
        v,
        [x - w / 2, -3, w, h],
        (u) => {
          gl.uniform1f(u.uTime, time);
          gl.uniform1f(u.uK, (r.k || 1) * k);
          gl.uniform1f(u.uSeed, i * 7.3 + r.x);
          gl.uniform3fv(u.uLight, pal.light);
          gl.uniform3fv(u.uAccent, pal.accent);
        },
        w * 0.9,
      );
    });
  }
  beams(g, view, time) {
    const gl = this.gl,
      on = g.has('refract');
    for (const b of g.beams) {
      if (b.off) continue;
      let len = 0;
      for (let i = 0; i + 1 < b.pts.length; i++) {
        const [ax, ay] = b.pts[i],
          [bx, by] = b.pts[i + 1];
        this.quad(
          this.beam,
          view,
          [Math.min(ax, bx) - 1.2, Math.min(ay, by) - 1.2, Math.abs(bx - ax) + 2.4, Math.abs(by - ay) + 2.4],
          (u) => {
            gl.uniform4f(u.uSeg, ax, ay, bx, by);
            gl.uniform1f(u.uLen, len);
            gl.uniform1f(u.uTime, time);
            gl.uniform1f(u.uK, on ? 1 : 0.42);
          },
        );
        len += Math.hypot(bx - ax, by - ay);
      }
    }
    const P = this.pen;
    P.begin();
    for (const b of g.beams)
      if (!b.off)
        b.pts.forEach(([x, y], i) => {
          const e = i === 0 || i === b.pts.length - 1,
            s = e ? 0.62 : 0.5,
            a = time * (e ? 0.9 : -0.6) + i;
          P.glow(x, y, 1.9, [0.8, 0.6, 1], on ? 0.6 : 0.25);
          for (let j = 0; j < 3; j++) {
            const q = a + (j * Math.PI) / 3;
            P.shard(
              x - Math.cos(q) * s,
              y - Math.sin(q) * s,
              x + Math.cos(q) * s,
              y + Math.sin(q) * s,
              0.13,
              [0.93, 0.87, 1],
              1,
              0.8,
            );
          }
        });
    P.end(view, view[3] ? 2 / view[3] / this.scene.h : 0.02, time, g.pal.light);
  }
  motes(P, cam, time, pal, def) {
    for (const [a, b, s, h, k] of this.dust) {
      const W = cam.vw * 1.2,
        H = cam.vh * 1.2,
        x = cam.x - W / 2 + ((((a * W + time * 0.35 * s - cam.x * k) % W) + W) % W),
        y =
          cam.y - H / 2 + ((((b * H - time * 0.22 * s - cam.y * k + Math.sin(time * 0.6 + h * 9) * 0.6) % H) + H) % H),
        al = 0.35 + 0.3 * Math.sin(time * 1.3 + h * 20);
      P.glow(x, y, 0.13 * s + 0.07, h < 0.4 ? pal.accent : pal.light, al);
    }
  }

  finish(g, view, cam, time, o) {
    const gl = this.gl;
    gl.disable(gl.BLEND);
    const pass = (dst, pr, tex, set) => {
      dst.bind();
      this.full(pr);
      this.tex(pr.u.uTex, 0, tex);
      set(pr.u);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    pass(this.b1, this.bri, this.scene.tex, (u) => gl.uniform2f(u.uTexel, 1 / this.scene.w, 1 / this.scene.h));
    const bl = (a, b) => {
      for (let i = 0; i < 2; i++) {
        const s = 1 + i * 0.8;
        pass(b, this.blu, a.tex, (u) => gl.uniform2f(u.uDir, s / a.w, 0));
        pass(a, this.blu, b.tex, (u) => gl.uniform2f(u.uDir, 0, s / a.h));
      }
    };
    bl(this.b1, this.b1b);
    pass(this.b2, this.blu, this.b1.tex, (u) => gl.uniform2f(u.uDir, 1.2 / this.b1.w, 1.2 / this.b1.h));
    bl(this.b2, this.b2b);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    this.full(this.post);
    const u = this.post.u;
    this.tex(u.uTex, 0, this.scene.tex);
    this.tex(u.uB1, 1, this.b1.tex);
    this.tex(u.uB2, 2, this.b2.tex);
    gl.uniform4fv(u.uView, view);
    gl.uniform1f(u.uTime, time);
    gl.uniform1f(u.uFade, clamp(o.fade ?? g.fade, 0, 1));
    gl.uniform3f(u.uFadeC, 0.03, 0.018, 0.055);
    gl.uniform1f(u.uFlash, clamp(g.flashV, 0, 0.9) * (o.flashScale ?? 1));
    gl.uniform1f(u.uAspect, cam.vw / cam.vh);
    gl.uniform1f(u.uSat, o.sat ?? 1);
    gl.uniform1f(u.uHurt, clamp(g.p.hurtT * 4, 0, 1));
    gl.uniform1f(u.uFocus, g.p.healing ? 1 : 0);
    gl.uniform1f(u.uDark, def(g).dark);
    const sh = new Float32Array(16);
    g.fx.shocks.forEach((s, i) => sh.set([s.x, s.y, s.t, s.a], i * 4));
    gl.uniform4fv(u.uShock, sh);
    const L = new Float32Array(64),
      ls = [[g.p.x, g.p.y - 0.8, 5.6, 0.75], ...g.lights];
    if (g.room.dark) {
      for (const s of g.shots) ls.push([s.x, s.y, 3, 0.5]);
      for (const f of g.foes) if (!f.hidden) ls.push([f.x, f.y - 0.6, 1.6, 0.5]);
    }
    const n = Math.min(16, ls.length);
    for (let i = 0; i < n; i++) L.set(ls[i], i * 4);
    gl.uniform4fv(u.uLights, L);
    gl.uniform1i(u.uNL, n);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.BLEND);
  }
}
const def = (g) => g.room;
