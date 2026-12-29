// Keyboard and pointer sources share the existing player input contract.
export class PrismInput {
  constructor(input, canPlay, onAction = () => {}) {
    this.input = input;
    this.canPlay = canPlay;
    this.onAction = onAction;
    this.sources = new Map();
  }

  press(source, action) {
    if (!this.canPlay() || this.sources.has(source)) return false;
    const alreadyHeld = [...this.sources.values()].includes(action);
    this.sources.set(source, action);
    if (!alreadyHeld) {
      if (action === 'jump') this.input.jumpJustPressed = true;
      if (action === 'dash') this.input.dashJustPressed = true;
    }
    this.sync();
    this.onAction(action);
    return true;
  }

  release(source) {
    this.sources.delete(source);
    this.sync();
  }

  sync() {
    const actions = new Set(this.sources.values());
    for (const action of ['left', 'right', 'down']) this.input[action] = actions.has(action);
    this.input.jumpHeld = actions.has('jump');
  }

  clear() {
    this.sources.clear();
    this.sync();
    this.input.jumpJustPressed = false;
    this.input.dashJustPressed = false;
  }
}

export const KEY_ACTIONS = {
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  KeyS: 'down', ArrowDown: 'down',
  Space: 'jump', KeyW: 'jump', ArrowUp: 'jump',
  ShiftLeft: 'dash', ShiftRight: 'dash', KeyK: 'dash', KeyX: 'dash',
};

export function bindTouchControls(root, input) {
  const pointers = new Map();

  function release(pointerId) {
    const button = pointers.get(pointerId);
    if (!button) return;
    pointers.delete(pointerId);
    input.release('pointer:' + pointerId);
    button.classList.toggle('is-pressed', [...pointers.values()].includes(button));
  }

  for (const button of root.querySelectorAll('[data-action]')) {
    button.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      if (!input.press('pointer:' + event.pointerId, button.dataset.action)) return;
      pointers.set(event.pointerId, button);
      button.classList.add('is-pressed');
      button.setPointerCapture(event.pointerId);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      button.addEventListener(type, (event) => release(event.pointerId));
    }
    button.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  return () => {
    for (const [id, button] of pointers) {
      release(id);
      if (button.hasPointerCapture(id)) button.releasePointerCapture(id);
    }
  };
}
