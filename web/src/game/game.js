import { CELL_W, CELL_H, MOVE, MAX_STEP, ABIL, ABIL_INFO, CHARMS, FRAGMENTS } from './tuning.js';
import { Grid } from './level.js';
import { WORLD, BIOMES } from './world.js';
import { Player } from './player.js';
import { FOES } from './foes.js';
import { BOSSES } from './bosses.js';
import {
  Item,
  Gate,
  Lever,
  Shrine,
  Stele,
  Npc,
  Bloom,
  Bubble,
  Crumble,
  Deposit,
  Lamp,
  Stalactite,
  Drop,
  Shot,
} from './entities.js';
import { Fx } from './fx.js';
import { overlap, clamp, hashStr } from '../core/util.js';
import { K, mix3 } from './colors.js';
import { talkOpa, talkLira } from './story.js';

const ENTS = {
  item: Item,
  gate: Gate,
  lever: Lever,
  shrine: Shrine,
  stele: Stele,
  npc: Npc,
  bloom: Bloom,
  bubble: Bubble,
  crumble: Crumble,
  deposit: Deposit,
  lamp: Lamp,
  stal: Stalactite,
};
export const SAVE_VERSION = 2;
const EASY_SPEED = 0.84; // やさしい: 敵と弾の時間をゆるめる

export const newSave = (easy = false) => ({
  v: SAVE_VERSION,
  easy,
  abil: {},
  got: {},
  flags: {},
  read: {},
  visited: {},
  seen: {},
  shrines: {},
  charms: [],
  equipped: [],
  hearts: 0,
  vessels: 0,
  blade: 0,
  slots: 2,
  shards: 0,
  spawn: { room: 'D1', x: 5, y: 10 },
  time: 0,
  deaths: 0,
  bosses: {},
  done: false,
  room: 'D1',
  hints: {},
  pins: [],
});

export const NO_INPUT = {
  x: 0,
  y: 0,
  jump: false,
  jumpP: false,
  atkP: false,
  dashP: false,
  light: false,
  lightP: false,
  dropP: false,
  useP: false,
};

/**
 * ゲーム本体。DOM にも WebGL にも依存しないので Node 上でも動き、
 * tests/ のソルバーとボットがそのまま遊んで検証できる。
 */
export class Game {
  constructor({ ui, sfx, store } = {}) {
    this.ui = ui || nullUi();
    this.sfxOut = sfx || (() => {});
    this.store = store || { save() {}, load: () => null };
    this.fx = new Fx();
    this.p = new Player();
    this.save = newSave();
    this.mode = 'title'; // title | play | trans | dead | end
    this.clock = 0;
    this.stop = 0;
    this.slowT = 0;
    this.slowK = 1;
    this.shakeV = 0;
    this.flashV = 0;
    this.fade = 1;
    this.lights = [];
    this.killedAt = {};
    this.moves = 0;
    this.walkIn = 0;
    this.offerE = null;
    this.boss = null;
    this.onEnter = null;
  }
  // ---- 進行データ ----
  get easy() {
    return this.save.easy;
  }
  has(a) {
    return !!this.save.abil[a];
  }
  charm(c) {
    return this.save.equipped.includes(c);
  }
  maxHp() {
    return 5 + this.save.hearts + (this.easy ? 2 : 0);
  }
  maxLight() {
    return 100 + this.save.vessels * 34;
  }
  scaleDamage(v) {
    return v;
  }
  frags() {
    return Object.keys(FRAGMENTS).filter((k) => this.save.got['item:frag:' + k]).length;
  }
  persist() {
    this.save.room = this.room?.id || this.save.room;
    this.store.save(this.save);
  }

  start(save) {
    this.save = save;
    this.killedAt = {};
    this.moves = 0;
    this.frozenForStory = false;
    this.ending = false;
    this.walkIn = 0;
    this.rise = 0;
    this.stop = 0;
    this.slowT = 0;
    this.held = null;
    this.p = new Player();
    this.p.hp = this.maxHp();
    this.enter(save.spawn.room, save.spawn.x, save.spawn.y);
    this.p.sit = !!save.shrines[save.spawn.room];
    this.mode = 'play';
    this.fade = 1;
    this.fadeTo = 0;
  }

  // ---- 部屋 ----
  enter(id, x, y) {
    const def = typeof id === 'string' ? WORLD.rooms[id] : id;
    id = def.id;
    this.room = def;
    this.pal = BIOMES[def.biome];
    this.grid = new Grid(def);
    this.foes = [];
    this.gates = [];
    this.ents = [];
    this.shots = [];
    this.zones = [];
    this.drops = [];
    this.arena = null;
    this.boss = null;
    this.beams = def.beams.map((b) => ({ ...b, off: b.off && !this.save.flags['beam:' + b.id] }));
    this.fx.clear();
    this.fx.dustCol = mix3(this.pal.top, K.bone, 0.45);
    this.p.place(x, y);
    for (const e of def.ents) {
      if (e.t === 'foe') {
        if (this.killedAt[e.id] === undefined) this.foes.push(new FOES[e.kind](this, e));
      } else if (e.t === 'arena') {
        if (!this.save.flags['arena:' + e.id]) this.arena = { ...e, on: false, wave: -1 };
      } else if (e.t === 'boss') {
        this.bossDef = e;
        if (!this.save.bosses[e.kind]) this.boss = { def: e, e: null };
      } else if (ENTS[e.t]) {
        const o = new ENTS[e.t](this, e);
        if (o.gone) continue;
        this.ents.push(o);
        if (e.t === 'gate') this.gates.push(o);
      }
    }
    const first = !this.save.visited[id];
    this.save.visited[id] = 1;
    this.save.room = id;
    this.offerE = null;
    this.onEnter?.(def, first);
  }
  neighbor(wx, wy) {
    const cx = Math.floor(wx / CELL_W),
      cy = Math.floor(wy / CELL_H);
    return WORLD.cell[cx + ',' + cy];
  }
  checkExit() {
    const p = this.p,
      r = this.room,
      c = p.y - 0.75;
    let dir = null,
      wx = r.x0 + p.x,
      wy = r.y0 + c;
    if (p.x < 0) {
      dir = 'L';
      wx = r.x0 - 0.5;
    } else if (p.x > r.W) {
      dir = 'R';
      wx = r.x0 + r.W + 0.5;
    } else if (c < 0) {
      dir = 'U';
      wy = r.y0 - 0.5;
    } else if (c > r.H) {
      dir = 'D';
      wy = r.y0 + r.H + 0.5;
    }
    if (!dir) return;
    const n = this.neighbor(wx, wy);
    if (!n) {
      p.x = clamp(p.x, 0.5, r.W - 0.5);
      if (c > r.H) this.hazard();
      return;
    }
    this.go = { dir, to: n, x: r.x0 + p.x, y: r.y0 + p.y, vx: p.vx, vy: p.vy, k: 0, sw: false, ride: p.ride >= 0 };
    this.mode = 'trans';
  }
  stepTransition(dt) {
    const g = this.go;
    g.k += dt;
    if (!g.sw) {
      this.fade = Math.min(1, g.k / 0.16);
      if (g.k < 0.17) return;
      g.sw = true;
      this.moves++;
      for (const id in this.killedAt) if (this.moves - this.killedAt[id] > 4) delete this.killedAt[id];
      const n = WORLD.rooms[g.to],
        p = this.p;
      let x = g.x - n.x0,
        y = g.y - n.y0;
      if (g.dir === 'R') x = 0.55;
      if (g.dir === 'L') x = n.W - 0.55;
      if (g.dir === 'D') y = 1.7;
      if (g.dir === 'U') y = n.H - 0.05;
      const keep = { face: p.face, airDash: 1, airJump: 1 };
      this.enter(g.to, x, y);
      Object.assign(p, keep);
      p.vx = g.vx;
      p.vy = g.dir === 'U' ? -23 : g.dir === 'D' ? Math.min(g.vy, 12) : g.vy;
      p.jumping = false;
      p.ground = false;
      p.launchT = 0;
      this.walkIn = g.dir === 'L' || g.dir === 'R' ? 0.2 : 0;
      this.walkDir = g.dir === 'R' ? 1 : -1;
      this.unstick(p);
      this.rise = g.dir === 'U' ? 0.42 : 0;
      this.persist();
    } else {
      this.mode = 'play';
      this.fadeTo = 0;
      this.fade = 1;
    }
  }

  // ---- 1 フレーム ----
  update(dt, inp) {
    this.clock += dt;
    if (this.fadeTo !== undefined && this.fade !== this.fadeTo && this.mode !== 'trans')
      this.fade =
        this.fade < this.fadeTo
          ? Math.min(this.fadeTo, this.fade + dt * 4.5)
          : Math.max(this.fadeTo, this.fade - dt * 4.5);
    this.shakeV = Math.max(0, this.shakeV - dt * 2.2 * (0.4 + this.shakeV));
    this.flashV = Math.max(0, this.flashV - dt * 2.4);
    if (this.mode === 'trans') {
      this.stepTransition(dt);
      return;
    }
    if (this.mode === 'dead') {
      this.stepDead(dt);
      return;
    }
    if (this.mode !== 'play') return;
    if (this.ui.busy?.()) {
      this.fx.update(dt);
      return;
    }
    if (this.stop > 0) {
      this.stop -= dt;
      this.held = mergeInput(this.held, inp);
      return;
    }
    if (this.held) {
      inp = mergeInput(this.held, inp);
      this.held = null;
    }
    let sdt = dt;
    if (this.slowT > 0) {
      this.slowT -= dt;
      sdt *= this.slowK;
    }
    this.save.time += dt;
    const n = Math.max(1, Math.ceil(sdt / MAX_STEP - 1e-6)),
      h = sdt / n;
    for (let i = 0; i < n && this.mode === 'play'; i++) {
      this.step(h, i === 0 ? inp : { ...inp, ...EDGE_OFF });
      if (this.stop > 0) break;
    }
  }

  step(dt, inp) {
    const p = this.p;
    this.time = (this.time || 0) + dt;
    this.lights.length = 0;
    this.offerE = null;
    if (this.walkIn > 0) {
      this.walkIn -= dt;
      inp = { ...NO_INPUT, x: this.walkDir };
    }
    if (this.frozenForStory) inp = NO_INPUT;
    if (this.rise > 0) {
      this.rise -= dt;
      if (p.vy > -14) p.vy = Math.min(p.vy, -10);
    }
    p.step(dt, inp, this);
    const ft = this.easy ? dt * EASY_SPEED : dt;
    for (const l of [this.ents, this.drops]) for (let i = 0; i < l.length; i++) l[i].update(dt, this);
    for (const l of [this.foes, this.shots, this.zones])
      for (let i = 0; i < l.length; i++) l[i].update(l[i].mine ? dt : ft, this);
    this.ents = this.ents.filter((e) => !e.gone);
    this.foes = this.foes.filter((e) => !e.gone);
    this.shots = this.shots.filter((e) => !e.gone);
    this.zones = this.zones.filter((e) => !e.gone);
    this.drops = this.drops.filter((e) => !e.gone);
    this.fx.update(dt);
    this.checkHazards();
    this.checkArena(dt);
    this.checkBoss();
    if (this.offerE && p.ground && inp.useP && !p.dead && !p.sit) {
      p.vx = 0;
      this.offerE.interact(this);
    } else if (p.sit && inp.useP) this.ui.shrineMenu(this);
    if (p.sit) this.ui.prompt({ x: p.x, y: p.y, lift: 3.6 }, '印を刻む・灯渡り');
    else this.ui.prompt(this.offerE, this.offerText);
    if ((this.lookT = (this.lookT || 0) - dt) < 0) {
      this.lookT = 0.25;
      this.look();
    }
    if (!p.dead) this.checkExit();
  }
  /** 目にした仕掛けや宝を地図に書き留める */
  look() {
    const p = this.p,
      s = this.save.seen;
    for (const e of this.ents)
      if ((e.type === 'gate' || e.type === 'item') && !s[e.id] && Math.abs(e.x - p.x) < 14 && Math.abs(e.y - p.y) < 9)
        s[e.id] = 1;
    if (this.boss) s['boss:' + this.boss.def.kind] = 1;
  }
  offer(e, text) {
    this.offerE = e;
    this.offerText = text;
  }

  // ---- 危険 ----
  hazardAt(b) {
    for (const s of this.room.spikes) {
      const m = 0.22,
        d = 0.38;
      const r = { x0: s.x + m, x1: s.x + s.w - m, y0: s.y + m, y1: s.y + s.h - m };
      if (s.dir === 'up') {
        r.y0 = s.y + d;
        r.y1 = s.y + s.h;
      } else if (s.dir === 'down') {
        r.y0 = s.y;
        r.y1 = s.y + s.h - d;
      } else if (s.dir === 'left') {
        r.x0 = s.x + d;
        r.x1 = s.x + s.w;
        r.y0 = s.y + 0.1;
        r.y1 = s.y + s.h - 0.1;
      } else {
        r.x0 = s.x;
        r.x1 = s.x + s.w - d;
        r.y0 = s.y + 0.1;
        r.y1 = s.y + s.h - 0.1;
      }
      if (overlap(b, r)) return s;
    }
    return null;
  }
  nearHazard(x, y, r) {
    return this.room.spikes.some((s) => x > s.x - r && x < s.x + s.w + r && y > s.y - 1 && y < s.y + s.h + 1.5);
  }
  checkHazards() {
    const p = this.p;
    if (!p.dead && p.ride < 0 && this.hazardAt(p.hurtbox())) this.hazard();
  }
  hazard() {
    const p = this.p;
    if (p.dead) return;
    p.hp -= 1;
    this.fx.hurt(p);
    this.sfx('hurt');
    this.shake(0.4);
    this.hitstop(0.08);
    this.ui.hp(this);
    if (p.hp <= 0) {
      p.hp = 0;
      p.dead = true;
      p.deadT = 0;
      this.onDeath();
      return;
    }
    this.fade = 1;
    this.fadeTo = 0;
    p.place(p.safeX, p.safeY);
    p.inv = 1.2;
    p.hurtT = 0.25;
    p.dashT = 0;
    this.unstick(p);
  }
  crumbleAt(x, y) {
    return this.ents.some((e) => e.type === 'crumble' && e.on(x) && Math.abs(e.y - y) < 0.3);
  }
  unstick(p) {
    if (this.grid.boxFree(p.x, p.y, p.hw, p.h)) return;
    for (let r = 0.1; r < 4; r += 0.1)
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2,
          x = p.x + Math.cos(a) * r,
          y = p.y + Math.sin(a) * r;
        if (this.grid.boxFree(x, y, p.hw, p.h)) {
          p.x = x;
          p.y = y;
          return;
        }
      }
  }

  // ---- 斬撃の判定 ----
  strike(b, dmg, dx, dy, id, shot = false) {
    let out = null;
    const merge = (r) => {
      if (!r) return;
      out ||= {};
      for (const k in r) out[k] = k === 'light' || k === 'boost' ? Math.max(out[k] || 0, r[k]) : out[k] || r[k];
    };
    for (const f of [...this.foes]) if (!f.gone) merge(f.strike(b, dmg, dx, dy, id, this, shot));
    for (const e of this.ents) if (e.strike && !e.gone) merge(e.strike(b, dmg, dx, dy, id, this));
    if (!shot) for (const s of this.shots) if (s.strike) merge(s.strike(b, dmg, dx, dy, id, this));
    if (!shot && dy > 0 && !out) {
      const s = this.hazardAt({ x0: b.x0 + 0.3, x1: b.x1 - 0.3, y0: b.y0, y1: b.y1 });
      if (s && s.dir === 'up') {
        out = { pogo: true };
        this.fx.clink((b.x0 + b.x1) / 2, s.y + 0.4);
        this.sfx('clink');
      }
    }
    return out;
  }
  shoot(o) {
    this.shots.push(new Shot(o));
  }
  addShot(o) {
    this.shots.push(new Shot(o));
  }
  spawnFoe(kind, x, y, o = {}) {
    const f = new FOES[kind](this, { id: 'sp' + Math.random(), kind, x, y, ...o });
    f.asleep = false;
    f.spawned = true;
    this.foes.push(f);
    this.fx.burst(x, y - 0.6, [1, 0.32, 0.46], 16);
    return f;
  }
  spill(x, y, n) {
    while (n > 0) {
      const v = n >= 12 ? 5 : 1;
      this.drops.push(new Drop(x, y, v));
      n -= v;
    }
  }
  killed(f) {
    if (f.id && !String(f.id).startsWith('sp')) this.killedAt[f.id] = this.moves;
    this.save.kills = (this.save.kills || 0) + 1;
  }

  // ---- 演出 ----
  sfx(n, v) {
    this.sfxOut(n, v);
  }
  hitstop(t) {
    this.stop = Math.max(this.stop, t);
  }
  shake(v) {
    this.shakeV = Math.min(1.2, Math.max(this.shakeV, v));
  }
  flash(v) {
    this.flashV = Math.max(this.flashV, v);
  }
  slow(k, t) {
    this.slowK = k;
    this.slowT = t;
  }
  light(x, y, r, a = 1) {
    this.lights.push([x, y, r, a]);
  }

  onHurt(p) {
    this.fx.hurt(p);
    this.sfx('hurt');
    this.shake(0.5);
    this.hitstop(0.13);
    this.flash(0.12);
    this.ui.hp(this);
    if (this.charm('thorn'))
      for (const f of [...this.foes])
        if (!f.hidden && Math.hypot(f.x - p.x, f.cy - p.y) < 4.5) f.take(12, Math.sign(f.x - p.x), 0, this);
  }
  onDeath() {
    this.sfx('death');
    this.slow(0.2, 0.8);
    this.save.deaths++;
    this.fx.death(this.p.x, this.p.y - 0.8, 2);
    this.mode = 'dead';
    this.deadT = 0;
    this.sfx('musicStop');
  }
  stepDead(dt) {
    this.deadT += dt;
    this.fx.update(dt);
    this.p.anim += dt;
    if (this.deadT > 1.1) this.fade = Math.min(1, (this.deadT - 1.1) / 0.5);
    if (this.deadT > 1.9) {
      const s = this.save.spawn;
      this.killedAt = {};
      this.p = new Player();
      this.p.hp = this.maxHp();
      this.p.light = 0;
      this.enter(s.room, s.x, s.y);
      this.p.sit = !!this.save.shrines[s.room];
      this.mode = 'play';
      this.fade = 1;
      this.fadeTo = 0;
      this.persist();
      this.ui.hp(this);
      this.ui.boss(null);
    }
  }

  // ---- 待ち伏せとボス ----
  checkArena() {
    const a = this.arena,
      p = this.p;
    if (!a || p.dead) return;
    if (!a.on) {
      if (p.x > a.x && p.x < a.x + a.w && p.y > a.y && p.y <= a.y + a.h + 0.1 && p.ground) {
        a.on = true;
        this.setArenaGates('arena', false);
        this.sfx('arena');
        a.wait = 0.7;
      }
      return;
    }
    if (this.foes.some((f) => f.arena)) return;
    a.wait -= 1 / 120;
    if (a.wait > 0) return;
    a.wave++;
    if (a.wave >= a.waves.length) {
      this.save.flags['arena:' + a.id] = 1;
      this.arena = null;
      this.setArenaGates('arena', true);
      this.sfx('secret');
      this.ui.toast('静けさが戻った');
      this.persist();
      return;
    }
    for (const [k, x, y] of a.waves[a.wave]) this.spawnFoe(k, x, y, { arena: true });
    a.wait = 0.8;
  }
  setArenaGates(kind, open) {
    for (const g of this.gates) if (g.kind === kind) g.setOpen(this, open, false);
  }
  checkBoss() {
    const b = this.boss,
      p = this.p;
    if (!b || b.e || p.dead) return;
    const t = b.def.trigger;
    if (p.x < t[0] || p.x > t[1] || p.y < t[2] || !p.ground) return;
    this.setArenaGates('boss', false);
    b.e = new BOSSES[b.def.kind](this, { ...b.def, id: 'boss', kind: b.def.kind });
    this.foes.push(b.e);
    this.sfx('roar');
    this.shake(0.5);
    this.ui.bossIntro(b.e.name, b.e.en);
    this.ui.boss(1);
    this.sfx('musicBoss', b.def.kind);
  }
  bossDying() {
    this.sfx('musicStop');
    for (const f of [...this.foes]) if (!f.boss) f.die(this);
  }
  bossDown(b) {
    const d = this.bossDef;
    this.save.bosses[d.kind] = 1;
    this.boss = null;
    this.ui.boss(null);
    this.setArenaGates('boss', true);
    const drop = (kind, dx) => {
      const e = new Item(this, {
        t: 'item',
        id: 'item:' + kind,
        kind,
        x: clamp(b.x + dx, d.arenaRect.x0 + 1.5, d.arenaRect.x1 - 1.5),
        y: b.cy,
      });
      e.vy = -9;
      if (!e.gone) this.ents.push(e);
    };
    (d.drops || []).forEach((k, i, l) => drop(k, (i - (l.length - 1) / 2) * 3));
    this.persist();
    this.sfx('musicRoom');
    if (d.kind === 'crown') {
      this.save.done = true;
      this.frozenForStory = true;
      this.ending = true;
      this.persist();
      this.ui.ending(this);
    }
  }

  // ---- 拾う・休む・話す ----
  collect(it) {
    const s = this.save,
      [k, v] = it.kind.split(':');
    s.got[it.id] = 1;
    this.p.vx = 0;
    this.fx.burst(it.x, it.y - 1, it.color, 30);
    this.fx.shock(it.x, it.y - 1, 1);
    this.sfx(ABIL_INFO[k] || k === 'frag' ? 'ability' : 'item');
    this.flash(0.35);
    if (ABIL_INFO[k]) {
      s.abil[k] = 1;
      this.ui.getAbility(k);
    } else if (k === 'frag')
      this.ui.getItem(FRAGMENTS[v].name, `三つのうち ${this.frags()} つめ。迷宮に、色がひとつ戻った。`, 'frag-' + v);
    else if (k === 'heart') {
      s.hearts++;
      this.p.hp = this.maxHp();
      this.ui.getItem('命晶', '体力の上限が 1 増えた。', 'heart');
    } else if (k === 'vessel') {
      s.vessels++;
      this.p.light = this.maxLight();
      this.ui.getItem('光の器', '溜めておける光が増えた。', 'vessel');
    } else if (k === 'blade') {
      s.blade++;
      this.ui.getItem('虹砥石', '晶刃が鋭くなった。', 'blade');
    } else if (k === 'slot') {
      s.slots++;
      this.ui.getItem('印座', '一度に刻める印がひとつ増えた。', 'slot');
    } else if (k === 'charm') {
      this.giveCharm(v);
      this.ui.getItem(CHARMS[v].name, CHARMS[v].text + '\n灯火の祠で刻むことができる。', 'charm');
    }
    this.ui.hp(this);
    this.persist();
  }
  giveCharm(c) {
    const s = this.save;
    if (!s.charms.includes(c)) s.charms.push(c);
    if (s.equipped.length < s.slots && !s.equipped.includes(c)) s.equipped.push(c);
  }
  rest(sh) {
    const p = this.p,
      s = this.save,
      first = !s.shrines[this.room.id];
    s.shrines[this.room.id] = [sh.x, sh.y];
    s.spawn = { room: this.room.id, x: sh.x, y: sh.y };
    p.x = sh.x;
    p.vx = 0;
    p.sit = true;
    p.hp = this.maxHp();
    this.killedAt = {};
    this.sfx('rest');
    this.fx.heal(p);
    this.ui.hp(this);
    this.persist();
    this.ui.toast(first ? '灯火の祠に火が灯った' : '記録した');
  }
  warp(id) {
    const [x, y] = this.save.shrines[id];
    this.save.spawn = { room: id, x, y };
    this.enter(id, x, y);
    this.p.sit = true;
    this.killedAt = {};
    this.fade = 1;
    this.fadeTo = 0;
    this.sfx('ride');
    this.flash(0.4);
    this.persist();
  }
  talk(n) {
    this.focus = n;
    (n.kind === 'opa' ? talkOpa : talkLira)(this);
  }

  /** 達成率 (地図と結末の画面に出す) */
  completion() {
    return completion(this.save);
  }
}

/** 達成率: 拾い物・ボス・訪れた部屋 */
export function completion(s) {
  const all = WORLD.items.length + Object.keys(BOSSES).length + WORLD.list.length,
    got =
      WORLD.items.filter((i) => s.got[i.id]).length +
      Object.keys(s.bosses).length +
      WORLD.list.filter((r) => s.visited[r.id]).length;
  return Math.floor((got / all) * 100);
}

const EDGE_OFF = { jumpP: false, atkP: false, dashP: false, lightP: false, dropP: false, useP: false };
function mergeInput(a, b) {
  if (!a) return b;
  const o = { ...b };
  for (const k in EDGE_OFF) o[k] = a[k] || b[k];
  return o;
}

export function nullUi() {
  const base = {
    busy: () => false,
    dialog(lines, cb) {
      cb?.();
    },
  };
  return new Proxy(base, { get: (t, k) => t[k] || (() => {}) });
}
export { hashStr, MOVE, ABIL };
