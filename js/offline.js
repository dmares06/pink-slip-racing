// Installing to a phone's home screen, and saving the whole game for play without a connection.
export const installed = () => matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || navigator.standalone === true;
// off: can't here. some: not all saved yet. busy: saving. ready: all saved. error: stopped early.
export const offline = { state: 'off', done: 0, total: 0, prompt: null };
let changed = () => {}; const set = o => { Object.assign(offline, o); changed(); };
const iOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;

const ask = async () => { const reg = await navigator.serviceWorker.ready; return new Promise((ok, no) => { const c = new MessageChannel(); c.port1.onmessage = e => ok(e.data); setTimeout(() => no(new Error('no answer')), 8000); reg.active.postMessage('missing', [c.port2]); }); };
export async function download() {
  if (offline.state === 'busy') return; set({ state: 'busy' });
  try {
    navigator.storage?.persist?.(); const { total, missing } = await ask(); let i = 0; set({ total, done: total - missing.length });
    const work = async () => { while (i < missing.length) { const r = await fetch(missing[i++]); if (!r.ok) throw new Error(r.status); await r.arrayBuffer(); set({ done: offline.done + 1 }); } }; await Promise.all([work(), work(), work()]);
    // Reading a file finishes a moment before it is stored, so check rather than assume.
    let left = 1; for (let n = 0; n < 10 && left; n++) { left = (await ask()).missing.length; if (left) await new Promise(r => setTimeout(r, 300)); } set({ state: left ? 'error' : 'ready' });
  } catch { set({ state: 'error' }); }
}
export async function initOffline(onChange) {
  changed = onChange; addEventListener('beforeinstallprompt', e => { e.preventDefault(); set({ prompt: e }); }); addEventListener('appinstalled', () => { set({ prompt: null }); if (offline.state === 'some') download(); });
  try {
    if (!('serviceWorker' in navigator)) return; await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }); const { total, missing } = await ask(); if (!total) return;
    set({ total, done: total - missing.length, state: missing.length ? 'some' : 'ready' }); if (missing.length && installed()) download();
  } catch { /* no service worker here: the game still plays online */ }
}
export async function install() { const p = offline.prompt; if (!p) return; set({ prompt: null }); await p.prompt(); }
export function offlineHTML() {
  const o = offline; if (o.state === 'off') return ''; const pct = Math.floor(o.done / Math.max(1, o.total) * 100);
  const how = installed() ? '' : o.prompt ? '<button class="cta sm" data-act="install">Install the game</button>' : `<p class="lead">${iOS() ? 'To install: tap Share, then Add to Home Screen. Open the game from its icon to finish the download.' : 'To install: open your browser’s menu and choose Install or Add to Home screen.'}</p>`;
  const got = o.state === 'ready' ? '<p class="lead">The whole game is saved on this device. It plays without a connection.</p>' : o.state === 'busy' ? `<p class="lead">Saving the game for offline play… ${pct}%. Keep it open.</p>` : `<p class="lead">${o.state === 'error' ? 'The download stopped early. Check your connection and free space, then try again.' : 'Save every car and place, about 40 MB, to play without a connection.'}</p><button class="alt" style="margin-top:10px" data-act="download">Download for offline play</button>`;
  return `<h2>Install and offline play</h2>${how}${got}`;
}
