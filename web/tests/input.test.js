import test from 'node:test';
import assert from 'node:assert/strict';
import { Input, bindTouch } from '../src/core/input.js';

const win = () => {
  const h = {};
  return {
    addEventListener: (t, f) => (h[t] = f),
    fire: (t, o) => {
      let stopped = false;
      h[t]({ target: {}, preventDefault: () => (stopped = true), ...o });
      return stopped;
    },
  };
};

test('同じ動作を二つのキーで押しても、片方を離しただけでは止まらない', () => {
  const i = new Input(),
    w = win();
  i.bindKeys(w);
  w.fire('keydown', { code: 'ArrowRight' });
  w.fire('keydown', { code: 'KeyD' });
  w.fire('keyup', { code: 'KeyD' });
  assert.equal(i.sample().x, 1);
  w.fire('keyup', { code: 'ArrowRight' });
  assert.equal(i.sample().x, 0);
});
test('押した瞬間は一度だけ伝わり、押しっぱなしの連打は無視する', () => {
  const i = new Input(),
    w = win();
  i.bindKeys(w);
  w.fire('keydown', { code: 'Space' });
  let s = i.sample();
  assert.ok(s.jumpP && s.jump);
  w.fire('keydown', { code: 'Space', repeat: true });
  s = i.sample();
  assert.ok(!s.jumpP && s.jump);
});
test('メニューが受け取った入力はゲームへ渡らず、窓を離れると全部離れる', () => {
  const i = new Input(),
    w = win();
  i.bindKeys(w);
  i.onMenu = (a) => a === 'map';
  w.fire('keydown', { code: 'KeyM' });
  assert.ok(!i.down('map'));
  w.fire('keydown', { code: 'KeyX' });
  assert.ok(i.down('attack'));
  w.fire('blur', {});
  assert.ok(!i.down('attack') && !i.sample().atkP);
});
test('ブラウザのショートカットは奪わない', () => {
  const i = new Input(),
    w = win();
  i.bindKeys(w);
  assert.equal(w.fire('keydown', { code: 'KeyC', ctrlKey: true }), false);
  assert.ok(!i.down('dash'));
});

function fakeTouch() {
  const node = (o = {}) => {
    const h = {};
    return {
      h,
      style: { setProperty() {} },
      classList: { add() {}, remove() {} },
      dataset: {},
      getBoundingClientRect: () => ({ left: 0, top: 0 }),
      addEventListener: (t, f) => (h[t] = f),
      setPointerCapture() {},
      ...o,
    };
  };
  const base = node(),
    stick = node();
  base.parentElement = stick;
  const knob = node();
  stick.querySelector = (s) => (s === 'i' ? knob : base);
  const disc = (act, x) =>
    node({ dataset: { act }, getBoundingClientRect: () => ({ left: x - 40, top: 260, width: 80, height: 80 }) });
  const btn = disc('attack', 700),
    jump = disc('jump', 800),
    acts = node();
  const root = {
    ...node(),
    querySelector: (s) => (s === '[data-stick]' ? stick : acts),
    querySelectorAll: () => [btn, jump],
  };
  return { stick, btn, jump, acts, root };
}
const ev = (id, x, y) => ({ pointerId: id, clientX: x, clientY: y, preventDefault() {} });
test('左の輪は触れた所が中心。もう片方の指で同時に斬れる', () => {
  const i = new Input(),
    t = fakeTouch();
  bindTouch(t.root, i);
  t.stick.h.pointerdown(ev(1, 100, 300));
  assert.equal(i.sample().x, 0);
  t.stick.h.pointermove(ev(1, 130, 302));
  assert.equal(i.sample().x, 1);
  t.btn.h.pointerdown(ev(2, 700, 300));
  let s = i.sample();
  assert.ok(s.x === 1 && s.atkP);
  t.stick.h.pointermove(ev(1, 60, 300));
  assert.equal(i.sample().x, -1);
  t.stick.h.pointermove(ev(1, 100, 340));
  s = i.sample();
  assert.ok(s.y === 1 && s.x === 0);
  t.stick.h.pointerup(ev(1, 100, 340));
  s = i.sample();
  assert.ok(s.x === 0 && s.y === 0);
  t.btn.h.pointerup(ev(2, 700, 300));
  assert.ok(!i.down('attack'));
  assert.equal(i.device, 'touch');
});

test('ボタンの外でも近ければ反応し、押したまま滑らせると隣に持ち替わる', () => {
  const i = new Input(),
    t = fakeTouch();
  bindTouch(t.root, i);
  t.acts.h.pointerdown(ev(3, 850, 320)); // 跳の縁から 14px ほど外
  assert.ok(i.down('jump') && i.sample().jumpP);
  t.acts.h.pointermove(ev(3, 762, 300)); // 二つの間では持ち替わらない
  assert.ok(i.down('jump') && !i.down('attack'));
  t.acts.h.pointermove(ev(3, 710, 300));
  assert.ok(!i.down('jump') && i.sample().atkP);
  t.acts.h.pointerup(ev(3, 710, 300));
  assert.ok(!i.down('attack'));
  t.acts.h.pointerdown(ev(4, 500, 300)); // 遠ければ無反応
  assert.ok(!i.down('attack') && !i.down('jump'));
});

function fakePads(t) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  let pads = [];
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
      getGamepads: () => {
        if (pads instanceof Error) throw pads;
        return pads;
      },
    },
  });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'navigator', original);
    else delete globalThis.navigator;
  });
  return (next) => (pads = next);
}
const pad = (index = 0, pressed = [], axes = [0, 0], extra = {}) => ({
  index,
  id: 'test-pad-' + index,
  connected: true,
  buttons: Array.from({ length: 16 }, (_, n) => ({ pressed: pressed.includes(n) })),
  axes,
  ...extra,
});

test('十字キーとジャンプを押したまま切断しても、次のフレームで解除される', (t) => {
  const set = fakePads(t),
    i = new Input();
  set([pad(0, [14, 0])]);
  i.pollPad();
  assert.deepEqual([i.sample().x, i.down('jump')], [-1, true]);
  set([null]);
  i.pollPad();
  const s = i.sample();
  assert.deepEqual([s.x, s.jump, s.jumpP], [0, false, false]);
});

test('未処理のゲームパッドの押下だけを切断時に破棄する', (t) => {
  const set = fakePads(t),
    i = new Input(),
    w = win(),
    touch = fakeTouch();
  i.bindKeys(w);
  bindTouch(touch.root, i);
  set([pad(0, [0, 5])]);
  i.pollPad();
  w.fire('keydown', { code: 'KeyV' });
  w.fire('keyup', { code: 'KeyV' });
  touch.btn.h.pointerdown(ev(2, 700, 300));
  touch.btn.h.pointerup(ev(2, 700, 300));
  set([]);
  i.pollPad();
  const s = i.sample();
  assert.deepEqual([s.jumpP, s.dashP, s.lightP, s.atkP], [false, false, true, true]);
});

test('再接続時は中立なら無反応、再押下は一度だけ認識する', (t) => {
  const set = fakePads(t),
    i = new Input();
  set([pad(0, [0])]);
  i.pollPad();
  assert.ok(i.sample().jumpP);
  set([pad(0, [], [0, 0], { connected: false })]);
  i.pollPad();
  assert.ok(!i.sample().jump);
  set([pad()]);
  i.pollPad();
  assert.ok(!i.sample().jumpP);
  set([pad(0, [0])]);
  i.pollPad();
  assert.ok(i.sample().jumpP);
  i.pollPad();
  const s = i.sample();
  assert.ok(s.jump && !s.jumpP);
});

test('同じ動作をキーボードとタッチで押していれば、パッド切断後も継続する', (t) => {
  const set = fakePads(t),
    i = new Input(),
    w = win(),
    touch = fakeTouch();
  i.bindKeys(w);
  bindTouch(touch.root, i);
  set([pad(0, [14, 0, 2])]);
  i.pollPad();
  w.fire('keydown', { code: 'Space' });
  touch.stick.h.pointerdown(ev(1, 100, 300));
  touch.stick.h.pointermove(ev(1, 60, 300));
  touch.btn.h.pointerdown(ev(2, 700, 300));
  set([]);
  i.pollPad();
  const s = i.sample();
  assert.deepEqual([s.x, s.jump, s.jumpP, s.atkP, i.down('attack')], [-1, true, true, true, true]);
  w.fire('keyup', { code: 'Space' });
  touch.stick.h.pointerup(ev(1, 60, 300));
  touch.btn.h.pointerup(ev(2, 700, 300));
  assert.deepEqual([i.sample().x, i.down('jump'), i.down('attack')], [0, false, false]);
});

test('スティックの両軸と十字キーの重複入力を切断時に解除する', (t) => {
  const set = fakePads(t),
    i = new Input();
  set([pad(0, [15], [0.8, -0.8])]);
  i.pollPad();
  let s = i.sample();
  assert.deepEqual([s.x, s.y, s.useP], [1, -1, true]);
  set([pad(0, [], [0.8, -0.8])]);
  i.pollPad();
  assert.equal(i.sample().x, 1);
  set([pad(0, [], [0.4, -0.55])]);
  i.pollPad();
  s = i.sample();
  assert.deepEqual([s.x, s.y], [0, 0]);
  set([pad(0, [], [-0.8, 0.8])]);
  i.pollPad();
  set([]);
  i.pollPad();
  s = i.sample();
  assert.deepEqual([s.x, s.y, s.dropP], [0, 0, false]);
});

test('二台のパッドが接続されても、切断した一台の入力だけ解除する', (t) => {
  const set = fakePads(t),
    i = new Input();
  set([pad(0, [14, 0]), pad(1, [14, 2])]);
  i.pollPad();
  let s = i.sample();
  assert.deepEqual([s.x, s.jump, s.atkP], [-1, true, true]);
  set([null, pad(1, [14, 2])]);
  i.pollPad();
  s = i.sample();
  assert.deepEqual([s.x, s.jump, s.atkP, i.down('attack')], [-1, false, false, true]);
  set([]);
  i.pollPad();
  assert.equal(i.sample().x, 0);
  assert.ok(!i.down('attack'));
});

test('パッドの取得に失敗した場合も、キーボードを残して解除する', (t) => {
  const set = fakePads(t),
    i = new Input(),
    w = win();
  i.bindKeys(w);
  w.fire('keydown', { code: 'ArrowRight' });
  set([pad(0, [14, 0])]);
  i.pollPad();
  i.sample();
  set(new Error('blocked'));
  i.pollPad();
  const s = i.sample();
  assert.deepEqual([s.x, s.jump], [1, false]);
});

test('メニューが処理した入力はゲームに渡らず、clear後も押しっぱなしで再発火しない', (t) => {
  const set = fakePads(t),
    i = new Input(),
    calls = [];
  i.onMenu = (a) => {
    calls.push(a);
    if (a === 'pause' || a === 'map') i.clear();
    return true;
  };
  set([pad(0, [9])]);
  i.pollPad();
  i.clear(); // UI の push/pop がポーリングの外で起きた場合
  i.pollPad();
  assert.deepEqual(calls, ['pause']);
  set([]);
  i.pollPad();
  assert.ok(!i.down('pause'));
  set([pad(0, [8], [0, -0.8])]);
  i.pollPad();
  i.pollPad();
  assert.deepEqual(calls, ['pause', 'map', 'up']);
  assert.ok(!i.sample().useP && !i.down('map'));
  set([pad(0, [0])]);
  i.pollPad();
  assert.ok(!i.sample().jumpP);
  assert.deepEqual(calls, ['pause', 'map', 'up', 'jump']);
  set([]);
  i.pollPad();
  i.onMenu = () => false;
  set([pad(0, [0])]);
  i.pollPad();
  assert.ok(i.sample().jumpP);
});

test('切断イベントで次のポーリング前の再接続も新しい入力として認識する', (t) => {
  const set = fakePads(t),
    i = new Input(),
    w = win();
  i.bindKeys(w);
  set([pad(0, [0])]);
  i.pollPad();
  assert.ok(i.sample().jumpP);
  w.fire('gamepaddisconnected', { gamepad: pad(0) });
  assert.ok(!i.down('jump'));
  i.pollPad();
  assert.ok(i.sample().jumpP);
});

test('同じ接続スロットの別のパッドからは新しい入力を受け取る', (t) => {
  const set = fakePads(t),
    i = new Input();
  set([pad(0, [0, 14])]);
  i.pollPad();
  i.sample();
  set([pad(0, [0, 15], [0, 0], { id: 'replacement' })]);
  i.pollPad();
  const s = i.sample();
  assert.deepEqual([s.x, s.jump, s.jumpP], [1, true, true]);
});

test('メニューでは方向の押しっぱなしが送り続け、刻印はパッドの種類に合う', (t) => {
  const set = fakePads(t),
    i = new Input(),
    calls = [];
  let now = 0;
  i.clock = () => now;
  i.onMenu = (a, e) => {
    calls.push(a + (e?.repeat ? '+' : ''));
    return true;
  };
  set([pad(0, [13], [0, 0], { id: 'DualSense (Vendor: 054c)' })]);
  i.pollPad();
  now = 300;
  i.pollPad();
  now = 390;
  i.pollPad();
  now = 490;
  i.pollPad();
  assert.deepEqual(calls, ['down', 'down+', 'down+']);
  assert.equal(i.kind, 'ps');
  set([pad(0, [], [0, 0], { id: 'DualSense (Vendor: 054c)' })]);
  i.pollPad();
  now = 900;
  i.pollPad();
  assert.equal(calls.length, 3);
});
