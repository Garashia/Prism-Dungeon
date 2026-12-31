import { Foe } from './foes.js';
import { Zone } from './entities.js';
import { overlap, clamp, damp, approach, sign, TAU, lerp } from '../core/util.js';
import { K, mix3, prism, FRAG_COL } from './colors.js';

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
        g.fx.husk(this, g.p, 1.6);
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
    this.phantom = true;
  }
  draw() {}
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
}

export const BOSSES = { coral: CoralWarden, drip: DripLord, mirror: MirrorKnight, root: RootMaw, crown: CrownKing };
