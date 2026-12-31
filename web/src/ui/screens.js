import { Ray } from './ray.js';
import { glyph, esc } from './keys.js';

export const el = (html) => {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
};
export const hms = (t) => {
  const h = Math.floor(t / 3600),
    m = Math.floor(t / 60) % 60;
  return h ? `${h} 時間 ${m} 分` : `${Math.max(1, m)} 分`;
};
export const rgb = (c, a = 1) => `rgb(${c.map((v) => Math.round(Math.min(1, v) * 255)).join(' ')} / ${a})`;

const SPOT = 'button:not(:disabled),[tabindex="0"]';
const DIR = ['up', 'down', 'left', 'right'];

/**
 * 画面の積み重ね。いちばん上だけが見え、入力を受け取る。
 * 選択は光条 (Ray) が示し、キー・パッド・指・マウスで同じように動く。
 */
export class Screens {
  constructor(app) {
    this.app = app;
    this.input = app.input;
    this.root = document.getElementById('app');
    this.screens = document.getElementById('screens');
    this.veil = this.screens.querySelector('.veil');
    this.stack = [];
    this.timers = {};
    this.ray = new Ray(this.screens);
    this.input.onMenu = (a, e, raw) => this.onMenu(a, e, raw);
    this.input.onDevice = (d) => {
      this.root.dataset.device = d;
      this.hintText = this.promptKey = null;
      for (const s of this.stack) s.retext?.();
    };
  }
  get calm() {
    return !!this.app.settings.calm;
  }
  glyph(k) {
    return glyph(k, this.input.device, this.input.kind);
  }
  /** 文中の {jump} などを、いまの機器の刻印に置き換える */
  keys(t) {
    return esc(t)
      .replace(/\{(\w+)\}/g, (m, k) => this.glyph(k) || m)
      .replace(/\n/g, '<br>');
  }
  sfx(n, v) {
    this.app.audio.play(n, v);
    this.app.haptics.play(n);
  }
  later(k, ms, f) {
    clearTimeout(this.timers[k]);
    this.timers[k] = setTimeout(f, ms);
  }

  busy() {
    return this.stack.length > 0;
  }
  top() {
    return this.stack[this.stack.length - 1];
  }
  /**
   * o.veil: 背後の沈め方 (clear / dim / deep)
   * o.act(d, el): 決定 / o.back(): 戻る / o.key(a, e): 先に受け取る / o.tab(±1): 肩ボタン
   */
  push(node, o = {}) {
    const s = { el: node, veil: 'deep', ...o, born: performance.now() },
      t = this.top();
    t?.el.setAttribute('inert', '');
    t?.el.classList.add('under');
    this.stack.push(s);
    this.screens.append(node);
    this.input.clear();
    for (const g of node.querySelectorAll('[data-st]'))
      [...g.children].forEach((c, i) => c.style.setProperty('--i', Math.min(i, 12)));
    node.addEventListener('pointerdown', (e) => {
      const b = e.target.closest(SPOT);
      s.fresh = b && this.at(s) !== b; // 指で初めて触れた項目は、選ぶだけにできる
      if (b && e.pointerType !== 'mouse') this.focus(s, b, true);
      hit = b && e.pointerType !== 'mouse' ? e : null;
    });
    // 素早くなぞった直後のタップは、ブラウザが飲み込んで click が来ないことがある。
    // 押して離したのに音沙汰がなければ、こちらで補う (スクロールを止めただけの触れ方は除く)
    let hit = null,
      wait = 0,
      made = -1e9,
      rolled = -1e9;
    node.addEventListener('scroll', () => (rolled = performance.now()), true);
    node.addEventListener('pointerup', (e) => {
      const q = hit;
      hit = null;
      if (!q || Math.hypot(e.clientX - q.clientX, e.clientY - q.clientY) > 12) return;
      const to = q.target;
      clearTimeout(wait);
      wait = setTimeout(() => {
        if (this.top() !== s || !to.isConnected || performance.now() - rolled < 300) return;
        made = performance.now();
        const { clientX, clientY } = e;
        to.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX, clientY }));
      }, 90);
    });
    node.addEventListener(
      'click',
      (e) => {
        clearTimeout(wait);
        if (e.isTrusted && performance.now() - made < 400) (e.stopPropagation(), e.preventDefault());
      },
      true,
    );
    node.addEventListener('click', (e) => {
      const b = e.target.closest('[data-do]');
      if (!b || b.disabled || b.getAttribute('aria-disabled') === 'true') return;
      const d = b.dataset.do;
      if (!s.quiet) this.sfx(d === 'x' ? 'back' : 'ok');
      s.act?.(d, b, e);
    });
    node.addEventListener('pointerover', (e) => {
      if (e.pointerType !== 'mouse') return;
      const b = e.target.closest(SPOT);
      if (b && b !== this.at(s)) this.focus(s, b);
    });
    node.addEventListener('focusin', (e) => {
      const b = e.target.closest(SPOT);
      if (b) this.mark(s, b);
    });
    this.sync();
    this.ray.cut();
    void node.offsetWidth;
    node.classList.add('in');
    s.retext?.();
    this.focusFirst(s);
    return s;
  }
  pop(s = this.top()) {
    if (!s || !this.stack.includes(s)) return;
    this.stack.splice(this.stack.indexOf(s), 1);
    s.el.classList.remove('in');
    s.el.classList.add('out');
    s.el.setAttribute('inert', '');
    setTimeout(() => s.el.remove(), 220);
    const t = this.top();
    if (t) {
      t.el.removeAttribute('inert');
      t.el.classList.remove('under');
      if (t.focus?.isConnected && !t.focus.disabled) this.aim(t, t.focus);
      else this.focusFirst(t);
    } else document.activeElement?.blur?.();
    this.sync();
    this.ray.cut();
    this.input.clear();
    s.closed?.();
  }
  popAll() {
    while (this.stack.length) this.pop();
  }
  /** 背後の沈み方は、いちばん上の画面が決める */
  sync() {
    const t = this.top();
    this.root.classList.toggle('menu-open', !!t);
    this.root.classList.toggle('talking', !!t?.talk);
    this.veil.dataset.v = t ? t.veil : 'none';
    if (!t && this.app.game) {
      this.app.game.focus = null; // 寄っていたカメラを戻す
      this.app.game.aside = false;
    }
  }
  /** いま選んでいる項目 */
  at(s = this.top()) {
    const f = document.activeElement,
      own = (b) => b?.isConnected && s.el.contains(b) && !b.disabled && b.matches(SPOT);
    return s ? (own(f) ? f : own(s.focus) ? s.focus : null) : null;
  }
  /**
   * 項目を選ぶ。ほかのページに埋め込まれていると、触れるまで focus() は断られるので、
   * 選択はこちらでも覚えておき、見た目と決定はそれに従う。
   */
  aim(s, b) {
    if (!b) return;
    b.focus({ preventScroll: true });
    if (document.activeElement !== b) this.mark(s, b);
  }
  mark(s, b) {
    s.focus?.classList.remove('at');
    s.focus = b;
    b.classList.add('at');
    s.sel?.(b.dataset.do ?? b.dataset.k, b);
  }
  focus(s, b, quiet) {
    this.aim(s, b);
    if (!quiet) this.sfx('ui');
  }
  focusFirst(s) {
    this.aim(s, s.el.querySelector('[data-first]') || s.el.querySelector(SPOT));
  }
  /** 毎フレーム: 光条を選択に追わせる */
  animate(dt) {
    const s = this.top();
    this.ray.step(dt, s && !s.noRay ? this.at(s) : null, this.calm);
  }

  /** 入力側から呼ばれる。true を返すとゲームには渡らない。 */
  onMenu(a, e, raw) {
    const s = this.top();
    if (!s) {
      if (this.app.state !== 'play' || this.app.game.mode === 'dead') return a === 'pause' || a === 'map';
      if (a === 'pause' || a === 'map') {
        if (!e?.repeat) this.openPause(a === 'map' ? 'map' : null);
        return true;
      }
      return false;
    }
    const dir = DIR.includes(a);
    if (e?.repeat && !dir) return true;
    if (performance.now() - s.born < (s.hold || 90)) return true;
    const side = raw === 'Tab' ? (e?.shiftKey ? -1 : 1) : raw === 'b4' ? -1 : raw === 'b5' ? 1 : 0;
    if (side) {
      s.tab?.(side);
      return true;
    }
    if (s.key?.(a, e, raw)) return true;
    const f = this.at(s);
    if (dir) {
      if (f?.dataset?.k && (a === 'left' || a === 'right') && s.turn) s.turn(f, a === 'left' ? -1 : 1);
      else this.move(s, a, e?.repeat);
    } else if (a === 'jump' || a === 'use') {
      if (f) f.click();
      else this.focusFirst(s);
    } else if (a === 'map') {
      if (s.map) s.back?.();
    } else if (s.back && !/^Shift/.test(raw)) {
      this.sfx('back');
      s.back();
    }
    return true;
  }
  /** 画面上の位置から、押した向きにいちばん近い項目へ。端まで来たら反対の端へ回る。 */
  move(s, a, held) {
    const f = this.at(s),
      list = [...s.el.querySelectorAll(SPOT)].filter((b) => b.offsetParent && !b.closest('[inert]'));
    if (!list.includes(f)) return this.focusFirst(s);
    const mid = (b) => {
        const r = b.getBoundingClientRect();
        return [r.x + r.width / 2, r.y + r.height / 2, r.width, r.height];
      },
      [x, y, w, h] = mid(f),
      vert = a === 'up' || a === 'down',
      sg = a === 'up' || a === 'left' ? -1 : 1;
    let best = null,
      bd = 1e9,
      far = null,
      fd = 1e9;
    for (const b of list) {
      // 横の移動では、タブの列と中身を行き来しない
      if (b === f || (!vert && b.closest('nav') !== f.closest('nav'))) continue;
      const [bx, by, bw, bh] = mid(b),
        m = (vert ? by - y : bx - x) * sg,
        o = vert ? Math.max(0, Math.abs(bx - x) - (bw + w) / 2 + 8) : Math.max(0, Math.abs(by - y) - (bh + h) / 2 + 8);
      if (m > 6) {
        const d = m + o * (vert ? 1.4 : 5);
        if (d < bd) ((bd = d), (best = b));
      } else if (vert && m < -6 && o < 9) {
        if (m < fd) ((fd = m), (far = b)); // いちばん遠い側 = 反対の端
      }
    }
    if (!best && !held) best = far;
    if (!best) return;
    this.aim(s, best);
    best.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: this.calm ? 'auto' : 'smooth' });
    this.sfx('ui');
  }

  /** はい / いいえ を尋ねる。初めの選択は安全な側に置く。 */
  ask({ title, text, yes, no }, cb) {
    const n = el(
      `<section class="screen ask"><div class="sheet"><h2>${esc(title)}</h2><p>${esc(text).replace(/\n/g, '<br>')}</p><div class="lines" data-st><button data-do="x" data-first>${esc(no)}</button><button data-do="y" class="grave">${esc(yes)}</button></div></div></section>`,
    );
    this.push(n, {
      back: () => this.pop(),
      act: (d) => {
        this.pop();
        if (d === 'y') cb();
      },
    });
  }
}
