// キーボード・ゲームパッド・タッチを一つの入力にまとめる。
const KEYS = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  Space: 'jump',
  KeyZ: 'jump',
  KeyX: 'attack',
  KeyJ: 'attack',
  KeyC: 'dash',
  KeyK: 'dash',
  ShiftLeft: 'dash',
  ShiftRight: 'dash',
  KeyV: 'light',
  KeyL: 'light',
  KeyF: 'light',
  KeyE: 'use',
  Enter: 'use',
  KeyM: 'map',
  Tab: 'map',
  Escape: 'pause',
  KeyP: 'pause',
};
const PAD = {
  0: 'jump',
  1: 'light',
  2: 'attack',
  3: 'light',
  4: 'light',
  5: 'dash',
  7: 'dash',
  8: 'map',
  9: 'pause',
  12: 'up',
  13: 'down',
  14: 'left',
  15: 'right',
};
export const ACTIONS = ['left', 'right', 'up', 'down', 'jump', 'attack', 'dash', 'light', 'use', 'map', 'pause'];
const DIRS = ['up', 'down', 'left', 'right'];

/** パッドの刻印の種類。表記を手もとに合わせるために使う。 */
export function padKind(id = '') {
  if (/054c|dualsense|dualshock|playstation|ps[345]/i.test(id)) return 'ps';
  if (/057e|nintendo|joy-?con|switch/i.test(id)) return 'nin';
  return 'xbox';
}

export class Input {
  constructor() {
    this.held = new Map();
    this.edge = new Map();
    this.pad = new Map();
    this.device = 'key';
    this.kind = 'xbox';
    this.onMenu = null;
  }
  /** source ごとに押下を数えるので、同じ動作を二つの指やキーで重ねても離し忘れにならない */
  press(src, act) {
    const was = this.down(act);
    this.held.set(src, act);
    // 同じフレームに重なった入力も、切断時に発生元を区別できるようにする。
    if (!was || this.edge.has(act)) {
      if (!this.edge.has(act)) this.edge.set(act, new Set());
      this.edge.get(act).add(src);
    }
  }
  release(src) {
    this.held.delete(src);
  }
  down(act) {
    for (const a of this.held.values()) if (a === act) return true;
    return false;
  }
  clear() {
    this.held.clear();
    this.edge.clear();
    // メニュー遷移後もパッドの物理状態を覚え、押しっぱなしを再発火させない。
  }
  bindKeys(win) {
    win.addEventListener('keydown', (e) => {
      const a = KEYS[e.code];
      if (!a || e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = e.target?.tagName;
      if (tag === 'INPUT') return;
      this.setDevice('key');
      if (this.onMenu?.(a, e, e.code)) {
        e.preventDefault();
        return;
      }
      if (tag === 'BUTTON' && (e.code === 'Enter' || e.code === 'Space')) return;
      e.preventDefault();
      if (!e.repeat) this.press(e.code, a);
    });
    win.addEventListener('keyup', (e) => this.release(e.code));
    win.addEventListener('blur', () => this.clear());
    win.addEventListener('gamepaddisconnected', (e) => {
      const gp = e.gamepad;
      if (this.pad.get(gp.index)?.id === gp.id) this.dropPad(gp.index);
    });
  }
  setDevice(d, kind = this.kind) {
    if (this.device !== d || (d === 'pad' && this.kind !== kind)) {
      this.device = d;
      this.kind = kind;
      this.onDevice?.(d);
    }
  }
  dropPad(index) {
    const prefix = 'pad' + index + ':';
    for (const src of this.held.keys()) if (src.startsWith(prefix)) this.release(src);
    for (const [act, sources] of this.edge) {
      for (const src of sources) if (src.startsWith(prefix)) sources.delete(src);
      if (!sources.size) this.edge.delete(act);
    }
    this.pad.delete(index);
  }
  pollPad() {
    const connected = new Map();
    try {
      const pads = globalThis.navigator?.getGamepads?.() ?? [];
      for (let i = 0; i < pads.length; i++) {
        const gp = pads[i];
        if (gp?.connected) connected.set(gp.index ?? i, gp);
      }
    } catch {
      /* 埋め込み表示ではゲームパッドが禁じられていることがある */
    }
    // 切断・交換されたパッドだけを解除する。キーやタッチはそのまま。
    for (const [index, prev] of this.pad) {
      if (!connected.has(index) || connected.get(index).id !== prev.id) this.dropPad(index);
    }
    for (const [index, gp] of connected) {
      const prev = this.pad.get(index)?.controls ?? {};
      const prefix = 'pad' + index + ':';
      const now = {};
      gp.buttons.forEach((b, i) => {
        if (b.pressed && PAD[i]) now['b' + i] = PAD[i];
      });
      const [x, y] = gp.axes;
      if (x < -0.4) now.xl = 'left';
      if (x > 0.4) now.xr = 'right';
      if (y < -0.55) now.yu = 'up';
      if (y > 0.55) now.yd = 'down';
      this.pad.set(index, { id: gp.id, controls: now });
      for (const k in now)
        if (!prev[k]) {
          this.setDevice('pad', padKind(gp.id));
          if (!this.onMenu?.(now[k], null, k)) this.press(prefix + k, now[k]);
          else if (DIRS.includes(now[k])) this.rep = { index, k, at: this.clock() + 380 };
        }
      for (const k in prev) if (!now[k]) this.release(prefix + k);
    }
    this.repeat();
  }
  clock() {
    return globalThis.performance?.now?.() ?? 0;
  }
  /** メニューの中では、方向を押し続けると送り続ける */
  repeat() {
    const r = this.rep;
    if (!r) return;
    const a = this.pad.get(r.index)?.controls[r.k];
    if (!a) this.rep = null;
    else if (this.clock() >= r.at) {
      if (this.onMenu?.(a, { repeat: true }, r.k)) r.at = this.clock() + 90;
      else this.rep = null;
    }
  }
  /** ゲームへ渡す 1 フレーム分の入力 */
  sample() {
    const d = (a) => this.down(a),
      e = (a) => this.edge.has(a);
    const o = {
      x: (d('right') ? 1 : 0) - (d('left') ? 1 : 0),
      y: (d('down') ? 1 : 0) - (d('up') ? 1 : 0),
      jump: d('jump'),
      jumpP: e('jump'),
      atkP: e('attack'),
      dashP: e('dash'),
      light: d('light'),
      lightP: e('light'),
      dropP: e('down'),
      useP: e('use') || e('up'),
    };
    this.edge.clear();
    return o;
  }
}

/** 左親指: 触れた所が中心になる方向パッド / 右親指: 動作ボタン */
export function bindTouch(root, input) {
  const stick = root.querySelector('[data-stick]'),
    knob = stick.querySelector('i'),
    base = stick.querySelector('b');
  let id = null,
    ox = 0,
    oy = 0;
  const cur = { x: null, y: null };
  const set = (k, a) => {
    if (cur[k] === a) return;
    input.release('stick' + k);
    cur[k] = a;
    if (a) input.press('stick' + k, a);
  };
  const move = (e) => {
    const dx = e.clientX - ox,
      dy = e.clientY - oy,
      r = Math.hypot(dx, dy),
      m = Math.min(r, 44) / (r || 1);
    knob.style.transform = `translate(${dx * m}px,${dy * m}px)`;
    if (r > 58) {
      ox += dx * (1 - 58 / r);
      oy += dy * (1 - 58 / r);
      base.parentElement.style.setProperty('--x', ox - stick.getBoundingClientRect().left + 'px');
      base.parentElement.style.setProperty('--y', oy - stick.getBoundingClientRect().top + 'px');
    }
    set('x', Math.abs(dx) > 11 && Math.abs(dx) > Math.abs(dy) * 0.42 ? (dx > 0 ? 'right' : 'left') : null);
    set('y', Math.abs(dy) > 24 && Math.abs(dy) > Math.abs(dx) * 0.8 ? (dy > 0 ? 'down' : 'up') : null);
  };
  const end = (e) => {
    if (e.pointerId !== id) return;
    id = null;
    set('x', null);
    set('y', null);
    knob.style.transform = '';
    stick.classList.remove('on');
  };
  stick.addEventListener('pointerdown', (e) => {
    if (id !== null || input.tapAt?.(e)) return;
    e.preventDefault();
    input.setDevice('touch');
    id = e.pointerId;
    ox = e.clientX;
    oy = e.clientY;
    const b = stick.getBoundingClientRect();
    stick.style.setProperty('--x', ox - b.left + 'px');
    stick.style.setProperty('--y', oy - b.top + 'px');
    stick.classList.add('on');
    try {
      stick.setPointerCapture(id);
    } catch {
      /* 合成イベントでは捕捉できない */
    }
  });
  stick.addEventListener('pointermove', (e) => {
    if (e.pointerId === id) move(e);
  });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) stick.addEventListener(t, end);
  bindActs(root, input);
  root.addEventListener('contextmenu', (e) => e.preventDefault());
}

/**
 * 右手のボタン。円の外を押しても近いボタンが反応し、
 * 押したまま隣へ滑らせると、そのボタンに持ち替わる。
 */
function bindActs(root, input) {
  const btns = [...root.querySelectorAll('[data-act]')],
    held = new Map();
  /** 円の縁からの距離 (内側は負) */
  const off = (b, e) => {
    const r = b.getBoundingClientRect();
    if (!r.width || b.hidden) return 1e9;
    return Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2) - r.width / 2;
  };
  const near = (e) => btns.reduce((a, b) => (off(b, e) < (a ? off(a, e) : 1e9) ? b : a), null);
  const take = (e, b) => {
    const was = held.get(e.pointerId);
    if (was === b) return;
    if (was) {
      input.release('p' + e.pointerId);
      was.classList.remove('on');
    }
    held.set(e.pointerId, b);
    input.press('p' + e.pointerId, b.dataset.act);
    input.onTouch?.(b.dataset.act);
    b.classList.add('on');
  };
  const down = (e, b, at) => {
    if (!b) return;
    e.preventDefault();
    e.stopPropagation?.();
    input.setDevice('touch');
    take(e, b);
    try {
      at.setPointerCapture(e.pointerId);
    } catch {
      /* 合成イベントでは捕捉できない */
    }
  };
  const move = (e) => {
    const was = held.get(e.pointerId);
    if (!was) return;
    const b = near(e);
    if (b && b !== was && off(b, e) < -4) take(e, b);
  };
  const up = (e) => {
    const b = held.get(e.pointerId);
    if (!b) return;
    held.delete(e.pointerId);
    input.release('p' + e.pointerId);
    b.classList.remove('on');
  };
  const zone = root.querySelector('[data-acts]');
  for (const n of zone ? [zone, ...btns] : btns) {
    n.addEventListener('pointerdown', (e) => {
      if (n !== zone) return down(e, n, n);
      if (input.tapAt?.(e)) return;
      const b = near(e);
      if (b && off(b, e) < 34) down(e, b, zone);
    });
    n.addEventListener('pointermove', move);
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) n.addEventListener(t, up);
  }
}
