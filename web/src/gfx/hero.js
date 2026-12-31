import { K, mix3, prism } from '../game/colors.js';
import { clamp, damp, lerp, smooth, TAU } from '../core/util.js';
import { MOVE, COMBAT } from '../game/tuning.js';
import { Strokes } from './strokes.js';
import { Spring, joint, cycle, track, wrap, glint } from './motion.js';
import { Shatter } from './shatter.js';
import { Scarf } from './scarf.js';

/*
 * 旅人の体。ゲームの当たり判定 (Player) とは切り離した、見た目だけの骨組み。
 *
 *   1. 状態ごとの手本の姿勢を数値の組で作る (走りは位相、跳躍は縦の速さ、斬撃は経過時間から)
 *   2. 状態が替わった瞬間の「ずれ」だけを覚え、短い時間で消す (慣性補間)。
 *      手本そのものは遅れないので、操作への反応は一切待たせない。
 *   3. ばねで潰れ・傾き・外套・襟巻を遅れて付いてこさせる
 *
 * 座標は足もとが原点、x は向いている側が正、y は上が正。
 */
const LOW = ['hx', 'hy', 'ax', 'ay', 'bx', 'by', 'rot', 'puff'], // 腰・手前の足・奥の足・全身の回転・外套のふくらみ
  UP = ['lean', 'head', 'rx', 'ry', 'blade', 'lx', 'ly'], // 上体の傾き・首・刃を持つ手・刃の角度・空いた手
  ALL = [...LOW, ...UP];

// 走り: [位相, 足x, 足y]。接地 → 沈み → 蹴り出し → 引き上げ → 振り出し
const RUN = [
  [0, 0.38, 0],
  [0.12, 0.02, 0],
  [0.25, -0.42, 0.02],
  [0.37, -0.6, 0.27],
  [0.51, -0.36, 0.45],
  [0.66, 0.08, 0.36],
  [0.82, 0.44, 0.27],
  [0.93, 0.52, 0.1],
];
const THIGH = 0.33,
  SHIN = 0.35,
  SPINE = 0.49,
  COLS = 5;

export class Hero {
  constructor() {
    this.scarf = new Scarf();
    this.b = new Strokes(256);
    this.trail = [];
    this.reset(null);
  }
  reset(p) {
    this.p = p;
    this.clock = 0;
    this.pose = {};
    this.want = {};
    this.off = {};
    for (const k of ALL) this.pose[k] = this.want[k] = this.off[k] = 0;
    this.pose.hy = this.want.hy = 0.62;
    this.low = this.up = '';
    this.fresh = true;
    this.turn = p ? p.face : 1;
    this.look = this.turn;
    this.squash = new Spring(420, 21);
    this.sway = new Spring(190, 13);
    this.drag = new Spring(150, 9);
    this.cloth = Array.from({ length: COLS }, () => ({ x: new Spring(130, 9.5), y: new Spring(170, 11) }));
    this.idle = 0;
    this.shot = { land: 9, stop: 9, pivot: 9, flip: 9, kick: 9, hurt: 9, dash: 9 };
    this.fall = 0;
    this.vx = this.vy = 0;
    this.was = null;
    this.blink = 2;
    this.bits = null;
    this.trail.length = 0;
    this.next = 0;
  }

  update(g, frame, time) {
    const p = g.p;
    if (this.p !== p) this.reset(p);
    // 画面の揺れや粒子ではなく、体の時間だけを止める
    let dt = Math.min(frame, 0.05);
    if (g.ui?.busy?.() && !p.ground) dt = 0;
    else if (p.dead) dt *= 0.85;
    else if (g.stop > 0) dt *= 0.06;
    else if (g.slowT > 0) dt *= g.slowK;
    this.clock += dt;
    this.time = time;
    const s = this.shot,
      w = this.was || p;
    for (const k in s) s[k] += dt;

    // ---- きっかけを拾う ----
    if (p.ground && !w.ground && p.ride < 0) {
      this.fall = clamp((this.vy - 5) / 15, 0, 1);
      s.land = 0;
      this.squash.kick(-1.6 - this.fall * 5.2);
    }
    if (!p.ground && w.ground && p.vy < -8) this.squash.kick(3.4);
    if (p.vy < this.vy - 14 && !p.ground && !w.ground) this.squash.kick(2.6);
    if (p.airJump === 0 && w.airJump === 1) s.flip = 0;
    if (p.wjLock > 0.05 && !(w.wjLock > 0.05)) s.kick = 0;
    if (p.hurtT > 0 && !(w.hurtT > 0)) s.hurt = 0;
    if (p.dashT > 0 && !(w.dashT > 0)) {
      s.dash = 0;
      this.next = 0;
    }
    const sp = Math.abs(p.vx),
      ws = Math.abs(w.vx);
    if (p.ground && p.face !== w.face && p.dashT <= 0) s.pivot = 0;
    if (p.ground && sp < 2.4 && ws >= 2.4 && s.pivot > 0.15) s.stop = 0;

    // ---- 体の向き。回るあいだは正面が見える ----
    this.turn = p.dashT > 0 ? p.face : damp(this.turn, p.face, 26, dt);
    if (Math.abs(this.turn - p.face) < 0.02) this.turn = p.face;

    const st = this.goal(g, p, dt);
    this.blendTo(st, dt);

    // ---- ばね ----
    const ax = clamp((p.vx - this.vx) / Math.max(dt, 0.004), -110, 110),
      ay = clamp((p.vy - this.vy) / Math.max(dt, 0.004), -300, 300);
    this.squash.step(dt);
    this.sway.step(dt, 0, dt > 0.002 ? ax * 0.16 * p.face : 0);
    this.drag.step(dt, clamp(-p.vx * p.face * 0.02, -0.2, 0.2), -ax * 0.12 * p.face);
    this.flow(p, dt, ax, ay);
    this.vx = p.vx;
    this.vy = p.vy;
    if (dt > 0.002 || !this.was)
      this.was = {
        ground: p.ground,
        vx: p.vx,
        vy: p.vy,
        face: p.face,
        airJump: p.airJump,
        wjLock: p.wjLock,
        hurtT: p.hurtT,
        dashT: p.dashT,
      };
    if ((this.blink -= dt) < -0.13) this.blink = Math.random() < 0.2 ? 0.12 : 1.8 + Math.random() * 3.4;

    this.b.begin();
    if (p.dead) {
      if (!this.bits) {
        this.body(this.last || this.b, g, true);
        const src = this.last || this.b;
        this.bits = new Shatter(src, p.x, p.y - 0.75, { vx: -p.face * 1.4, vy: -1.5, life: 1.1, rise: 7, hold: 0.12 });
      }
      this.bits.update(dt);
      this.neck = [p.x + (this.neck ? this.neck[0] - p.x : 0), this.neck ? this.neck[1] : p.y - 1.1];
    } else {
      this.bits = null;
      this.body(this.b, g);
      this.last ||= new Strokes(256);
      this.last.begin();
      this.last.add(this.b);
    }
    this.scarf.update(this.neck, p, this.turn, dt, this.clock, p.dead);

    // ---- 残像 ----
    for (const t of this.trail) t.life -= dt;
    while (this.trail.length && this.trail[0].life <= 0) this.trail.shift();
    if ((p.dashT > 0 || s.dash < 0.2) && !p.dead && p.ride < 0 && (this.next -= dt) <= 0) {
      this.next = 0.028;
      const q = new Strokes(this.b.n || 1);
      q.add(this.b);
      this.trail.push({ s: q, life: 0.2, c: prism(0.86 + this.trail.length * 0.11) });
    }
  }

  /** いまの状態から手本の姿勢を作り、[下半身の状態, 上半身の状態] を返す */
  goal(g, p, dt) {
    const w = this.want,
      s = this.shot,
      t = this.clock,
      sp = Math.abs(p.vx),
      f = p.face;
    const set = (o) => Object.assign(w, o);
    let low, up;
    const weary = p.hp <= 1 && !p.dead ? 1 : 0;
    this.lookTo = this.turn;
    this.hold = 0;
    if (!(p.ground && sp < 0.6 && !p.sit && !p.healing && p.atkCd <= 0)) this.idle = 0;

    if (p.sit) {
      const n = Math.sin(t * 1.3);
      set({ hx: -0.02, hy: 0.17, ax: 0.42, ay: 0, bx: 0.27, by: 0, rot: 0, puff: 0 });
      set({ lean: 0.1 + n * 0.012, head: 0.2 + n * 0.035, rx: 0.27, ry: -0.2, blade: -1.2, lx: 0.24, ly: -0.2 });
      low = up = 'sit';
      this.shut = 0.85;
    } else if (s.hurt < 0.3 && !p.healing) {
      const u = clamp(s.hurt / 0.3, 0, 1);
      set({ hx: -0.06, hy: 0.58, ax: 0.38, ay: 0.3, bx: 0.2, by: 0.12, rot: -0.36 * (1 - u * u), puff: 0.8 });
      set({ lean: -0.32, head: -0.34, rx: 0.3, ry: 0.06, blade: 0.5, lx: 0.34, ly: -0.12 });
      low = up = 'hurt';
      this.shut = 0;
    } else if (p.healing) {
      const u = Math.sin(t * 9) * 0.006;
      set({ hx: -0.03, hy: 0.35 + u, ax: 0.23, ay: 0, bx: -0.3, by: 0.03, rot: 0, puff: 0.25 + p.healT * 0.5 });
      set({ lean: 0.2, head: 0.36 - p.healT * 0.3, rx: 0.25, ry: 0.08, blade: 1.57, lx: 0.21, ly: 0.02 });
      low = up = 'heal';
      this.shut = 0.9;
    } else if (p.dashT > 0) {
      set({ hx: 0, hy: 0.58, ax: -0.02, ay: 0.06, bx: -0.12, by: 0.0, rot: 1.0, puff: 0 });
      set({ lean: 0.08, head: -0.55, rx: -0.1, ry: -0.33, blade: 1.72, lx: 0.1, ly: -0.36 });
      low = up = 'dash';
      this.shut = 0.35;
    } else {
      this.shut = 0;
      const sliding = p.wall && !p.ground && p.vy > 0 && g.has('claw') && p.wall === f;
      // ---- 下半身 ----
      if (sliding) {
        set({ hx: -0.02, hy: 0.6, ax: 0.27, ay: 0.34, bx: 0.25, by: 0.04, rot: 0, puff: 0.35 });
        set({ lean: 0.04, head: 0.05, rx: -0.14, ry: -0.24, blade: 1.95, lx: 0.24, ly: 0.24 });
        low = up = 'slide';
        this.lookTo = -this.turn * 0.55;
      } else if (!p.ground) {
        if (s.flip < 0.36) {
          const u = s.flip / 0.36;
          set({ hx: 0, hy: 0.62, ax: 0.14, ay: 0.38, bx: -0.02, by: 0.34, puff: 0.2 });
          set({ rot: TAU * smooth(0, 1, u ** 0.8) });
          set({ lean: 0.34, head: 0.3, rx: -0.12, ry: -0.2, blade: 2.3, lx: 0.2, ly: -0.26 });
          low = up = 'flip';
        } else if (s.kick < 0.17) {
          set({ hx: 0.04, hy: 0.6, ax: 0.16, ay: 0.4, bx: -0.56, by: 0.26, rot: 0.12, puff: 0.1 });
          set({ lean: 0.24, head: -0.1, rx: -0.24, ry: -0.08, blade: 2.8, lx: 0.3, ly: 0.18 });
          low = up = 'kick';
        } else {
          // 上昇・頂点・落下の三つを縦の速さで混ぜる。前へ跳ぶときは脚を前後に開く。
          const v = p.vy,
            r = smooth(-3, -13, v),
            d = smooth(3, 13, v),
            m = 1 - r - d,
            L = clamp(sp / 6, 0, 1),
            q = (a, b, c) => a * r + b * m + c * d;
          set({
            hx: 0,
            hy: q(0.62, 0.6, 0.58),
            ax: q(lerp(0.1, 0.36, L), 0.18, 0.15),
            ay: q(0.36, 0.3, 0.04),
            bx: q(lerp(-0.1, -0.52, L), lerp(-0.12, -0.3, L), -0.17),
            by: q(lerp(-0.1, 0.1, L), 0.24, 0.15),
            rot: q(0.05 * L, 0, -0.03),
            puff: q(-0.25, 0.25, 1),
          });
          const flap = Math.sin(t * 23) * 0.03 * d;
          set({
            lean: q(0.07 + 0.14 * L, 0.12, -0.02 + 0.08 * L),
            head: q(-0.14, 0.04, 0.2),
            rx: q(-0.25, -0.27, -0.29),
            ry: q(-0.12, -0.04, 0.1 + flap),
            blade: q(2.65, 2.95, 3.5),
            lx: q(0.16, 0.24, 0.27),
            ly: q(0.14, 0.02, 0.16 - flap),
          });
          low = up = 'air';
        }
      } else if (s.land < 0.1 + this.fall * 0.13 && sp < 3) {
        const q = 0.35 + this.fall * 0.65;
        set({
          hx: 0,
          hy: lerp(0.55, 0.34, q),
          ax: 0.17 + 0.05 * q,
          ay: 0,
          bx: -0.18 - 0.05 * q,
          by: 0,
          rot: 0,
          puff: 0.5,
        });
        set({ lean: 0.1 + 0.2 * q, head: 0.16 * q, rx: -0.14, ry: -0.28, blade: 2.35, lx: 0.2, ly: -0.3 - 0.06 * q });
        low = up = 'land';
      } else if (sp > 0.8 && s.pivot > 0.1) {
        const ph = this.phase(p),
          k = clamp(sp / MOVE.run, 0.35, 1.15),
          c4 = Math.cos((ph - 0.07) * TAU * 2),
          sw = Math.sin((ph + 0.5) * TAU);
        set({
          hx: 0.03 * k,
          hy: 0.6 - 0.045 * c4 * k,
          ax: cycle(RUN, ph, 1) * k,
          ay: cycle(RUN, ph, 2) * k,
          bx: cycle(RUN, ph + 0.5, 1) * k,
          by: cycle(RUN, ph + 0.5, 2) * k,
          rot: 0,
          puff: 0,
        });
        set({
          lean: 0.23 * k + 0.035 * c4,
          head: -0.12 - 0.05 * Math.cos((ph - 0.14) * TAU * 2),
          rx: -0.2 + 0.13 * sw,
          ry: -0.22 + 0.05 * Math.abs(sw),
          blade: 2.72 + 0.24 * Math.sin((ph + 0.42) * TAU),
          lx: 0.05 - 0.24 * sw,
          ly: -0.2 + 0.09 * Math.max(0, -sw),
        });
        low = up = 'run';
      } else if (s.pivot < 0.16) {
        set({ hx: -0.05, hy: 0.45, ax: 0.2, ay: 0, bx: -0.44, by: 0, rot: 0, puff: 0.1 });
        set({ lean: 0.26, head: -0.04, rx: -0.26, ry: -0.18, blade: 2.7, lx: 0.24, ly: -0.12 });
        low = up = 'pivot';
      } else if (s.stop < 0.19) {
        set({ hx: -0.05, hy: 0.47, ax: 0.35, ay: 0, bx: -0.17, by: 0, rot: 0, puff: 0.15 });
        set({ lean: -0.15, head: 0.14, rx: 0.02, ry: -0.27, blade: 2.02, lx: 0.24, ly: -0.1 });
        low = up = 'stop';
      } else {
        // 立ち: 重心をゆっくり移しながら息をする。長く止まると仕草が出る。
        this.idle += dt;
        const br = Math.sin(t * (weary ? 4.3 : 2.1)),
          sh = Math.sin(t * 0.7),
          i = this.idle % 15,
          chk = smooth(9.4, 9.9, i) * (1 - smooth(12, 12.6, i));
        set({
          hx: sh * 0.014,
          hy: 0.655 + br * 0.008 - weary * 0.07,
          ax: 0.14,
          ay: 0,
          bx: -0.15,
          by: 0,
          rot: 0,
          puff: 0,
        });
        set({
          lean: 0.035 + br * (0.014 + weary * 0.02) + weary * 0.2,
          head: 0.02 + Math.sin(t * 2.1 - 0.7) * 0.02 + weary * 0.16 - chk * 0.06,
          rx: lerp(-0.09, 0.24, chk),
          ry: lerp(-0.33 + br * 0.008, -0.02, chk),
          blade: lerp(2.2 + br * 0.025, -1.3 + (i - 11) * 0.12, chk),
          lx: lerp(0.08, 0.13, weary),
          ly: lerp(-0.31 + br * 0.01, -0.14, weary),
        });
        if (i > 4 && i < 6.6) this.lookTo = this.turn * (i < 4.9 || i > 6.1 ? 0.1 : -0.8);
        if (chk > 0.9) this.hold = (i - 9.9) / 2;
        low = up = 'idle';
      }
      // ---- 斬撃と晶弾は上半身だけを受け持ち、脚は走り続ける ----
      const a = COMBAT.atkCd - p.atkCd,
        cast = g.fx?.cue?.shot ?? 9;
      if (p.atkCd > 0 && a < 0.27) {
        up = 'cut' + p.atkId;
        this.cut(p, a, low);
        if (low === 'idle' || low === 'stop' || low === 'land' || low === 'pivot') {
          low = 'lunge';
          const u = Math.min(1, a / 0.06),
            k = p.atkDir < 0 ? 0.35 : 1;
          set({
            hx: 0.07 * k,
            hy: lerp(0.55, 0.49, u * k),
            ax: lerp(0.18, 0.42, u * k),
            ay: 0,
            bx: -0.18 - 0.22 * u * k,
            by: 0,
          });
          set({ rot: 0, puff: 0.1 });
        }
      } else if (cast < 0.24) {
        const kick = (1 - cast / 0.24) ** 2;
        up = 'cast';
        if (g.fx.cue.up) set({ lean: -0.1 - 0.1 * kick, head: -0.3, lx: 0.07, ly: 0.4 - 0.12 * kick });
        else set({ lean: -0.2 * kick, head: -0.05, lx: 0.4 - 0.14 * kick, ly: 0.02 });
        set({ rx: -0.2, ry: -0.24, blade: 2.7 });
      }
    }
    return [low, up];
  }

  /** 斬撃。溜めは 1 コマ目の振りかぶりに畳みこみ、当たりの瞬間に刃が前を通る。 */
  cut(p, a, low) {
    const s = p.atkAlt ? 1 : -1,
      base = p.atkDir < 0 ? -Math.PI / 2 : p.atkDir > 0 ? Math.PI / 2 : 0,
      q = track(
        [
          [0, -1.95, 0.75],
          [0.055, 1.05],
          [0.1, 1.5],
          [0.17, 1.38],
          [0.27, 1.2],
        ],
        a,
      ),
      b = base + s * q,
      reach = track(
        [
          [0, 0.2],
          [0.045, 0.4],
          [0.12, 0.38],
          [0.27, 0.26],
        ],
        a,
      ),
      arm = base + s * clamp(q, -1.5, 1.15) * 0.85,
      push = track(
        [
          [0, -0.12],
          [0.05, 0.28],
          [0.13, 0.24],
          [0.27, 0.08],
        ],
        a,
      );
    Object.assign(this.want, {
      lean: p.atkDir < 0 ? -0.12 - push * 0.4 : p.atkDir > 0 ? 0.25 + push * 0.5 : push * (s > 0 ? 1.15 : 0.6),
      head: p.atkDir < 0 ? -0.35 : p.atkDir > 0 ? 0.25 : -0.05,
      rx: Math.cos(arm) * reach,
      ry: -Math.sin(arm) * reach - 0.04,
      blade: b,
      lx: -0.18 - push * 0.4,
      ly: -0.14 + push * 0.3,
    });
    if (p.atkDir > 0 && low === 'air') Object.assign(this.want, { ax: 0.22, ay: 0.42, bx: -0.24, by: 0.4, hy: 0.62 });
    this.shut = -0.4;
  }

  /** 足音と足の着く瞬間が合うように、進んだ距離から位相を決める */
  phase(p) {
    return ((p.stepN & 1) + clamp(p.stepT / 1.65, 0, 1)) / 2;
  }

  blendTo([low, up], dt) {
    const F = {
        cut: 95,
        dash: 60,
        hurt: 60,
        land: 40,
        kick: 45,
        flip: 36,
        run: 21,
        air: 22,
        pivot: 34,
        stop: 26,
        lunge: 55,
      },
      rate = (n) => F[n.replace(/\d+/, '')] || (n === 'idle' ? 10 : 12);
    for (const [keys, n, old] of [
      [LOW, low, 'low'],
      [UP, up, 'up'],
    ]) {
      if (this[old] !== n) {
        for (const k of keys) {
          const d = this.fresh ? 0 : this.pose[k] - this.want[k];
          this.off[k] = k === 'blade' || k === 'rot' ? wrap(d) : d;
        }
        this[old] = n;
        this['k' + old] = rate(n);
      }
      const e = Math.exp(-this['k' + old] * dt);
      for (const k of keys) this.pose[k] = this.want[k] + (this.off[k] *= e);
    }
    this.fresh = false;
    this.look = damp(this.look, this.lookTo, 13, dt);
    this.lid = damp(this.lid ?? 0, this.shut, 24, dt);
  }

  /** 外套の裾。五本の筋それぞれが、動きに遅れてなびく。 */
  flow(p, dt, ax, ay) {
    const v = p.vx * p.face,
      sp = Math.min(Math.abs(p.vx) + Math.abs(p.vy) * 0.5, 22),
      t = this.clock,
      puff = this.pose.puff;
    for (let i = 0; i < COLS; i++) {
      const back = 1 - i / (COLS - 1),
        c = this.cloth[i],
        fl = Math.sin(t * (4 + sp * 1.25) - back * 2.6 + i) * (0.012 + sp * 0.0042) * (0.4 + back);
      c.x.step(
        dt,
        clamp(-v * 0.03, -0.42, 0.3) * (0.55 + 0.75 * back) + (i - 2) * 0.1 * puff + fl,
        -ax * p.face * 0.05,
      );
      c.y.step(dt, clamp(sp * 0.008, 0, 0.12) * back + Math.max(0, puff) * 0.26 + fl * 0.6, ay * 0.03);
    }
  }

  // ---- 組み立て ----
  body(P, g) {
    const p = g.p,
      o = this.pose,
      T = this.turn,
      s = T < 0 ? -1 : 1,
      sq = clamp(this.squash.v, -0.34, 0.24),
      sy = 1 + sq,
      sx = 1 - sq * 0.55,
      cr = Math.cos(o.rot * s),
      sr = Math.sin(o.rot * s),
      dash = p.dashT > 0 ? 1.14 : 1;
    // 体の座標 → 画面。side は向きに関わらない横幅。
    const at = (x, y, side = 0) => {
      const X = (x * T + side) * sx,
        Y = (y * sy - 0.72) * dash;
      return [p.x + X * cr + Y * sr, p.y - 0.72 - Y * cr + X * sr];
    };
    const lean = o.lean + this.sway.v * 0.5,
      hip = [o.hx, o.hy],
      neck = [o.hx + Math.sin(lean) * SPINE, o.hy + Math.cos(lean) * SPINE],
      ha = lean * 0.45 + o.head + this.drag.v * 0.3,
      head = [neck[0] + 0.03 + Math.sin(ha) * 0.2, neck[1] + Math.cos(ha) * 0.19],
      sho = [neck[0] - 0.005, neck[1] - 0.1];
    const ink = K.ink,
      dark = [0.085, 0.052, 0.125],
      H = at(...hip),
      N0 = at(...neck),
      HD = at(...head);
    this.neck = at(neck[0] - 0.07, neck[1] - 0.02);
    P.glow(p.x, p.y - 0.8, 1.5, g.pal.light, 0.2);

    // 奥の腕と脚
    const arm = (hx, hy, c) => {
      const S = at(...sho),
        D = at(sho[0] + hx, sho[1] + hy),
        [ex, ey, tx, ty] = joint(S[0], S[1], D[0], D[1], 0.22, 0.23, s);
      P.cap(S[0], S[1], 0.062, ex, ey, 0.05, c, 0.7, 0);
      P.cap(ex, ey, 0.05, tx, ty, 0.042, c, 0.7, 0);
      return [tx, ty];
    };
    let knee = -9;
    const leg = (fx, fy, side, c) => {
      const A = at(hip[0] + (side ? -0.03 : 0.03), hip[1] - 0.02),
        B = at(fx, fy + 0.045),
        [kx, ky, tx, ty] = joint(A[0], A[1], B[0], B[1], THIGH, SHIN, -s);
      P.cap(A[0], A[1], 0.088, kx, ky, 0.064, c, 0.6, 0);
      P.cap(kx, ky, 0.064, tx, ty, 0.046, c, 0.6, 0);
      // つま先: 浮いた足は後ろで伸び、前では上がる
      const pitch = clamp(fy * 2.3, 0, 1.15) * (fx < 0.12 ? 1 : -0.45),
        F = at(fx + Math.cos(pitch) * 0.13 + (tx - B[0]) * s, fy + 0.035 - Math.sin(pitch) * 0.13 + (B[1] - ty));
      P.cap(tx, ty, 0.044, F[0], F[1], 0.033, c, 0.6, 0);
      knee = Math.max(knee, ((kx - p.x) * s) / Math.max(0.3, Math.abs(T)));
    };
    arm(o.lx, o.ly, dark);
    leg(o.bx, o.by, 1, dark);
    leg(o.ax, o.ay, 0, ink);

    // 外套: 肩・中ほど・裾の三段を、四枚の布でつなぐ
    const rows = [[], [], []],
      wide = lerp(0.29, 0.32, 1 - Math.abs(T)),
      len = Math.min(0.8, neck[1] - 0.1);
    for (let i = 0; i < COLS; i++) {
      const u = i / (COLS - 1) - 0.5,
        c = this.cloth[i],
        dx = c.x.v,
        dy = c.y.v;
      let hx = lerp(neck[0], hip[0], 0.75) + dx,
        hy = neck[1] - len + dy + 0.05 * Math.abs(u) * (i ? 1 : 1.6);
      const side = u * wide * 2;
      if (i > 2) hx = Math.max(hx, knee * 0.92 - 0.26);
      rows[0].push(at(neck[0] + u * 0.05, neck[1] + 0.02 - Math.abs(u) * 0.09, u * 0.27));
      rows[1].push(at(lerp(neck[0], hx, 0.42) + dx * 0.08, lerp(neck[1], hy, 0.52), side * 0.84));
      rows[2].push(at(hx, Math.max(hy, 0.03), side));
    }
    for (let i = 0; i < COLS - 1; i++) {
      const c = mix3(ink, K.ink2, [0.35, 0, 0.42, 0.1][i]);
      for (let r = 1; r >= 0; r--) {
        const a = rows[r][i],
          b = rows[r][i + 1],
          d = rows[r + 1][i + 1],
          e = rows[r + 1][i];
        P.quad(a[0], a[1], b[0], b[1], d[0], d[1], e[0], e[1], 0.018, c, 0, 0);
      }
    }
    const edge = mix3(K.ink2, g.pal.light, 0.3);
    for (let i = 0; i < COLS - 1; i++) {
      const a = rows[2][i],
        b = rows[2][i + 1];
      P.cap(a[0], a[1], 0.014, b[0], b[1], 0.014, edge, 0, 0);
    }
    const bk = T > 0 ? 0 : COLS - 1; // 背中側の縁
    for (let r = 0; r < 2; r++) P.cap(...rows[r][bk], 0.012, ...rows[r + 1][bk], 0.012, edge, 0, 0);

    // 頭巾と顔
    const L = this.look,
      lag = this.drag.v,
      tip = at(head[0], head[1] + 0.17 + lag * 0.25),
      hx = HD[0],
      hy = HD[1];
    // 頭巾の尖りは、頭の動きに少し遅れて揺れる
    const px = tip[0] - L * (0.33 - lag * 0.6),
      py = tip[1] + 0.005;
    P.cap(hx - L * 0.05, hy - 0.03, 0.2, lerp(hx, px, 0.62), lerp(hy, py, 0.55) - 0.01, 0.105, ink, 0.9, 0);
    P.cap(lerp(hx, px, 0.62), lerp(hy, py, 0.55) - 0.01, 0.105, px, py, 0.028, ink, 0.9, 0);
    P.circ(hx, hy, 0.222, ink, 1.2, 0);
    // 襟巻の結び目
    const k0 = at(neck[0], neck[1] + 0.015, -0.13),
      k1 = at(neck[0], neck[1] + 0.005, 0.13);
    P.cap(k0[0], k0[1], 0.084, k1[0], k1[1], 0.084, K.scarf, 0.8, 0);
    P.cap(k0[0], k0[1] - 0.03, 0.03, k1[0], k1[1] - 0.03, 0.03, [1, 0.42, 0.46], 0, 0);
    // 瞳: 横顔ではひとつ、振り向く途中ではふたつ見える
    const shut = Math.max(this.lid, this.blink < 0 ? 1 : 0),
      open = clamp(1 - shut, 0.12, 1.3),
      slant = this.lid < -0.1 ? 0.03 * Math.sign(L || 1) : 0,
      ca = Math.cos(o.rot * s),
      sa = Math.sin(o.rot * s);
    P.glow(hx + L * 0.1, hy + 0.01, 0.42, [1, 0.94, 0.72], 0.7);
    for (const e of [-1, 1]) {
      const seen = e * L > 0 ? 1 : 1 - smooth(0.35, 0.8, Math.abs(L));
      if (seen < 0.1) continue;
      const ex = L * 0.075 + e * 0.052 * (1 - Math.abs(L) * 0.45),
        ey = 0.005,
        r = 0.034 * seen,
        h = 0.042 * open;
      const q = (x, y) => [hx + x * ca - y * sa, hy + x * sa + y * ca];
      P.cap(...q(ex - slant, ey - h), r, ...q(ex + slant, ey + h), r, [1, 0.97, 0.85], 0, 0);
    }

    // 手前の腕と晶刃
    const hand = arm(o.rx, o.ry, ink),
      ba = o.blade - this.drag.v * 0.7 * (p.atkCd > 0.04 ? 0 : 1),
      bx = Math.cos(ba) * T,
      by = Math.sin(ba),
      bl = Math.hypot(bx, by) || 1,
      ux = (bx * cr - by * sr) / bl,
      uy = (bx * sr + by * cr) / bl,
      lv = clamp(g.save.blade, 0, 2),
      col = [K.bone, mix3(K.bone, K.cyan, 0.4), mix3(K.bone, K.gold, 0.5)][lv],
      long = (0.92 + lv * 0.05) * (g.charm?.('long') ? 1.14 : 1) * (0.45 + 0.55 * Math.min(1, bl));
    P.shard(hand[0] - ux * 0.17, hand[1] - uy * 0.17, hand[0] + ux * long, hand[1] + uy * long, 0.064, col, 0.8, 0.55);
    P.cap(
      hand[0] + uy * 0.07,
      hand[1] - ux * 0.07,
      0.022,
      hand[0] - uy * 0.07,
      hand[1] + ux * 0.07,
      0.022,
      K.gold,
      0.4,
      0,
    );
    P.circ(hand[0], hand[1], 0.05, ink, 0.6, 0);
    this.tip = [hand[0] + ux * long, hand[1] + uy * long];
    this.mid = [hand[0] + ux * long * 0.5, hand[1] + uy * long * 0.5];
    if (this.hold) {
      const u = clamp(this.hold, 0, 1);
      glint(P, lerp(hand[0], this.tip[0], u), lerp(hand[1], this.tip[1], u), 0.2 + u * 0.7, 0.4, col);
    }
    if (g.stop > 0 && p.hurtT > 0) this.jolt = Math.sin(this.time * 95) * 0.055;
    else this.jolt = 0;
  }

  draw(P, g, time) {
    const p = g.p;
    for (const t of this.trail) P.add(t.s, t.c, (t.life / 0.2) ** 1.4 * 0.42);
    if (p.dead) {
      this.scarf.draw(P);
      this.bits?.draw(P);
      return;
    }
    if (p.ride >= 0) return this.comet(P, p, time);
    this.scarf.draw(P);
    // 無敵のあいだは消さずに、淡く明滅させる
    const safe = p.inv > 0 && p.hurtT <= 0 && !p.healing && p.inv < 5 ? 0.5 + 0.5 * Math.sin(time * 24) : 0,
      hit = this.shot.hurt < 0.07 ? 0.9 : 0;
    if (this.jolt) for (let i = 0; i < this.b.n; i++) this.nudge(i, this.jolt);
    P.add(this.b, null, 1 - safe * 0.42, hit);
    if (p.healing) {
      const need = COMBAT.healTime * (g.charm?.('calm') ? 0.55 : 1),
        u = clamp(p.healT / need, 0, 1);
      P.glow(p.x, p.y - 0.7, 1.6 + u * 1.3, K.cyan, 0.25 + 0.4 * u);
      P.glow(this.mid[0], this.mid[1], 0.9 + u * 0.6, K.white, 0.3 + 0.5 * u);
      // 刃を芯に、光の輪が縮みながら満ちる
      P.arc(
        p.x,
        p.y - 0.7,
        1.45 - 0.5 * u,
        -Math.PI / 2 - Math.PI * u,
        -Math.PI / 2 + Math.PI * u,
        0.09,
        [...K.cyan, 0.9],
        0.6,
      );
      P.ring(p.x, p.y - 0.7, 1.45 - 0.5 * u, 0.018, [...K.cyan, 0.35], 0.6);
    }
  }
  nudge(i, v) {
    const d = this.b.d,
      o = i * 20,
      t = d[o + 8];
    d[o] += v;
    if (t < 3) {
      d[o + 2] += v;
      if (t > 0) {
        d[o + 4] += v;
        d[o + 6] += v;
      }
    }
  }

  /** 光に溶けている姿: 進む向きへ引き伸ばされた一粒の晶 */
  comet(P, p, time) {
    const x = p.x,
      y = p.y - 0.75,
      dx = x - (this.px ?? x),
      dy = y - (this.py ?? y),
      d = Math.hypot(dx, dy);
    if (d > 0.02 && d < 3) {
      this.cx = lerp(this.cx ?? dx / d, dx / d, 0.6);
      this.cy = lerp(this.cy ?? dy / d, dy / d, 0.6);
    }
    this.px = x;
    this.py = y;
    const ux = this.cx ?? p.face,
      uy = this.cy ?? 0;
    this.scarf.draw(P);
    P.glow(x, y, 2.8, K.violet, 0.9);
    P.glow(x, y, 1.3, K.white, 0.9);
    for (let i = -2; i <= 2; i++) {
      const w = i * 0.17,
        l = 1.5 - Math.abs(i) * 0.32 + Math.sin(time * 40 + i * 2) * 0.12;
      P.shard(
        x + ux * 0.62 - uy * w * 0.4,
        y + uy * 0.62 + ux * w * 0.4,
        x - ux * l - uy * w * 1.7,
        y - uy * l + ux * w * 1.7,
        0.12,
        prism(i / 5 + time * 0.9),
        0,
        0.5,
      );
    }
    P.shard(x - ux * 0.55, y - uy * 0.55, x + ux * 0.95, y + uy * 0.95, 0.2, K.white, 0, 0.3);
  }
}
