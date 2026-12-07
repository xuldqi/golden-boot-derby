// Keyboard and pointer input. Held keys give a steering direction; one-shot presses (shoot,
// pass, start, pause, mute, switch) are queued and taken once by the loop, so a press between
// two frames is never lost and never counted twice. A click on the pitch passes toward that spot.
import { FIELD } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_CYCLE = 8;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const SHOOT = new Set(['Space']);
const PASS = new Set(['KeyX']);
const SPRINT = new Set(['ShiftLeft', 'ShiftRight']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const MUTE = new Set(['KeyM']);
const CYCLE = new Set(['KeyQ']);

export function createInput(target) {
  const held = new Set();
  let actions = 0;
  let shootPending = false;
  let passPending = false;
  let mousePassPending = null;

  /** Map a pointer position on the page back to the 1280x720 logical pitch. */
  function toLogical(clientX, clientY) {
    const scale = Math.min(window.innerWidth / FIELD.width, window.innerHeight / FIELD.height);
    const x = (window.innerWidth - FIELD.width * scale) / 2;
    const y = (window.innerHeight - FIELD.height * scale) / 2;
    return { x: (clientX - x) / scale, y: (clientY - y) / scale };
  }

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code) || RIGHT.has(event.code) || UP.has(event.code) || DOWN.has(event.code)
      || SPRINT.has(event.code)) {
      held.add(event.code);
    } else if (SHOOT.has(event.code)) {
      if (!event.repeat) {
        shootPending = true;
        actions |= ACTION_CONFIRM;
      }
    } else if (PASS.has(event.code)) {
      if (!event.repeat) passPending = true;
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else if (CYCLE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CYCLE;
    } else {
      return;
    }
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    held.clear();
  });
  target.addEventListener('pointerdown', (event) => {
    mousePassPending = toLogical(event.clientX, event.clientY);
    actions |= ACTION_CONFIRM;
  });

  function hasAny(codes) {
    for (const code of codes) if (held.has(code)) return true;
    return false;
  }

  return {
    /** The steering direction, normalised: {mx, my}, each -1, 0 or 1 before normalising. */
    direction() {
      const mx = (hasAny(RIGHT) ? 1 : 0) - (hasAny(LEFT) ? 1 : 0);
      const my = (hasAny(DOWN) ? 1 : 0) - (hasAny(UP) ? 1 : 0);
      const len = Math.hypot(mx, my);
      if (len === 0) return { mx: 0, my: 0 };
      return { mx: mx / len, my: my / len };
    },
    /** Shift is held for a sprint (the world spends stamina for it). */
    sprinting() {
      return hasAny(SPRINT);
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** True once when Space was pressed since the last call. */
    takeShoot() {
      const taken = shootPending;
      shootPending = false;
      return taken;
    },
    /** True once when X was pressed since the last call. */
    takePass() {
      const taken = passPending;
      passPending = false;
      return taken;
    },
    /** The clicked pitch spot since the last call, or null. */
    takeMousePass() {
      const taken = mousePassPending;
      mousePassPending = null;
      return taken;
    },
  };
}
