// Player progress. Kept in this browser, and mirrored to the page's private
// per-person database when the page is opened on claude.ai.
import { carById, defaultLook } from './data.js';

const KEY = 'pink-slip-save-v1';
const fresh = () => ({
  v: 1, at: 0, money: 6000, wins: 0, races: 0, current: 'vesper',
  cars: { vesper: { look: defaultLook(carById('vesper')), up: {}, owned: {} } },
  packs: { turbo: 2, oil: 2, mine: 0, rocket: 1, shield: 0, emp: 0 },
  best: {}, missions: {}, courseWins: {},
  settings: { quality: 'auto', view: 0, sound: .7, music: .4, units: 'kmh', shake: true, assist: true },
  setup: { loc: 'city', course: 'city-easy-1', time: 'sunset', weather: 'clear', mode: 'circuit', combat: true, traffic: true, custom: 1 },
});

function normalise(s) {
  const f = fresh();
  if (!s || s.v !== 1) return f;
  const out = { ...f, ...s, packs: { ...f.packs, ...s.packs }, settings: { ...f.settings, ...s.settings }, setup: { ...f.setup, ...s.setup } };
  for (const id of Object.keys(out.cars)) {
    const def = carById(id);
    if (!def) { delete out.cars[id]; continue; }
    out.cars[id] = { up: {}, owned: {}, ...out.cars[id], look: { ...defaultLook(def), ...out.cars[id].look } };
  }
  if (!Object.keys(out.cars).length) out.cars = f.cars;
  if (!out.cars[out.current]) out.current = Object.keys(out.cars)[0];
  return out;
}

function readLocal() { try { return normalise(JSON.parse(localStorage.getItem(KEY))); } catch { return fresh(); } }

export const save = readLocal();
let cloudDoc = null, timer = 0, busy = false, dirty = false;

async function pushCloud() {
  if (!cloudDoc || busy) return;
  busy = true; dirty = false;
  try { await cloudDoc.set({ json: JSON.stringify(save) }); } catch { /* the browser copy still stands */ }
  busy = false;
  if (dirty) pushCloud();
}
export function persist() {
  save.at = Date.now();
  try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* storage blocked */ }
  dirty = true; clearTimeout(timer); timer = setTimeout(pushCloud, 1500);
}
export function resetSave() {
  const keep = { ...save.settings };
  for (const k of Object.keys(save)) delete save[k];
  Object.assign(save, fresh()); save.settings = keep; persist();
}
// Uses the cloud copy when it is newer. onNewer runs after the swap.
export async function connectCloud(onNewer) {
  try {
    if (!window.claude?.use) return;
    const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
    const id = db && user && await user.id();
    if (!id) return;
    const doc = db.doc(`data/users/${id}/save`), snap = await doc.get();
    if (snap.metadata?.fromCache && !snap.exists) return;
    cloudDoc = doc;
    if (snap.exists) {
      const c = normalise(JSON.parse(snap.data().json));
      if (c.at > save.at) {
        for (const k of Object.keys(save)) delete save[k];
        Object.assign(save, c);
        try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* storage blocked */ }
        onNewer(); return;
      }
    }
    if (save.at) pushCloud();
  } catch { /* offline or signed out: browser copy only */ }
}
