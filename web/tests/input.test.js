import test from 'node:test';
import assert from 'node:assert/strict';
import { PrismInput, bindTouchControls } from '../src/engine/input.js';

const create = () => {
  const state = {};
  let enabled = true;
  const input = new PrismInput(state, () => enabled);
  return { state, input, disable: () => { enabled = false; } };
};

test('movement and jump can be held simultaneously; releasing one preserves the other', () => {
  const { state, input } = create();
  input.press('pointer:1', 'right');
  input.press('pointer:2', 'jump');
  assert.equal(state.right, true);
  assert.equal(state.jumpHeld, true);
  assert.equal(state.jumpJustPressed, true);
  state.jumpJustPressed = false;
  input.release('pointer:2');
  assert.equal(state.right, true);
  assert.equal(state.jumpHeld, false);
  input.press('pointer:2', 'jump');
  assert.equal(state.jumpJustPressed, true);
});

test('keyboard and touch sources release independently', () => {
  const { state, input } = create();
  input.press('key:KeyA', 'left');
  input.press('pointer:1', 'left');
  input.release('pointer:1');
  assert.equal(state.left, true);
  input.release('key:KeyA');
  assert.equal(state.left, false);
});

test('dash is edge-triggered and clearing prevents stuck or queued input', () => {
  const { state, input, disable } = create();
  input.press('pointer:1', 'dash');
  assert.equal(state.dashJustPressed, true);
  state.dashJustPressed = false;
  input.press('pointer:1', 'dash');
  assert.equal(state.dashJustPressed, false);
  input.release('pointer:1');
  input.press('pointer:2', 'dash');
  assert.equal(state.dashJustPressed, true);
  input.press('pointer:3', 'down');
  input.clear();
  disable();
  assert.equal(input.press('pointer:4', 'jump'), false);
  for (const key of ['left', 'right', 'down', 'jumpHeld', 'jumpJustPressed', 'dashJustPressed']) assert.equal(state[key], false);
});

test('pointer cancellation and losing capture release only the affected controls', () => {
  const { state, input } = create();
  class Button {
    constructor(action) {
      this.dataset = { action };
      this.events = new Map();
      this.captures = new Set();
      this.classList = { add() {}, toggle() {} };
    }
    addEventListener(type, fn) { this.events.set(type, fn); }
    setPointerCapture(id) { this.captures.add(id); }
    hasPointerCapture(id) { return this.captures.has(id); }
    releasePointerCapture(id) { this.captures.delete(id); }
    emit(type, pointerId) { this.events.get(type)({ pointerId, button: 0, preventDefault() {} }); }
  }
  const left = new Button('left');
  const jump = new Button('jump');
  const clear = bindTouchControls({ querySelectorAll: () => [left, jump] }, input);
  left.emit('pointerdown', 1);
  jump.emit('pointerdown', 2);
  left.emit('pointercancel', 1);
  assert.equal(state.left, false);
  assert.equal(state.jumpHeld, true);
  jump.emit('lostpointercapture', 2);
  assert.equal(state.jumpHeld, false);
  left.emit('pointerdown', 3);
  clear();
  assert.equal(state.left, false);
});
