// input.js — one job: turn keyboard and mouse into game intent. It owns the
// key map and the click-to-course conversion, and nothing else.
export function makeInput() {
  return {
    up: false,
    down: false,
    left: false,
    right: false,
    pressed: new Set(), // keys pressed since the last frame was read
  };
}

const KEY_MAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
};

export function attachInput(input, onAction, onClick) {
  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    const dir = KEY_MAP[event.code];
    if (dir) {
      input[dir] = true;
      event.preventDefault();
      return;
    }
    input.pressed.add(event.code);
    if (['KeyE', 'Space', 'Enter', 'KeyP', 'KeyR', 'KeyM', 'Tab'].includes(event.code)) {
      event.preventDefault();
    }
    onAction(event.code);
  });
  window.addEventListener('keyup', (event) => {
    const dir = KEY_MAP[event.code];
    if (dir) input[dir] = false;
  });
  window.addEventListener('blur', () => {
    input.up = input.down = input.left = input.right = false;
  });
  window.addEventListener('mousedown', (event) => {
    if (event.button !== 0) return;
    onClick(event.clientX, event.clientY);
  });
}

export function consumePress(input, code) {
  if (!input.pressed.has(code)) return false;
  input.pressed.delete(code);
  return true;
}
