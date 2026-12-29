import { Foe } from './foes.js';
import { Zone } from './entities.js';
import { overlap, clamp, damp, approach, sign, TAU, lerp } from '../core/util.js';
import { K, mix3, prism, FRAG_COL } from './colors.js';

const INK = K.ink,
  INK2 = K.ink2;

class Boss extends Foe {
  constructor(g, e, o) {
    super(g, e, { boss: true, weight: 999, value: 60, bodyScale: 0.86, ...o });
    this.A = e.arenaRect; // {x0,x1,floor,top}
    this.asleep = false;
    this.dying = 0;
    this.last = '';
    this.phase = 1;
    this.contact = false;
    this.act = false;
    this.set('intro', 1.6);
  }
  update(dt, g) {
    if (this.dying > 0) {
      this.t += dt;
      this.dying -= dt;
      this.flash = 0.3 + 0.3 * Math.sin(this.t * 40);
      if (Math.random() < dt * 16) {
        g.fx.burst(
          this.x + (Math.random() - 0.5) * this.hw * 2,
          this.cy + (Math.random() - 0.5) * this.h,
          prism(Math.random()),
          8,
        );
        g.sfx('crack');
      }
      g.shake(0.12);
      if (this.dying <= 0) {
        this.gone = true;
        g.fx.death(this.x, this.cy, 4);
        g.flash(0.8);
        g.shake(0.8);
        g.sfx('bossDown');
        g.bossDown(this);
      }
      return;
    }
    super.update(dt, g);
  }
  take(dmg, dx, dy, g) {
    if (this.st === 'intro') return;
    super.take(dmg, 0, 0, g);
    g.ui.boss(this.hp / this.maxHp);
  }
  die(g) {
    this.hp = 0;
    if (this.dying) return;
    this.dying = 1.9;
    this.contact = false;
    g.shots.length = 0;
    g.zones.length = 0;
    g.slow(0.25, 1.1);
    g.sfx('bossBreak');
    g.bossDying();
  }
  /** 同じ技が続かないように選ぶ */
  choose(list) {
    const c = list.filter((n) => n !== this.last);
    this.last = c[Math.floor(Math.random() * c.length)];
    return this.last;
  }
  pillar(g, x, w = 1.5, warn = 0.7, kind = 'pillar', h) {
    g.zones.push(
      new Zone({ x0: x - w / 2, x1: x + w / 2, y0: h ? this.A.floor - h : this.A.top, y1: this.A.floor, warn, kind }),
    );
  }
  waves(g, v = 9, tall = 1.3) {
    for (const s of [-1, 1])
      g.addShot({
        kind: 'wave',
        x: this.x + s * this.hw,
        y: this.A.floor,
        vx: s * v * 0.25,
        vy: 0,
        vmax: v,
        life: 4,
        tall,
      });
  }
}

/** 珊瑚守: 跳んで潰し、角で突進する。壁に激突させれば隙ができる。 */
export class CoralWarden extends Boss {
  constructor(g, e) {
    super(g, e, { hw: 1.35, h: 2.4, bodyScale: 0.72, hp: 110, gv: 48 });
    this.name = '珊瑚守 コラリア';
    this.en = 'THE CORAL WARDEN';
    this.frag = 'red';
    this.ln = 0;
  }
  think(dt, g) {
    const dx = this.dx(g),
      P2 = this.hp < this.maxHp * 0.5,
      q = P2 ? 0.78 : 1,
      S = this.st;
    this.contact = !['intro', 'stun', 'rest'].includes(S);
    if (S === 'intro') {
      if (this.k <= 0) this.set('idle', 0.5);
    } else if (S === 'idle') {
      this.vx = approach(this.vx, 0, 30 * dt);
      this.face = sign(dx);
      if (this.k <= 0) {
        const n = this.choose(['hop', 'charge', 'spit']);
        if (n === 'hop') {
          this.hops = P2 ? 2 : 1;
          this.set('hopw', 0.42 * q);
        } else if (n === 'charge') {
          this.set('chw', 0.78 * q);
          g.sfx('roar');
        } else {
          this.set('spw', 0.5 * q);
          this.n = P2 ? 3 : 2;
        }
      }
    } else if (S === 'hopw') {
      this.vx = 0;
      if (this.k <= 0) {
        this.set('hop');
        this.vy = -19.5;
        this.vx = clamp(dx * 1.12, -9, 9);
        this.ground = false;
        g.sfx('jump');
      }
    } else if (S === 'hop') {
      if (this.ground) {
        this.vx = 0;
        g.shake(0.45);
        g.sfx('slam');
        g.fx.land(this, 22);
        this.hops--;
        if (P2 || this.hops === 0) this.waves(g, P2 ? 10 : 8.5, 1.1);
        if (this.hops > 0) this.set('hopw', 0.5 * q);
        else this.set('rest', 0.85 * q);
        this.face = sign(dx);
      }
    } else if (S === 'chw') {
      this.vx = approach(this.vx, -this.face * 1.4, 12 * dt);
      if (this.k <= 0) {
        this.set('ch', 3);
        g.sfx('charge');
      }
    } else if (S === 'ch') {
      this.vx = approach(this.vx, this.face * (P2 ? 15 : 12.5), 45 * dt);
      g.fx.dust(this.x - this.face, this.y, dt * 2);
      if (this.wallHit) {
        this.set('stun', P2 ? 1.15 : 1.5);
        this.vx = -this.face * 5;
        this.vy = -7;
        g.shake(0.7);
        g.sfx('slam');
        const n = P2 ? 5 : 3;
        for (let i = 0; i < n; i++)
          g.addShot({
            kind: 'arc',
            x: lerp(this.A.x0 + 1.5, this.A.x1 - 1.5, (i + Math.random()) / n),
            y: this.A.top + 0.6,
            vx: 0,
            vy: 0,
            g: 16,
            r: 0.34,
            delay: 0.35 + Math.random() * 0.5,
          });
      }
    } else if (S === 'stun') {
      this.vx = approach(this.vx, 0, 14 * dt);
      if (this.k <= 0) this.set('idle', 0.3);
    } else if (S === 'spw') {
      this.vx = 0;
      this.face = sign(dx);
      if (this.k <= 0) {
        const n = 3,
          T = 0.95;
        for (let i = 0; i < n; i++) {
          const tx = dx + (i - 1) * 2.7;
          g.addShot({
            kind: 'arc',
            x: this.x + this.face * 0.8,
            y: this.y - 2.2,
            vx: tx / T,
            vy: (1.4 - (18 * T * T) / 2) / T,
            g: 18,
            r: 0.32,
          });
        }
        g.sfx('spit');
        this.n--;
        if (this.n > 0) this.set('spw', 0.55 * q);
        else this.set('rest', 0.7 * q);
      }
    } else if (S === 'rest') {
      this.vx = approach(this.vx, 0, 30 * dt);
      if (this.k <= 0) this.set('idle', 0.18);
    }
  }
  draw(p, g) {
    const { x, y, face: f, st } = this,
      ac = g.pal.accent;
    const sq = st === 'hopw' ? 0.78 : st === 'hop' ? 1.12 : st === 'chw' ? 0.9 : 1 + Math.sin(this.t * 2.4) * 0.02;
    this.ln = damp(this.ln, st === 'ch' ? 0.5 : st === 'chw' ? -0.3 : st === 'stun' ? -0.25 : 0, 10, 0.016);
    const by = y - 1.15 * sq,
      run = st === 'ch' ? 22 : 3,
      am = st === 'ch' ? 0.35 : 0.06;
    p.glow(x, by, 3.6, st === 'chw' || st === 'hopw' ? K.foe : ac, 0.25);
    for (let i = 0; i < 4; i++) {
      const lx = x + (i - 1.5) * 0.72,
        a = Math.sin(this.t * run + i * 1.7) * am;
      p.cap(lx, by + 0.2, 0.32, lx + a, y - 0.12, 0.2, INK, 1, 0);
      p.shard(lx + a, y - 0.1, lx + a + f * 0.3, y, 0.1, K.rose, 1, 0.2);
    }
    p.cap(x - 0.75, by, 0.85 * sq, x + 0.75, by - 0.05, 0.9 * sq, INK, 1.6, 0.05);
    for (let i = 0; i < 9; i++) {
      const u = i / 8,
        bx = x - 1.2 + u * 2.3,
        h = 0.7 + Math.sin(u * 3.1) * 0.8 + (i % 2) * 0.25;
      p.shard(
        bx,
        by - 0.4,
        bx - f * 0.35 + Math.sin(this.t * 1.6 + i) * 0.04,
        by - 0.5 - h,
        0.2,
        mix3(mix3(INK2, ac, 0.45), prism(u * 0.6 + this.t * 0.03), 0.35),
        1.5,
        0.4,
      );
    }
    const hx = x + f * (1.35 + this.ln * 0.5),
      hy = by + 0.05 + this.ln * 0.5;
    p.circ(hx, hy, 0.55, INK, 1.5, 0);
    for (const s of [0, 1]) {
      const ox = hx + f * (0.05 - s * 0.35),
        a = -0.65 + this.ln * 0.7;
      let px = ox,
        py = hy - 0.35,
        an = -Math.PI / 2 + f * (0.9 + a);
      for (let i = 0; i < 4; i++) {
        const nx = px + Math.cos(an) * 0.42,
          ny = py + Math.sin(an) * 0.42;
        p.cap(px, py, 0.13 - i * 0.025, nx, ny, 0.105 - i * 0.025, mix3(ac, K.bone, 0.25 + i * 0.15), 1.4, 0.35);
        if (i > 0)
          p.shard(
            px,
            py,
            px + Math.cos(an - f * 1.1) * 0.45,
            py + Math.sin(an - f * 1.1) * 0.45,
            0.07,
            mix3(ac, K.bone, 0.4),
            1,
            0.35,
          );
        px = nx;
        py = ny;
        an += f * 0.22;
      }
    }
    const e = st === 'stun' ? 0.05 : 0.11;
    p.glow(hx + f * 0.25, hy - 0.05, 0.9, K.foe, 0.7);
    p.circ(hx + f * 0.27, hy - 0.08, e, K.foeHot, 0, 0);
    p.circ(hx + f * 0.02, hy - 0.16, e * 0.7, K.foeHot, 0, 0);
    if (st === 'stun')
      for (let i = 0; i < 3; i++) {
        const a = this.t * 4 + (i * TAU) / 3;
        p.shard(
          hx + Math.cos(a) * 0.8 - 0.1,
          hy - 1 + Math.sin(a) * 0.2,
          hx + Math.cos(a) * 0.8 + 0.1,
          hy - 1 + Math.sin(a) * 0.2,
          0.09,
          K.gold,
          0,
          0.3,
        );
      }
  }
}

/** 滴主: 天井を漂い、雨を降らせ、触腕ごと落ちてくる */
export class DripLord extends Boss {
  constructor(g, e) {
    super(g, e, { hw: 1.25, h: 2.1, hp: 155, grav: false, noclip: true });
    this.name = '滴主 ナイアド';
    this.en = 'THE DRIP SOVEREIGN';
    this.frag = 'blue';
    this.tx = this.x;
    this.ty = this.y;
    this.sq = 0;
  }
  go(tx, ty, k, dt) {
    this.vx = damp(this.vx, (tx - this.x) * k, 6, dt);
    this.vy = damp(this.vy, (ty - this.y) * k, 6, dt);
  }
  think(dt, g) {
    const A = this.A,
      P2 = this.hp < this.maxHp * 0.5,
      q = P2 ? 0.8 : 1,
      S = this.st,
      hover = A.floor - 4.3;
    this.contact = S !== 'intro' && S !== 'sit';
    this.sq = damp(this.sq, 0, 5, dt);
    if (S === 'intro') {
      this.go(this.x, hover, 1.5, dt);
      if (this.k <= 0) this.set('drift', 1);
    } else if (S === 'drift') {
      this.go(
        clamp(g.p.x + Math.sin(this.t * 0.9) * 4, A.x0 + 2, A.x1 - 2),
        hover + Math.sin(this.t * 1.7) * 0.6,
        1.6,
        dt,
      );
      if (this.k <= 0) {
        const n = this.choose(['rain', 'dive', 'ring', 'bolts']);
        this.n = 0;
        if (n === 'rain') this.set('rain', 0.5);
        else if (n === 'dive') this.set('divew', 0.6 * q);
        else if (n === 'ring') this.set('ringw', 0.65 * q);
        else this.set('bolts', 0.3);
      }
    } else if (S === 'rain') {
      this.go((A.x0 + A.x1) / 2, A.top + 3.4, 1.8, dt);
      if (this.k <= 0) {
        const cols = Math.floor((A.x1 - A.x0) / 1.9),
          gap = clamp(Math.floor((g.p.x - A.x0) / 1.9 + (Math.random() * 5 - 2.5)), 1, cols - 2);
        for (let i = 0; i < cols; i++)
          if (Math.abs(i - gap) > (P2 ? 0.6 : 1.1) && (i + this.n) % 2 === 0)
            g.addShot({
              kind: 'arc',
              x: A.x0 + (i + 0.5) * 1.9,
              y: A.top + 0.4,
              vx: 0,
              vy: 2,
              g: 13,
              r: 0.24,
              delay: 0.32 + Math.random() * 0.12,
            });
        g.sfx('spit');
        this.sq = 0.5;
        this.n++;
        if (this.n >= (P2 ? 6 : 4)) this.set('drift', 0.9 * q);
        else this.k = 0.55 * q;
      }
    } else if (S === 'divew') {
      this.go(g.p.x, A.floor - 6.4, 5, dt);
      if (this.k <= 0) {
        this.set('dive', 1);
        this.vx = 0;
        this.vy = 4;
        g.sfx('charge');
      }
    } else if (S === 'dive') {
      this.vx = damp(this.vx, 0, 12, dt);
      this.vy = Math.min(this.vy + 85 * dt, 24);
      if (this.y >= A.floor) {
        this.y = A.floor;
        this.vy = 0;
        this.sq = 1;
        g.shake(0.45);
        g.sfx('slam');
        g.fx.land(this, 22);
        this.waves(g, P2 ? 10 : 8, 1.2);
        this.dives = (this.dives || 0) + 1;
        this.set('sit', P2 && this.dives % 2 ? 0.5 : 1.35);
        this.again = P2 && this.dives % 2;
      }
    } else if (S === 'sit') {
      this.vx = this.vy = 0;
      if (this.k <= 0) this.again ? this.set('divew', 0.5) : this.set('drift', 0.8 * q);
    } else if (S === 'ringw') {
      this.go((A.x0 + A.x1) / 2 + sign(-this.dx(g)) * 2, hover - 0.4, 2.4, dt);
      if (this.k <= 0) {
        const n = P2 ? 12 : 9,
          o = Math.random() * TAU;
        for (let i = 0; i < n; i++)
          g.addShot({ x: this.x, y: this.cy, a: o + (i * TAU) / n, v: 5.4, r: 0.24, life: 4 });
        g.sfx('cast');
        this.sq = 1;
        this.n++;
        if (this.n >= (P2 ? 3 : 2)) this.set('drift', 1.1 * q);
        else this.k = 0.65;
      }
    } else if (S === 'bolts') {
      this.go(g.p.x > (A.x0 + A.x1) / 2 ? A.x0 + 3 : A.x1 - 3, hover - 0.3, 2, dt);
      if (this.k <= 0) {
        this.pillar(g, clamp(g.p.x + g.p.vx * 0.22, A.x0 + 1, A.x1 - 1), 1.6, 0.62 * q);
        this.n++;
        if (this.n >= (P2 ? 6 : 4)) this.set('drift', 1.3 * q);
        else this.k = 0.44 * q;
      }
    }
  }
  draw(p) {
    const { x } = this,
      y = this.cy - 0.3,
      s = 1 + this.sq * 0.25 + Math.sin(this.t * 2.6) * 0.04,
      h = 1 - this.sq * 0.25;
    p.glow(x, y, 4, K.aqua, 0.4);
    for (let i = 0; i < 8; i++) {
      const u = (i - 3.5) / 3.5;
      let px = x + u * 0.95 * s,
        py = y + 0.35;
      const L = this.st === 'sit' ? 0.12 : 0.36;
      for (let j = 0; j < 5; j++) {
        const nx = px + Math.sin(this.t * 2.3 + i * 0.9 + j * 0.7) * 0.13 - this.vx * 0.018 * j + u * 0.05,
          ny = py + L;
        p.cap(
          px,
          py,
          0.11 - j * 0.018,
          nx,
          ny,
          0.09 - j * 0.018,
          mix3(INK2, mix3(K.aqua, prism(i / 8 + this.t * 0.05), 0.4), 0.3 + j * 0.14),
          1,
          0.3,
        );
        px = nx;
        py = ny;
      }
      p.glow(px, py, 0.35, K.cyan, 0.5);
    }
    p.cap(x - 0.55 * s, y, 0.85 * h, x + 0.55 * s, y, 0.85 * h, [0.12, 0.13, 0.3, 0.96], 1.8, 0.25);
    for (let i = 0; i < 7; i++) {
      const u = (i - 3) / 3;
      p.shard(
        x + u * 0.95 * s,
        y - 0.45 * h,
        x + u * 1.35 * s,
        y - (1.35 - Math.abs(u) * 0.55) * h,
        0.17,
        mix3(K.aqua, prism(i / 7 + this.t * 0.04), 0.5),
        1.4,
        0.4,
      );
    }
    p.arc(x, y - 0.1, 1.05 * s, 0.35, Math.PI - 0.35, 0.1, [...K.cyan, 0.8], 0.6);
    p.glow(x, y + 0.05, 1.3, K.foe, 0.6);
    p.shard(x - 0.42, y + 0.05, x + 0.42, y + 0.05, 0.2, K.foeHot, 0, 0);
    p.circ(x + clamp(this.face * 0.12, -0.1, 0.1), y + 0.05, 0.11, K.foe, 0, 0);
  }
}

/** 鏡像: 一度だけ斬りかかって消える幻 */
class Phantom {
  constructor(k, x, y, f, wait, v) {
    this.x = x;
    this.y = y;
    this.face = f;
    this.t = 0;
    this.wait = wait;
    this.v = v;
    this.gone = false;
    this.k = k;
    this.life = 0.5;
  }
  update(dt, g) {
    this.t += dt;
    if (this.t < this.wait) return;
    if (!this.go) {
      this.go = true;
      g.sfx('charge');
    }
    this.life -= dt;
    this.x += this.face * this.v * dt;
    if (overlap(g.p.hurtbox(), { x0: this.x - 0.6, x1: this.x + 0.6, y0: this.y - 1.6, y1: this.y }))
      g.p.hurt(1, this.x, g);
    if (this.life <= 0) {
      this.gone = true;
      g.fx.burst(this.x, this.y - 0.9, K.violet, 14);
    }
  }
  draw(p) {
    const a = this.t < this.wait ? clamp(this.t / this.wait, 0, 1) * 0.75 : 0.9;
    drawKnight(p, { x: this.x, y: this.y, face: this.face, t: this.t, st: this.t < this.wait ? 'dw' : 'dash', a });
  }
}

function drawKnight(p, o) {
  const { x, y, face: f, t, st, a = 1 } = o,
    C = (c) => [c[0], c[1], c[2], a],
    ph = a < 1;
  const ink = ph ? mix3(INK, K.violet, 0.45) : INK,
    ln = st === 'dash' ? 0.5 : st === 'dw' ? -0.2 : st === 'rest' ? 0.12 : 0,
    air = st === 'leap' || st === 'dive' || st === 'hang';
  const b = air ? 0 : Math.sin(t * 2) * 0.03;
  p.glow(x, y - 1, 2.4, K.violet, 0.25 * a);
  // 裾の長い外套
  for (let i = 0; i < 4; i++) {
    const w = Math.sin(t * 5 + i) * 0.08;
    p.shard(
      x - f * (0.1 + i * 0.13),
      y - 1.35 + b,
      x - f * (0.35 + i * 0.28 + ln * 1.5) + w,
      y - 0.1 - i * 0.12 - Math.abs(ln) * 0.5,
      0.2,
      C(mix3(ink, prism(0.7 + i * 0.07), 0.16 + (ph ? 0.3 : 0))),
      1.3,
      0.3,
    );
  }
  p.cap(x - 0.08 * f, y - 0.8, 0.11, x - f * (0.18 + Math.abs(ln) * 0.6), y - (air ? 0.2 : 0), 0.06, C(ink), 1, 0);
  p.cap(x + 0.1 * f, y - 0.8, 0.11, x + f * (0.24 + Math.abs(ln) * 0.3), y - (air ? 0.35 : 0), 0.06, C(ink), 1, 0);
  p.quad(
    x - 0.25,
    y - 0.7,
    x - 0.27 + f * ln,
    y - 1.55 + b,
    x + 0.27 + f * ln,
    y - 1.55 + b,
    x + 0.25,
    y - 0.7,
    0.08,
    C(ink),
    1.6,
    0.05,
  );
  const hx = x + f * (0.06 + ln),
    hy = y - 1.8 + b;
  p.circ(hx, hy, 0.22, C(ink), 1.6, 0);
  p.shard(
    hx - f * 0.02,
    hy - 0.38,
    hx + f * 0.12,
    hy + 0.26,
    0.17,
    C(mix3(prism(t * 0.07 + 0.6), K.bone, 0.55)),
    1.2,
    0.7,
  ); // 鏡の面
  p.shard(hx, hy - 0.15, hx - f * 0.55, hy - 0.75, 0.09, C(mix3(K.violet, K.bone, 0.3)), 1.2, 0.5);
  p.cap(hx + f * 0.02, hy - 0.02, 0.025, hx + f * 0.17, hy - 0.02, 0.025, C(K.foe), 0, 0);
  p.glow(hx + f * 0.12, hy, 0.5, K.foe, 0.6 * a);
  const an =
      { dw: 0.1, dash: 0, cw: -2.4, cs: 0.4, leap: -1.5, hang: 1.57, dive: 1.57, throw: -0.8, guard: -1.35 }[st] ?? 1.1,
    hx2 = x + f * (0.35 + ln),
    hy2 = y - 1.15 + b;
  p.cap(x + f * ln, y - 1.4 + b, 0.07, hx2, hy2, 0.055, C(ink), 1, 0);
  const hot = st === 'dw' || st === 'cw' || st === 'hang';
  p.shard(
    hx2 - f * Math.cos(an) * 0.3,
    hy2 - Math.sin(an) * 0.3,
    hx2 + f * Math.cos(an) * 1.6,
    hy2 + Math.sin(an) * 1.6,
    0.1,
    C(mix3(K.bone, K.foe, hot ? 0.5 : 0.1)),
    1,
    0.6,
  );
  if (hot) p.glow(hx2 + f * Math.cos(an), hy2 + Math.sin(an), 1.2, K.foe, 0.7 * a);
}

/** 鏡騎士: 一対一の決闘。構えの色で次の技がわかる。 */
export class MirrorKnight extends Boss {
  constructor(g, e) {
    super(g, e, { hw: 0.55, h: 1.9, hp: 235, gv: 52 });
    this.name = '鏡騎士 ミラ';
    this.en = 'THE MIRROR KNIGHT';
  }
  guard(dx) {
    if (this.st === 'guard') {
      this.cnt = true;
      return true;
    }
    return false;
  }
  swing(g, r) {
    const f = this.face;
    if (
      overlap(g.p.hurtbox(), {
        x0: Math.min(this.x, this.x + f * r),
        x1: Math.max(this.x, this.x + f * r),
        y0: this.y - 1.9,
        y1: this.y,
      })
    )
      g.p.hurt(1, this.x, g);
  }
  think(dt, g) {
    const A = this.A,
      dx = this.dx(g),
      ad = Math.abs(dx),
      P2 = this.hp < this.maxHp * 0.55,
      q = P2 ? 0.82 : 1,
      S = this.st;
    this.contact = S !== 'intro';
    if (S === 'intro') {
      this.face = sign(dx);
      if (this.k <= 0) this.set('idle', 0.4);
    } else if (S === 'idle') {
      this.face = sign(dx);
      this.vx = approach(this.vx, ad < 3 ? -this.face * 4 : ad > 7 ? this.face * 4.5 : 0, 40 * dt);
      if (this.k <= 0) {
        const n = this.choose(ad < 3.4 ? ['combo', 'leap', 'guard', 'dash'] : ['dash', 'leap', 'throw', 'dash2']);
        this.vx = 0;
        if (n === 'combo') {
          this.c = P2 ? 3 : 2;
          this.set('cw', 0.38 * q);
        } else if (n === 'dash' || n === 'dash2') {
          this.c = P2 ? 2 : 1;
          this.set('dw', 0.46 * q);
          if (P2) this.mirror(g);
        } else if (n === 'leap') this.set('leapw', 0.26 * q);
        else if (n === 'throw') {
          this.set('throw', 0.5 * q);
          g.sfx('cast');
          this.fan(g, P2 ? 5 : 3);
        } else {
          this.cnt = false;
          this.set('guard', 0.95);
        }
      }
    } else if (S === 'cw') {
      this.vx = approach(this.vx, 0, 60 * dt);
      if (this.k <= 0) {
        this.set('cs', 0.14);
        this.vx = this.face * 13;
        this.c--;
        g.sfx('slashFoe');
        g.fx.foeArc(this.x + this.face * 0.8, this.y - 1, 2, this.face);
      }
    } else if (S === 'cs') {
      this.vx = approach(this.vx, 0, 60 * dt);
      this.swing(g, 2.2);
      if (this.k <= 0) {
        this.face = sign(dx);
        this.c > 0 ? this.set('cw', 0.2) : this.set('rest', 0.55 * q);
      }
    } else if (S === 'dw') {
      this.vx = -this.face * 0.8;
      if (this.k <= 0) {
        this.set('dash', 0.4);
        g.sfx('charge');
        this.c--;
      }
    } else if (S === 'dash') {
      this.vx = this.face * 24;
      g.fx.foeTrail(this);
      this.swing(g, 1.5);
      if (this.k <= 0 || this.wallHit) {
        this.vx = this.face * 3;
        if (this.c > 0) {
          this.face = sign(dx);
          this.set('dw', 0.3);
        } else this.set('rest', 0.6 * q);
      }
    } else if (S === 'leapw') {
      this.vx = 0;
      if (this.k <= 0) {
        this.vy = -20;
        this.vx = clamp(dx * 1.9, -15, 15);
        this.ground = false;
        this.set('leap', 0.42);
        g.sfx('jump');
      }
    } else if (S === 'leap') {
      if (this.k <= 0) {
        this.set('hang', 0.24);
        this.x = clamp(this.x, A.x0 + 1, A.x1 - 1);
        g.sfx('tick');
      }
    } else if (S === 'hang') {
      this.vx = 0;
      this.vy = 0;
      if (this.k <= 0) this.set('dive', 2);
    } else if (S === 'dive') {
      this.vx = 0;
      this.vy = 27;
      if (this.ground) {
        this.vy = 0;
        g.shake(0.35);
        g.sfx('slam');
        this.waves(g, P2 ? 12 : 10, 1.1);
        this.set('rest', 0.7 * q);
      }
    } else if (S === 'guard') {
      this.vx = 0;
      this.face = sign(dx);
      if (this.cnt) {
        this.c = 1;
        this.cnt = false;
        this.set('cw', 0.16);
      } else if (this.k <= 0) this.set('idle', 0.15);
    } else if (S === 'throw') {
      this.vx = 0;
      if (this.k <= 0) this.set('rest', 0.45 * q);
    } else {
      this.vx = approach(this.vx, 0, 50 * dt);
      if (this.k <= 0) this.set('idle', 0.25 * q);
    }
  }
  physics(dt, g) {
    if (this.st === 'hang') {
      return;
    }
    super.physics(dt, g);
    this.x = clamp(this.x, this.A.x0 + 0.6, this.A.x1 - 0.6);
  }
  fan(g, n) {
    for (let i = 0; i < n; i++)
      g.addShot({
        kind: 'sword',
        x: clamp(this.x + (i - (n - 1) / 2) * 1.3, this.A.x0 + 0.6, this.A.x1 - 0.6),
        y: this.y - 3 - (i % 2) * 0.5,
        v: 18,
        delay: 0.55 + i * 0.16,
        aim: true,
        r: 0.26,
        life: 4,
      });
  }
  mirror(g) {
    const m = clamp(2 * g.p.x - this.x, this.A.x0 + 1, this.A.x1 - 1);
    g.shots.push(new Phantom(this, m, this.y, sign(g.p.x - m), 0.46 * 0.82 + 0.28, 21));
  }
  draw(p) {
    drawKnight(p, this);
    if (this.st === 'guard') {
      p.arc(
        this.x,
        this.y - 1,
        1.3,
        this.face > 0 ? -1.1 : Math.PI - 1.1,
        this.face > 0 ? 1.1 : Math.PI + 1.1,
        0.12,
        [...K.cyan, 0.85],
        0.7,
      );
      p.glow(this.x + this.face, this.y - 1, 1.5, K.cyan, 0.4);
    }
  }
}

/** 深根の顎: 地中を巡り、床そのものを牙にする */
export class RootMaw extends Boss {
  constructor(g, e) {
    super(g, e, { hw: 1.15, h: 2.9, hp: 215, grav: false, noclip: true });
    this.name = '深根の顎 ネフ';
    this.en = 'THE MAW BELOW';
    this.frag = 'violet';
    this.up = 0;
    this.neck = 0;
    this.open = 0;
    this.hidden = true;
  }
  think(dt, g) {
    const A = this.A,
      P2 = this.hp < this.maxHp * 0.55,
      q = P2 ? 0.8 : 1,
      S = this.st,
      out = ['out', 'spit', 'bitew', 'bite', 'howl'].includes(S);
    this.up = damp(this.up, out || S === 'intro' ? 1 : 0, 11, dt);
    this.neck = damp(this.neck, S === 'bite' ? 1 : S === 'bitew' ? -0.25 : 0, S === 'bite' ? 20 : 8, dt);
    this.open = damp(this.open, S === 'spit' || S === 'howl' || S === 'bitew' ? 1 : 0.15, 10, dt);
    this.contact = S === 'bite';
    this.hidden = !out || this.up < 0.4;
    this.vx = this.vy = 0;
    this.face = S === 'bite' ? this.face : sign(this.dx(g));
    if (S === 'intro') {
      if (this.k <= 0) {
        this.set('dig', 0.7);
      }
    } else if (S === 'dig') {
      if (this.k <= 0) {
        if (this.last !== 'chase' && Math.random() < 0.55) {
          this.last = 'chase';
          this.n = 0;
          this.set('chase', 0.1);
        } else if (P2 && this.last !== 'floor' && Math.random() < 0.6) {
          this.last = 'floor';
          this.set('floor', 0.2);
          this.n = 0;
        } else {
          this.last = 'emerge';
          const xs = [0.2, 0.5, 0.8].map((u) => lerp(A.x0, A.x1, u)).filter((v) => Math.abs(v - g.p.x) > 1.5);
          this.x = xs[Math.floor(Math.random() * xs.length)];
          g.zones.push(
            new Zone({
              x0: this.x - 1.2,
              x1: this.x + 1.2,
              y0: A.floor - 2.6,
              y1: A.floor,
              warn: 0.75 * q,
              kind: 'root',
              on: 0.12,
            }),
          );
          g.sfx('roar');
          this.set('emerge', 0.78 * q);
        }
      }
    } else if (S === 'chase') {
      if (this.k <= 0) {
        this.pillar(g, clamp(g.p.x + g.p.vx * 0.16, A.x0 + 0.8, A.x1 - 0.8), 1.7, 0.55 * q, 'root', 3.4);
        this.n++;
        this.k = 0.36 * q;
        if (this.n > (P2 ? 7 : 5)) this.set('dig', 0.7);
      }
    } else if (S === 'floor') {
      // 床一面の根。橋か光の道へ逃げる
      if (this.k <= 0) {
        const n = Math.floor((A.x1 - A.x0) / 1.6),
          left = g.p.x > (A.x0 + A.x1) / 2;
        for (let i = 0; i < n; i++) {
          const u = left ? i : n - 1 - i;
          g.zones.push(
            new Zone({
              x0: A.x0 + i * 1.6,
              x1: A.x0 + (i + 1) * 1.6,
              y0: A.floor - 2.3,
              y1: A.floor,
              warn: 0.95 + u * 0.055,
              on: 0.5,
              kind: 'root',
            }),
          );
        }
        g.sfx('roar');
        this.set('dig', 2.4);
      }
    } else if (S === 'emerge') {
      if (this.k <= 0) {
        this.set('out', 0.85 * q);
        g.shake(0.4);
        g.sfx('slam');
        g.fx.land({ x: this.x, y: A.floor }, 22);
        this.moves = P2 ? 3 : 2;
      }
    } else if (S === 'out') {
      if (this.k <= 0) {
        if (this.moves-- <= 0) {
          this.set('dig', 1);
          g.sfx('root');
        } else {
          const n = this.choose(Math.abs(this.dx(g)) < 6 ? ['bite', 'spit', 'howl'] : ['spit', 'howl']);
          if (n === 'bite') {
            this.set('bitew', 0.55 * q);
            g.sfx('tick');
          } else if (n === 'spit') {
            this.set('spit', 0.5 * q);
            this.n = P2 ? 3 : 2;
          } else {
            this.set('howl', 0.8);
            g.sfx('roar');
            this.n = 0;
          }
        }
      }
    } else if (S === 'bitew') {
      if (this.k <= 0) {
        this.set('bite', 0.42);
        g.sfx('charge');
        g.shake(0.2);
      }
    } else if (S === 'bite') {
      const f = this.face;
      if (
        overlap(g.p.hurtbox(), {
          x0: Math.min(this.x, this.x + f * 4.6 * this.neck),
          x1: Math.max(this.x, this.x + f * 4.6 * this.neck),
          y0: A.floor - 1.9,
          y1: A.floor,
        })
      )
        g.p.hurt(1, this.x, g);
      if (this.k <= 0) this.set('out', 0.75 * q);
    } else if (S === 'spit') {
      if (this.k <= 0) {
        const dx = this.dx(g);
        for (let i = 0; i < 3; i++) {
          const T = 0.95 + i * 0.12,
            tx = dx + (i - 1) * 2.8;
          g.addShot({
            kind: 'arc',
            x: this.x,
            y: A.floor - 2.8,
            vx: tx / T,
            vy: (2 - (17 * T * T) / 2) / T,
            g: 17,
            r: 0.3,
          });
        }
        g.sfx('spit');
        this.n--;
        this.n > 0 ? this.set('spit', 0.5 * q) : this.set('out', 0.7 * q);
      }
    } else if (S === 'howl') {
      g.shake(0.1);
      if (this.k < 0.5 && !this.n) {
        this.n = 1;
        const c = P2 ? 6 : 4;
        for (let i = 0; i < c; i++)
          g.addShot({
            kind: 'arc',
            x: lerp(A.x0 + 1, A.x1 - 1, (i + Math.random()) / c),
            y: A.top + 0.5,
            vx: 0,
            vy: 0,
            g: 15,
            r: 0.32,
            delay: 0.2 + i * 0.13,
          });
        if (P2 && g.foes.length < 4)
          for (let i = 0; i < 2; i++) g.spawnFoe('swarm', lerp(A.x0 + 2, A.x1 - 2, Math.random()), A.top + 2);
      }
      if (this.k <= 0) this.set('out', 0.6 * q);
    }
  }
  physics() {}
  box() {
    const f = this.face,
      n = Math.max(0, this.neck) * 4.2;
    return {
      x0: this.x - this.hw + (f < 0 ? -n : 0),
      x1: this.x + this.hw + (f > 0 ? n : 0),
      y0: this.A.floor - this.h * this.up,
      y1: this.A.floor,
    };
  }
  draw(p) {
    const F = this.A.floor,
      u = this.up,
      f = this.face,
      n = this.neck;
    if (this.st === 'dig' || this.st === 'chase' || this.st === 'floor')
      p.glow(this.x, F, 2.4, K.foe, 0.2 + Math.sin(this.t * 6) * 0.08);
    if (u < 0.03) return;
    const hx = this.x + f * (0.35 + n * 3.9),
      hy = F - (2.1 - Math.max(0, n) * 1.15) * u + Math.sin(this.t * 2.2) * 0.06;
    p.glow(hx, hy, 3, K.foe, 0.3);
    for (let i = 0; i < 6; i++) {
      const s = (i - 2.5) * 0.45,
        w = Math.sin(this.t * 1.8 + i) * 0.2;
      p.cap(
        this.x + s * 1.7,
        F + 0.3,
        0.24,
        this.x + s * 2.3 + w,
        F - (0.7 + (i % 3) * 0.35) * u,
        0.06,
        INK2,
        1.2,
        0.15,
      );
    }
    let px = this.x,
      py = F + 0.5;
    for (let i = 1; i <= 7; i++) {
      const t = i / 7,
        nx = lerp(this.x, hx - f * 0.3, t * t) + Math.sin(this.t * 2 + i) * 0.05,
        ny = lerp(F + 0.5, hy, Math.sin(t * 1.57));
      p.cap(px, py, 0.85 - i * 0.045, nx, ny, 0.85 - (i + 1) * 0.045, INK, 1.4, 0.06);
      if (i % 2)
        for (const s of [-1, 1]) p.shard(nx, ny, nx + s * 0.95, ny - 0.35, 0.16, mix3(INK2, K.violet, 0.4), 1.2, 0.4);
      px = nx;
      py = ny;
    }
    const o = this.open * 0.55;
    for (const s of [-1, 1]) {
      const a = f > 0 ? s * o : Math.PI - s * o,
        ex = hx + Math.cos(a) * 1.35,
        ey = hy + Math.sin(a) * 1.2 + s * 0.12;
      p.cap(hx - f * 0.1, hy + s * 0.18, 0.5, ex, ey, 0.16, INK, 1.5, 0.05);
      for (let i = 1; i < 5; i++) {
        const q = i / 5,
          tx = lerp(hx, ex, q),
          ty = lerp(hy + s * 0.1, ey, q);
        p.shard(tx, ty, tx + f * 0.05, ty - s * (0.42 - q * 0.12), 0.1, mix3(K.bone, K.foe, 0.2), 0.8, 0.2);
      }
    }
    p.glow(hx + f * 0.3, hy, 1.2, K.foe, 0.3 + this.open * 0.5);
    for (let i = 0; i < 3; i++)
      p.circ(hx - f * (0.05 + i * 0.27), hy - 0.42 - i * 0.04, 0.1 - i * 0.02, K.foeHot, 0, 0);
    for (let i = 0; i < 5; i++)
      p.shard(
        hx - f * i * 0.22,
        hy - 0.4,
        hx - f * (0.4 + i * 0.32),
        hy - 1.15 + i * 0.13,
        0.13,
        mix3(K.violet, prism(i * 0.15 + this.t * 0.04), 0.5),
        1.3,
        0.5,
      );
  }
}

/** 虹冠の王: 三つの色を順に使う最後の相手 */
export class CrownKing extends Boss {
  constructor(g, e) {
    super(g, e, { hw: 0.7, h: 2.5, hp: 420, grav: false, noclip: true });
    this.name = '虹冠の王';
    this.en = 'THE CROWN THAT KEEPS ALL COLOURS';
    this.a = 1;
    this.vis = 1;
    this.hue = K.gold;
  }
  blink(g, x, y, next, k) {
    g.fx.burst(this.x, this.cy, K.gold, 12);
    g.sfx('blink');
    this.nx = clamp(x, this.A.x0 + 1.2, this.A.x1 - 1.2);
    this.ny = y;
    this.next = next;
    this.nk = k;
    this.vis = 0;
    this.set('blink', 0.3);
  }
  swing(g, r, h = 2.4) {
    const f = this.face;
    if (
      overlap(g.p.hurtbox(), {
        x0: Math.min(this.x - f * 0.3, this.x + f * r),
        x1: Math.max(this.x - f * 0.3, this.x + f * r),
        y0: this.y - h,
        y1: this.y,
      })
    )
      g.p.hurt(1, this.x, g);
  }
  think(dt, g) {
    const A = this.A,
      mid = (A.x0 + A.x1) / 2,
      r = this.hp / this.maxHp,
      ph = r > 0.68 ? 1 : r > 0.34 ? 2 : 3,
      q = [1, 0.95, 0.82][ph - 1],
      S = this.st,
      dx = this.dx(g);
    this.a = damp(this.a, this.vis, 14, dt);
    this.contact = S !== 'intro' && S !== 'tired' && this.vis > 0;
    this.hidden = this.vis === 0;
    if (ph !== this.phase && S !== 'blink') {
      this.phase = ph;
      g.shots.length = 0;
      g.flash(0.5);
      g.sfx('phase');
      g.shake(0.5);
      g.ui.toast(ph === 2 ? '王は、奪った色を使いはじめた' : '冠が、砕けはじめている');
      this.blink(g, mid, A.floor - 3, 'burst', 0.7);
      this.last = '';
      return;
    }
    if (S === 'intro') {
      this.y = A.floor - 1.2 + Math.sin(this.t * 1.5) * 0.2;
      this.face = sign(dx);
      if (this.k <= 0) this.set('idle', 0.4);
    } else if (S === 'idle') {
      this.face = sign(dx);
      this.vx = damp(this.vx, clamp(dx * 0.4, -2, 2), 5, dt);
      this.vy = damp(this.vy, (A.floor - 1.1 + Math.sin(this.t * 1.8) * 0.35 - this.y) * 3, 6, dt);
      if (this.k <= 0) {
        const n = this.choose(
          [
            ['volley', 'dash', 'pillars'],
            ['slam', 'rain', 'roots', 'dash', 'volley'],
            ['cross', 'slam', 'volley', 'dash', 'ring', 'rain'],
          ][ph - 1],
        );
        this.n = 0;
        this.vx = this.vy = 0;
        if (n === 'volley') this.blink(g, g.p.x > mid ? A.x0 + 4 : A.x1 - 4, A.floor - 3.6, 'volley', 0.25);
        else if (n === 'dash') {
          this.hue = K.gold;
          this.blink(g, g.p.x + (g.p.x > mid ? -7 : 7), A.floor, 'dw', 0.5 * q);
        } else if (n === 'pillars') {
          this.hue = K.gold;
          this.blink(g, mid, A.floor - 4.2, 'pillars', 0.3);
        } else if (n === 'slam') {
          this.hue = FRAG_COL.red;
          this.blink(g, g.p.x, A.floor - 7, 'slamw', 0.42 * q);
        } else if (n === 'rain') {
          this.hue = FRAG_COL.blue;
          this.blink(g, mid, A.floor - 4.6, 'rain', 0.4);
        } else if (n === 'roots') {
          this.hue = FRAG_COL.violet;
          this.blink(g, g.p.x > mid ? A.x0 + 2.5 : A.x1 - 2.5, A.floor, 'roots', 0.35);
        } else if (n === 'ring') {
          this.hue = FRAG_COL.violet;
          this.blink(g, mid, A.floor - 3.6, 'burst', 0.55);
        } else {
          this.hue = K.bone;
          this.blink(g, mid, A.floor - 4.6, 'cross', 0.3);
        }
      }
    } else if (S === 'blink') {
      this.vx = this.vy = 0;
      if (this.k <= 0) {
        this.x = this.nx;
        this.y = this.ny;
        this.vis = 1;
        this.face = sign(this.dx(g));
        this.set(this.next, this.nk);
        g.fx.burst(this.x, this.cy, this.hue, 12);
        g.sfx('tick');
      }
    } else if (S === 'volley') {
      this.face = sign(dx);
      if (this.k <= 0) {
        const n = [5, 6, 7][ph - 1];
        for (let i = 0; i < n; i++) {
          const a = -Math.PI * (0.12 + (0.76 * i) / (n - 1));
          g.addShot({
            kind: 'sword',
            x: this.x + Math.cos(a) * 2.6,
            y: this.cy + Math.sin(a) * 2,
            v: 20,
            delay: 0.6 + i * 0.17 * q,
            aim: true,
            r: 0.26,
            life: 5,
          });
        }
        g.sfx('cast');
        this.set('wait', 1.45 * q);
      }
    } else if (S === 'wait') {
      if (this.k <= 0) this.set('idle', 0.35 * q);
    } else if (S === 'dw') {
      this.vx = 0;
      if (this.k <= 0) {
        this.set('dash', 0.5);
        g.sfx('charge');
        this.n++;
      }
    } else if (S === 'dash') {
      this.vx = this.face * 27;
      g.fx.foeTrail(this);
      this.swing(g, 1.8);
      if (this.k <= 0 || this.x < A.x0 + 1 || this.x > A.x1 - 1) {
        this.x = clamp(this.x, A.x0 + 1, A.x1 - 1);
        this.vx = 0;
        if (this.n < ph) {
          this.face = sign(this.dx(g));
          this.set('dw', 0.34 * q);
        } else this.set('tired', 0.95 * q);
      }
    } else if (S === 'tired') {
      this.vx = this.vy = 0;
      if (this.k <= 0) this.set('idle', 0.1);
    } else if (S === 'pillars') {
      if (this.k <= 0) {
        this.pillar(g, clamp(g.p.x + g.p.vx * 0.2, A.x0 + 1, A.x1 - 1), 1.7, 0.62);
        this.n++;
        if (this.n >= 5) this.set('fall', 0.4);
        else this.k = 0.4;
      }
    } else if (S === 'fall') {
      if (this.k <= 0) {
        this.vy = 14;
        if (this.y >= A.floor) {
          this.y = A.floor;
          this.vy = 0;
          this.set('tired', 1.15);
        }
      }
    } else if (S === 'slamw') {
      this.x = damp(this.x, g.p.x, 3, dt);
      if (this.k <= 0) {
        this.set('slam', 2);
        this.vy = 32;
      }
    } else if (S === 'slam') {
      if (this.y >= A.floor) {
        this.y = A.floor;
        this.vy = 0;
        g.shake(0.5);
        g.sfx('slam');
        g.fx.land(this, 24);
        this.waves(g, 11, 1.5);
        this.n++;
        if (this.n < (ph === 3 ? 3 : 2)) this.blink(g, g.p.x, A.floor - 7, 'slamw', 0.36 * q);
        else this.set('tired', 1.05 * q);
      }
    } else if (S === 'rain') {
      if (this.k <= 0) {
        const c = Math.floor((A.x1 - A.x0) / 2),
          gap = Math.floor(Math.random() * (c - 2)) + 1;
        for (let i = 0; i < c; i++)
          if (Math.abs(i - gap) > 0.6)
            g.addShot({
              kind: 'sword',
              x: A.x0 + 1 + i * 2,
              y: A.top + 0.8,
              a: Math.PI / 2,
              v: 19,
              delay: 0.85,
              r: 0.26,
              life: 4,
            });
        g.sfx('cast');
        this.n++;
        if (this.n >= ph) this.set('fall', 0.8);
        else this.k = 1.05 * q;
      }
    } else if (S === 'roots') {
      if (this.k <= 0) {
        const n = Math.floor((A.x1 - A.x0) / 1.7),
          fwd = this.x < mid;
        for (let i = 0; i < n; i++) {
          const u = fwd ? i : n - 1 - i;
          if (u > 1)
            g.zones.push(
              new Zone({
                x0: A.x0 + i * 1.7,
                x1: A.x0 + (i + 1) * 1.7,
                y0: A.floor - 2.6,
                y1: A.floor,
                warn: 0.55 + u * 0.085,
                on: 0.22,
                kind: 'root',
              }),
            );
        }
        g.sfx('roar');
        this.set('tired', 1.9 * q);
      }
    } else if (S === 'burst') {
      if (this.k <= 0) {
        const n = 12,
          o = Math.random() * TAU;
        for (let i = 0; i < n; i++) g.addShot({ x: this.x, y: this.cy, a: o + (i * TAU) / n, v: 6, r: 0.25, life: 4 });
        g.sfx('cast');
        this.n++;
        if (this.n >= ph) this.set('fall', 0.4);
        else this.k = 0.6 * q;
      }
    } else if (S === 'cross') {
      if (this.k <= 0) {
        const o = this.n % 2;
        const c = Math.floor((A.x1 - A.x0) / 3.2);
        for (let i = 0; i <= c; i++) this.pillar(g, A.x0 + 0.8 + i * 3.2 + o * 1.6, 1.4, 0.8 * q);
        this.n++;
        if (this.n >= 4) this.set('fall', 0.6);
        else this.k = 0.85 * q;
      }
    }
  }
  physics(dt, g) {
    super.physics(dt, g);
    this.x = clamp(this.x, this.A.x0 + 0.8, this.A.x1 - 0.8);
    if (this.y > this.A.floor) this.y = this.A.floor;
  }
  draw(p) {
    if (this.a < 0.04) return;
    const { x, y, face: f, st, a } = this,
      C = (c) => [c[0], c[1], c[2], a],
      ln = st === 'dash' ? 0.6 : st === 'dw' ? -0.2 : st === 'tired' ? 0.2 : 0,
      dn = st === 'tired' ? 0.35 : 0,
      top = y - 2.2 + dn;
    const cr = 1 - (this.phase - 1) * 0.3;
    p.glow(x, y - 1.3, 4, this.hue, 0.35 * a);
    for (let i = 0; i < 7; i++) {
      const u = (i - 3) / 3,
        w = Math.sin(this.t * 2.4 + i * 0.8) * 0.12;
      p.shard(
        x + u * 0.2 + f * ln,
        top + 0.55,
        x + u * 0.75 - f * ln * 1.2 + w,
        y + 0.15 - Math.abs(u) * 0.12,
        0.3,
        C(mix3(INK, prism(i / 7 + this.t * 0.03), 0.14)),
        1.5,
        0.3,
      );
    }
    p.quad(
      x - 0.2,
      y - 1,
      x - 0.35 + f * ln,
      top + 0.5,
      x + 0.35 + f * ln,
      top + 0.5,
      x + 0.2,
      y - 1,
      0.1,
      C(INK),
      1.6,
      0.05,
    );
    for (const s of [-1, 1])
      p.shard(
        x + s * 0.15 + f * ln,
        top + 0.6,
        x + s * 0.85 + f * ln,
        top + 0.35,
        0.16,
        C(mix3(this.hue, K.bone, 0.3)),
        1.4,
        0.5,
      );
    const hx = x + f * (ln + 0.04),
      hy = top + 0.18;
    p.circ(hx, hy, 0.26, C(INK), 1.6, 0);
    p.circ(hx + f * 0.1, hy, 0.045, C(K.foeHot), 0, 0);
    p.circ(hx + f * 0.21, hy, 0.035, C(K.foeHot), 0, 0);
    for (let i = 0; i < 7; i++) {
      const u = (i - 3) / 3;
      if (i % 3 === 1 && cr < 0.8) continue;
      if (i % 2 === 0 && cr < 0.5) continue;
      p.shard(
        hx + u * 0.27,
        hy - 0.2,
        hx + u * 0.6,
        hy - 0.95 + Math.abs(u) * 0.35,
        0.12,
        C(prism(i / 7 + this.t * 0.08)),
        1.3,
        0.5,
      );
    }
    p.glow(hx, hy - 0.5, 1.3, K.gold, 0.5 * a);
    const hot = st === 'dw' || st === 'slamw',
      an =
        st === 'dash' || st === 'dw'
          ? 0.05
          : st === 'slam' || st === 'slamw'
            ? 1.5
            : st === 'tired'
              ? 1.2
              : -1.2 + Math.sin(this.t * 1.5) * 0.1,
      bx = x + f * (0.6 + ln),
      by = top + 0.95;
    p.cap(x + f * ln, top + 0.6, 0.08, bx, by, 0.05, C(INK), 1, 0);
    p.shard(
      bx - f * Math.cos(an) * 0.4,
      by - Math.sin(an) * 0.4,
      bx + f * Math.cos(an) * 2.2,
      by + Math.sin(an) * 2.2,
      0.15,
      C(mix3(this.hue, K.bone, 0.45)),
      1,
      0.5,
    );
    if (hot) p.glow(bx + f * Math.cos(an) * 1.3, by + Math.sin(an) * 1.3, 1.5, K.foe, 0.8);
  }
}

export const BOSSES = { coral: CoralWarden, drip: DripLord, mirror: MirrorKnight, root: RootMaw, crown: CrownKing };
