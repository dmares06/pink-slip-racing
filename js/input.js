// Keyboard, gamepad and touch, merged into one input state.
import { clamp } from './util.js';
export const keys = new Set(); const once = new Map();
export const KEYMAP = [['W / ↑', 'Accelerate'], ['S / ↓', 'Brake, reverse'], ['A D / ← →', 'Steer'], ['Space', 'Handbrake, drift'], ['Shift', 'Nitro'], ['F or Ctrl', 'Fire selected weapon'], ['Q / E', 'Change weapon'], ['T', 'Use turbo pack'], ['C', 'Change view'], ['V', 'Look back'], ['R', 'Reset car'], ['P / Esc', 'Pause']];
export const touch = { steer: 0, gas: 0, brake: 0, nitro: 0, hand: 0, active: false };
export const press = c => once.set(c, 1);
export const took = (...c) => { let r = false; for (const k of c) if (once.get(k)) { once.delete(k); r = true; } return r; };
export const flush = () => once.clear();
const GAME = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD']);
export let capture = false; export const setCapture = v => { capture = v; if (!v) keys.clear(); };
addEventListener('keydown', e => { if (!capture) return; if (GAME.has(e.code) || e.ctrlKey && !e.metaKey && e.code !== 'KeyR' && e.code !== 'KeyC') e.preventDefault(); if (!e.repeat) once.set(e.code, 1); keys.add(e.code); });
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
let padPrev = [];
export function read() {
  const k = (...c) => c.some(x => keys.has(x)) ? 1 : 0; const o = { throttle: k('KeyW', 'ArrowUp'), brake: k('KeyS', 'ArrowDown'), steer: k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'), hand: !!k('Space'), nitro: !!k('ShiftLeft', 'ShiftRight'), back: !!k('KeyV') };
  if (touch.active) { o.throttle = Math.max(o.throttle, touch.brake ? 0 : touch.gas); o.brake = Math.max(o.brake, touch.brake); o.steer += touch.steer; o.nitro ||= !!touch.nitro; o.hand ||= !!touch.hand; }
  const g = [...(navigator.getGamepads?.() || [])].find(p => p && p.connected); if (g) { const b = i => g.buttons[i]?.value || 0, ax = Math.abs(g.axes[0]) > .1 ? g.axes[0] : 0; o.throttle = Math.max(o.throttle, b(7)); o.brake = Math.max(o.brake, b(6)); o.steer += Math.sign(ax) * ax * ax + b(15) - b(14); o.hand ||= b(1) > .5; o.nitro ||= b(0) > .5; o.back ||= b(11) > .5; const map = { 2: 'KeyF', 3: 'KeyC', 4: 'KeyQ', 5: 'KeyE', 9: 'KeyP', 12: 'KeyT', 8: 'KeyR' }; for (const i in map) { const d = b(i) > .5; if (d && !padPrev[i]) once.set(map[i], 1); padPrev[i] = d; } }
  o.steer = clamp(o.steer, -1, 1); return o;
}
