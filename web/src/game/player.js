import { MOVE as M, COMBAT as C, ABIL } from './tuning.js';
import { approach, clamp, segDist, sign, hypot } from '../core/util.js';
import { moveX, moveY } from './level.js';

/**
 * 旅人。状態はすべて平坦な数値で持つ (検証用ソルバーが Object.assign で複製できるようにするため)。
 */
export class Player {
  constructor() {
    this.hw = M.hw;
    this.h = M.h;
    this.x = 0;
    this.y = 0;
    this.vx = 0;
    this.vy = 0;
    this.face = 1;
    this.ground = false;
    this.wall = 0;
    this.coyote = 0;
    this.jbuf = 0;
    this.abuf = 0;
    this.dbuf = 0;
    this.jumping = false;
    this.airDash = 1;
    this.airJump = 1;
    this.dashT = 0;
    this.dashCd = 0;
    this.dashDir = 1;
    this.wjLock = 0;
    this.dropT = 0;
    this.launchT = 0;
    this.ride = -1;
    this.rideSeg = 0;
    this.rideDir = 1;
    this.ridePos = 0;
    this.rideCd = 0;
    this.atkT = 0;
    this.atkCd = 0;
    this.atkDir = 0;
    this.atkId = 0;
    this.atkAlt = false;
    this.atkHit = false;
    this.lightT = -1;
    this.healing = false;
    this.healT = 0;
    this.hp = 5;
    this.light = 0;
    this.inv = 0;
    this.hurtT = 0;
    this.dead = false;
    this.deadT = 0;
    this.safeX = 0;
    this.safeY = 0;
    this.safeT = 0;
    this.sit = false;
    this.pose = null;
    this.anim = 0;
    this.landT = 0;
    this.runT = 0;
    this.stepT = 0.8;
    this.stepN = 0;
    this.fallV = 0;
  }

  get cx() {
    return this.x;
  }
  get cy() {
    return this.y - this.h * 0.55;
  }

  place(x, y) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.ride = -1;
    this.dashT = 0;
    this.atkT = 0;
    this.healing = false;
    this.lightT = -1;
    this.sit = false;
    this.safeX = x;
    this.safeY = y;
  }

  refresh() {
    this.airDash = 1;
    this.airJump = 1;
  }

  hurtbox() {
    return { x0: this.x - 0.27, x1: this.x + 0.27, y0: this.y - 1.38, y1: this.y - 0.08 };
  }

  dmg(g) {
    const s = g.save;
    let d = C.dmg[clamp(s.blade, 0, C.dmg.length - 1)];
    if (g.charm('glass')) d *= 1.6;
    return d;
  }

  step(dt, inp, g) {
    this.anim += dt;
    this.coyote -= dt;
    this.jbuf -= dt;
    this.abuf -= dt;
    this.dbuf -= dt;
    this.dashCd -= dt;
    this.wjLock -= dt;
    this.dropT -= dt;
    this.launchT -= dt;
    this.rideCd -= dt;
    this.atkCd -= dt;
    this.inv -= dt;
    this.hurtT -= dt;
    this.landT -= dt;
    if (this.dead) {
      this.deadT += dt;
      return;
    }
    if (inp.jumpP) this.jbuf = M.jumpBuffer;
    if (inp.atkP) this.abuf = 0.15;
    if (inp.dashP) this.dbuf = 0.13;

    if (this.sit) {
      this.vx = 0;
      if (inp.x || inp.jumpP || inp.atkP || inp.dashP) {
        this.sit = false;
        this.jbuf = this.abuf = this.dbuf = 0;
      }
      return;
    }
    if (this.ride >= 0) {
      this.stepRide(dt, inp, g);
      return;
    }

    const stun = this.hurtT > 0;
    const ix = stun || this.healing ? 0 : inp.x;
    const swift = g.charm('swift');

    // ---- 疾光 ----
    if (
      this.dbuf > 0 &&
      !stun &&
      !this.healing &&
      g.has(ABIL.DASH) &&
      this.dashCd <= 0 &&
      this.dashT <= 0 &&
      (this.ground || this.airDash > 0)
    ) {
      this.dbuf = 0;
      this.dashDir = this.wall && !this.ground ? -this.wall : ix || this.face;
      this.face = this.dashDir;
      this.dashT = M.dashT;
      this.dashCd = M.dashCd * (swift ? 0.75 : 1);
      if (!this.ground) this.airDash = 0;
      this.jumping = false;
      this.lightT = -1;
      g.fx.dash(this);
      g.sfx('dash');
    }

    if (this.dashT > 0) {
      this.dashT -= dt;
      this.vx = this.dashDir * M.dashV;
      this.vy = 0;
      const phase = g.has(ABIL.REFRACT);
      if (phase && this.rideCd <= 0 && this.tryRide(g, inp)) return;
      const hit = moveX(g.grid, this, this.vx * dt, phase);
      if (hit) this.dashT = 0;
      if (this.dashT <= 0) {
        // 帳の中で止まらないよう、抜けるまで疾光を延ばす
        if (phase && !g.grid.boxFree(this.x, this.y, this.hw, this.h)) this.dashT = hit ? 0 : 0.02;
        else this.vx = this.dashDir * M.run * 0.9;
        if (hit) g.unstick(this);
      }
      this.probe(g);
      if (this.ground) {
        this.coyote = M.coyote;
        this.airDash = 1;
      }
      if (this.jbuf > 0 && this.coyote > 0) {
        this.dashT = 0;
        this.vx = this.dashDir * M.run * 1.25;
        this.jump(g);
      }
      this.tryAttack(inp, g);
      this.stepAttack(dt, g);
      return;
    }

    // ---- 横移動 ----
    const top = M.run * (swift ? 1.14 : 1);
    if (this.wjLock <= 0 && this.launchT <= 0 && !stun) {
      this.vx = approach(this.vx, ix * top, (this.ground ? M.accGround : M.accAir) * dt);
      if (ix && this.atkT <= 0) this.face = ix;
    } else if (stun || this.launchT > 0) {
      this.vx = approach(this.vx, ix * top, (stun ? 14 : 24) * dt);
    }

    // ---- 重力 (正確に積分して、フレームレートで跳躍の高さが変わらないようにする) ----
    let grav = M.gravity;
    if (this.jumping && inp.jump && Math.abs(this.vy) < M.apexV) grav *= M.apexGravity;
    const claw = g.has(ABIL.CLAW);
    const sliding = claw && !this.ground && this.wall !== 0 && ix === this.wall && this.vy > 0;
    const maxFall = sliding ? M.slideV : M.fallMax;
    let nvy = Math.min(this.vy + grav * dt, Math.max(maxFall, this.vy - 60 * dt));
    if (this.jumping && !inp.jump && nvy < -M.jumpCutV && this.launchT <= 0) {
      nvy = -M.jumpCutV;
      this.jumping = false;
    }
    let dy = (this.vy + nvy) * 0.5 * dt;
    this.vy = nvy;
    if (this.vy > 0) this.jumping = false;

    // ---- 跳躍 ----
    if (this.jbuf > 0 && !stun) {
      const t = this.onBridge(g);
      if (this.ground && inp.y > 0 && t) {
        this.dropT = 0.2;
        this.jbuf = 0;
        this.ground = false;
        this.coyote = 0;
        this.vy = 3;
      } else if (this.coyote > 0) {
        this.jump(g);
      } else if (claw && this.wall !== 0) {
        this.vx = -this.wall * M.wallJumpVx;
        this.vy = -M.wallJumpVy;
        this.face = -this.wall;
        this.wjLock = M.wallLock;
        this.jumping = true;
        this.jbuf = 0;
        this.wall = 0;
        this.refresh();
        g.fx.wallJump(this);
        g.sfx('jump');
      } else if (g.has(ABIL.WING) && this.airJump > 0) {
        this.vy = -M.wingV;
        this.airJump = 0;
        this.jumping = true;
        this.jbuf = 0;
        if (this.launchT > 0) this.launchT = 0;
        g.fx.wing(this);
        g.sfx('wing');
      }
    }

    if (this.vy !== nvy) dy = this.vy * dt;

    this.tryAttack(inp, g);
    this.stepLight(dt, inp, g, stun);

    // ---- 移動と衝突 ----
    const wasGround = this.ground;
    this.fallV = this.vy;
    if (moveX(g.grid, this, this.vx * dt)) this.vx = 0;
    if (this.ground && inp.y > 0 && inp.dropP && this.onBridge(g)) this.dropT = 0.2;
    const hy = moveY(g.grid, this, dy, this.dropT > 0);
    if (hy < 0 && !this.cornerFix(g)) {
      this.vy = 0;
      this.jumping = false;
    }
    this.ground = hy > 0;
    if (this.ground) {
      this.coyote = M.coyote;
      this.vy = 0;
      this.launchT = 0;
      this.refresh();
      if (!wasGround) {
        this.landT = 0.16;
        if (this.fallV > 9) {
          g.fx.land(this, this.fallV);
          g.sfx('land', this.fallV / 20);
        }
      }
      this.runT += Math.abs(this.vx) * dt;
      // 一歩の長さ。足が着く瞬間と足音が合うように、姿勢もこの値から決める
      if (Math.abs(this.vx) > 0.8) this.stepT += Math.abs(this.vx) * dt;
      else this.stepT = 0.8;
      if (this.stepT > 1.65) {
        this.stepT -= 1.65;
        this.stepN++;
        g.sfx('step');
        g.fx.step(this);
      }
    }
    this.probe(g);
    if (this.wall && claw && !this.ground && ix === this.wall && this.vy > 0) {
      this.refresh();
      this.face = this.wall;
      g.fx.slide(this, dt);
    }

    this.stepAttack(dt, g);

    // ---- 安全な足場を覚える (棘に落ちたときの戻り先) ----
    if (this.ground && this.inv <= 0 && this.solidUnder(g)) {
      this.safeT += dt;
      if (this.safeT > 0.12 && !g.nearHazard(this.x, this.y, 2.2)) {
        this.safeX = this.x;
        this.safeY = this.y;
        this.safeT = 0;
      }
    } else this.safeT = 0;
  }

  jump(g) {
    this.vy = -M.jumpV;
    this.jumping = true;
    this.jbuf = 0;
    this.coyote = 0;
    this.ground = false;
    this.healing = false;
    g.fx.jump(this);
    g.sfx('jump');
  }

  /** 天井の角に少しだけ当たったときは横へ逃がす */
  cornerFix(g) {
    for (const o of [0.12, 0.24, 0.36, 0.46])
      for (const s of [1, -1]) {
        if (this.vx * s < -0.5) continue;
        if (g.grid.boxFree(this.x + o * s, this.y - 0.08, this.hw, this.h)) {
          this.x += o * s;
          return true;
        }
      }
    return false;
  }

  onBridge(g) {
    const y = Math.floor(this.y + 0.05);
    let any = false;
    for (const x of [this.x - this.hw + 0.01, this.x + this.hw - 0.01]) {
      const t = g.grid.at(Math.floor(x), y);
      if (t === 2) any = true;
      else if (t !== 0) return false;
    }
    return any;
  }
  solidUnder(g) {
    const y = this.y + 0.1;
    return g.grid.solid(this.x - this.hw, y) && g.grid.solid(this.x + this.hw, y) && !g.crumbleAt(this.x, y);
  }

  probe(g) {
    const r = g.grid,
      E = 0.06;
    this.wall = 0;
    for (let i = 0, s = this.face; i < 2; i++, s = -s) {
      const x = this.x + s * (this.hw + E);
      if (r.solid(x, this.y - 0.35) && r.solid(x, this.y - 1.1)) {
        this.wall = s;
        break;
      }
    }
    if (this.dashT > 0) {
      const y = this.y + 0.03;
      this.ground = r.floor(this.x - this.hw + 0.01, y) || r.floor(this.x + this.hw - 0.01, y);
    }
  }

  // ---- 光の道 ----
  tryRide(g, inp) {
    for (let b = 0; b < g.beams.length; b++) {
      const beam = g.beams[b];
      if (beam.off) continue;
      for (let i = 0; i + 1 < beam.pts.length; i++) {
        const [ax, ay] = beam.pts[i],
          [bx, by] = beam.pts[i + 1];
        const { d, t } = segDist(this.x, this.y - 0.75, ax, ay, bx, by);
        if (d > 0.85) continue;
        const len = hypot(bx - ax, by - ay);
        const ux = (bx - ax) / len,
          uy = (by - ay) / len;
        const dot = (inp.x || (inp.y ? 0 : this.dashDir)) * ux + inp.y * uy;
        // 入力がはっきりしていればその向き、曖昧なら光の流れに従う
        this.rideDir = Math.abs(dot) > 0.4 ? sign(dot) : 1;
        this.ride = b;
        this.rideSeg = i;
        this.ridePos = t * len;
        if ((this.rideDir > 0 && i + 2 === beam.pts.length && t > 0.97) || (this.rideDir < 0 && i === 0 && t < 0.03)) {
          this.rideDir *= -1;
        }
        this.dashT = 0;
        this.vx = this.vy = 0;
        this.atkT = 0;
        this.lightT = -1;
        this.refresh();
        g.fx.rideStart(this);
        g.sfx('ride');
        return true;
      }
    }
    return false;
  }

  stepRide(dt, inp, g) {
    const pts = g.beams[this.ride].pts;
    let move = M.rideV * dt;
    let ux = 0,
      uy = 0,
      end = false;
    while (move > 0) {
      const [ax, ay] = pts[this.rideSeg],
        [bx, by] = pts[this.rideSeg + 1];
      const len = hypot(bx - ax, by - ay);
      ux = (bx - ax) / len;
      uy = (by - ay) / len;
      const room = this.rideDir > 0 ? len - this.ridePos : this.ridePos;
      const d = Math.min(room, move);
      this.ridePos += d * this.rideDir;
      move -= d;
      this.x = ax + ux * this.ridePos;
      this.y = ay + uy * this.ridePos + 0.75;
      if (d >= room - 1e-6) {
        const n = this.rideSeg + this.rideDir;
        if (n < 0 || n + 1 >= pts.length) {
          end = true;
          break;
        }
        this.rideSeg = n;
        const l2 = hypot(pts[n + 1][0] - pts[n][0], pts[n + 1][1] - pts[n][1]);
        this.ridePos = this.rideDir > 0 ? 0 : l2;
        g.fx.refract(this);
        g.sfx('refract');
      }
    }
    const dx = ux * this.rideDir,
      dy = uy * this.rideDir;
    if (Math.abs(dx) > 0.2) this.face = sign(dx);
    this.inv = Math.max(this.inv, 0.12);
    g.fx.rideTrail(this, dx, dy);
    if (end || inp.jumpP) {
      this.ride = -1;
      this.rideCd = 0.22;
      this.jbuf = 0;
      this.dbuf = 0;
      this.vx = dx * 13;
      this.vy = inp.jumpP ? -M.jumpV * 0.92 : dy < -0.3 ? -18 : dy * 9 - 5;
      this.jumping = !!inp.jumpP;
      this.launchT = 0.18;
      this.ground = false;
      this.coyote = 0;
      this.refresh();
      g.unstick(this);
      g.fx.rideEnd(this);
      g.sfx('rideEnd');
    }
  }

  // ---- 晶刃 ----
  tryAttack(inp, g) {
    if (this.abuf <= 0 || this.atkCd > 0 || this.hurtT > 0 || this.healing) return;
    this.abuf = 0;
    this.atkDir = inp.y < 0 ? -1 : inp.y > 0 && !this.ground ? 1 : 0;
    if (this.wall && !this.ground && inp.x === this.wall && this.vy > 0 && g.has(ABIL.CLAW) && this.atkDir === 0)
      this.face = -this.wall;
    this.atkT = C.atkActive;
    this.atkCd = C.atkCd;
    this.atkId++;
    this.atkAlt = !this.atkAlt;
    this.atkHit = false;
    this.lightT = -1;
    g.fx.slash(this, this.atkDir, g.charm('long'));
    g.sfx('slash');
  }

  atkBox(g) {
    const R = C.reach * (g.charm('long') ? 1.3 : 1),
      W = C.width,
      cy = this.y - 0.75;
    if (this.atkDir < 0) return { x0: this.x - W * 0.62, x1: this.x + W * 0.62, y0: cy - R - 0.25, y1: cy - 0.1 };
    if (this.atkDir > 0) return { x0: this.x - W * 0.62, x1: this.x + W * 0.62, y0: cy + 0.1, y1: cy + R + 0.25 };
    const f = this.face;
    return {
      x0: Math.min(this.x - f * 0.35, this.x + f * R),
      x1: Math.max(this.x - f * 0.35, this.x + f * R),
      y0: cy - W * 0.55,
      y1: cy + W * 0.5,
    };
  }

  stepAttack(dt, g) {
    if (this.atkT <= 0) return;
    this.atkT -= dt;
    let dmg = this.dmg(g);
    if (this.atkDir > 0 && g.charm('star')) dmg *= 1.5;
    const res = g.strike(this.atkBox(g), dmg, this.atkDir ? 0 : this.face, this.atkDir, this.atkId);
    if (!res) return;
    if (this.atkDir > 0 && (res.pogo || res.hit)) {
      if (!this.atkHit) {
        this.vy = -M.pogoV * (g.charm('star') ? 1.17 : 1) * (res.boost || 1);
        this.jumping = false;
        this.dashT = 0;
        this.launchT = 0;
        this.refresh();
        g.sfx('pogo');
      }
    } else if (this.atkDir === 0 && !this.atkHit && (res.hit || res.clink)) {
      this.vx = -this.face * (res.clink ? 9 : 4.5);
    } else if (this.atkDir < 0 && res.hit && this.vy < 0) this.vy *= 0.6;
    this.atkHit = true;
    if (res.light) this.gain(C.lightPerHit * (g.charm('gleam') ? 1.5 : 1) * res.light, g);
  }

  gain(v, g) {
    this.light = Math.min(g.maxLight(), this.light + v);
  }

  // ---- 光: 短押しで晶弾、長押しで癒光 ----
  stepLight(dt, inp, g, stun) {
    if (stun) {
      this.lightT = -1;
      this.healing = false;
      return;
    }
    if (inp.lightP) this.lightT = 0;
    if (this.lightT >= 0) {
      this.lightT += dt;
      if (!inp.light) {
        if (this.lightT < C.healHold + 0.02 && !this.healing) this.shoot(g, inp);
        this.lightT = -1;
        this.healing = false;
      } else if (!this.healing && this.lightT >= C.healHold) {
        if (this.ground && this.hp < g.maxHp() && this.light >= C.healCost) {
          this.healing = true;
          this.healT = 0;
          g.sfx('focus');
        }
      }
    }
    if (this.healing) {
      if (!this.ground) {
        this.healing = false;
        this.lightT = -1;
        return;
      }
      this.vx = 0;
      this.healT += dt;
      const need = C.healTime * (g.charm('calm') ? 0.55 : 1);
      g.fx.focus(this, this.healT / need, dt);
      if (this.healT >= need) {
        this.light -= C.healCost;
        this.hp = Math.min(g.maxHp(), this.hp + 1);
        this.healT = 0;
        g.fx.heal(this);
        g.sfx('heal');
        if (this.hp >= g.maxHp() || this.light < C.healCost) {
          this.healing = false;
          this.lightT = -1;
        }
      }
    }
  }

  shoot(g, inp) {
    if (!g.has(ABIL.SHOT)) return;
    if (this.light < C.shotCost) {
      g.sfx('deny');
      g.ui.pulseLight();
      return;
    }
    this.light -= C.shotCost;
    const up = inp.y < 0;
    const dirs = g.charm('prism') ? [-0.22, 0, 0.22] : [0];
    for (const a of dirs) {
      const base = up ? -Math.PI / 2 : this.face > 0 ? 0 : Math.PI;
      g.shoot({
        x: this.x + (up ? 0 : this.face * 0.6),
        y: this.y - 0.85,
        a: base + a,
        v: 24,
        dmg: C.shotDmg * (dirs.length > 1 ? 0.6 : 1),
        mine: true,
      });
    }
    if (!this.ground) this.vy = Math.min(this.vy, 0) * 0.3;
    this.vx -= up ? 0 : this.face * 5;
    g.fx.muzzle(this, up);
    g.sfx('shot');
  }

  hurt(amount, sx, g) {
    if (this.inv > 0 || this.dead || g.frozenForStory) return false;
    if (g.charm('glass')) amount *= 2;
    amount = g.scaleDamage(amount);
    this.hp -= amount;
    this.inv = C.invuln * (g.easy ? 1.35 : 1);
    this.healing = false;
    this.lightT = -1;
    this.dashT = 0;
    this.jumping = false;
    this.sit = false;
    const s = this.x >= sx ? 1 : -1;
    this.vx = s * 9;
    this.vy = -11;
    this.hurtT = 0.2;
    this.ground = false;
    g.onHurt(this);
    if (this.hp <= 0) {
      this.hp = 0;
      this.dead = true;
      this.deadT = 0;
      g.onDeath();
    }
    return true;
  }
}
