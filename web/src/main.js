import { Game, newSave, NO_INPUT, SAVE_VERSION } from './game/game.js';
import { WORLD } from './game/world.js';
import { Camera } from './game/camera.js';
import { Renderer } from './gfx/renderer.js';
import { FlatRenderer } from './gfx/flat.js';
import { Input, bindTouch } from './core/input.js';
import { Audio } from './core/audio.js';
import { Haptics } from './core/haptics.js';
import { UI } from './ui/ui.js';
import { clamp, lerp, smooth } from './core/util.js';

const $ = (s) => document.querySelector(s);
const KEY = { save: 'prism.save', set: 'prism.settings' };
const read = (k) => {
  try {
    return JSON.parse(localStorage.getItem(k));
  } catch {
    return null;
  }
};
const write = (k, v) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* 保存できない環境でも遊べるようにする */
  }
};

/** 題字の背景と結末で、迷宮をゆっくり眺めてまわる無人のカメラ */
class Tour {
  constructor(shots) {
    this.game = new Game();
    this.cam = new Camera();
    this.shots = shots;
    this.i = -1;
    this.next();
  }
  next() {
    this.i++;
    const s = this.shots[this.i];
    if (!s) return false;
    this.t = 0;
    this.s = s;
    const g = this.game;
    for (const k of s.abil || []) g.save.abil[k] = 1;
    g.mode = 'tour';
    g.enter(s.room, ...(s.stand || [-9, -9]));
    g.p.face = s.face || 1;
    if (s.empty) g.foes = [];
    this.cap?.(s.text);
    return true;
  }
  update(dt, time) {
    const g = this.game,
      s = this.s,
      c = this.cam;
    this.t += dt;
    const k = clamp(this.t / s.dur, 0, 1),
      e = lerp(k, smooth(0, 1, k), 0.5);
    for (const l of [g.ents, g.foes])
      for (const o of l) {
        if (o.t !== undefined) o.t += dt;
      }
    if (s.stand) {
      g.p.step(dt, NO_INPUT, g);
      g.fx.update(dt);
    }
    const a = c.vh > c.vw ? s.tall : null;
    c.x = clamp(a ? a[0] : lerp(s.from[0], s.to[0], e), c.vw / 2, Math.max(c.vw / 2, g.room.W - c.vw / 2));
    c.y = clamp(
      a ? a[1] : lerp(s.from[1], s.to[1], e),
      Math.min(c.vh, g.room.H) / 2,
      Math.max(g.room.H - c.vh / 2, Math.min(c.vh, g.room.H) / 2),
    );
    g.fade = Math.max(clamp(1 - this.t / 1.1, 0, 1), this.hold ? 0 : clamp((this.t - s.dur + 1) / 1, 0, 1));
    if (this.t >= s.dur && !this.hold) return this.next();
    return true;
  }
}
const TITLE = [
  { room: 'D2', from: [33, 26], to: [33, 26], tall: [40.5, 22.5], dur: 1, stand: [44.5, 24], face: 1, empty: true },
];
const ENDING = [
  {
    room: 'S3',
    from: [12, 12],
    to: [24, 12],
    dur: 8,
    text: '冠が砕け、閉じこめられていた色が、いっせいに空へ溢れた。',
  },
  { room: 'O3', from: [16, 14], to: [28, 10], dur: 8, text: '根の底に、はじめて朝が来た。', empty: true },
  {
    room: 'Z2',
    from: [14, 24],
    to: [32, 16],
    dur: 8,
    text: '雫はひとつずつ、ちがう青で落ちるようになった。',
    empty: true,
  },
  { room: 'A5', from: [16, 10], to: [30, 10], dur: 8, text: '鏡は、映すべきものを思い出した。', empty: true },
  { room: 'C2', from: [16, 30], to: [22, 14], dur: 8, text: '珊瑚は、また伸びはじめている。', empty: true },
  {
    room: 'D2',
    from: [52, 27],
    to: [42, 26],
    dur: 11,
    text: '旅人の名は、どこにも刻まれていない。\nただ、紅い襟巻のことを、灯守だけが覚えている。',
    stand: [44.5, 24],
    empty: true,
  },
];

/** 右手のボタンの中心。画面の右下からの距離 (px) */
const BUTTONS = {
  land: { jump: [64, 62], attack: [164, 70], dash: [70, 162], light: [168, 166], use: [256, 122] },
  port: { jump: [60, 60], attack: [154, 74], dash: [66, 156], light: [158, 172], use: [66, 246] },
};
const DEFAULTS = () => {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  return {
    music: 0.7,
    sfx: 0.8,
    size: 1,
    hud: 'on',
    shake: calm ? 0 : 1,
    flash: calm ? 0 : 1,
    calm: calm ? 1 : 0,
    quality: 'auto',
    text: 1,
    guide: 1,
    auto: 0,
    buzz: 1,
    btn: 1,
    dim: 0.7,
    pos: {},
    easy: 0,
  };
};

class App {
  constructor() {
    this.root = $('#app');
    this.stage = $('#stage');
    this.canvas = $('#view');
    this.settings = { ...DEFAULTS(), ...read(KEY.set) };
    this.store = {
      save: (s) => {
        write(KEY.save, s);
        this.ui?.saved();
      },
      load: () => {
        const s = read(KEY.save);
        return s && s.v === SAVE_VERSION && WORLD.rooms[s.spawn?.room] ? { ...newSave(), ...s } : null;
      },
    };
    this.input = new Input();
    this.haptics = new Haptics(this.input);
    this.input.onTouch = () => this.haptics.tap();
    this.audio = new Audio();
    this.rect = { w: 16, h: 9 };
    this.gfx = this.openGfx();
    this.cam = new Camera();
    this.state = 'title';
    this.time = 0;
    this.game = new Game();
    this.ui = new UI(this);
    this.input.bindKeys(window);
    bindTouch($('#touch'), this.input);
    if (matchMedia('(pointer: coarse)').matches) this.input.setDevice('touch');
    this.input.onDevice(this.input.device);
    for (const t of ['pointerdown', 'keydown', 'touchend'])
      addEventListener(t, () => this.audio.unlock(), { passive: true });
    addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.input.clear();
        if (this.state === 'play' && !this.ui.busy()) this.ui.openPause('map');
        this.audio.ctx?.suspend();
      } else {
        this.audio.ctx?.resume();
        this.last = performance.now();
      }
    });
    this.audio.onRoomMusic = () => this.roomMusic();
    new ResizeObserver(() => this.resize()).observe(this.stage);
    addEventListener('resize', () => this.resize());
    this.applySettings();
    this.resize();
    this.toTitle();
    this.last = performance.now();
    requestAnimationFrame((t) => this.frame(t));
  }
  /** まず WebGL2 で描く。使えない端末では Canvas の描き方に替え、理由を残す。 */
  openGfx() {
    if (location.hash === '#canvas') this.plain = '確認用に選択';
    else
      try {
        return new Renderer(this.canvas, (why) => this.toPlain(why));
      } catch (e) {
        console.warn(e);
        this.plain = e.message;
      }
    return this.plainGfx();
  }
  plainGfx() {
    // 一度 WebGL に使った canvas は 2D には使えないので、差し替える
    const c = this.canvas.cloneNode();
    this.canvas.replaceWith(c);
    this.canvas = c;
    return new FlatRenderer(c);
  }
  /** 遊んでいる途中で描けなくなったら、進行はそのままに描き方だけ替える */
  toPlain(why) {
    if (this.plain) return;
    console.warn(why);
    this.plain = why;
    this.gfx = this.plainGfx();
    this.gfx.quality = this.quality === 'low' ? 0.5 : 1;
    this.resize();
    this.ui?.plain();
  }
  paint(g, cam, dt, ms) {
    // 大きさを変えると絵は消えるので、必ず描く前に決める
    if (this.quality === 'auto' && !document.hidden) this.gfx.adapt(ms);
    try {
      this.gfx.draw(g, cam, this.time, dt, this.look(g));
      if (!this.checked && this.state === 'title' && this.time > 1.6) {
        this.checked = true;
        if (this.gfx.blank()) this.toPlain('命令は通りましたが、画面に何も映りませんでした');
      }
    } catch (e) {
      if (this.plain) throw e;
      this.toPlain(e.message);
    }
  }
  resize() {
    const w = innerWidth,
      h = innerHeight,
      portrait = h > w * 1.05;
    this.root.classList.toggle('portrait', portrait);
    if (this.portrait !== portrait) {
      this.portrait = portrait;
      this.applyButtons();
    }
    if (portrait) this.root.style.setProperty('--deck', Math.round(clamp(h - w * 1.12, 236, h * 0.5)) + 'px');
    const r = this.stage.getBoundingClientRect();
    if (!r.width || !r.height) return;
    this.rect = { w: r.width, h: r.height };
    this.lull = 4; // 間引いている最中でも、次は必ず描く
    this.gfx.resize(r.width, r.height, Math.min(devicePixelRatio || 1, 2));
    const a = r.width / r.height;
    this.cam.size(a);
    this.tour?.cam.size(a);
  }
  applySettings() {
    const s = this.settings,
      G = this.gfx;
    Object.assign(this.audio.vol, { music: s.music, sfx: s.sfx });
    this.haptics.level = s.buzz;
    const D = document.documentElement;
    D.style.setProperty('--fs', s.size);
    this.root.classList.toggle('calm', !!s.calm);
    this.root.style.setProperty('--btn', s.btn);
    this.root.style.setProperty('--dim', s.dim);
    this.applyButtons();
    this.ui.wake();
    this.audio.apply();
    this.cam.shakeScale = s.shake;
    if (this.quality !== s.quality) {
      this.quality = s.quality;
      G.quality = s.quality === 'low' ? 0.5 : 1;
      G.maxPixels = s.quality === 'high' ? 3.8e6 : 2.1e6;
      this.resize();
    }
    if (this.state === 'play') {
      const g = this.game;
      g.save.easy = !!s.easy;
      g.p.hp = Math.min(g.p.hp, g.maxHp());
      this.ui.hp(g);
      g.persist();
    }
    write(KEY.set, { ...s, easy: 0 });
  }
  resetSettings() {
    const easy = this.settings.easy;
    this.settings = { ...DEFAULTS(), easy };
    this.applySettings();
  }
  get side() {
    return this.root.classList.contains('portrait') ? 'port' : 'land';
  }
  buttonPos(k) {
    return this.settings.pos?.[this.side]?.[k] || BUTTONS[this.side][k];
  }
  applyButtons() {
    for (const b of document.querySelectorAll('.acts [data-act]')) {
      const [x, y] = this.buttonPos(b.dataset.act);
      b.style.setProperty('--bx', x + 'px');
      b.style.setProperty('--by', y + 'px');
    }
  }
  setState(s) {
    this.state = s;
    this.root.classList.toggle('playing', s === 'play');
    this.resize();
  }
  roomMusic() {
    const g = this.game;
    this.audio.music(g.boss ? (g.boss.e ? 'boss:' + g.boss.def.kind : null) : g.room.biome);
  }

  toTitle() {
    if (this.state === 'play') this.game.persist();
    this.tour = new Tour(TITLE);
    this.tour.hold = true;
    const s = this.store.load();
    if (s) Object.assign(this.tour.game.save, { got: s.got, bosses: s.bosses });
    this.setState('title');
    this.ui.title();
    this.audio.music('title');
  }
  play(save, easy = false) {
    const g = (this.game = new Game({ ui: this.ui, sfx: (n, v) => this.ui.sfx(n, v), store: this.store })),
      fresh = !save;
    this.ui.popAll();
    this.ui.biome = null;
    this.ui.placeName = null;
    this.ui.lastHp = undefined;
    this.ui.wantN = undefined;
    this.tour = null;
    g.onEnter = (def) => {
      this.ui.entered(def);
      this.ui.boss(null);
      this.ui.abil();
      this.roomMusic();
    };
    this.setState('play');
    g.start(save || newSave(easy));
    this.cam.room = null;
    this.settings.easy = g.save.easy ? 1 : 0;
    this.ui.hp(g);
    this.ui.shards();
    if (fresh) g.persist();
    else this.ui.brief(g);
    this.input.clear();
  }
  ending(g) {
    this.audio.music('end');
    setTimeout(() => {
      g.fadeTo = 1;
    }, 2600);
    setTimeout(() => {
      const done = () => {
        this.ui.caption('');
        this.ui.credits(g, () => {
          this.ui.popAll();
          this.toTitle();
        });
      };
      this.setState('ending');
      this.tour = new Tour([]);
      this.tour.cap = (t) => this.ui.caption(t);
      this.tour.shots = ENDING;
      this.tour.i = -1;
      Object.assign(this.tour.game.save, { got: g.save.got, bosses: g.save.bosses });
      this.tour.next();
      this.tour.cam.size(this.rect.w / this.rect.h);
      this.tour.end = done;
    }, 3700);
  }

  frame(t) {
    requestAnimationFrame((n) => this.frame(n));
    const ms = t - this.last;
    if (ms <= 0) return;
    this.last = t;
    const dt = Math.min(ms / 1000, 0.05);
    this.time += dt;
    this.input.pollPad();
    this.audio.tick();
    if (this.state === 'play') this.update(dt);
    else {
      this.input.sample();
      const T = this.tour;
      if (T && !T.over && !T.update(dt, this.time)) {
        if (T.end) {
          T.over = true;
          T.shots = ENDING;
          T.i = ENDING.length - 2;
          T.hold = true;
          T.cap = null;
          T.next();
          T.over = false;
          const e = T.end;
          T.end = null;
          e();
        }
      }
    }
    const g = this.tour ? this.tour.game : this.game,
      cam = this.tour ? this.tour.cam : this.cam;
    this.ui.tick(dt);
    // 画面がメニューで覆われているあいだは、背後の描画を間引いて電池と熱を抑える
    this.owed = (this.owed || 0) + dt;
    if (this.ui.top()?.veil === 'deep' && (this.lull = ((this.lull || 0) + 1) % 5)) return;
    this.paint(g, cam, Math.min(this.owed, 0.05), ms);
    this.owed = 0;
  }
  update(dt) {
    const inp = this.input.sample();
    if (this.settings.auto && this.input.down('attack')) {
      this.beat = (this.beat || 0) - dt;
      if (this.beat <= 0) {
        inp.atkP = true;
        this.beat = 0.1;
      }
    } else this.beat = 0;
    this.game.update(dt, inp);
    this.cam.update(this.game, dt, this.time);
    this.ui.frame(this.game, this.cam, this.rect, inp, dt);
  }
  /** 虹片を取り戻すほど、世界の色が濃くなる */
  look(g) {
    const n = g.frags(),
      won = this.state === 'ending' || g.save.bosses.crown ? 1 : 0;
    return {
      bloomed: won ? 1 : 0.35 + n * 0.17,
      sat: won ? 1.12 : 0.9 + n * 0.055,
      flashScale: this.settings.flash ? 1 : 0.25,
      noPlayer: !!this.tour && !this.tour.s.stand,
    };
  }
}

try {
  window.app = new App();
} catch (e) {
  console.error(e);
  $('#screens').innerHTML =
    '<section class="screen in"><div class="sheet"><h2>始められませんでした</h2><p>開き直しても同じなら、下の文を画面写真で知らせてください。</p><p class="why"></p><button type="button">開き直す</button></div></section>';
  $('#screens .why').textContent = `${e?.name}: ${e?.message}`.slice(0, 600);
  $('#screens button').onclick = () => location.reload();
}
