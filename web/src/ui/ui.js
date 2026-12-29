import { BIOMES, WORLD } from '../game/world.js';
import { ABIL_INFO, CHARMS, FRAGMENTS } from '../game/tuning.js';
import { icon } from './icons.js';
import { MapView } from './map.js';

const LABEL = {
  key: { move: '← →', jump: 'Space', attack: 'X', dash: 'C', light: 'V', use: 'E', map: 'M', down: '↓', up: '↑' },
  pad: {
    move: '左スティック',
    jump: 'A',
    attack: 'X',
    dash: 'RB',
    light: 'Y',
    use: '↑',
    map: 'View',
    down: '↓',
    up: '↑',
  },
  touch: {
    move: '左の輪',
    jump: '跳',
    attack: '斬',
    dash: '駆',
    light: '光',
    use: '触れる',
    map: '地図',
    down: '下',
    up: '上',
  },
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const el = (html) => {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
};
const hms = (t) =>
  `${Math.floor(t / 3600)}:${String(Math.floor(t / 60) % 60).padStart(2, '0')}:${String(Math.floor(t) % 60).padStart(2, '0')}`;
const GEM =
  '<svg viewBox="0 0 20 30"><path d="M10 1 18.5 10.5 10 29 1.5 10.5Z"/><path class="f" d="M10 1 7 11 10 29 13 11Z"/></svg>';

/**
 * ゲームの外側 (HUD・会話・メニュー) をすべて受け持つ。
 * 開いている画面は stack に積み、いちばん上だけが入力を受け取る。
 */
export class UI {
  constructor(app) {
    this.app = app;
    this.input = app.input;
    this.root = document.getElementById('app');
    this.screens = document.getElementById('screens');
    this.stack = [];
    this.timers = {};
    const q = (s) => document.querySelector(s);
    this.h = {
      hud: q('#hud'),
      hp: q('.hp'),
      light: q('.light'),
      fill: q('.light .fill'),
      mark: q('.light .mark'),
      shards: q('.shards'),
      n: q('.shards span'),
      boss: q('.boss'),
      bossN: q('.boss span'),
      bossF: q('.boss i'),
      bossG: q('.boss b'),
      hint: q('.hint'),
      place: q('.place'),
      foe: q('.foe-name'),
      toast: q('.toast'),
      prompt: q('#prompt'),
    };
    this.h.prompt.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.input.press('prompt', 'use');
      setTimeout(() => this.input.release('prompt'), 60);
    });
    for (const b of document.querySelectorAll('[data-menu]'))
      b.addEventListener('click', () => this.onMenu(b.dataset.menu));
    this.input.onMenu = (a, e) => this.onMenu(a, e);
    this.input.onDevice = (d) => {
      this.root.dataset.device = d;
      this.hintText = null;
      this.promptKey = null;
      for (const s of this.stack) s.retext?.();
    };
  }
  keys(t) {
    const L = LABEL[this.input.device];
    return esc(t)
      .replace(/\{(\w+)\}/g, (m, k) => (L[k] ? `<kbd>${L[k]}</kbd>` : m))
      .replace(/\n/g, '<br>');
  }
  sfx(n) {
    this.app.audio.play(n);
  }

  // ---- 画面の積み重ね ----
  busy() {
    return this.stack.length > 0;
  }
  top() {
    return this.stack[this.stack.length - 1];
  }
  push(node, o = {}) {
    const s = { el: node, ...o, born: performance.now() };
    this.top()?.el.setAttribute('inert', '');
    this.stack.push(s);
    this.screens.append(node);
    this.input.clear();
    this.root.classList.add('menu-open');
    this.root.classList.toggle('talking', !!o.talk);
    node.addEventListener('click', (e) => {
      const b = e.target.closest('[data-do]');
      if (b && !b.disabled && b.getAttribute('aria-disabled') !== 'true') {
        this.sfx('ok');
        s.act?.(b.dataset.do, b);
      }
    });
    node.addEventListener('pointerover', (e) => {
      const b = e.target.closest('button');
      if (b && e.pointerType === 'mouse') b.focus({ preventScroll: true });
    });
    requestAnimationFrame(() => node.classList.add('in'));
    this.focusFirst(s);
    return s;
  }
  pop(s = this.top()) {
    if (!s || !this.stack.includes(s)) return;
    this.stack.splice(this.stack.indexOf(s), 1);
    s.el.classList.remove('in');
    s.el.setAttribute('inert', '');
    setTimeout(() => s.el.remove(), 260);
    const t = this.top();
    this.root.classList.toggle('menu-open', !!t);
    this.root.classList.toggle('talking', !!t?.talk);
    if (t) {
      t.el.removeAttribute('inert');
      (t.focus?.isConnected ? t.focus : t.el.querySelector('button:not(:disabled)'))?.focus({ preventScroll: true });
    } else document.activeElement?.blur?.();
    this.input.clear();
    s.closed?.();
  }
  popAll() {
    while (this.stack.length) this.pop();
  }
  focusFirst(s) {
    (s.el.querySelector('[data-first]') || s.el.querySelector('button:not(:disabled),input'))?.focus({
      preventScroll: true,
    });
  }

  /** 入力側から呼ばれる。true を返すとゲームには渡らない。 */
  onMenu(a, e) {
    const s = this.top();
    if (!s) {
      if (this.app.state !== 'play' || this.app.game.mode === 'dead') return a === 'pause' || a === 'map';
      if (a === 'pause' || a === 'map') {
        if (!e?.repeat) this.openPause(a === 'map' ? 'map' : null);
        return true;
      }
      return false;
    }
    if (e?.repeat && !['up', 'down', 'left', 'right'].includes(a)) return true;
    if (performance.now() - s.born < (s.hold || 90)) return true;
    if (s.key?.(a)) return true;
    const f = document.activeElement;
    if (['up', 'down', 'left', 'right'].includes(a)) {
      if (f?.type === 'range' && (a === 'left' || a === 'right')) {
        f.value = +f.value + (a === 'left' ? -1 : 1) * +f.step;
        f.dispatchEvent(new Event('input', { bubbles: true }));
      } else this.move(s, a);
    } else if (a === 'jump' || a === 'use') {
      if (f && s.el.contains(f) && f.click) f.click();
    } else if (a === 'map') {
      if (s.map) s.back?.();
    } else if (s.back) {
      this.sfx('ui');
      s.back();
    }
    return true;
  }
  /** 画面上の位置から、押した向きにいちばん近い項目へ移る */
  move(s, a) {
    const f = document.activeElement,
      list = [...s.el.querySelectorAll('button:not(:disabled),input')].filter(
        (b) => b.offsetParent && !b.closest('[inert]'),
      );
    if (!list.includes(f)) {
      this.focusFirst(s);
      return;
    }
    const r = f.getBoundingClientRect(),
      x = r.x + r.width / 2,
      y = r.y + r.height / 2;
    let best = null,
      bd = 1e9;
    for (const b of list) {
      if (b === f) continue;
      const q = b.getBoundingClientRect(),
        dx = q.x + q.width / 2 - x,
        dy = q.y + q.height / 2 - y,
        [m, o] = a === 'left' ? [-dx, dy] : a === 'right' ? [dx, dy] : a === 'up' ? [-dy, dx] : [dy, dx];
      if (m < 6) continue;
      const d = m + Math.abs(o) * (a === 'up' || a === 'down' ? 0.6 : 3);
      if (d < bd) {
        bd = d;
        best = b;
      }
    }
    if (best) {
      best.focus({ preventScroll: true });
      best.scrollIntoView({ block: 'nearest' });
      s.focus = best;
      this.sfx('ui');
    }
  }

  // ---- 題字 ----
  title() {
    this.popAll();
    const save = this.app.store.load(),
      n = el(
        `<section class="screen title"><header><p class="en">PRISM DUNGEON</p><h1>虹晶の迷宮</h1><p class="lead">色を奪われた迷宮を、晶刃ひとつで取り戻す。</p></header><nav>${save ? `<button data-do="go" data-first>つづきから<small>${esc(BIOMES[WORLD.rooms[save.spawn.room].biome].name)}　${hms(save.time)}</small></button>` : ''}<button data-do="new" ${save ? '' : 'data-first'}>はじめる</button><button data-do="set">設定</button></nav><footer></footer></section>`,
      ),
      foot = n.querySelector('footer');
    const s = this.push(n, {
      act: (d) => {
        if (d === 'go') this.app.play(save);
        if (d === 'set') this.settings();
        if (d === 'new') this.newGame(!!save);
      },
      retext: () => {
        foot.innerHTML = this.keys(
          this.input.device === 'touch' ? '音が出ます' : '移動 {move}　跳ぶ {jump}　斬る {attack}　地図 {map}',
        );
        if (this.app.plain) foot.append('　かんたんな描き方で動いています(理由は設定に)');
      },
    });
    s.retext();
  }
  /** 描き方が途中で替わった */
  plain() {
    this.stack.at(-1)?.retext?.();
    if (this.app.state === 'play') this.toast('かんたんな描き方に替えました');
  }
  newGame(has) {
    const n = el(
      `<section class="screen veil"><div class="panel narrow"><h2>旅のしかた</h2><div class="picks"><button data-do="n" data-first><b>標準</b><small>手応えのある旅。敵の構えをよく見て。</small></button><button data-do="e"><b>やさしい</b><small>体力が 2 多く、敵の動きと刃が少しゆるやか。いつでも設定で変えられる。</small></button></div>${has ? '<p class="note">いまの記録は、新しい旅で上書きされます。</p>' : ''}<button data-do="x" class="quiet">もどる</button></div></section>`,
    );
    this.push(n, {
      back: () => this.pop(),
      act: (d) => {
        if (d === 'x') return this.pop();
        this.app.play(null, d === 'e');
      },
    });
  }

  // ---- HUD ----
  hp(g) {
    const m = g.maxHp(),
      h = Math.ceil(g.p.hp);
    if (this.h.hp.childElementCount !== m) this.h.hp.innerHTML = GEM.repeat(m);
    [...this.h.hp.children].forEach((c, i) => c.classList.toggle('off', i >= h));
    if (this.lastHp > h) {
      this.h.hp.classList.remove('hit');
      void this.h.hp.offsetWidth;
      this.h.hp.classList.add('hit');
    }
    this.h.hp.classList.toggle('low', h <= 1);
    this.lastHp = h;
  }
  shards() {
    const n = this.app.game.save.shards;
    if (this.h.n.textContent !== String(n)) {
      this.h.n.textContent = n;
      this.h.shards.classList.add('on');
      this.later('shards', 2600, () => this.h.shards.classList.remove('on'));
    }
  }
  pulseLight() {
    this.h.light.classList.remove('deny');
    void this.h.light.offsetWidth;
    this.h.light.classList.add('deny');
  }
  later(k, ms, f) {
    clearTimeout(this.timers[k]);
    this.timers[k] = setTimeout(f, ms);
  }
  toast(t) {
    this.h.toast.innerHTML = this.keys(t);
    this.h.toast.classList.add('on');
    this.later('toast', 2800, () => this.h.toast.classList.remove('on'));
  }
  boss(r) {
    this.h.boss.classList.toggle('on', r !== null);
    if (r === null) return;
    this.h.bossF.style.transform = `scaleX(${Math.max(0, r)})`;
    this.h.bossG.style.transform = `scaleX(${Math.max(0, r)})`;
  }
  bossIntro(name, en) {
    this.h.bossN.textContent = name;
    this.h.foe.innerHTML = `<i>${esc(en)}</i><b>${esc(name)}</b>`;
    this.h.foe.classList.add('on');
    this.h.place.classList.remove('on');
    this.later('foe', 2600, () => this.h.foe.classList.remove('on'));
  }
  entered(def) {
    const b = BIOMES[def.biome],
      big = this.biome !== def.biome;
    this.biome = def.biome;
    this.hints = def.ents.filter((e) => e.t === 'hint');
    if (!big && this.placeName === def.name) return;
    this.placeName = def.name;
    this.h.place.innerHTML = big ? `<b>${esc(b.name)}</b><i>${esc(b.en)}</i>` : `<span>${esc(def.name)}</span>`;
    this.h.place.classList.toggle('big', big);
    this.h.place.classList.add('on');
    this.later('place', big ? 3600 : 1900, () => this.h.place.classList.remove('on'));
  }
  prompt(e, text) {
    this.want = e ? [e, text] : null;
  }
  /** 毎フレーム: 光の量・案内・足もとの操作表示 */
  frame(g, cam, rect) {
    const p = g.p,
      mx = g.maxLight(),
      show = this.app.state === 'play' && !this.busy();
    const w = p.light / mx;
    if (Math.abs((this.lw ?? -1) - w) > 0.002) {
      this.lw = w;
      this.h.fill.style.transform = `scaleX(${w})`;
      this.h.light.classList.toggle('ready', p.light >= 33);
    }
    if (this.lm !== mx) {
      this.lm = mx;
      this.h.light.style.setProperty('--w', mx / 100);
      this.h.mark.style.left = (33 / mx) * 100 + '%';
    }
    let t = '';
    if (show && !p.dead)
      for (const q of this.hints || [])
        if (p.x >= q.x && p.x <= q.x + q.w && (q.y === undefined || Math.abs(p.y - q.y) < 6)) t = q.text;
    if (t !== this.hintText) {
      this.hintText = t;
      if (t) this.h.hint.innerHTML = this.keys(t);
      this.h.hint.classList.toggle('on', !!t);
    }
    const o = show && g.mode === 'play' && this.want,
      B = this.h.prompt;
    if (!o) {
      if (!B.hidden) {
        B.hidden = true;
        this.promptKey = null;
      }
      return;
    }
    const [e, text] = o;
    if (this.promptKey !== text) {
      this.promptKey = text;
      B.innerHTML = this.input.device === 'touch' ? esc(text) : this.keys('{use} ') + esc(text);
    }
    B.hidden = false;
    const x = ((e.x + (e.w || 0) / 2 - cam.x) / cam.vw + 0.5) * rect.w,
      y = ((e.y - (e.lift || 3.4) - cam.y) / cam.vh + 0.5) * rect.h;
    B.style.transform = `translate(${x.toFixed(1)}px,${Math.max(46, y).toFixed(1)}px) translate(-50%,-100%)`;
  }

  // ---- 会話 ----
  dialog(lines, cb, name = '') {
    const n = el(
        `<section class="screen talk" data-do="next"><div class="say">${name ? `<b>${esc(name)}</b>` : ''}<p></p><i class="more"></i></div></section>`,
      ),
      p = n.querySelector('p');
    let i = -1,
      iv = 0;
    const done = () => {
      clearInterval(iv);
      iv = 0;
      for (const c of p.querySelectorAll('span')) c.classList.add('on');
      n.classList.add('wait');
    };
    const next = () => {
      if (iv) {
        done();
        return;
      }
      if (++i >= lines.length) {
        this.pop(s);
        cb?.();
        return;
      }
      n.classList.remove('wait');
      p.innerHTML = this.keys(lines[i]).replace(/(<[^>]+>[^<]*<\/kbd>|<br>)|([^<])/g, (m, tag, ch) =>
        tag ? (tag === '<br>' ? tag : `<span>${tag}</span>`) : `<span>${ch}</span>`,
      );
      const c = [...p.querySelectorAll('span')];
      let k = 0;
      iv = setInterval(() => {
        for (let q = 0; q < 2 && k < c.length; q++) c[k++].classList.add('on');
        if (k >= c.length) done();
      }, 45);
    };
    const s = this.push(n, {
      talk: true,
      act: next,
      key: (a) => {
        if (['jump', 'use', 'attack'].includes(a)) next();
        return true;
      },
    });
    next();
  }

  // ---- 手に入れたとき ----
  reveal({ kind, title, en = '', text, how = '', big }) {
    const n = el(
        `<section class="screen reveal ${big ? 'big' : ''}" data-do="x"><div>${icon(kind)}<p class="en">${esc(en)}</p><h2>${esc(title)}</h2><p class="body">${esc(text).replace(/\n/g, '<br>')}</p><p class="how"></p><i class="more"></i></div></section>`,
      ),
      born = performance.now(),
      wait = big ? 900 : 500,
      close = () => {
        if (performance.now() - born > wait) this.pop(s);
      };
    const s = this.push(n, {
      hold: wait,
      act: close,
      back: close,
      key: (a) => {
        if (['jump', 'use'].includes(a)) {
          close();
          return true;
        }
        return ['up', 'down', 'left', 'right'].includes(a);
      },
      retext: () => {
        n.querySelector('.how').innerHTML = this.keys(how);
      },
    });
    s.retext();
    setTimeout(() => n.classList.add('wait'), wait);
  }
  getAbility(k) {
    const a = ABIL_INFO[k];
    this.reveal({ kind: k, title: a.name, en: a.en, text: a.text, how: a.how, big: true });
    this.abil();
  }
  getItem(name, text, ic) {
    this.reveal({
      kind: ic === 'charm' ? Object.keys(CHARMS).find((c) => CHARMS[c].name === name) || ic : ic,
      title: name,
      text,
      big: ic.startsWith('frag'),
    });
  }
  abil() {
    const a = this.app.game.save.abil;
    this.root.classList.toggle('no-dash', !a.dash && !a.refract);
  }

  // ---- 店 ----
  shop(g, list) {
    const n = el(
        '<section class="screen veil"><div class="panel"><h2>オパの店<span class="purse"></span></h2><div class="list"></div><p class="desc"></p><button data-do="x" class="quiet">立ち去る</button></div></section>',
      ),
      L = n.querySelector('.list'),
      info = (k) =>
        k.startsWith('charm:')
          ? [CHARMS[k.slice(6)].name, CHARMS[k.slice(6)].text, k.slice(6)]
          : k === 'heart'
            ? ['命晶', '体力の上限が 1 増える。', 'heart']
            : ['光の器', '溜めておける光が増える。', 'vessel'];
    const draw = () => {
      n.querySelector('.purse').textContent = g.save.shards;
      L.innerHTML = list
        .map((i, k) => {
          const [nm, , ic] = info(i.kind),
            sold = g.save.got[i.id];
          return `<button data-do="${k}" ${sold ? 'disabled' : ''} class="${!sold && g.save.shards < i.price ? 'poor' : ''}">${icon(ic)}<b>${nm}</b><small>${sold ? '売切' : i.price}</small></button>`;
        })
        .join('');
    };
    draw();
    const desc = n.querySelector('.desc');
    n.addEventListener('focusin', (e) => {
      const k = e.target.dataset?.do;
      desc.textContent = list[k] ? info(list[k].kind)[1] : 'またどうぞ。';
    });
    this.push(n, {
      back: () => this.pop(),
      act: (d) => {
        if (d === 'x') return this.pop();
        const i = list[d];
        if (g.save.shards < i.price) {
          desc.textContent = '「おや、晶屑が足りないようで」';
          this.sfx('deny');
          return;
        }
        g.save.shards -= i.price;
        draw();
        this.shards();
        g.collect({ id: i.id, kind: i.kind, x: g.p.x, y: g.p.y, color: [1, 0.86, 0.5] });
        this.top().closed = () => {
          draw();
          this.focusFirst(this.top());
        };
      },
    });
  }

  // ---- 祠 ----
  shrineMenu(g) {
    const s = g.save,
      warp = s.abil.refract && Object.keys(s.shrines).length > 1,
      n = el(
        `<section class="screen veil"><div class="panel"><h2>灯火の祠<small>${esc(g.room.name)}</small></h2><div class="tabs"></div><div class="charms"></div><p class="desc"></p><div class="row">${warp ? '<button data-do="warp">灯渡り</button>' : ''}<button data-do="x" class="quiet" data-last>立ち上がる</button></div></div></section>`,
      );
    const draw = () => this.charms(g, n, true);
    draw();
    this.push(n, {
      back: () => this.pop(),
      act: (d) => {
        if (d === 'x') this.pop();
        else if (d === 'warp') this.warp(g);
        else if (d.startsWith('c:')) this.toggleCharm(g, d.slice(2), n, draw);
      },
    });
  }
  charms(g, n, edit) {
    const s = g.save,
      C = n.querySelector('.charms'),
      T = n.querySelector('.tabs'),
      D = n.querySelector('.desc');
    if (T)
      T.innerHTML = `<span>刻んだ印</span><span class="slots">${Array.from({ length: s.slots }, (_, i) => `<i class="${s.equipped[i] ? 'on' : ''}"></i>`).join('')}</span>`;
    C.innerHTML = Object.keys(CHARMS)
      .map((k) =>
        s.charms.includes(k)
          ? `<button data-do="c:${k}" class="${s.equipped.includes(k) ? 'eq' : ''}" aria-pressed="${s.equipped.includes(k)}" aria-label="${CHARMS[k].name}">${icon(k)}</button>`
          : '<span class="none"></span>',
      )
      .join('');
    if (!n.dataset.wired) {
      n.dataset.wired = 1;
      const show = (k) => {
        D.innerHTML = k
          ? `<b>${CHARMS[k].name}</b>${CHARMS[k].text}`
          : s.charms.length
            ? ''
            : edit
              ? 'まだ印を持っていない。迷宮のどこかに眠っている。'
              : '';
      };
      n.addEventListener('focusin', (e) => {
        const d = e.target.dataset?.do;
        show(d?.startsWith('c:') ? d.slice(2) : null);
      });
      show(null);
    }
  }
  toggleCharm(g, k, n, draw) {
    const s = g.save,
      i = s.equipped.indexOf(k);
    if (i >= 0) s.equipped.splice(i, 1);
    else if (s.equipped.length < s.slots) s.equipped.push(k);
    else {
      this.sfx('deny');
      n.querySelector('.desc').innerHTML = '<b>印座が足りない</b>ほかの印を外してから刻もう。';
      return;
    }
    g.persist();
    draw();
    n.querySelector(`[data-do="c:${k}"]`)?.focus({ preventScroll: true });
  }
  warp(g) {
    const ids = Object.keys(g.save.shrines),
      n = el(
        `<section class="screen veil"><div class="panel"><h2>灯渡り<small>光の道をたどり、別の祠へ</small></h2><div class="list warp">${ids
          .map((id) => {
            const r = WORLD.rooms[id],
              here = id === g.room.id;
            return `<button data-do="${id}" ${here ? 'disabled' : ''} style="--c:${this.col(BIOMES[r.biome].mid)}"><i></i><b>${esc(r.name)}</b><small>${here ? '現在地' : esc(BIOMES[r.biome].name)}</small></button>`;
          })
          .join('')}</div><button data-do="x" class="quiet">もどる</button></div></section>`,
      );
    this.push(n, {
      back: () => this.pop(),
      act: (d) => {
        if (d === 'x') return this.pop();
        this.popAll();
        g.warp(d);
      },
    });
  }
  col(c) {
    return `rgb(${c.map((v) => Math.round(v * 255)).join(' ')})`;
  }

  // ---- 地図・持ち物・設定 ----
  openPause(tab) {
    const g = this.app.game;
    if (g.mode !== 'play' && g.mode !== 'trans') return;
    this.sfx('ui');
    const n = el(
        `<section class="screen pause"><nav><button data-do="map">地図</button><button data-do="bag">持ち物</button><button data-do="set">設定</button><button data-do="close" class="quiet">閉じる</button></nav><div class="page"></div></section>`,
      ),
      page = n.querySelector('.page');
    let map = null;
    const show = (d) => {
      for (const b of n.querySelectorAll('nav button')) b.classList.toggle('eq', b.dataset.do === d);
      map = null;
      page.className = 'page ' + d;
      if (d === 'map') {
        page.innerHTML = `<canvas></canvas><div class="legend"><b>${esc(BIOMES[g.room.biome].name)}</b><span>${esc(g.room.name)}</span><span>踏破 ${g.completion()}%</span></div><div class="keys"><span class="k-shrine">祠</span><span class="k-npc">人</span><span class="k-item">見つけた物</span><span class="k-exit">未踏の道</span></div><div class="zoom"><button data-do="in" aria-label="拡大">＋</button><button data-do="out" aria-label="縮小">－</button></div>`;
        map = new MapView(page.querySelector('canvas'));
        requestAnimationFrame(() => map?.open(g));
      }
      if (d === 'bag') {
        const a = g.save.abil;
        page.innerHTML = `<div class="cols"><div><h3>力</h3><ul class="abil">${Object.keys(ABIL_INFO)
          .map((k) =>
            a[k]
              ? `<li>${icon(k)}<div><b>${ABIL_INFO[k].name}</b><p>${this.keys(ABIL_INFO[k].how)}</p></div></li>`
              : '<li class="none"><i></i><div><b>――</b></div></li>',
          )
          .join('')}</ul></div><div><h3>虹片</h3><div class="frags">${Object.keys(FRAGMENTS)
          .map(
            (k) =>
              `<span class="${g.save.got['item:frag:' + k] ? 'on' : ''}">${icon('frag-' + k)}<small>${g.save.got['item:frag:' + k] ? FRAGMENTS[k].name : '――'}</small></span>`,
          )
          .join(
            '',
          )}</div><h3>印<small>祠で刻む</small></h3><div class="charms"></div><p class="desc"></p><dl><dt>命晶</dt><dd>${g.save.hearts}</dd><dt>光の器</dt><dd>${g.save.vessels}</dd><dt>虹砥石</dt><dd>${g.save.blade}</dd><dt>晶屑</dt><dd>${g.save.shards}</dd><dt>旅の時</dt><dd>${hms(g.save.time)}</dd></dl></div></div>`;
        delete n.dataset.wired;
        this.charms(g, n, false);
      }
      if (d === 'set') {
        page.innerHTML = this.setHtml(true);
        this.setWire(page);
      }
      s.map = d === 'map';
    };
    const s = this.push(n, {
      back: () => this.pop(),
      act: (d) => {
        if (d === 'close') this.pop();
        else if (d === 'in') map.zoom(1.35);
        else if (d === 'out') map.zoom(1 / 1.35);
        else if (d === 'quit') {
          this.app.toTitle();
        } else if (['map', 'bag', 'set'].includes(d)) show(d);
      },
      key: (a) => {
        if (!map || document.activeElement?.closest?.('.zoom')) return false;
        const v = { up: [0, -1], down: [0, 1] }[a];
        if (v) {
          map.pan(...v);
          return true;
        }
        return false;
      },
      retext: () => {},
    });
    show(tab || 'map');
    n.querySelector(`[data-do="${tab || 'map'}"]`).focus({ preventScroll: true });
  }
  setHtml(game) {
    const v = this.app.settings,
      R = (k, l) =>
        `<label><span>${l}</span><input type="range" min="0" max="1" step="0.1" data-k="${k}" value="${v[k]}"></label>`,
      O = (k, l, o) =>
        `<div class="opt"><span>${l}</span><span class="seg">${o.map(([x, t]) => `<button data-do="o:${k}:${x}" data-k="${k}" data-v="${x}" class="${String(v[k]) === String(x) ? 'eq' : ''}">${t}</button>`).join('')}</span></div>`;
    const L = [
      ['移動', '{move}'],
      ['跳ぶ', '{jump}'],
      ['斬る (上下にも)', '{attack}'],
      ['疾光', '{dash}'],
      ['癒光(長押し)/ 晶弾', '{light}'],
      ['調べる・休む', '{use}'],
      ['地図', '{map}'],
    ];
    return `<div class="set">${R('music', '音楽')}${R('sfx', '効果音')}${O('shake', '画面の揺れ', [
      [0, 'なし'],
      [0.5, '弱く'],
      [1, '標準'],
    ])}${O('flash', '閃光', [
      [0, '弱く'],
      [1, '標準'],
    ])}${O('quality', '画質', [
      ['auto', '自動'],
      ['high', '高'],
      ['low', '軽い'],
    ])}${
      game
        ? O('easy', '難しさ', [
            [0, '標準'],
            [1, 'やさしい'],
          ])
        : ''
    }<dl class="ctl">${L.map(([a, b]) => `<dt>${a}</dt><dd>${this.keys(b)}</dd>`).join('')}</dl><p class="note">描画: ${esc(this.app.gfx.info)}${this.app.plain ? '(' + esc(String(this.app.plain).slice(0, 300)) + ')' : ''}</p>${game ? '<button data-do="quit" class="quiet">題字へもどる(最後の祠から再開)</button>' : ''}</div>`;
  }
  setWire(page) {
    const v = this.app.settings;
    if (this.app.state === 'play') {
      v.easy = this.app.game.save.easy ? 1 : 0;
      for (const b of page.querySelectorAll('[data-k="easy"]')) b.classList.toggle('eq', +b.dataset.v === v.easy);
    }
    page.oninput = (e) => {
      v[e.target.dataset.k] = +e.target.value;
      this.app.applySettings();
    };
    page.onclick = (e) => {
      const b = e.target.closest('[data-v]');
      if (!b) return;
      const k = b.dataset.k;
      v[k] = k === 'quality' ? b.dataset.v : +b.dataset.v;
      for (const o of page.querySelectorAll(`button[data-k="${k}"]`)) o.classList.toggle('eq', o === b);
      this.app.applySettings();
    };
  }
  settings() {
    const n = el(
      `<section class="screen veil"><div class="panel"><h2>設定</h2><div class="page set-page">${this.setHtml(false)}</div><button data-do="x" class="quiet">もどる</button></div></section>`,
    );
    this.setWire(n.querySelector('.page'));
    this.push(n, {
      back: () => this.pop(),
      act: (d) => {
        if (d === 'x') this.pop();
      },
    });
  }

  // ---- 結末 ----
  ending(g) {
    this.app.ending(g);
  }
  credits(g, onDone) {
    const s = g.save,
      n = el(
        `<section class="screen credits"><div><p class="en">PRISM DUNGEON</p><h2>色は、迷宮に還った。</h2><dl><dt>旅の時</dt><dd>${hms(s.time)}</dd><dt>踏破</dt><dd>${g.completion()}%</dd><dt>倒れた数</dt><dd>${s.deaths}</dd><dt>砕いた影</dt><dd>${s.kills || 0}</dd></dl><p class="body">${g.completion() >= 100 ? 'すべての灯が、あなたを覚えている。' : 'まだ誰も見ていない部屋が、どこかに残っている。'}</p><button data-do="x" data-first>題字へ</button></div></section>`,
      );
    this.push(n, { hold: 900, act: onDone });
  }
  caption(t) {
    let c = this.capEl;
    if (!c) {
      c = this.capEl = el('<p class="caption"></p>');
      this.screens.append(c);
    }
    c.classList.remove('on');
    clearTimeout(this.timers.cap);
    if (t)
      this.timers.cap = setTimeout(() => {
        c.innerHTML = esc(t).replace(/\n/g, '<br>');
        c.classList.add('on');
      }, 700);
  }
}
