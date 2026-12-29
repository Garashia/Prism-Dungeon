import { T, moveX, moveY } from './level.js';
import { MOVE, FRAGMENTS } from './tuning.js';
import { overlap, clamp, damp, approach, hypot, TAU, Rng } from '../core/util.js';
import { K, ABIL_COL, FRAG_COL, prism, mix3 } from './colors.js';

const box = (x, y, hw, h) => ({ x0: x - hw, x1: x + hw, y0: y - h, y1: y });
const near = (g, e, dx = 1.3, dy = 1.6) => Math.abs(g.p.x - e.x) < dx && Math.abs(g.p.y - e.y) < dy;

class Ent {
  constructor(g, e) {
    Object.assign(this, e);
    this.type = e.t;
    this.t = Math.random() * 10;
    this.gone = false;
    this.lastHit = -1;
  }
  update(dt) {
    this.t += dt;
  }
  draw() {}
}

/** 拾い物 (能力・命晶・虹片・印など) */
export class Item extends Ent {
  constructor(g, e) {
    super(g, e);
    this.y0 = e.y;
    this.age = 0;
    if (g.save.got[e.id]) this.gone = true;
  }
  get color() {
    const [k, v] = this.kind.split(':');
    if (ABIL_COL[k]) return ABIL_COL[k];
    if (k === 'frag') return FRAG_COL[v];
    return { heart: K.rose, vessel: K.cyan, blade: K.bone, slot: K.violet, charm: K.gold }[k] || K.gold;
  }
  update(dt, g) {
    this.t += dt;
    this.age += dt;
    if (this.vy !== undefined) {
      // ボスが落とした物は着地する
      this.vy += 30 * dt;
      const b = { x: this.x, y: this.y, hw: 0.3, h: 0.6 };
      const hit = moveY(g.grid, b, clamp(this.vy, -9, 9) * dt);
      this.y = b.y;
      if (hit > 0) this.vy = undefined;
    }
    if (this.age > 0.7 && !g.p.dead && overlap(g.p.hurtbox(), box(this.x, this.y, 0.7, 1.7))) {
      this.gone = true;
      g.collect(this);
    }
    if (Math.random() < dt * 9)
      g.fx.mote(this.x + (Math.random() - 0.5) * 1.4, this.y - 0.3 - Math.random(), this.color);
  }
  draw(p) {
    const y = this.y - 1.05 + Math.sin(this.t * 2) * 0.1,
      c = this.color,
      [k] = this.kind.split(':');
    p.glow(this.x, y, 2.4, c, 0.5);
    p.glow(this.x, y, 0.9, K.white, 0.35);
    if (ABIL_COL[k]) {
      for (let i = 0; i < 6; i++) {
        const a = this.t * 0.8 + (i * TAU) / 6;
        p.shard(
          this.x + Math.cos(a) * 0.35,
          y + Math.sin(a) * 0.35,
          this.x + Math.cos(a) * 0.95,
          y + Math.sin(a) * 0.95,
          0.13,
          c,
          1,
          0.8,
        );
      }
      p.shard(this.x, y + 0.5, this.x, y - 0.5, 0.3, K.bone, 1, 0.6);
    } else if (k === 'frag') {
      p.shard(this.x, y + 0.62, this.x, y - 0.62, 0.42, c, 1, 0.35);
      p.shard(this.x - 0.42, y + 0.38, this.x - 0.42, y - 0.2, 0.14, c, 1, 0.8);
      p.shard(this.x + 0.42, y + 0.38, this.x + 0.42, y - 0.2, 0.14, c, 1, 0.8);
    } else if (k === 'charm') {
      p.ring(this.x, y, 0.42, 0.09, c, 0.2);
      p.shard(this.x, y + 0.28, this.x, y - 0.28, 0.2, K.bone, 1, 0.9);
    } else {
      p.shard(this.x, y + 0.5, this.x, y - 0.5, 0.36, c, 1, 0.4);
      p.shard(this.x, y + 0.24, this.x, y - 0.24, 0.17, K.white, 0, 0);
    }
  }
}

/** 道をふさぐもの */
export class Gate extends Ent {
  constructor(g, e) {
    super(g, e);
    this.open = e.kind !== 'veil' && !!g.save.flags[e.id];
    this.hp = 3;
    this.k = this.open ? 1 : 0;
    this.shake = 0;
    if (e.kind === 'boss' || e.kind === 'arena') ((this.open = true), (this.k = 1));
    this.apply(g);
  }
  apply(g) {
    g.grid.set(this.x, this.y, this.w, this.h, this.kind === 'veil' ? T.VEIL : this.open ? T.AIR : T.GATE);
  }
  setOpen(g, v, persist = true) {
    if (this.open === v) return;
    this.open = v;
    this.apply(g);
    if (v && persist) g.save.flags[this.id] = 1;
    if (!v) g.unstick(g.p);
    g.sfx(v ? 'gateOpen' : 'gateShut');
    for (let j = 0; j < this.h; j++)
      for (let i = 0; i < this.w; i++) g.fx.shatter(this.x + i + 0.5, this.y + j + 0.5, this.tint(), 3);
  }
  tint() {
    return { veil: K.violet, crack: K.bone, rainbow: K.gold, latch: K.cyan }[this.kind] || K.foe;
  }
  strike(b, dmg, dx, dy, id, g) {
    if (this.kind !== 'crack' || this.open || this.lastHit === id) return null;
    if (!overlap(b, { x0: this.x, x1: this.x + this.w, y0: this.y, y1: this.y + this.h })) return null;
    this.lastHit = id;
    this.hp--;
    this.shake = 0.25;
    g.fx.shatter(
      clamp(g.p.x + dx * 1.4, this.x, this.x + this.w),
      clamp(g.p.y - 0.8 + dy * 1.4, this.y, this.y + this.h),
      K.bone,
      8,
    );
    g.sfx('crack');
    g.shake(0.12);
    if (this.hp <= 0) {
      this.setOpen(g, true);
      g.shake(0.35);
      g.sfx('secret');
    }
    return { clink: true, pogo: true };
  }
  update(dt, g) {
    this.t += dt;
    this.k = damp(this.k, this.open ? 1 : 0, 9, dt);
    if (this.shake > 0) this.shake -= dt;
    if (this.kind === 'rainbow' && !this.open) {
      this.near = Math.abs(g.p.x - this.x - this.w / 2) < this.w / 2 + 1.6 && Math.abs(g.p.y - this.y - this.h) < 2.5;
      if (this.near) g.offer(this, '捧げる');
    }
  }
  interact(g) {
    const n = Object.keys(FRAGMENTS).filter((k) => g.save.got['item:frag:' + k]);
    if (n.length < 3) {
      g.ui.dialog([
        `虹門に、三つの窪みがある。\n${Object.entries(FRAGMENTS)
          .map(([k, f]) => (n.includes(k) ? '◆ ' : '◇ ') + f.name)
          .join('　')}`,
        n.length
          ? 'まだ足りない。迷宮のどこかで、残りの色が眠っている。'
          : '冠は色なき者を拒む。\n三つの虹片を集めよ。',
      ]);
    } else {
      this.setOpen(g, true);
      g.shake(0.6);
      g.flash(0.6);
      g.sfx('fanfare');
    }
  }
  draw(p, g) {
    if (this.k > 0.985 && this.kind !== 'veil') return;
    const { x, y, w, h } = this,
      sx = this.shake > 0 ? Math.sin(this.t * 90) * 0.06 : 0;
    if (this.kind === 'veil') {
      const tall = h >= w;
      const n = Math.max(3, Math.round((tall ? w : h) * 5));
      p.glow(x + w / 2, y + h / 2, Math.max(w, h) * 0.8, K.violet, 0.28);
      for (let i = 0; i < n; i++) {
        const f = (i + 0.5) / n,
          wob = Math.sin(this.t * 1.6 + i * 1.3) * 0.1;
        const c = mix3(K.violet, prism(f * 0.7 + this.t * 0.06), 0.45);
        if (tall)
          p.quad(
            x + f * w + wob - 0.1,
            y,
            x + f * w + wob + 0.13,
            y,
            x + f * w - wob + 0.1,
            y + h,
            x + f * w - wob - 0.13,
            y + h,
            0.05,
            [...c, 0.5],
            0,
            0.3,
          );
        else
          p.quad(
            x,
            y + f * h + wob - 0.1,
            x + w,
            y + f * h - wob - 0.1,
            x + w,
            y + f * h - wob + 0.13,
            x,
            y + f * h + wob + 0.13,
            0.05,
            [...c, 0.5],
            0,
            0.3,
          );
      }
      return;
    }
    const s = 1 - this.k;
    if (this.kind === 'crack') {
      const r = new Rng(this.id);
      for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) {
          const cx = x + i + 0.5 + sx,
            cy = y + j + 0.5;
          p.quad(
            cx - 0.5,
            cy - 0.5 + r.range(-0.1, 0.06),
            cx + 0.5,
            cy - 0.5 + r.range(-0.1, 0.06),
            cx + 0.5 + r.range(-0.05, 0.05),
            cy + 0.5,
            cx - 0.5,
            cy + 0.5,
            0.06,
            mix3(g.pal.mid, K.ink3, 0.45 + r.range(0, 0.2)),
            0.8,
            0.5,
          );
          p.cap(
            cx + r.range(-0.4, 0),
            cy + r.range(-0.4, 0.4),
            0.025,
            cx + r.range(0, 0.4),
            cy + r.range(-0.4, 0.4),
            0.02,
            K.bone,
            0,
            0,
          );
        }
      return;
    }
    if (this.kind === 'rainbow') {
      p.glow(x + w / 2, y + h / 2, Math.max(w, h) * 1.1, K.gold, 0.3 * s);
      const n = 9,
        vert = h > w;
      for (let i = 0; i < n; i++) {
        const f = (i + 0.5) / n;
        if (vert)
          p.shard(
            x + w / 2 + Math.sin(i * 2.1) * 0.15,
            y + f * h + 0.6,
            x + w / 2,
            y + f * h - 0.6,
            0.45 * s,
            prism(f + this.t * 0.05),
            1,
            0.7,
          );
        else
          p.shard(
            x + f * w - 0.7,
            y + h / 2,
            x + f * w + 0.7,
            y + h / 2 + Math.sin(i * 2.1) * 0.12,
            0.45 * s,
            prism(f + this.t * 0.05),
            1,
            0.7,
          );
      }
      Object.keys(FRAGMENTS).forEach((k, i) => {
        const on = g.save.got['item:frag:' + k],
          c = FRAG_COL[k];
        const px = x + w / 2 + (vert ? 0 : (i - 1) * 1.1),
          py = y + h / 2 + (vert ? (i - 1) * 1.2 : 0);
        p.circ(px, py, 0.34, K.ink, 1, 0);
        if (on) {
          p.glow(px, py, 0.9, c, 0.7);
          p.shard(px, py + 0.27, px, py - 0.27, 0.17, c, 1, 0.2);
        }
      });
      return;
    }
    // 格子状の晶柱: latch / boss / arena
    const c = this.tint(),
      vert = h >= w,
      n = Math.max(1, Math.round((vert ? h : w) / 0.9));
    for (let i = 0; i < n; i++) {
      const f = (i + 0.5) / n;
      if (vert)
        p.shard(
          x + w / 2 + (i % 2 ? 0.12 : -0.12),
          y + f * h + 0.62,
          x + w / 2,
          y + f * h - 0.62,
          0.34 * s,
          mix3(c, K.ink3, 0.35),
          1,
          0.35,
        );
      else
        p.shard(
          x + f * w - 0.62,
          y + h / 2,
          x + f * w + 0.62,
          y + h / 2 + (i % 2 ? 0.12 : -0.12),
          0.34 * s,
          mix3(c, K.ink3, 0.35),
          1,
          0.35,
        );
    }
    p.glow(x + w / 2, y + h / 2, Math.max(w, h) * 0.75, c, 0.22 * s);
  }
}

/** 片側からだけ叩けるレバー / 共鳴晶 (bell) */
export class Lever extends Ent {
  constructor(g, e) {
    super(g, e);
    this.on = !!g.save.flags[e.gate];
    this.ring = 0;
  }
  strike(b, dmg, dx, dy, id, g) {
    if (this.on || !overlap(b, box(this.x, this.y, 0.55, 1.5))) return null;
    this.on = true;
    this.ring = 1;
    g.sfx('bell');
    g.shake(0.2);
    g.hitstop(0.06);
    g.fx.burst(this.x, this.y - 0.8, K.cyan, 16);
    if (this.beam) {
      g.save.flags['beam:' + this.beam] = 1;
      g.beams.forEach((q) => {
        if (q.id === this.beam) q.off = false;
      });
    }
    const gt = g.gates.find((q) => q.id === this.gate);
    if (gt) gt.setOpen(g, true);
    else g.save.flags[this.gate] = 1;
    return { hit: true, pogo: true };
  }
  update(dt) {
    this.t += dt;
    if (this.ring > 0) this.ring -= dt;
  }
  draw(p) {
    const y = this.y - 0.8,
      c = this.on ? K.gold : K.cyan;
    if (!this.air) p.cap(this.x, this.y, 0.13, this.x, y + 0.3, 0.07, K.ink2, 1, 0);
    p.glow(this.x, y, 1.5, c, this.on ? 0.25 : 0.4 + Math.sin(this.t * 3) * 0.1);
    p.shard(this.x, y + 0.55, this.x, y - 0.55, 0.34, c, 1, 0.5);
    p.ring(this.x, y, 0.62 + Math.sin(this.t * 2) * 0.04, 0.05, c, 0.5);
    if (this.ring > 0) p.ring(this.x, y, 0.6 + (1 - this.ring) * 3, 0.08 * this.ring, [...c, this.ring], 1);
  }
}

export class Shrine extends Ent {
  constructor(g, e) {
    super(g, e);
    this.lit = g.save.shrines[g.room.id] ? 1 : 0;
  }
  update(dt, g) {
    this.t += dt;
    if (near(g, this)) g.offer(this, '休む');
    if (this.lit && this.lit < 1) this.lit = Math.min(1, this.lit + dt);
  }
  interact(g) {
    if (!this.lit) this.lit = 0.01;
    g.rest(this);
  }
  draw(p) {
    const x = this.x,
      y = this.y,
      l = this.lit;
    p.glow(x, y - 2.3, 4.5, K.gold, 0.1 + 0.3 * l);
    p.quad(x - 1.25, y, x - 0.85, y - 0.42, x + 0.85, y - 0.42, x + 1.25, y, 0.05, K.ink2, 1, 0.1);
    for (const s of [-1, 1]) p.cap(x + s * 0.8, y - 0.35, 0.09, x + s * 0.95, y - 1.5, 0.05, K.ink2, 1, 0);
    p.arc(x, y - 1.5, 0.95, Math.PI, TAU, 0.13, [...K.ink2, 1], 0);
    p.shard(
      x,
      y - 1.75 + Math.sin(this.t * 1.4) * 0.06,
      x,
      y - 2.95 + Math.sin(this.t * 1.4) * 0.06,
      0.34,
      mix3(K.ink3, K.bone, 0.25 + 0.75 * l),
      1,
      0.7,
    );
    if (l)
      for (let i = 0; i < 3; i++) {
        const a = this.t * 0.7 + (i * TAU) / 3;
        p.glow(x + Math.cos(a) * 0.8, y - 2.3 + Math.sin(a) * 0.25, 0.3, prism(i / 3 + this.t * 0.05), 0.8 * l);
      }
  }
}

export class Stele extends Ent {
  update(dt, g) {
    this.t += dt;
    if (near(g, this)) g.offer(this, '読む');
  }
  interact(g) {
    g.save.read[this.id] = 1;
    g.ui.dialog(Array.isArray(this.text) ? this.text : [this.text]);
    g.sfx('read');
  }
  draw(p) {
    const { x, y } = this;
    p.quad(x - 0.5, y, x - 0.38, y - 1.6, x + 0.3, y - 1.75, x + 0.5, y, 0.08, K.ink2, 1, 0.12);
    for (let i = 0; i < 4; i++)
      p.cap(
        x - 0.24,
        y - 1.35 + i * 0.28,
        0.03,
        x + 0.1 + ((i * 7) % 3) * 0.08,
        y - 1.36 + i * 0.28,
        0.03,
        mix3(K.cyan, K.gold, i / 4),
        0,
        0,
      );
    p.glow(x, y - 0.95, 1.2, K.cyan, 0.2 + Math.sin(this.t * 2) * 0.06);
  }
}

export class Npc extends Ent {
  constructor(g, e) {
    super(g, e);
    this.face = -1;
  }
  update(dt, g) {
    this.t += dt;
    if (Math.abs(g.p.x - this.x) < 7) this.face = g.p.x < this.x ? -1 : 1;
    if (near(g, this, 1.7)) g.offer(this, this.kind === 'opa' ? '見る' : '話す');
  }
  interact(g) {
    g.talk(this);
  }
  draw(p) {
    const { x, y, face: f } = this,
      b = Math.sin(this.t * 1.8) * 0.04;
    if (this.kind === 'opa') {
      // 晶屑拾いのオパ: 大きな背負い籠の商人
      p.glow(x, y - 1.5, 3, K.gold, 0.2);
      p.quad(
        x - f * 1.2,
        y - 0.3,
        x - f * 1.35,
        y - 2.1 + b,
        x - f * 0.25,
        y - 2.3 + b,
        x - f * 0.1,
        y - 0.3,
        0.1,
        K.ink3,
        1,
        0.15,
      );
      for (let i = 0; i < 5; i++)
        p.shard(
          x - f * (0.4 + i * 0.2),
          y - 2 + b,
          x - f * (0.35 + i * 0.24),
          y - 2.55 - (i % 2) * 0.3 + b,
          0.13,
          prism(i * 0.21 + this.t * 0.03),
          1,
          0.4,
        );
      p.quad(x - 0.6, y, x - 0.32, y - 1.15 + b, x + 0.32, y - 1.15 + b, x + 0.6, y, 0.12, K.ink, 1.2, 0);
      p.circ(x + f * 0.08, y - 1.35 + b, 0.36, K.ink2, 1.2, 0);
      p.cap(x + f * 0.1, y - 1.38 + b, 0.05, x + f * 0.32, y - 1.38 + b, 0.05, K.gold, 0, 0);
      p.cap(x - f * 0.35, y - 1.66 + b, 0.07, x + f * 0.55, y - 1.6 + b, 0.05, K.ink, 1, 0);
    } else {
      // 灯守のリラ
      p.glow(x + f * 0.75, y - 1.6 + b, 2.2, K.cyan, 0.45);
      p.quad(x - 0.45, y, x - 0.16, y - 1.55 + b, x + 0.16, y - 1.55 + b, x + 0.45, y, 0.1, K.ink2, 1.2, 0.1);
      p.circ(x, y - 1.75 + b, 0.25, K.ink, 1.2, 0);
      p.shard(x - f * 0.05, y - 1.85 + b, x - f * 0.4, y - 2.4 + b, 0.12, K.ink2, 1, 0);
      p.circ(x + f * 0.12, y - 1.76 + b, 0.05, K.cyan, 0, 0);
      p.cap(x + f * 0.1, y - 1.2 + b, 0.05, x + f * 0.75, y - 1.95 + b, 0.04, K.ink, 1, 0);
      p.shard(x + f * 0.75, y - 1.35 + b, x + f * 0.75, y - 1.85 + b, 0.15, K.cyan, 1, 0.4);
    }
  }
}

/** 跳ね珊瑚。踏むだけで大きく跳ね上がる。 */
export class Bloom extends Ent {
  constructor(g, e) {
    super(g, e);
    this.sq = 0;
  }
  boing(g) {
    const p = g.p;
    p.vy = -MOVE.bloomV * (this.power || 1);
    p.ground = false;
    p.coyote = 0;
    p.jumping = false;
    p.launchT = 0;
    p.dashT = 0;
    p.y = Math.min(p.y, this.y - 0.5);
    p.refresh();
    this.sq = 1;
    g.sfx('bloom');
    g.fx.burst(this.x, this.y - 0.6, g.pal.accent, 12);
  }
  strike(b, dmg, dx, dy, id, g) {
    if (dy <= 0 || !overlap(b, box(this.x, this.y, 0.9, 0.8))) return null;
    this.boing(g);
    return null;
  }
  update(dt, g) {
    this.t += dt;
    this.sq = damp(this.sq, 0, 7, dt);
    const p = g.p;
    if (
      p.ride < 0 &&
      p.vy > 1 &&
      !p.dead &&
      overlap({ x0: p.x - 0.3, x1: p.x + 0.3, y0: p.y - 0.4, y1: p.y + 0.05 }, box(this.x, this.y, 0.95, 0.65))
    )
      this.boing(g);
  }
  draw(p, g) {
    const { x, y } = this,
      s = 1 - this.sq * 0.6 + Math.sin(this.t * 2) * 0.03,
      c = g.pal.accent;
    p.glow(x, y - 0.6, 1.9, c, 0.35 + this.sq * 0.4);
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI * (0.1 + (0.8 * i) / 6);
      p.shard(
        x,
        y,
        x + Math.cos(a) * 1.05,
        y + Math.sin(a) * 0.95 * s - 0.05,
        0.2,
        mix3(c, K.bone, 0.2 + 0.1 * (i % 2)),
        1,
        0.45,
      );
    }
    p.circ(x, y - 0.22 * s, 0.24, K.bone, 0.5, 0.2);
  }
}

/** 雫泡。下斬りで跳ねられ、しばらくすると戻る。 */
export class Bubble extends Ent {
  constructor(g, e) {
    super(g, e);
    this.off = 0;
  }
  strike(b, dmg, dx, dy, id, g) {
    if (this.off > 0 || !overlap(b, box(this.x, this.y + 0.6, 0.6, 1.2))) return null;
    this.off = 2.2;
    g.sfx('bubble');
    g.fx.burst(this.x, this.y, K.aqua, 14);
    return { hit: true, pogo: true, boost: 1.08 };
  }
  update(dt) {
    this.t += dt;
    if (this.off > 0) this.off -= dt;
  }
  draw(p) {
    const y = this.y + Math.sin(this.t * 1.7) * 0.1,
      k = this.off > 0 ? clamp(1 - this.off / 0.4, 0, 1) : 1;
    if (k <= 0) {
      p.ring(this.x, this.y, 0.5, 0.03, [...K.aqua, 0.25], 0.5);
      return;
    }
    p.glow(this.x, y, 1.3, K.aqua, 0.35 * k);
    p.circ(this.x, y, 0.55 * k, [0.45, 0.85, 1, 0.45], 1.6, 0.5);
    p.circ(this.x - 0.18, y - 0.2, 0.1 * k, [1, 1, 1, 0.9], 0, 0);
  }
}

/** 踏むと崩れる足場 */
export class Crumble extends Ent {
  constructor(g, e) {
    super(g, e);
    this.s = 0;
    g.grid.set(e.x, e.y, e.w, 1, T.ONEWAY);
  }
  on(px) {
    return px > this.x - 0.3 && px < this.x + this.w + 0.3;
  }
  update(dt, g) {
    this.t += dt;
    const p = g.p;
    if (this.s === 0) {
      if (p.ground && Math.abs(p.y - this.y) < 0.05 && this.on(p.x)) {
        this.s = 1;
        this.k = 0.5;
        g.sfx('crumble');
      }
    } else if ((this.k -= dt) <= 0) {
      if (this.s === 1) {
        this.s = 2;
        this.k = 2.2;
        g.grid.set(this.x, this.y, this.w, 1, T.AIR);
        for (let i = 0; i < this.w; i++) g.fx.shatter(this.x + i + 0.5, this.y + 0.2, g.pal.mid, 5);
      } else if (!(this.on(p.x) && p.y > this.y - 0.1 && p.y - p.h < this.y + 1)) {
        this.s = 0;
        g.grid.set(this.x, this.y, this.w, 1, T.ONEWAY);
      }
    }
  }
  draw(p, g) {
    if (this.s === 2) return;
    const j = this.s === 1 ? 0.07 : 0;
    for (let i = 0; i < this.w; i++) {
      const o = Math.sin(this.t * 60 + i * 4) * j,
        x = this.x + i;
      p.quad(
        x + 0.04,
        this.y + o,
        x + 0.96,
        this.y + o,
        x + 0.78,
        this.y + 0.42 + ((i * 13) % 5) * 0.06 + o,
        x + 0.2,
        this.y + 0.5 + o,
        0.05,
        mix3(g.pal.mid, K.bone, 0.25),
        1.2,
        0.5,
      );
    }
  }
}

/** 晶屑の鉱床 */
export class Deposit extends Ent {
  constructor(g, e) {
    super(g, e);
    this.hp = 3;
    this.sh = 0;
    if (g.save.flags['dep:' + e.id]) this.gone = true;
  }
  strike(b, dmg, dx, dy, id, g) {
    if (this.lastHit === id || !overlap(b, box(this.x, this.y, 0.8, 1.2))) return null;
    this.lastHit = id;
    this.hp--;
    this.sh = 0.2;
    g.sfx('crack');
    g.fx.shatter(this.x, this.y - 0.6, K.gold, 6);
    const n = this.n || 15;
    g.spill(this.x, this.y - 0.7, this.hp > 0 ? Math.floor(n / 4) : n - 2 * Math.floor(n / 4));
    if (this.hp <= 0) {
      this.gone = true;
      g.save.flags['dep:' + this.id] = 1;
    }
    return { clink: true, pogo: true };
  }
  update(dt) {
    this.t += dt;
    if (this.sh > 0) this.sh -= dt;
  }
  draw(p) {
    const r = new Rng(this.id),
      o = this.sh > 0 ? Math.sin(this.t * 80) * 0.05 : 0;
    p.glow(this.x, this.y - 0.5, 1.4, K.gold, 0.25);
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i - 2) * 0.42 + r.range(-0.1, 0.1),
        l = r.range(0.7, 1.25);
      p.shard(
        this.x + (i - 2) * 0.16 + o,
        this.y + 0.05,
        this.x + Math.cos(a) * l + o,
        this.y + Math.sin(a) * l,
        0.17,
        mix3(K.gold, K.bone, r.next() * 0.5),
        1,
        0.5,
      );
    }
  }
}

/** 闇の部屋で灯す晶灯 */
export class Lamp extends Ent {
  constructor(g, e) {
    super(g, e);
    this.k = e.lit ? 1 : 0;
    this.on = !!e.lit;
  }
  strike(b, dmg, dx, dy, id, g) {
    if (this.lastHit === id || !overlap(b, box(this.x, this.y, 0.55, 1.6))) return null;
    this.lastHit = id;
    if (!this.on) {
      this.on = true;
      g.sfx('lamp');
      g.fx.burst(this.x, this.y - 1.1, K.gold, 14);
    }
    return { hit: true, pogo: true };
  }
  update(dt, g) {
    this.t += dt;
    this.k = damp(this.k, this.on ? 1 : 0.12, 4, dt);
    g.light(this.x, this.y - 1.1, 7.5 * this.k + 1.2, 0.95 * this.k + 0.15);
  }
  draw(p) {
    p.cap(this.x, this.y, 0.12, this.x, this.y - 0.8, 0.06, K.ink2, 1, 0);
    p.glow(this.x, this.y - 1.15, 2.6, K.gold, 0.55 * this.k);
    p.shard(this.x, this.y - 0.7, this.x, this.y - 1.6, 0.27, mix3(K.ink3, K.gold, 0.2 + 0.8 * this.k), 1, 0.25);
  }
}

/** 下を通ると落ちてくる鍾乳石 */
export class Stalactite extends Ent {
  constructor(g, e) {
    super(g, e);
    this.s = 0;
    this.vy = 0;
    this.y0 = e.y;
    this.k = 0;
  }
  strike(b, dmg, dx, dy, id, g) {
    if (this.s > 1 || !overlap(b, box(this.x, this.y + 1.5, 0.45, 1.5))) return null;
    this.fall(g);
    return { clink: true };
  }
  fall(g) {
    if (this.s === 0) {
      this.s = 1;
      this.k = 0.34;
      g.sfx('crumble');
    }
  }
  update(dt, g) {
    this.t += dt;
    const p = g.p;
    if (
      this.s === 0 &&
      Math.abs(p.x - this.x) < 1.5 &&
      p.y > this.y &&
      p.y - this.y < 15 &&
      g.grid.lineFree(this.x, this.y + 1.7, this.x, p.y - 0.5)
    )
      this.fall(g);
    else if (this.s === 1 && (this.k -= dt) <= 0) this.s = 2;
    else if (this.s === 2) {
      this.vy = Math.min(this.vy + 46 * dt, 20);
      this.y += this.vy * dt;
      if (overlap(p.hurtbox(), box(this.x, this.y + 1.5, 0.3, 1.2))) p.hurt(1, this.x, g);
      g.foes.forEach((f) => {
        if (f.hp > 0 && !f.boss && overlap(f.box(), box(this.x, this.y + 1.5, 0.4, 1.2))) f.take(18, 0, 1, g);
      });
      if (g.grid.solid(this.x, this.y + 1.5)) {
        this.s = 3;
        this.k = 5;
        g.fx.shatter(this.x, this.y + 1, g.pal.mid, 14);
        g.sfx('shatter');
        g.shake(0.1);
      }
    } else if (this.s === 3 && (this.k -= dt) <= 0) {
      this.s = 0;
      this.y = this.y0;
      this.vy = 0;
      this.grow = 0;
    }
    this.grow = Math.min(1, (this.grow ?? 1) + dt * 1.5);
  }
  draw(p, g) {
    if (this.s === 3) return;
    const o = this.s === 1 ? Math.sin(this.t * 80) * 0.06 : 0,
      y = this.y,
      l = 1.5 * this.grow;
    p.tri(this.x - 0.42 + o, y, this.x + 0.42 + o, y, this.x + o, y + l, 0.03, mix3(g.pal.mid, K.bone, 0.2), 1.2, 0.5);
    p.circ(this.x + o, y + l - 0.08, 0.07, this.s ? K.foe : K.cyan, 0, 0);
    if (this.s === 1) p.glow(this.x, y + 1, 1, K.foe, 0.5);
  }
}

/** 敵が落とす晶屑 */
export class Drop {
  constructor(x, y, v) {
    const a = -Math.PI * (0.15 + Math.random() * 0.7),
      s = 4 + Math.random() * 7;
    this.x = x;
    this.y = y;
    this.vx = Math.cos(a) * s;
    this.vy = Math.sin(a) * s;
    this.v = v;
    this.hw = 0.12;
    this.h = 0.24;
    this.t = 0;
    this.life = 14;
    this.hue = Math.random();
    this.gone = false;
  }
  update(dt, g) {
    this.t += dt;
    this.life -= dt;
    const p = g.p,
      dx = p.x - this.x,
      dy = p.y - 0.8 - this.y,
      d = hypot(dx, dy) || 1;
    if (this.t > 0.45 && d < 3.4 && !p.dead) {
      this.vx = damp(this.vx, (dx / d) * 15, 9, dt);
      this.vy = damp(this.vy, (dy / d) * 15, 9, dt);
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      if (d < 0.7) {
        this.gone = true;
        g.save.shards += this.v;
        g.sfx('shard');
        g.ui.shards();
      }
      return;
    }
    this.vy = Math.min(this.vy + 38 * dt, 16);
    if (moveX(g.grid, this, this.vx * dt)) this.vx *= -0.5;
    const vy = this.vy;
    if (moveY(g.grid, this, this.vy * dt)) {
      this.vy = vy > 4 ? -vy * 0.45 : 0;
      this.vx *= vy > 1 ? 0.6 : 0.9;
    }
    if (this.life <= 0 || this.y > g.room.H + 2) this.gone = true;
  }
  draw(p) {
    if (this.life < 3 && Math.sin(this.t * 22) > 0.3) return;
    const r = this.v > 4 ? 0.26 : 0.17,
      a = this.t * 3 * (Math.abs(this.vx) > 0.5 ? 2 : 0.4) + this.hue * 6;
    p.glow(this.x, this.y - 0.14, r * 3, K.gold, 0.3);
    p.shard(
      this.x + Math.cos(a) * r,
      this.y - 0.14 + Math.sin(a) * r,
      this.x - Math.cos(a) * r,
      this.y - 0.14 - Math.sin(a) * r,
      r * 0.6,
      prism(this.hue),
      1,
      0.3,
    );
  }
}

/** 弾。mine なら旅人のもの。 */
export class Shot {
  constructor(o) {
    this.x = 0;
    this.y = 0;
    this.v = 8;
    this.a = 0;
    this.g = 0;
    this.r = 0.26;
    this.life = 5;
    this.dmg = 1;
    this.t = 0;
    this.kind = 'orb';
    this.gone = false;
    this.id = ++Shot.n;
    this.pierce = true;
    Object.assign(this, o);
    if (o.vx === undefined) {
      this.vx = Math.cos(this.a) * this.v;
      this.vy = Math.sin(this.a) * this.v;
    }
  }
  update(dt, g) {
    this.t += dt;
    this.life -= dt;
    if (this.delay > 0) {
      this.delay -= dt;
      if (this.delay <= 0 && this.aim) {
        const a = Math.atan2(g.p.y - 0.8 - this.y, g.p.x - this.x);
        this.a = a;
        this.vx = Math.cos(a) * this.v;
        this.vy = Math.sin(a) * this.v;
        g.sfx('swordFly');
      } else if (this.delay <= 0) g.sfx('swordFly');
      else if (this.aim) this.a = Math.atan2(g.p.y - 0.8 - this.y, g.p.x - this.x);
      return;
    }
    if (this.homing) {
      const a = Math.atan2(g.p.y - 0.8 - this.y, g.p.x - this.x),
        c = Math.atan2(this.vy, this.vx);
      let d = a - c;
      while (d > Math.PI) d -= TAU;
      while (d < -Math.PI) d += TAU;
      const n = c + clamp(d, -this.homing * dt, this.homing * dt),
        s = hypot(this.vx, this.vy);
      this.vx = Math.cos(n) * s;
      this.vy = Math.sin(n) * s;
    }
    if (this.back) this.vx += this.back * dt;
    if (this.vmax) this.vx = approach(this.vx, Math.sign(this.vx) * this.vmax, 22 * dt); // 地を這う波は、出だしが遅い
    this.vy += this.g * dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    if (this.vx || this.vy) this.dirA = Math.atan2(this.vy, this.vx);
    const solid = !this.ghost && g.grid.solid(this.x, this.kind === 'wave' ? this.y - 0.6 : this.y);
    if (this.mine) {
      const b = { x0: this.x - 0.6, x1: this.x + 0.6, y0: this.y - 0.4, y1: this.y + 0.4 };
      const r = g.strike(b, this.dmg, Math.sign(this.vx), 0, 'shot' + this.id, true);
      if (r && r.reflect) {
        this.vx *= -1;
        this.a = Math.PI - this.a;
        this.mine = false;
        this.dmg = 1;
        this.v = 14;
        g.sfx('clink');
      }
      if (Math.random() < 0.7) g.fx.spark(this.x, this.y, prism(this.t * 3));
    } else {
      const hb = g.p.hurtbox();
      const h2 =
        this.kind === 'wave'
          ? { x0: this.x - 0.4, x1: this.x + 0.4, y0: this.y - (this.tall || 1.3), y1: this.y }
          : { x0: this.x - this.r, x1: this.x + this.r, y0: this.y - this.r, y1: this.y + this.r };
      if (overlap(hb, h2)) {
        if (g.p.hurt(this.dmg, this.x - this.vx, g) && this.kind !== 'wave') this.gone = true;
      }
      if (this.kind === 'wave' && !g.grid.floor(this.x, this.y + 0.2)) this.gone = true;
    }
    if (solid || this.life <= 0) {
      this.gone = true;
      if (solid) {
        g.fx.shatter(this.x, this.y, this.mine ? K.gold : K.foe, 6);
        if (this.kind === 'arc' || this.kind === 'sword') g.sfx('plip');
      }
    }
  }
  strike(b, dmg, dx, dy, id, g) {
    // 一部の弾は斬って消せる
    if (this.mine || this.hard || this.kind === 'wave' || this.gone) return null;
    if (!overlap(b, { x0: this.x - this.r, x1: this.x + this.r, y0: this.y - this.r, y1: this.y + this.r }))
      return null;
    this.gone = true;
    g.fx.shatter(this.x, this.y, K.foe, 8);
    g.sfx('clink');
    return { pogo: true, light: 0.3 };
  }
  draw(p) {
    const { x, y } = this,
      a = this.dirA ?? this.a;
    if (this.mine) {
      p.glow(x, y, 1.6, K.gold, 0.7);
      p.shard(
        x - Math.cos(a) * 1.3,
        y - Math.sin(a) * 1.3,
        x + Math.cos(a) * 0.8,
        y + Math.sin(a) * 0.8,
        0.24,
        K.bone,
        0,
        0.8,
      );
    } else if (this.kind === 'wave') {
      const h = this.tall || 1.3,
        s = Math.sign(this.vx) || 1;
      p.glow(x, y - h * 0.4, 1.4, K.foe, 0.5);
      for (let i = 0; i < 3; i++)
        p.shard(
          x - s * i * 0.32,
          y + 0.1,
          x - s * i * 0.32 + s * 0.22,
          y - h * (1 - i * 0.27),
          0.22,
          mix3(K.foe, K.foeHot, 0.6 - i * 0.2),
          0.6,
          0.15,
        );
    } else if (this.kind === 'sword') {
      const k = clamp(this.t * 5, 0, 1),
        l = 0.95 * k;
      p.glow(x, y, 1.2, K.foe, 0.5);
      if (this.delay > 0)
        p.cap(x, y, 0.025, x + Math.cos(this.a) * 14, y + Math.sin(this.a) * 14, 0.01, [...K.foe, 0.28], 0, 0);
      const q = this.delay > 0 ? this.a : a;
      p.shard(x - Math.cos(q) * l, y - Math.sin(q) * l, x + Math.cos(q) * l, y + Math.sin(q) * l, 0.22, K.foe, 1, 0.1);
      p.shard(
        x - Math.cos(q) * l * 0.6,
        y - Math.sin(q) * l * 0.6,
        x + Math.cos(q) * l * 0.75,
        y + Math.sin(q) * l * 0.75,
        0.08,
        K.white,
        0,
        0,
      );
    } else {
      p.glow(x, y, this.r * 4, K.foe, 0.6);
      p.circ(x, y, this.r, K.foe, 0.6, 0.1);
      p.circ(x, y, this.r * 0.5, K.white, 0, 0);
    }
  }
}
Shot.n = 0;

/** 予告してから当たり判定が出る領域 (光柱・根など) */
export class Zone {
  constructor(o) {
    this.warn = 0.7;
    this.on = 0.35;
    this.dmg = 1;
    this.t = 0;
    this.kind = 'pillar';
    this.gone = false;
    Object.assign(this, o);
  }
  update(dt, g) {
    const was = this.t;
    this.t += dt;
    if (was < this.warn && this.t >= this.warn) {
      g.sfx(this.kind === 'root' ? 'root' : 'pillar');
      g.shake(0.12);
      if (this.kind === 'root') g.fx.shatter(this.x0 + (this.x1 - this.x0) / 2, this.y1 - 0.3, K.foe, 6);
    }
    const k = this.t - this.warn;
    if (
      k > 0.03 &&
      k < this.on &&
      overlap(g.p.hurtbox(), { x0: this.x0 + 0.12, x1: this.x1 - 0.12, y0: this.y0 + 0.1, y1: this.y1 })
    )
      g.p.hurt(this.dmg, (this.x0 + this.x1) / 2, g);
    if (k > this.on + 0.25) this.gone = true;
  }
  draw(p) {
    const cx = (this.x0 + this.x1) / 2,
      w = this.x1 - this.x0,
      h = this.y1 - this.y0,
      k = this.t - this.warn;
    if (k < 0) {
      const f = clamp(this.t / this.warn, 0, 1),
        b = 0.16 + 0.2 * f + (f > 0.7 ? 0.15 * Math.sin(this.t * 50) : 0);
      if (this.kind === 'root') {
        p.glow(cx, this.y1, w * 1.4, K.foe, b * 2);
        for (let i = 0; i < 3; i++)
          p.shard(
            cx + (i - 1) * w * 0.28,
            this.y1 + 0.1,
            cx + (i - 1) * w * 0.28,
            this.y1 - 0.25 - f * 0.3,
            0.1,
            K.foe,
            0,
            0,
          );
      } else
        p.quad(this.x0, this.y0, this.x1, this.y0, this.x1, this.y1, this.x0, this.y1, 0, [...K.foe, b * 0.7], 0, 0);
      p.cap(this.x0, this.y1, 0.03, this.x1, this.y1, 0.03, [...K.foeHot, 0.8], 0, 0);
      return;
    }
    const a = k < this.on ? 1 : clamp(1 - (k - this.on) / 0.25, 0, 1),
      rise = clamp(k / 0.06, 0, 1);
    if (this.kind === 'root') {
      const hh = h * rise * (0.4 + 0.6 * a);
      p.glow(cx, this.y1 - h * 0.4, h * 0.8, K.foe, 0.4 * a);
      for (let i = 0; i < 4; i++) {
        const o = (i - 1.5) / 4;
        p.shard(
          cx + o * w,
          this.y1 + 0.3,
          cx + o * w * 1.3 + Math.sin(i * 5) * 0.15,
          this.y1 - hh * (0.75 + 0.25 * Math.cos(i * 2.4)),
          0.24,
          mix3(K.ink3, K.foe, 0.35),
          1.3,
          0.2,
        );
      }
    } else {
      p.quad(
        this.x0,
        this.y0,
        this.x1,
        this.y0,
        this.x1,
        this.y1,
        this.x0,
        this.y1,
        0.05,
        [...K.foe, 0.55 * a],
        0,
        0.35,
      );
      const s = w * 0.28;
      p.quad(cx - s, this.y0, cx + s, this.y0, cx + s, this.y1, cx - s, this.y1, 0.05, [1, 0.95, 0.9, a], 0, 0);
      p.glow(cx, this.y1, w * 1.8, K.foeHot, 0.7 * a);
    }
  }
}
