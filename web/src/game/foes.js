import { moveX, moveY } from './level.js';
import { overlap, clamp, damp, approach, hypot, sign } from '../core/util.js';
import { K } from './colors.js';

/** 敵の共通部分: 物理・被弾・接触ダメージ */
export class Foe {
  constructor(g, e, o) {
    this.id = e.id;
    this.kind = e.kind;
    this.x = e.x;
    this.y = e.y;
    this.hx = e.x;
    this.hy = e.y;
    this.vx = 0;
    this.vy = 0;
    this.hw = 0.45;
    this.h = 0.9;
    this.hp = 10;
    this.value = 3;
    this.weight = 1;
    this.grav = true;
    this.contact = true;
    this.bodyScale = 0.82;
    this.face = e.face || (g.p && g.p.x < e.x ? -1 : 1);
    this.t = Math.random() * 3;
    this.st = 'idle';
    this.k = 0;
    this.flash = 0;
    this.hurtT = 0;
    this.lastHit = -1;
    this.gone = false;
    this.ground = false;
    this.wallHit = 0;
    this.asleep = true;
    Object.assign(this, o);
    this.maxHp = this.hp;
    this.arena = e.arena;
  }
  box() {
    return { x0: this.x - this.hw, x1: this.x + this.hw, y0: this.y - this.h, y1: this.y };
  }
  hit() {
    const s = this.bodyScale,
      c = this.y - this.h / 2;
    return { x0: this.x - this.hw * s, x1: this.x + this.hw * s, y0: c - (this.h / 2) * s, y1: c + (this.h / 2) * s };
  }
  set(st, k = 0) {
    this.st = st;
    this.k = this.k0 = k; // k0 は構えの全長。見た目の側が進み具合を知るために使う
  }
  get cy() {
    return this.y - this.h / 2;
  }
  dx(g) {
    return g.p.x - this.x;
  }
  dy(g) {
    return g.p.y - 0.75 - this.cy;
  }
  sees(g, r = 9) {
    return !g.p.dead && hypot(this.dx(g), this.dy(g)) < r && g.grid.lineFree(this.x, this.cy, g.p.x, g.p.y - 0.8);
  }

  update(dt, g) {
    this.t += dt;
    this.k -= dt;
    if (this.flash > 0) this.flash -= dt * 6;
    if (this.asleep) {
      if (Math.abs(g.p.x - this.x) < 24 && Math.abs(g.p.y - this.y) < 16) this.asleep = false;
      else return;
    }
    if (this.hurtT > 0) this.hurtT -= dt;
    this.think(dt, g);
    this.physics(dt, g);
    if (this.contact && !g.p.dead && overlap(this.hit(), g.p.hurtbox())) this.touch(g);
  }
  touch(g) {
    if (g.p.dashT > 0 && g.has('refract')) return;
    g.p.hurt(this.dmg || 1, this.x, g);
  }
  think() {}
  physics(dt, g) {
    if (this.grav) this.vy = Math.min(this.vy + (this.gv || 50) * dt, 19);
    this.wallHit = 0;
    if (this.noclip) {
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      return;
    }
    const w = moveX(g.grid, this, this.vx * dt);
    if (w) {
      this.wallHit = w;
    }
    const v = moveY(g.grid, this, this.vy * dt, false);
    const was = this.ground;
    this.ground = v > 0;
    this.ceil = v < 0;
    if (v) {
      if (v > 0 && !was && this.vy > 7) this.onLand?.(g);
      this.vy = this.grav ? 0 : -this.vy * 0.4;
    }
  }
  /** 前が崖か */
  ledge(g, f = this.face, d = 0.25) {
    return !g.grid.floor(this.x + f * (this.hw + d), this.y + 0.2);
  }

  strike(b, dmg, dx, dy, id, g, shot) {
    if (this.lastHit === id || this.hidden || !overlap(b, this.box())) return null;
    this.lastHit = id;
    const guard = this.guard?.(dx, dy, g, shot);
    if (guard) {
      g.sfx('clink');
      g.fx.clink((g.p.x + this.x) / 2, this.cy);
      g.hitstop(0.04);
      return { clink: true, pogo: true, reflect: shot };
    }
    this.take(dmg, dx, dy, g);
    return { hit: true, pogo: true, light: shot ? 0 : 1 };
  }
  take(dmg, dx, dy, g) {
    this.hp -= dmg;
    this.flash = 1;
    this.hurtT = 0.12;
    const kb = 7 / this.weight;
    if (dx) this.vx = dx * kb;
    else if (dy < 0 && !this.grav) this.vy = -kb;
    g.fx.hit(this.x, this.cy, dx, dy);
    g.sfx(this.boss ? 'hitBoss' : 'hit');
    g.hitstop(this.hp <= 0 ? 0.075 : 0.045);
    g.shake(0.1);
    this.onTake?.(g);
    if (this.hp <= 0) this.die(g);
  }
  die(g) {
    this.gone = true;
    g.fx.death(this.x, this.cy, this.hw + this.h * 0.4);
    g.fx.husk(this, g.p);
    g.sfx('kill');
    g.shake(0.2);
    g.spill(this.x, this.cy, this.value);
    g.killed(this);
  }
  /** 個別の描画。無ければ gfx/foes.js の絵を使う (ボスはここを持つ) */
  draw() {}
}

/** 晶虫: 足場を往復する。最初の敵。 */
class Crawler extends Foe {
  constructor(g, e) {
    super(g, e, { hw: 0.55, h: 0.8, hp: 10, value: 3, sp: 1.7 });
    this.set('walk');
  }
  think(dt, g) {
    if (this.hurtT > 0 || !this.ground) return;
    if (this.wallHit || this.ledge(g)) this.face *= -1;
    this.vx = this.face * this.sp;
  }
}

/** 蛍核: ふわふわと寄ってくる */
class Drifter extends Foe {
  constructor(g, e) {
    super(g, e, { hw: 0.42, h: 0.84, hp: 9, value: 3, grav: false, weight: 0.7 });
    this.ph = this.t;
  }
  think(dt, g) {
    const see = this.sees(g, 9.5);
    let tx = this.hx + Math.sin(this.t * 0.7) * 1.3,
      ty = this.hy + Math.sin(this.t * 1.3) * 0.5,
      sp = 1.6;
    if (see) {
      tx = g.p.x;
      ty = g.p.y - 0.5 + Math.sin(this.t * 2.2) * 0.7;
      sp = 3.1;
      this.face = sign(this.dx(g));
    }
    const dx = tx - this.x,
      dy = ty - this.y,
      d = hypot(dx, dy) || 1,
      k = Math.min(1, d);
    if (this.hurtT <= 0) {
      this.vx = approach(this.vx, (dx / d) * sp * k, 8 * dt);
      this.vy = approach(this.vy, (dy / d) * sp * k, 8 * dt);
    }
  }
}

/** 群晶: 小さく速い。集団で来る。 */
class Swarm extends Foe {
  constructor(g, e) {
    super(g, e, { hw: 0.28, h: 0.5, hp: 4, value: 1, grav: false, weight: 0.5 });
  }
  think(dt, g) {
    const see = this.sees(g, 11),
      a = this.t * 2.1;
    const tx = see ? g.p.x + Math.cos(a) * 1.4 : this.hx + Math.cos(a),
      ty = see ? g.p.y - 0.8 + Math.sin(a * 1.3) * 1.2 : this.hy + Math.sin(a * 1.3) * 0.6;
    const dx = tx - this.x,
      dy = ty - this.y,
      d = hypot(dx, dy) || 1;
    if (this.hurtT <= 0) {
      this.vx += (dx / d) * 17 * dt;
      this.vy += (dy / d) * 17 * dt;
      const s = hypot(this.vx, this.vy),
        m = see ? 5.4 : 2;
      if (s > m) {
        this.vx *= m / s;
        this.vy *= m / s;
      }
    }
    this.face = sign(this.vx);
  }
}

/** 跳棘: 溜めてから飛びかかる */
class Hopper extends Foe {
  constructor(g, e) {
    super(g, e, { hw: 0.5, h: 0.95, hp: 15, value: 5, gv: 42 });
    this.set('idle', 0.6);
  }
  think(dt, g) {
    if (this.st === 'idle') {
      if (this.hurtT <= 0) this.vx = approach(this.vx, 0, 30 * dt);
      if (this.ground && this.k <= 0) {
        if (this.sees(g, 10)) {
          this.face = sign(this.dx(g));
          this.set('crouch', 0.36);
          g.sfx('tick');
        } else this.k = 0.3;
      }
    } else if (this.st === 'crouch') {
      this.vx = 0;
      if (this.k <= 0) {
        this.set('air');
        this.vy = -15.5;
        this.vx = clamp(this.dx(g) * 1.45, -7.5, 7.5);
        this.ground = false;
      }
    } else if (this.st === 'air' && this.ground) {
      this.set('idle', 0.55);
      this.vx = 0;
    }
    if (this.st === 'air' && this.wallHit) this.vx = -this.wallHit * 2;
  }
}

/** 砲花: 動かずに弾を撃つ。dir = up(床) / down(天井) */
class Spitter extends Foe {
  constructor(g, e) {
    super(g, e, { hw: 0.5, h: 1.1, hp: 13, value: 5, grav: false, weight: 99 });
    this.dir = e.dir === 'down' ? 1 : -1;
    if (this.dir > 0) this.y += 1.1;
    this.set('idle', 0.8 + Math.random());
  }
  physics() {
    this.vx = this.vy = 0;
  }
  think(dt, g) {
    if (this.k > 0) return;
    if (this.st === 'idle') {
      if (this.sees(g, 12)) {
        this.set('aim', 0.5);
        g.sfx('tick');
      } else this.k = 0.3;
    } else {
      const ox = this.x,
        oy = this.cy + this.dir * 0.5,
        dx = g.p.x - ox;
      if (this.dir < 0) {
        const T = 0.85;
        g.addShot({
          x: ox,
          y: oy,
          vx: clamp(dx / T, -9, 9),
          vy: -(18 * T) / 2 + clamp(g.p.y - 0.8 - oy, -5, 4) / T,
          g: 18,
          kind: 'arc',
          r: 0.25,
        });
      } else
        for (const o of [-0.32, 0, 0.32]) {
          const a = Math.atan2(g.p.y - 0.8 - oy, dx) + o;
          g.addShot({ x: ox, y: oy, a, v: 6.5, r: 0.22 });
        }
      g.sfx('spit');
      this.set('idle', 1.7);
    }
  }
}

/** 槍騎: 見つけると一直線に突進する */
class Lancer extends Foe {
  constructor(g, e) {
    super(g, e, { hw: 0.5, h: 1.55, hp: 27, value: 9, weight: 2.2 });
    this.set('walk');
  }
  think(dt, g) {
    const dx = this.dx(g);
    if (this.st === 'walk') {
      if (this.ground && (this.wallHit || this.ledge(g))) this.face *= -1;
      if (this.hurtT <= 0) this.vx = this.face * 1.5;
      if (this.k <= 0 && Math.abs(this.dy(g)) < 1.8 && Math.abs(dx) < 10 && this.sees(g, 11)) {
        this.face = sign(dx);
        this.set('aim', 0.5);
        g.sfx('tick');
      }
    } else if (this.st === 'aim') {
      this.vx = approach(this.vx, -this.face * 0.8, 20 * dt);
      if (this.k <= 0) {
        this.set('charge', 0.72);
        g.sfx('charge');
      }
    } else if (this.st === 'charge') {
      this.vx = this.face * 13.5;
      g.fx.dust(this.x - this.face * 0.4, this.y, dt);
      if (this.wallHit || (this.ground && this.ledge(g, this.face, 0.6))) {
        this.set('rest', this.wallHit ? 1.1 : 0.7);
        this.vx = this.wallHit ? -this.face * 4 : 0;
        if (this.wallHit) {
          g.shake(0.2);
          g.sfx('land', 1);
        }
      } else if (this.k <= 0) this.set('rest', 0.65);
    } else {
      this.vx = approach(this.vx, 0, 24 * dt);
      if (this.k <= 0) this.set('walk', 0.5);
    }
  }
}

/** 鏡盾: 正面からの斬撃を弾く。背後か頭上から。 */
class Mirror extends Foe {
  constructor(g, e) {
    super(g, e, { hw: 0.48, h: 1.5, hp: 24, value: 10, weight: 2.5 });
    this.set('walk');
    this.turn = 0;
  }
  guard(dx, dy) {
    if (this.st === 'slash' || this.st === 'rest') return false;
    return dx !== 0 && dx === -this.face;
  }
  think(dt, g) {
    const dx = this.dx(g),
      see = this.sees(g, 9);
    if (this.st === 'walk') {
      if (see && sign(dx) !== this.face) {
        this.turn += dt;
        if (this.turn > 0.42) {
          this.face = sign(dx);
          this.turn = 0;
        }
      } else this.turn = 0;
      if (this.ground && (this.wallHit || this.ledge(g))) {
        if (!see) this.face *= -1;
        this.vx = 0;
      } else if (this.hurtT <= 0) this.vx = approach(this.vx, this.face * (see ? 2.4 : 1.1), 14 * dt);
      if (see && this.k <= 0 && Math.abs(dx) < 2.3 && Math.abs(this.dy(g)) < 1.6 && sign(dx) === this.face) {
        this.set('wind', 0.42);
        g.sfx('tick');
      }
    } else if (this.st === 'wind') {
      this.vx = 0;
      if (this.k <= 0) {
        this.set('slash', 0.18);
        this.vx = this.face * 9;
        g.sfx('slashFoe');
        g.fx.foeArc(this.x + this.face * 0.7, this.y - 0.8, 1.7, this.face);
      }
    } else if (this.st === 'slash') {
      this.vx = approach(this.vx, 0, 40 * dt);
      if (
        overlap(g.p.hurtbox(), {
          x0: Math.min(this.x, this.x + this.face * 2.1),
          x1: Math.max(this.x, this.x + this.face * 2.1),
          y0: this.y - 1.7,
          y1: this.y,
        })
      )
        g.p.hurt(1, this.x, g);
      if (this.k <= 0) this.set('rest', 0.7);
    } else {
      this.vx = approach(this.vx, 0, 30 * dt);
      if (this.k <= 0) this.set('walk', 0.7);
    }
  }
}

/** 雫蝠: 天井から急降下 */
class Bat extends Foe {
  constructor(g, e) {
    super(g, e, { hw: 0.42, h: 0.6, hp: 8, value: 3, grav: false, weight: 0.7 });
    this.y += 0.65;
    this.hy = this.y;
    this.set('hang');
  }
  think(dt, g) {
    const dx = this.dx(g),
      dy = this.dy(g);
    if (this.st === 'hang') {
      this.vx = this.vy = 0;
      if (Math.abs(dx) < 5.5 && dy > 0.5 && dy < 12 && this.sees(g, 13)) {
        this.set('wake', 0.3);
        g.sfx('bat');
      }
    } else if (this.st === 'wake') {
      if (this.k <= 0) {
        const d = hypot(dx, dy);
        this.vx = (dx / d) * 11;
        this.vy = (dy / d) * 11;
        this.set('dive', clamp(d / 11 + 0.15, 0.3, 1.1));
        this.face = sign(dx);
      }
    } else if (this.st === 'dive') {
      if (this.k <= 0 || this.wallHit || this.ground) {
        this.set('rise', 1.3);
        this.vy = -5;
      }
    } else {
      this.vx = approach(this.vx, this.face * 3.5, 12 * dt);
      this.vy = approach(this.vy, clamp((this.hy + 1.5 - this.y) * 2, -5, 5), 16 * dt);
      if (this.wallHit) this.face *= -1;
      if (this.k <= 0) {
        this.set('wake', 0.3);
        this.face = sign(dx);
      }
    }
  }
}

/** 観晶: 瞬間移動しながら追尾弾と光条を放つ */
class Seer extends Foe {
  constructor(g, e) {
    super(g, e, { hw: 0.5, h: 1.2, hp: 22, value: 12, grav: false, weight: 1.4 });
    this.set('idle', 1);
    this.a = 1;
  }
  physics() {}
  think(dt, g) {
    this.y = this.hy + Math.sin(this.t * 1.6) * 0.25;
    this.face = sign(this.dx(g));
    this.a = damp(this.a, this.hidden ? 0 : 1, 9, dt);
    if (this.k > 0) return;
    if (this.st === 'idle') {
      if (this.sees(g, 14)) {
        this.set('cast', 0.6);
        g.sfx('tick');
      } else this.k = 0.4;
    } else if (this.st === 'cast') {
      const a = Math.atan2(this.dy(g), this.dx(g));
      for (const o of [-0.7, 0, 0.7])
        g.addShot({ x: this.x, y: this.cy, a: a + o, v: 5.6, homing: 1.1, life: 3.2, r: 0.23 });
      g.sfx('cast');
      this.set('wait', 1.1);
    } else if (this.st === 'wait') {
      this.set('gone', 0.45);
      this.hidden = true;
      this.contact = false;
      g.sfx('blink');
      g.fx.burst(this.x, this.cy, K.violet, 10);
    } else {
      for (let i = 0; i < 14; i++) {
        const x = g.p.x + (Math.random() - 0.5) * 14,
          y = g.p.y - 0.5 - Math.random() * 5;
        if (
          hypot(x - g.p.x, y - g.p.y) > 3.6 &&
          x > 1 &&
          x < g.room.W - 1 &&
          y > 2 &&
          y < g.room.H - 0.5 &&
          g.grid.boxFree(x, y + 0.3, 0.7, 1.7) &&
          g.grid.lineFree(x, y - 0.6, g.p.x, g.p.y - 0.8)
        ) {
          this.x = x;
          this.hy = this.y = y;
          break;
        }
      }
      this.hidden = false;
      this.contact = true;
      g.fx.burst(this.x, this.cy, K.violet, 10);
      this.set('idle', 0.55);
    }
  }
}

/** 根蟲: 地中を進み、足元から突き上げる */
class Burrower extends Foe {
  constructor(g, e) {
    super(g, e, { hw: 0.5, h: 1.7, hp: 22, value: 9, weight: 99, contact: false });
    this.hidden = true;
    this.up = 0;
    this.set('dig', 1);
  }
  physics(dt, g) {
    if (this.st === 'dig') {
      const n = this.x + this.vx * dt;
      if (g.grid.solid(n + sign(this.vx) * 0.5, this.y + 0.2) && !g.grid.solid(n + sign(this.vx) * 0.5, this.y - 0.4))
        this.x = n;
    }
  }
  think(dt, g) {
    const dx = this.dx(g),
      same = Math.abs(g.p.y - this.y) < 3.5 && Math.abs(dx) < 12;
    this.up = damp(this.up, this.st === 'out' ? 1 : 0, 16, dt);
    if (this.st === 'dig') {
      this.vx = same ? clamp(dx * 3, -5.5, 5.5) : 0;
      if (same) g.fx.dust(this.x, this.y, dt);
      if (this.k <= 0 && same && Math.abs(dx) < 0.9) {
        this.set('warn', 0.48);
        g.sfx('root');
      }
    } else if (this.st === 'warn') {
      g.fx.dust(this.x, this.y, dt * 3);
      if (this.k <= 0) {
        this.set('out', 1.25);
        this.hidden = false;
        this.contact = true;
        g.sfx('charge');
        g.fx.shatter(this.x, this.y - 0.2, K.foe, 12);
        g.shake(0.12);
      }
    } else if (this.st === 'out') {
      if (this.k < 0.85) this.contact = true;
      if (this.k <= 0) {
        this.set('dig', 1.1);
        this.hidden = true;
        this.contact = false;
      }
    }
  }
}

/** 冠兵: 塔の精鋭。間合いで技を選ぶ。 */
class Guard extends Foe {
  constructor(g, e) {
    super(g, e, { hw: 0.5, h: 1.8, hp: 48, value: 20, weight: 3.5, gv: 46 });
    this.set('walk', 0.6);
  }
  think(dt, g) {
    const dx = this.dx(g),
      ad = Math.abs(dx),
      see = this.sees(g, 13);
    if (this.st === 'walk') {
      if (see) this.face = sign(dx);
      if (this.ground && (this.wallHit || this.ledge(g))) {
        if (!see) this.face *= -1;
        this.vx = 0;
      } else if (this.hurtT <= 0) this.vx = approach(this.vx, this.face * (see ? 3 : 1.2), 18 * dt);
      if (see && this.k <= 0 && this.ground) {
        if (ad < 2.8) (this.set('wind', 0.36), (this.combo = 2));
        else if (Math.random() < 0.5) this.set('dwind', 0.42);
        else this.set('jwind', 0.34);
        g.sfx('tick');
      }
    } else if (this.st === 'wind') {
      this.vx = 0;
      if (this.k <= 0) {
        this.set('slash', 0.16);
        this.vx = this.face * 11;
        this.combo--;
        g.sfx('slashFoe');
        g.fx.foeArc(this.x + this.face * 0.8, this.y - 0.9, 2, this.face);
      }
    } else if (this.st === 'slash') {
      this.vx = approach(this.vx, 0, 50 * dt);
      this.swing(g, 2.4);
      if (this.k <= 0) {
        if (this.combo > 0) {
          this.face = sign(dx);
          this.set('wind', 0.2);
        } else this.set('rest', 0.6);
      }
    } else if (this.st === 'dwind') {
      this.vx = -this.face;
      if (this.k <= 0) {
        this.set('dash', 0.32);
        g.sfx('charge');
      }
    } else if (this.st === 'dash') {
      this.vx = this.face * 19;
      this.swing(g, 1.3);
      if (this.k <= 0 || this.wallHit || this.ledge(g, this.face, 0.5)) {
        this.vx *= 0.1;
        this.set('rest', 0.7);
      }
    } else if (this.st === 'jwind') {
      this.vx = 0;
      if (this.k <= 0) {
        this.vy = -18;
        this.vx = clamp(dx * 1.3, -10, 10);
        this.ground = false;
        this.set('air');
      }
    } else if (this.st === 'air') {
      if (this.ground && this.vy >= 0) {
        this.vx = 0;
        this.set('rest', 0.75);
        g.shake(0.25);
        g.sfx('slam');
        for (const s of [-1, 1])
          g.addShot({ kind: 'wave', x: this.x + s * 0.7, y: this.y, vx: s * 9, vy: 0, life: 0.8, tall: 1.1 });
      }
    } else {
      this.vx = approach(this.vx, 0, 40 * dt);
      if (this.k <= 0) this.set('walk', 0.35);
    }
  }
  swing(g, r) {
    const f = this.face;
    if (
      overlap(g.p.hurtbox(), {
        x0: Math.min(this.x, this.x + f * r),
        x1: Math.max(this.x, this.x + f * r),
        y0: this.y - 1.8,
        y1: this.y,
      })
    )
      g.p.hurt(1, this.x, g);
  }
}

export const FOES = {
  crawler: Crawler,
  drifter: Drifter,
  swarm: Swarm,
  hopper: Hopper,
  spitter: Spitter,
  lancer: Lancer,
  mirror: Mirror,
  bat: Bat,
  seer: Seer,
  burrower: Burrower,
  guard: Guard,
};
