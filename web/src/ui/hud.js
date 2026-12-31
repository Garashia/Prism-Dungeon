import { BIOMES } from '../game/world.js';
import { COMBAT, MOVE } from '../game/tuning.js';
import { clue } from '../game/story.js';
import { clamp } from '../core/util.js';
import { beam } from './ray.js';
import { rgb } from './screens.js';
import { esc } from './keys.js';

const GEM =
  '<i class="gem"><svg viewBox="0 0 24 36"><path class="rim" d="M12 1 22 11.5 18.5 27 12 35 5.5 27 2 11.5Z"/><g><path class="a" d="M12 1 2 11.5 5.5 27 12 35 9 14Z"/><path class="b" d="M12 1 22 11.5 18.5 27 12 35 15 14Z"/><path class="c" d="M12 1 9 14 12 35 15 14Z"/></g></svg></i>';
const set = (n, k, v) => {
  if (n['_' + k] !== v) n.style.setProperty(k, (n['_' + k] = v));
};
const flag = (n, c, v) => {
  if (n['_' + c] !== v) n.classList.toggle(c, (n['_' + c] = v));
};
const again = (n, c) => {
  n.classList.remove(c);
  void n.offsetWidth;
  n.classList.add(c);
};
/** 案内に出てくる動作を、その場でやって見せたと認める回数 */
const DONE = {
  move: (i) => (i.x ? 1 / 40 : 0),
  jump: (i) => (i.jumpP ? 0.5 : 0),
  attack: (i) => (i.atkP ? 0.5 : 0),
  dash: (i) => (i.dashP ? 0.5 : 0),
  light: (i) => (i.lightP ? 0.5 : 0),
};

/** 遊んでいるあいだの表示 */
const needs = (q) => [...q.text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).filter((k) => DONE[k]);

export const hud = {
  hudInit() {
    const q = (s) => document.querySelector(s);
    this.h = {
      hud: q('#hud'),
      vit: q('.vitals'),
      hp: q('.hp'),
      light: q('.light'),
      marks: q('.light .marks'),
      shards: q('.shards'),
      n: q('.shards span'),
      plus: q('.shards em'),
      boss: q('.boss'),
      bossN: q('.boss span'),
      hint: q('.hint'),
      place: q('.place'),
      toast: q('.toast'),
      saved: q('.saved'),
      prompt: q('#prompt'),
      deck: q('.deck p'),
      use: q('[data-act="use"]'),
      dash: q('[data-act="dash"]'),
      cast: q('[data-act="light"]'),
    };
    this.h.use.hidden = true;
    const tap = () => {
      this.input.press('prompt', 'use');
      setTimeout(() => this.input.release('prompt'), 60);
    };
    this.h.prompt.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      tap();
    });
    // 指の操作域に重なった表示も、触れれば反応する
    this.input.tapAt = (e) => {
      const b = this.h.prompt;
      if (b.hidden) return false;
      const r = b.getBoundingClientRect();
      if (e.clientX < r.left - 8 || e.clientX > r.right + 8 || e.clientY < r.top - 8 || e.clientY > r.bottom + 12)
        return false;
      tap();
      return true;
    };
    for (const b of document.querySelectorAll('[data-menu]'))
      b.addEventListener('click', () => this.onMenu(b.dataset.menu));
  },
  /** 動きのあった表示を起こす。「必要なときだけ」では、しばらくすると沈む */
  wake() {
    this.h.vit.classList.remove('quiet');
    this.later('quiet', 4200, () => {
      const p = this.app.game?.p;
      if (this.app.settings.hud === 'auto' && p && p.hp >= this.app.game.maxHp()) this.h.vit.classList.add('quiet');
    });
  },

  // ---- 体力・光・晶屑 ----
  hp(g) {
    const m = g.maxHp(),
      h = Math.ceil(g.p.hp),
      was = this.lastHp ?? h;
    if (this.h.hp.childElementCount !== m) this.h.hp.innerHTML = GEM.repeat(m);
    [...this.h.hp.children].forEach((c, i) => {
      const off = i >= h;
      c.classList.toggle('off', off);
      if (off && i < was && was <= m) again(c, 'break');
      else if (!off) {
        c.classList.remove('break');
        if (i >= was) again(c, 'grow');
      }
    });
    if (was > h) again(this.h.hp, 'hit');
    this.root.classList.toggle('low', h <= 1 && !g.p.dead);
    this.lastHp = h;
    this.wake();
  },
  shards() {
    const n = this.app.game.save.shards,
      d = n - (this.wantN ?? n);
    if (d) {
      this.gain = d > 0 ? (this.gain || 0) + d : 0;
      this.h.plus.textContent = this.gain ? '+' + this.gain : '';
      this.h.shards.classList.add('on');
      this.wake();
      this.later('shards', 1500, () => {
        this.h.shards.classList.remove('on');
        this.gain = 0;
      });
    } else if (this.wantN === undefined) this.nowN = n;
    this.wantN = n;
  },
  pulseLight() {
    again(this.h.light, 'deny');
    this.wake();
  },
  gauge(g) {
    const p = g.p,
      H = this.h,
      mx = g.maxLight(),
      c = COMBAT.healCost,
      w = p.light / mx,
      full = Math.floor(p.light / c + 1e-6);
    if (this.lm !== mx) {
      this.lm = mx;
      H.light.style.setProperty('--w', mx / 100);
      H.light.style.setProperty('--n', (c / mx) * 100 + '%');
      H.marks.innerHTML = Array.from({ length: Math.floor(mx / c) }, (_, i) =>
        (c * (i + 1)) / mx < 0.995 ? `<i style="left:${((c * (i + 1)) / mx) * 100}%"></i>` : '',
      ).join('');
    }
    if (Math.abs((this.lw ?? -1) - w) > 0.002) {
      this.lw = w;
      set(H.light, '--v', w.toFixed(3));
      set(H.light, '--f', ((full * c) / mx).toFixed(3));
      set(H.cast, '--k', w.toFixed(2));
      if (full > (this.lf ?? 0)) again(H.light, 'gain');
      this.lf = full;
      flag(H.cast, 'ready', full > 0);
      if (this.h.vit.classList.contains('quiet')) this.wake();
    }
    // 癒えていく途中の晶
    const need = COMBAT.healTime * (g.charm('calm') ? 0.55 : 1),
      k = p.healing ? clamp(p.healT / need, 0, 1) : 0,
      gem = H.hp.children[Math.ceil(p.hp)];
    if (this.healGem && this.healGem !== gem) this.healGem.classList.remove('heal');
    if (gem && (k > 0 || this.healGem === gem)) {
      flag(gem, 'heal', k > 0);
      set(gem, '--k', k.toFixed(2));
      this.healGem = k > 0 ? gem : null;
    }
    const cd = clamp(1 - p.dashCd / MOVE.dashCd, 0, 1);
    set(H.dash, '--k', cd.toFixed(2));
    flag(H.dash, 'spent', cd < 1 || (!p.ground && p.airDash < 1));
    if (this.nowN !== this.wantN) {
      const d = this.wantN - (this.nowN ?? 0);
      this.nowN =
        Math.abs(d) < 1 ? this.wantN : (this.nowN ?? 0) + Math.sign(d) * Math.max(1, Math.ceil(Math.abs(d) / 9));
      H.n.textContent = this.nowN;
    } else if (H.n.textContent !== String(this.wantN ?? 0)) H.n.textContent = this.wantN ?? 0;
  },

  // ---- 知らせ ----
  toast(t, ms = 2800) {
    this.h.toast.innerHTML = this.keys(t);
    this.h.toast.classList.add('on');
    this.later('toast', ms, () => this.h.toast.classList.remove('on'));
  },
  /** 記録した印。灯がひとつともって消える */
  saved() {
    again(this.h.saved, 'on');
  },
  boss(r) {
    const B = this.h.boss;
    if (r === null) {
      B.classList.remove('on');
      this.br = null;
      return;
    }
    r = Math.max(0, r);
    if (this.br == null || r > this.br) {
      B.style.setProperty('--v', r);
      B.classList.add('fresh');
      requestAnimationFrame(() => requestAnimationFrame(() => B.classList.remove('fresh')));
    } else if (r < this.br) again(B, 'hurt');
    this.br = r;
    B.style.setProperty('--v', r);
    B.classList.toggle('half', r < 0.5);
    this.later('bossOn', this.h.hud.classList.contains('cine') ? 1500 : 0, () =>
      B.classList.toggle('on', this.br !== null),
    );
  },
  bossIntro(name) {
    this.h.bossN.textContent = name;
    this.title2(`<b>${esc(name)}</b>`, 'foe', 2600);
    this.h.hud.classList.add('cine');
    this.later('cine', 2300, () => this.h.hud.classList.remove('cine'));
  },
  title2(html, cls, ms) {
    const P = this.h.place;
    P.className = 'place ' + cls;
    P.innerHTML = html + beam();
    void P.offsetWidth;
    P.classList.add('on');
    this.later('place', ms, () => P.classList.remove('on'));
  },
  entered(def) {
    const b = BIOMES[def.biome],
      big = this.biome !== def.biome;
    this.biome = def.biome;
    this.hints = def.ents.map((e, i) => ({ ...e, id: `${def.id}:${i}` })).filter((e) => e.t === 'hint');
    this.app.game.focus = null;
    const S = this.root.style;
    S.setProperty('--bio', rgb(b.mid));
    S.setProperty('--bio-top', rgb(b.top));
    S.setProperty('--bio-deep', rgb(b.deep.map((v) => v * 0.72)));
    this.h.deck.textContent = def.name;
    if (!big && this.placeName === def.name) return;
    this.placeName = def.name;
    if (big) this.title2(`<b>${esc(b.name)}</b>`, 'big', 3400);
    else this.title2(`<span>${esc(def.name)}</span>`, '', 1700);
  },
  /** 旅の続きを始めたとき、どこへ向かっていたかを思い出させる */
  brief(g) {
    if (this.app.settings.guide)
      setTimeout(() => this.app.game === g && this.toast('手がかり　' + clue(g.save), 5200), 3500);
  },
  prompt(e, text) {
    this.want = e ? [e, text] : null;
  },

  // ---- 案内: やって見せたら、二度と出ない ----
  guide(g, show, inp, dt) {
    const p = g.p,
      H = this.h.hint;
    let q = null;
    if (show && !p.dead && this.app.settings.guide)
      for (const h of this.hints || [])
        if (!g.save.hints[h.id] && p.x >= h.x && p.x <= h.x + h.w && (h.y === undefined || Math.abs(p.y - h.y) < 6))
          q = h;
    if (this.learnt > 0) {
      this.learnt -= dt;
      return;
    }
    if (q !== this.hintQ) {
      const o = this.hintQ;
      // 読み終えた案内と、やりながら通り過ぎた案内は、もう出さない
      const N = o ? needs(o) : [];
      if (o && (N.length ? N.every((k) => this.did[k] > 0) : this.hintT > 2.5)) g.save.hints[o.id] = 1;
      this.hintQ = q;
      this.hintT = 0;
      this.hintText = null;
      this.did = {};
      H.classList.remove('done');
    }
    if (q && this.hintText !== q.text) {
      this.hintText = q.text;
      H.innerHTML = `<span>${this.keys(q.text)}</span>` + beam();
    }
    flag(H, 'on', !!q);
    if (!q) return;
    this.hintT += dt;
    const need = needs(q);
    if (!need.length || this.hintT < 0.5) return;
    for (const k of need) this.did[k] = Math.min(1, (this.did[k] || 0) + DONE[k](inp));
    if (need.every((k) => this.did[k] >= 0.99)) {
      g.save.hints[q.id] = 1;
      this.learnt = 0.9;
      H.classList.add('done');
      this.sfx('learn');
      this.later('hint', 800, () => {
        flag(H, 'on', false);
        this.hintQ = null;
      });
    }
  },

  /** 毎フレーム: 光の量・案内・足もとの操作表示 */
  frame(g, cam, rect, inp, dt) {
    const show = this.app.state === 'play' && !this.busy(),
      H = this.h;
    this.gauge(g);
    this.guide(g, show, inp, dt);
    const o = show && g.mode === 'play' && this.want,
      B = H.prompt;
    if (!o) {
      if (!B.hidden) {
        B.hidden = H.use.hidden = true;
        this.promptKey = null;
      }
      return;
    }
    const [e, text] = o;
    if (this.promptKey !== text) {
      this.promptKey = text;
      B.innerHTML = (this.input.device === 'touch' ? '' : this.glyph('use')) + `<span>${esc(text)}</span>`;
      H.use.innerHTML = `<span>${esc(text.length > 3 ? '印' : text)}</span>`;
    }
    B.hidden = H.use.hidden = false;
    const x = ((e.x + (e.w || 0) / 2 - cam.x) / cam.vw + 0.5) * rect.w,
      y = ((e.y - (e.lift || 3.4) - cam.y) / cam.vh + 0.5) * rect.h;
    B.style.transform = `translate(${x.toFixed(1)}px,${Math.max(46, y).toFixed(1)}px) translate(-50%,-100%)`;
  },
  abil() {
    const a = this.app.game.save.abil;
    this.root.classList.toggle('no-dash', !a.dash && !a.refract);
  },
};
