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
  const btn = node({ dataset: { act: 'attack' } });
  return { stick, btn, root: { ...node(), querySelector: () => stick, querySelectorAll: () => [btn] } };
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
