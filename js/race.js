// Race and mission rules, AI drivers, traffic, weapons. No rendering: the view
// layer listens through the `ev` callback, and tests run whole races headless.
import { Vehicle, collide, statsFor } from './physics.js';
import { clamp, lerp, mod, wrapPi, makeRng, damp } from './util.js';
import { RIVALS, carById, defaultLook, weatherById, WEAPONS } from './data.js';

export const START_S = 24;
export const TRAFFIC_DIM = { sedan: [2.3, .92, 1400], taxi: [2.3, .92, 1450], hatch: [2.0, .88, 1150], suv: [2.35, .98, 1950], van: [2.7, 1.0, 2200], truck: [4.0, 1.22, 6500], bus: [5.6, 1.27, 9500], police: [2.35, .97, 1700] };
const REF = { easy: 'vesper', medium: 'norden', hard: 'strada' };
const dimOf = def => ({ hl: def.shape.L / 2, hw: def.shape.W });

export class Race {
  // cfg: { track, works, breakables, mode, mission, laps, weather, combat, traffic, assist, player:{def,up,look}, rivals:[RIVALS…], ammo, seed }
  constructor(cfg, ev = () => {}) {
    Object.assign(this, cfg); this.ev = ev; this.rng = makeRng((cfg.seed ?? 1) + cfg.track.course.id); this.diff = cfg.track.diff; this.grip = weatherById(cfg.weather).grip; this.state = 'count'; this.t = 0; this.count = 3.6; this.entries = []; this.tr = []; this.shots = []; this.hazards = []; this.pads = []; this.items = []; this.result = null; this.type = cfg.mission ? cfg.mission.type : cfg.mode; this.stats = { near: 0, drift: 0, wrecks: 0, takedowns: 0, bonus: 0, top: 0, combo: 0 };
    const ps = statsFor(cfg.player.def, cfg.player.up, cfg.player.look), ref = statsFor(carById(REF[this.diff.id])); this.pstats = ps; const mix = k => { const o = {}; for (const f of ['top', 'a0', 'latA', 'brake']) o[f] = lerp(ref[f], ps[f], .58) * k; return o; }; this.mix = mix;
    const T = cfg.track, L = T.length; this.goal = this.mission ? this.mission.dist || 1e9 : this.mode === 'knockout' ? 1e9 : this.laps * L;
    const list = cfg.rivals || [], n = list.length + 1, slot = this.mode === 'duel' ? 1 : n - 1;
    const add = (o, i) => { const s = START_S - 7 - Math.floor(i / 2) * 9 - (i % 2) * 3.5, lat = (i % 2 ? 1 : -1) * T.half * .42; o.v.place(T, s, lat); o.v.prog = s - START_S; o.slot = i; this.entries.push(o); return o; };
    this.player = { kind: 'player', name: 'You', def: cfg.player.def, look: cfg.player.look, v: new Vehicle(ps, dimOf(cfg.player.def)), ammo: { ...cfg.ammo } };
    let k = 0; for (let i = 0; i < n; i++) { if (i === slot) { add(this.player, i); continue; } const r = list[k++], def = carById(r.car), own = statsFor(def); const st = { ...own, ...mix(this.diff.skill * r.skill) }; st.hp = own.hp; st.tank = 1; add({ kind: 'rival', name: r.name, def, look: { ...defaultLook(def), ...(r.look || {}), paint: r.color, number: 10 + (r.name.length * 7) % 89, rim: ['five', 'mesh', 'split', 'turbine'][r.name.length % 4] }, v: new Vehicle(st, dimOf(def)), ai: this.brain(r.skill * this.diff.skill, r.agg), rival: r, ammo: {} }, i); }
    if (this.mission) this.setupMission();
    this.entries.forEach((e, i) => { e.slot ??= i + 10; }); this.spawnTraffic(); this.spawnPads(); this.order(); this.rank = this.entries.slice();
    this.koT = 25; this.wrongT = 0; this.busted = 0; this.fuse = 4.5; this.wallS = -110; this.nearStreak = 0; this.p0 = this.player.v.prog;
  }
  brain(skill, agg) { return { skill, agg, bias: this.rng.range(-1, 1), lane: 0, think: this.rng() * .05, stuck: 0, fire: this.rng.range(7, 14), nos: this.rng.range(2, 7), side: 1 }; }
  setupMission() {
    const m = this.mission, T = this.track, pol = carById('norden'), look = { ...defaultLook(pol), paint: '#f2f3f4', decal: 'side', decalColor: '#15181c', number: 911 };
    if (m.type === 'pursuit' || m.type === 'heist') for (let i = 0; i < m.cops; i++) { const st = { ...statsFor(pol), ...this.mix(.97) }; st.hp = 150; const c = { kind: 'cop', name: 'Unit ' + (12 + i), def: pol, look, v: new Vehicle(st, dimOf(pol)), ai: this.brain(1, 1), ammo: {} }; c.ai.off = i; c.v.place(T, START_S - 34 - i * 9, i % 2 ? 3 : -3); c.v.prog = -34 - i * 9; this.entries.push(c); }
    if (m.type === 'takedown') for (let i = 0; i < m.count; i++) { const def = carById(i ? 'brute' : 'warlord'), st = { ...statsFor(def), ...this.mix(.80) }; st.hp = i ? 75 : 120; const c = { kind: 'target', name: 'Target ' + (i + 1), def, look: { ...defaultLook(def), paint: i ? '#14161a' : '#4b5138', tint: 'dark' }, v: new Vehicle(st, dimOf(def)), ai: this.brain(.84, .6), ammo: {} }; c.v.place(T, START_S + 70 + i * 26, i % 2 ? 2.5 : -2.5); c.v.prog = 70 + i * 26; this.entries.push(c); }
    if (m.type === 'takedown') { this.player.ammo = { ...this.player.ammo, rocket: (this.player.ammo.rocket || 0) + 5, mine: (this.player.ammo.mine || 0) + 2 }; this.free = { rocket: 5, mine: 2 }; this.combat = true; }
    this.timeLeft = m.limit || Infinity; this.player.v.nitro = .8;
  }
  spawnTraffic() {
    const T = this.track, r = this.rng; if (!this.traffic || this.mode === 'trial') return; let per = this.diff.traffic * ({ nearmiss: 3, pursuit: .6, heist: .45, courier: .4, bomb: .45, chase: .4 }[this.type] || 1); const n = Math.round(per * T.length / 1000), lw = T.half * 2 / T.lanes, loc = T.loc.id, mix = { city: ['taxi', 'taxi', 'sedan', 'hatch', 'suv', 'van', 'bus'], harbor: ['truck', 'truck', 'van', 'suv', 'sedan'], beach: ['hatch', 'suv', 'sedan', 'van', 'sedan'], mountain: ['suv', 'suv', 'sedan', 'truck'], desert: ['truck', 'suv', 'sedan', 'van'], forest: ['suv', 'hatch', 'truck', 'sedan'] }[loc];
    for (let i = 0; i < n; i++) { const dir = i % 5 < 2 ? -1 : 1, s = 170 + (T.length - 300) * (i + r() * .7) / n, lane = r.int(0, T.lanes / 2 - 1), lat = dir * (lane + .5) * lw, type = r.pick(mix); this.tr.push(this.car(type, s, lat, dir, r.range(12, 19) * (type === 'truck' || type === 'bus' ? .82 : 1), r.pick(['#a9adb1', '#e9e8e4', '#2d3238', '#7c1f28', '#28476e', '#5b6b5e', '#c9b48a', '#3a3d41']))); }
  }
  car(type, s, lat, dir, speed, color) { const [hl, hw, mass] = TRAFFIC_DIM[type], b = { type, color, s, lat, lat0: lat, dir, cruise: speed, sp: speed, hl, hw, mass, inertia: mass * (hl * hl + hw * hw) / 3, x: 0, z: 0, y: 0, yaw: 0, vx: 0, vz: 0, w: 0, hit: 0, roll: 0, side: 0, q: { i: 0 } }; this.lanePos(b); return b; }
  lanePos(b) { const p = this.track.at(b.s, b.lat, this._p ||= {}); b.x = p.x; b.z = p.z; b.y = p.y; b.slope = p.slope * b.dir; b.yaw = b.dir > 0 ? p.yaw : wrapPi(p.yaw + Math.PI); b.vx = p.tx * b.sp * b.dir; b.vz = p.tz * b.sp * b.dir; b.q.i = p.i; }
  spawnPads() {
    const T = this.track, r = this.rng, bad = s => { const i = Math.floor(s / 4); return (this.works || []).some(w => Math.abs(w.i - i) < 16); }; const n = Math.round(T.length / 420);
    for (let i = 0; i < n; i++) { const s = 130 + (T.length - 220) * (i + r() * .6) / n, idx = Math.floor(s / 4); if (Math.abs(T.k[idx % T.n]) > .009 || bad(s)) continue; const lat = r.pick([-.55, 0, .55]) * T.half, p = T.at(s, lat); this.pads.push({ s, lat, x: p.x, y: p.y, z: p.z, yaw: p.yaw, slope: p.slope }); }
    const kinds = this.combat ? ['nitro', 'weapon', 'cash', 'repair', 'weapon'] : ['nitro', 'cash', 'repair', 'nitro']; const m = Math.round(T.length / 340); for (let i = 0; i < m; i++) { const s = 90 + (T.length - 160) * (i + .3 + r() * .5) / m; if (bad(s)) continue; const base = r.pick([-.5, 0, .5]) * T.half; for (const o of r.chance(.4) ? [-1.4, 1.4] : [0]) { const p = T.at(s, base + o); this.items.push({ kind: kinds[(i + (o > 0 ? 1 : 0)) % kinds.length], x: p.x, y: p.y, z: p.z, off: 0 }); } }
  }
  // ---- frame -------------------------------------------------------------------
  update(dt, input) {
    this.t += dt; if (this.state === 'count') { const c = this.count; this.count -= dt; for (const k of [3, 2, 1]) if (c > k && this.count <= k) this.ev('count', k); if (this.count <= 0) { this.state = 'race'; this.t = 0; this.ev('go'); const p = this.player; if (input.throttle > .5 && this.revT > .15 && this.revT < .8) { p.v.over = 1.1; this.ev('msg', 'Perfect launch', 'good'); } } this.revT = input.throttle > .5 ? (this.revT || 0) + dt : 0; for (const e of this.entries) { e.v.rpm = damp(e.v.rpm, e === this.player ? .15 + input.throttle * .75 : .3 + Math.sin(this.t * 9 + (e.slot || 0)) * .2, 9, dt); } return; }
    const n = Math.max(1, Math.ceil(dt / (1 / 110))), h = dt / n, T = this.track;
    for (const e of this.entries) { if (e.out) continue; if (e === this.player && !this.auto) { e.inp = this.state === 'done' ? { throttle: 0, brake: .5, steer: 0 } : input; } else this.think(e, dt); }
    for (let k = 0; k < n; k++) {
      for (const e of this.entries) if (!e.out) e.v.step(h, e.inp, T, { grip: this.grip * (e === this.player ? 1 : lerp(1, .97, 1 - this.grip)), pace: e.pace || 1, assist: e === this.player ? this.assist : true });
      for (const b of this.tr) this.stepTraffic(b, h); this.contacts();
    }
    for (const e of this.entries) if (!e.out) this.after(e, dt);
    this.fight(dt); this.pickups(dt); this.order(); if (this.state === 'race') { this.playerPerks(dt); this.rules(dt); }
  }
  order() { this.rank = this.entries.filter(e => e.kind !== 'cop').sort((a, b) => (a.out ? 1 : 0) - (b.out ? 1 : 0) || (a.finish && b.finish ? a.finish - b.finish : a.finish ? -1 : b.finish ? 1 : b.v.prog - a.v.prog)); this.rank.forEach((e, i) => e.place = i + 1); }
  stepTraffic(b, h) {
    if (b.hit > 0) { b.hit += h; const f = Math.exp(-h * (b.w ** 2 > 1 ? 1.5 : 1.1)); b.vx *= f; b.vz *= f; b.w *= Math.exp(-h * 1.7); b.x += b.vx * h; b.z += b.vz * h; b.yaw += b.w * h; const q = this.track.near(b.x, b.z, b.q.i, b.q), lim = this.track.wall - b.hw - .3; if (Math.abs(q.lat) > lim) { const s = Math.sign(q.lat), nx = q.tz * s, nz = -q.tx * s, o = Math.abs(q.lat) - lim; b.x += nx * o; b.z += nz * o; const vn = b.vx * nx + b.vz * nz; if (vn < 0) { b.vx -= 1.3 * vn * nx; b.vz -= 1.3 * vn * nz; b.w *= .6; if (vn < -3) this.ev('impact', { v: -vn, x: b.x - nx, y: b.y, z: b.z - nz, nx, nz, vx: b.vx, vz: b.vz, who: b }); } } b.y = q.y; b.slope = 0; b.s = q.s; b.lat = q.lat; const dp = Math.abs(this.rel(q.s, this.player.v.q.s)); if (b.hit > 9 && dp > 170) { b.hit = 0; b.lat = b.lat0; b.sp = 4; if (b.type === 'police') b.gone = 1; } return; }
    let want = b.cruise; const T = this.track, ks = Math.abs(T.k[mod(Math.floor(b.s / 4) + b.dir * 6, T.n)]); want = Math.min(want, 9 / Math.sqrt(ks * 8 + .08) * 1.15); if ((b.scan = (b.scan || this.rng() * .2) - h) < 0) { b.scan = .2; b.block = 1e9; for (const o of this.tr) { if (o === b || o.gone) continue; const d = this.rel(o.s, b.s) * b.dir; if (d > 0 && d < 45 && Math.abs(o.lat - b.lat) < 2.2) b.block = Math.min(b.block, d - o.hl - b.hl); } for (const e of this.entries) { if (e.out || e.v.ghost > 0) continue; const d = this.rel(e.v.q.s, b.s) * b.dir; if (d > 0 && d < 34 && Math.abs(e.v.q.lat - b.lat) < 2 && (b.dir > 0 || e.v.speed < 6)) b.block = Math.min(b.block, d - b.hl - 2.3); } b.shift = 0; for (const w of this.works || []) { const d = this.rel(w.i * 4 + 8, b.s) * b.dir; if (d > -30 && d < 50 && b.lat0 > w.lat0 - 1.4 && b.lat0 < w.lat1 + 1.4) b.shift = -w.s * (T.lanes === 4 ? T.half * .5 : T.half * .3); } } if (b.block < 14) want = Math.min(want, Math.max(0, b.block - 3)); b.sp += clamp(want - b.sp, -11 * h, 3 * h); b.lat = damp(b.lat, b.lat0 + (b.shift || 0), 1.1, h); b.s = mod(b.s + b.sp * b.dir * h, T.length); this.lanePos(b); b.w = 0;
  }
  rel(a, b) { const L = this.track.length; let d = a - b; if (d > L / 2) d -= L; else if (d < -L / 2) d += L; return d; }
  contacts() {
    const E = this.entries; for (let i = 0; i < E.length; i++) { const a = E[i]; if (a.out || a.v.ghost > 0) continue; for (let j = i + 1; j < E.length; j++) { const b = E[j]; if (b.out || b.v.ghost > 0) continue; if (a.v.wreck && b.v.wreck) continue; const c = collide(a.v, b.v); if (c && c.v > .6) { this.hurt(a, c.da * .8, c, b); this.hurt(b, c.db * .8, c, a); this.ev('impact', { ...c, y: a.v.y, vx: a.v.vx, vz: a.v.vz, who: a, other: b }); } }
      for (const b of this.tr) { if (b.gone || (b.x - a.v.x) ** 2 + (b.z - a.v.z) ** 2 > 90) continue; const c = collide(a.v, b); if (!c) continue; if (c.v > .5) { if (!b.hit && c.db > 1.2) { b.hit = .01; } this.hurt(a, c.da, c, b); this.ev('impact', { ...c, y: a.v.y, vx: a.v.vx, vz: a.v.vz, who: a, other: b }); if (a === this.player) { b.scored = 1; this.stats.combo = 0; } } }
    }
    for (let i = 0; i < this.tr.length; i++) { const a = this.tr[i]; if (!a.hit) continue; for (let j = 0; j < this.tr.length; j++) { if (i === j) continue; const b = this.tr[j]; if (b.hit && j < i) continue; const c = collide(a, b); if (c && c.v > 1 && !b.hit) { b.hit = .01; this.ev('impact', { ...c, y: a.y, vx: a.vx, vz: a.vz, who: a, other: b }); } } }
  }
  // dv = change of velocity in m/s suffered in the hit.
  hurt(e, dv, c, by) {
    const v = e.v; if (v.shield > 0 || v.wreck || this.state === 'done' && e === this.player) return; const tough = Math.sqrt(v.st.hp / 100) * (e.kind === 'rival' && by !== this.player ? 1.35 : 1); if (e.kind === 'rival' && by !== this.player) dv *= .8; v.hp -= Math.max(0, dv - 2.6) * (e.kind === 'target' && by === this.player ? 5.5 : e.kind === 'rival' && by !== this.player ? .9 : 1.75); if (by === this.player || (by && by.kind === 'player')) e.lastHit = this.t;
    if (dv > 17.5 * tough || v.hp <= 0) this.wreck(e, by);
  }
  wreck(e, by, power = 0) {
    const v = e.v; if (v.wreck || e.finish) return; v.crash(this.track, power); v.hp = Math.min(v.hp, v.st.hp * .3); this.ev('wreck', e, by); if (e === this.player) { this.stats.wrecks++; this.stats.combo = 0; } else if (by === this.player || (e.lastHit !== undefined && this.t - e.lastHit < 4)) { this.stats.takedowns++; this.player.v.nitro = Math.min(1, this.player.v.nitro + .35); this.stats.bonus += 250; this.ev('msg', 'Takedown  +$250', 'good'); }
    if (e.kind === 'target') { e.dead = true; }
  }
  after(e, dt) {
    const v = e.v, me = e === this.player; for (const c of v.impacts) { if (c.kind === 'wall') this.hurt(e, c.v * .92, c, null); this.ev('impact', { ...c, y: v.y, vx: v.vx, vz: v.vz, who: e }); } v.impacts.length = 0; if (v.landed > 5) this.ev('land', e, v.landed);
    if (v.wreck && v.wreck.t > (me ? 2.7 : 2.4)) { if (e.dead) { e.out = true; this.ev('out', e); return; } if (e.kind === 'cop') { v.wreck = null; const s = this.player.v.prog - 160 - this.rng() * 60; v.place(this.track, START_S + s, 0, this.player.v.speed); v.prog = s; v.hp = v.st.hp; v.ghost = 1; this.ev('respawn', e); return; } v.place(this.track, v.q.s, this.clearLat(v.q.s), 17); v.hp = Math.max(v.hp, v.st.hp * .55); v.ghost = 2.4; v.nitro = Math.max(v.nitro, .3); this.ev('respawn', e); }
    if (!e.finish && !this.mission && this.mode !== 'knockout' && v.prog >= this.goal) { e.finish = this.t; this.ev('finish', e); }
  }
  clearLat(s) { let best = 0, bd = -1; for (const l of [0, .4, -.4]) { const lat = l * this.track.half; let d = 99; for (const b of this.tr) { const q = Math.abs(this.rel(b.s, s + 10)); if (q < 25 && Math.abs(b.lat - lat) < 2.6) d = Math.min(d, q); } if (d > bd) { bd = d; best = lat; } } return best; }
  // ---- AI ----------------------------------------------------------------------
  think(e, dt) {
    const a = e.ai || (e.ai = this.brain(this.autoSkill || .97, .4)), v = e.v, T = this.track, q = v.q, sp = Math.max(0, v.fwd), P = this.player.v; e.inp ||= { throttle: 0, brake: 0, steer: 0 }; if (v.wreck) return;
    const gap = P.prog - v.prog; if (e.kind === 'rival') e.pace = clamp(1 + gap / 2600, .93, 1.075) * (e.finish ? .7 : 1); else if (e.kind === 'cop') e.pace = clamp(1.03 + gap / 420, .88, 1.3); else if (e.kind === 'target') e.pace = clamp(1 + (gap + 60) / 900, .72, 1.05);
    if ((a.think -= dt) < 0) { a.think = .05; const li = mod(q.i + Math.round(sp * .1), T.n), room = T.half - 1.25; let want = T.line[li] * .82 + a.bias * 1.1;
      if (e.kind === 'cop') { const d = this.rel(P.q.s, q.s); if (d < 40 && d > -8) want = P.q.lat + (d < 7 ? 0 : (a.off % 2 ? 1 : -1) * 1.2); a.ram = d > -4 && d < 9; }
      const obs = []; const see = (s, lat, hw, vs, hard) => { const d = this.rel(s, q.s); if (d < -3.5 || d > 14 + sp * 1.9) return; obs.push([d, lat, hw + v.hw + .35, vs, hard]); };
      for (const b of this.tr) if (!b.gone) see(b.s - b.hl, b.lat, b.hw, b.hit ? 0 : b.sp * b.dir, 1); for (const o of this.entries) if (o !== e && !o.out && o.v.ghost <= 0 && !(e.kind === 'cop' && o === this.player)) see(o.v.q.s - o.v.hl, o.v.q.lat, o.v.hw, o.v.speed * .98, .55 - a.agg * .3); for (const w of this.works || []) see(w.i * 4 - 14, (w.lat0 + w.lat1) / 2, (w.lat1 - w.lat0) / 2, 0, 1.2); for (const h of this.hazards) see(h.q.s, h.q.lat, 1.6, 0, .8 * a.skill);
      let best = 1e9, pick = want; a.block = 1e9; for (let k = 0; k <= 10; k++) { const lat = lerp(-room, room, k / 10); let cost = Math.abs(lat - want) * .32 + Math.abs(lat - q.lat) * .10; for (const [d, ol, w, vs, hard] of obs) { const o = w - Math.abs(ol - lat); if (o <= 0) continue; const close = sp - vs; if (close < -1 && d > 2) continue; const ttc = Math.max(d, 0) / Math.max(close, 3); cost += hard * (6 + o * 2) * Math.exp(-ttc * .75); } if (cost < best) { best = cost; pick = lat; } } a.lane = damp(a.lane, clamp(pick, -room, room), 9, .05);
      for (const [d, ol, w, vs] of obs) if (d > 0 && Math.abs(ol - q.lat) < w - .15 && sp > vs) a.block = Math.min(a.block, Math.sqrt(Math.max(0, vs) ** 2 + 2 * 9 * Math.max(0, d - 5)));
      const A = v.st.latA * this.grip * a.skill ** 2 * .80, B = v.st.brake * this.grip * .62; let lim = 1e9; for (let j = 0; j < 46; j += 2) { const vk = T.vk[mod(q.i + j, T.n)] * Math.sqrt(A); lim = Math.min(lim, Math.sqrt(vk * vk + 2 * B * j * 4)); } a.lim = lim; }
    const look = 7 + sp * .40, p = T.at(q.s + look, a.lane, this._l ||= {}); let tx = p.x, tz = p.z; if (a.ram && !P.wreck) { tx = P.x + P.vx * .12; tz = P.z + P.vz * .12; }
    const dy = wrapPi(Math.atan2(tx - v.x, tz - v.z) - v.yaw); e.inp.steer = clamp(-dy * (2.1 + sp * .035), -1, 1); let goal = Math.min(a.lim, a.block); if (this.state === 'done' && e.finish) goal = Math.min(goal, 22); e.inp.throttle = sp < goal ? 1 : 0; e.inp.brake = sp > goal + 1.5 ? clamp((sp - goal) / 5, 0, 1) : 0; e.inp.hand = false;
    a.nos -= dt; const straight = Math.abs(T.k[mod(q.i + 8, T.n)]) < .006 && Math.abs(T.k[q.i]) < .006; if (a.nos < 0 && straight && sp < goal - 6) { e.inp.nitro = true; if (v.nitro <= .02 || a.nos < -1.6) { a.nos = this.rng.range(5, 12) / this.diff.skill; } } else e.inp.nitro = false; v.nitro = Math.min(1, v.nitro + dt * .035);
    a.stuck = sp < 2.5 && this.state === 'race' ? a.stuck + dt : 0; if (a.stuck > 2.2) { a.stuck = 0; const s = e.kind === 'cop' ? START_S + P.prog - 130 : q.s; if (e.kind === 'cop') v.prog = P.prog - 130; v.place(T, s, this.clearLat(s), 14); v.ghost = 1.6; }
    if (e.kind === 'target' && gap > 200) { v.prog = P.prog + 190; v.place(T, START_S + v.prog, this.clearLat(START_S + v.prog), Math.min(P.speed, 38)); v.ghost = .8; } if (e.kind === 'target') v.hp = Math.max(v.hp, 1);
    if (this.auto && e === this.player && this.type === 'takedown' && (a.shoot = (a.shoot ?? 4) - dt) < 0) { a.shoot = 5; this.use(e, 'rocket'); }
    if (e.kind === 'cop' && gap > 420) { v.prog = P.prog - 190; v.place(T, START_S + v.prog, 0, P.speed); v.ghost = .6; }
    if (this.combat && e.kind === 'rival' && this.state === 'race' && !e.finish && (a.fire -= dt) < 0) { a.fire = this.rng.range(9, 19) / this.diff.skill; const opts = this.diff.id === 'easy' ? ['oil'] : this.diff.id === 'medium' ? ['oil', 'rocket', 'mine'] : ['rocket', 'mine', 'oil', 'shield', 'emp'], w = this.rng.pick(opts); let ok = false; for (const o of this.entries) { if (o === e || o.out) continue; const d = this.rel(o.v.q.s, q.s); if (w === 'rocket' ? d > 18 && d < 110 : w === 'emp' ? d > 0 && d < 90 : w === 'shield' ? true : d < -7 && d > -45) ok = true; } if (ok) this.use(e, w, true); }
  }
  // ---- weapons -----------------------------------------------------------------
  use(e, w, free = false) {
    const v = e.v; if (this.state !== 'race' || v.wreck) return false; if (w === 'turbo') { if (!free && !(e.ammo.turbo > 0)) return false; if (!free) e.ammo.turbo--; v.nitro = 1; v.over = 2; this.ev('used', e, w); return true; }
    if (!this.combat || (!free && !(e.ammo[w] > 0))) return false; if (!free) { e.ammo[w]--; if (e === this.player) { if (this.free?.[w] > 0) this.free[w]--; else this.ev('spent', w); } }
    const s = Math.sin(v.yaw), c = Math.cos(v.yaw), back = v.hl + 1.6; if (w === 'oil' || w === 'mine') { const x = v.x - s * back, z = v.z - c * back, q = this.track.near(x, z, v.q.i, {}); this.hazards.push({ kind: w, x, z, y: q.y, q, t: 0, by: e, id: Math.random() }); }
    else if (w === 'rocket') { let tgt = null, bd = 150; for (const o of this.entries) { if (o === e || o.out || o.v.wreck) continue; if (e.kind === 'player' && o.kind === 'player') continue; const d = this.rel(o.v.q.s, v.q.s); const cone = e.kind === 'player' && o.kind === 'cop' ? Math.abs(d) : d; if (cone > 4 && cone < bd) { bd = cone; tgt = o; } } this.shots.push({ x: v.x + s * (v.hl + .8), z: v.z + c * (v.hl + .8), y: v.y + .7, yaw: v.yaw, sp: Math.max(62, v.speed + 34), t: 0, by: e, tgt, q: { i: v.q.i } }); if (tgt === this.player) this.ev('lock'); }
    else if (w === 'shield') v.shield = 6; else if (w === 'emp') { for (const o of this.entries) if (o !== e && !o.out && Math.abs(this.rel(o.v.q.s, v.q.s)) < 140 && o.v.shield <= 0) o.v.emp = o === this.player ? 1.6 : 2.6; }
    this.ev('used', e, w); return true;
  }
  fight(dt) {
    const T = this.track; for (const s of this.shots) { s.t += dt; T.near(s.x, s.z, s.q.i, s.q); let tx, tz; if (s.tgt && !s.tgt.out && !s.tgt.v.wreck && this.rel(s.tgt.v.q.s, s.q.s) < 45) { tx = s.tgt.v.x; tz = s.tgt.v.z; } else { const p = T.at(s.q.s + 22, s.tgt ? s.tgt.v.q.lat * .7 : clamp(s.q.lat, -T.half, T.half)); tx = p.x; tz = p.z; } s.yaw += clamp(wrapPi(Math.atan2(tx - s.x, tz - s.z) - s.yaw), -3.4 * dt, 3.4 * dt); s.x += Math.sin(s.yaw) * s.sp * dt; s.z += Math.cos(s.yaw) * s.sp * dt; s.y = damp(s.y, T.heightAt(s.q) + .7, 14, dt);
      const hit = (x, z, r) => (x - s.x) ** 2 + (z - s.z) ** 2 < r * r; let boom = null; for (const e of this.entries) if (e !== s.by && !e.out && e.v.ghost <= 0 && hit(e.v.x, e.v.z, 3)) boom = e; if (boom) { if (boom.v.shield <= 0) { boom.v.hp -= boom.kind === 'target' ? 62 : 48; if (s.by === this.player) boom.lastHit = this.t; if ((boom.kind === 'player' || boom.kind === 'rival' && s.by !== this.player) && boom.v.hp > boom.v.st.hp * .35) { boom.v.vx *= .45; boom.v.vz *= .45; boom.v.w += (Math.random() < .5 ? -1 : 1) * 2.4; } else if (boom.kind === 'target' && boom.v.hp > 0) { boom.v.vx *= .6; boom.v.vz *= .6; } else this.wreck(boom, s.by, 2.5); } s.dead = 1; } for (const b of this.tr) if (!s.dead && !b.gone && hit(b.x, b.z, 2.7)) { b.hit = .01; b.vx += Math.sin(s.yaw) * 9; b.vz += Math.cos(s.yaw) * 9; b.w = 3.5; s.dead = 1; } if (Math.abs(s.q.lat) > T.wall + 1 || s.t > 4) s.dead = 1; if (s.dead) this.ev('boom', s, boom); }
    this.shots = this.shots.filter(s => !s.dead);
    for (const h of this.hazards) { h.t += dt; if (h.t > 40) h.dead = 1; if (h.kind === 'mine' && h.t < .9) continue; for (const e of this.entries) { if (e.out || e.v.wreck || e.v.ghost > 0 || (e === h.by && h.t < 2.5)) continue; if ((e.v.x - h.x) ** 2 + (e.v.z - h.z) ** 2 < (h.kind === 'mine' ? 5.5 : 9)) { if (h.kind === 'oil') { if (e.v.slick <= 0) { e.v.slick = 1.25; e.v.w += (Math.random() < .5 ? -1 : 1) * 1.5; this.ev('slip', e); } } else { h.dead = 1; this.ev('boom', h, e); if (e.v.shield <= 0) { if (h.by === this.player) e.lastHit = this.t; e.v.hp -= 45; if (h.by.kind === 'rival' && e.v.hp > e.v.st.hp * .35) { e.v.vx *= .4; e.v.vz *= .4; e.v.w += (Math.random() < .5 ? -1 : 1) * 2.6; } else this.wreck(e, h.by, 2); } } } } } this.hazards = this.hazards.filter(h => !h.dead);
  }
  pickups(dt) {
    for (const p of this.pads) for (const e of this.entries) { if (e.out || e.v.wreck || (e.v.x - p.x) ** 2 + (e.v.z - p.z) ** 2 > 7) continue; if (e.v.over < .5) { e.v.over = 1.15; if (e === this.player) this.ev('pad'); } }
    const P = this.player; for (const i of this.items) { if (i.off > 0) { i.off -= dt; continue; } if (P.v.wreck || (P.v.x - i.x) ** 2 + (P.v.z - i.z) ** 2 > 5.4) continue; i.off = 14; if (i.kind === 'nitro') { P.v.nitro = Math.min(1, P.v.nitro + .45); this.ev('pick', 'Nitro +45%'); } else if (i.kind === 'repair') { P.v.hp = Math.min(P.v.st.hp, P.v.hp + P.v.st.hp * .35); this.ev('pick', 'Repaired +35%', 'repair'); } else if (i.kind === 'cash') { const c = [150, 300, 600][['easy', 'medium', 'hard'].indexOf(this.diff.id)]; this.stats.bonus += c; this.ev('pick', '+$' + c, 'cash'); } else { const w = this.rng.pick(WEAPONS); P.ammo[w] = (P.ammo[w] || 0) + 1; this.free ||= {}; this.free[w] = (this.free[w] || 0) + 1; this.ev('pick', w, 'weapon'); } }
  }
  playerPerks(dt) {
    const P = this.player, v = P.v, sp = v.speed; this.stats.top = Math.max(this.stats.top, sp); if (v.wreck) return; if (v.drift > .6 && sp > 14) { v.nitro = Math.min(1, v.nitro + dt * .13); this.stats.drift += sp * dt; this.driftNow = (this.driftNow || 0) + sp * dt; } else { if (this.driftNow > 45) this.ev('msg', `Drift ${Math.round(this.driftNow)} m`, 'good'); this.driftNow = 0; }
    this.draft = 0; for (const e of this.entries) if (e !== P && !e.out) { const d = this.rel(e.v.q.s, v.q.s); if (d > 4 && d < 24 && Math.abs(e.v.q.lat - v.q.lat) < 1.3 && sp > 32) this.draft = 1; } if (this.draft) { v.nitro = Math.min(1, v.nitro + dt * .055); const k = 1.6 * dt; v.vx += Math.sin(v.yaw) * k; v.vz += Math.cos(v.yaw) * k; } v.nitro = Math.min(1, v.nitro + dt * .008);
    for (const b of this.tr) { if (b.hit || b.gone) continue; const d = this.rel(b.s, v.q.s); if (b.pd !== undefined && Math.sign(b.pd) !== Math.sign(d) && Math.abs(d) < 12 && sp > 20) { const g = Math.abs(b.lat - v.q.lat) - b.hw - v.hw; if (g < 1.6 && Math.abs(sp - b.sp * b.dir) > 9 && !(b.scored > 0)) { this.stats.near++; this.stats.combo++; v.nitro = Math.min(1, v.nitro + (b.dir < 0 ? .16 : .10)); const c = 40 * Math.min(this.stats.combo, 10); this.stats.bonus += c; this.ev('near', b, this.stats.combo, c); b.scored = 3; } } b.pd = d; if (b.scored > 0) b.scored -= dt; }
    const back = Math.cos(v.yaw - v.q.yaw) < -.2 && sp > 4; this.wrongT = back ? this.wrongT + dt : 0;
  }
  // ---- rules --------------------------------------------------------------------
  end(won, why, extra = {}) { if (this.state === 'done') return; this.state = 'done'; this.result = { won, why, place: this.player.place, time: this.t, ...extra }; this.ev('done', this.result); }
  rules(dt) {
    const P = this.player, v = P.v, m = this.mission;
    if (!m) {
      if (this.mode === 'knockout') { this.koT -= dt; if (this.koT <= 0) { const live = this.rank.filter(e => !e.out), last = live[live.length - 1]; this.koT = 25; if (last === P) return this.end(false, 'Knocked out', { place: live.length }); last.out = true; this.ev('out', last); this.ev('msg', `${last.name} is out`, ''); if (live.length === 2) return this.end(true, 'Last car standing', { place: 1 }); } }
      else if (P.finish) { const pl = this.rank.filter(e => e.finish && e.finish <= P.finish).length; this.end(this.mode === 'trial' ? P.finish <= this.target : pl === 1, this.mode === 'trial' ? (P.finish <= this.target ? 'Target beaten' : 'Too slow') : ['', 'Winner', 'Second', 'Third'][pl] || `${pl}th`, { place: pl }); }
      return;
    }
    const d = v.prog - this.p0; if (m.limit) this.timeLeft = m.limit - this.t; const lost = v.wreck; if (m.dist && d >= m.dist) return this.end(true, 'Delivered');
    switch (m.type) {
      case 'courier': if (lost) return this.end(false, 'You wrecked the cargo'); if (v.hp < v.st.hp * .4) return this.end(false, 'Too much damage'); break;
      case 'nearmiss': if (this.stats.near >= m.count) return this.end(true, 'Nerves of steel'); break;
      case 'takedown': this.left = this.entries.filter(e => e.kind === 'target' && !e.dead).length; if (!this.left) return this.end(true, 'Convoy destroyed'); break;
      case 'bomb': if (this.t > 9) { const slow = v.speed * 3.6 < m.minSpeed; this.fuse = clamp(this.fuse + (slow ? -dt : dt * .7), 0, 4.5); if (this.fuse <= 0 || lost) { this.ev('boom', { x: v.x, y: v.y, z: v.z, big: 1 }, P); if (!v.wreck) { v.crash(this.track, 5); this.ev('wreck', P); } return this.end(false, 'The bomb went off'); } } else if (lost) { return this.end(false, 'The bomb went off'); } break;
      case 'chase': { const k = clamp(d / m.dist, 0, 1), gap = d - this.wallS; this.wallV = lerp(m.wallSpeed * .72, m.wallSpeed * 1.08, k) + clamp((gap - 120) / 11, 0, 18); if (this.t > 2) this.wallS += this.wallV * dt; this.wallGap = gap; if (gap < 2) return this.end(false, m.wall === 'snow' ? 'Buried' : 'Swallowed by the storm'); break; }
      case 'pursuit': case 'heist': { let near = 1e9; for (const c of this.entries) if (c.kind === 'cop' && !c.v.wreck) near = Math.min(near, Math.hypot(c.v.x - v.x, c.v.z - v.z)); this.copDist = near; const pinned = v.speed < 4 && near < 9 && !lost; this.busted = clamp(this.busted + (pinned ? dt : -dt * .8), 0, 4); if (this.busted >= 4) return this.end(false, 'Busted'); if (this.stats.wrecks >= 3) return this.end(false, 'Totalled'); if (m.type === 'heist' && v.hp < v.st.hp * .10 && !lost) return this.end(false, 'The Proto-X is scrap'); this.block(dt); break; }
    }
    if (m.limit && this.timeLeft <= 0) { this.timeLeft = 0; return m.type === 'pursuit' ? this.end(true, 'You lost them') : this.end(false, 'Out of time'); }
  }
  // Police roadblock: two cars across the road with a gap on one side.
  block(dt) { this.blockT = (this.blockT ?? 22) - dt; if (this.blockT > 0) return; this.blockT = 27; this.tr = this.tr.filter(b => { if (b.type === 'police' && Math.abs(this.rel(b.s, this.player.v.q.s)) > 120) { this.ev('gone', b); return false; } return true; }); const T = this.track, s = this.player.v.q.s + 330, gap = this.rng.pick([-1, 1]); for (const k of [0, 1]) { const lat = gap * -1 * (T.half - 2.2 - k * 5), b = this.car('police', mod(s + k * 1.5, T.length), lat, 1, 0, '#f2f3f4'); b.cruise = 0; b.lat0 = b.lat; b.yaw += Math.PI / 2; b.fixed = 1; const p = T.at(b.s, lat); b.x = p.x; b.z = p.z; b.vx = b.vz = 0; b.hit = .001; this.tr.push(b); this.ev('spawn', b); } this.ev('msg', 'Roadblock ahead', 'bad'); }
}

// Time a clean driver would need; used for time-trial targets.
export function parTime(track, stats, laps, grip) {
  const A = stats.latA * grip * .80, B = stats.brake * grip * .6, n = track.n, v = new Float32Array(n); for (let i = 0; i < n; i++) v[i] = Math.min(stats.top, track.vk[i] * Math.sqrt(A)); for (let p = 0; p < 2; p++) for (let i = n * 2; i--;) { const a = i % n, b = (i + 1) % n; v[a] = Math.min(v[a], Math.sqrt(v[b] ** 2 + 2 * B * 4)); }
  let t = 0, s = 0; for (let i = 0; i < n * laps; i++) { const a = stats.a0 * (1 - (s / stats.top) ** 1.9) * (1 - .3 * s / stats.top); s = Math.min(v[i % n], Math.sqrt(s * s + 2 * Math.max(a, .1) * 4)); t += 4 / Math.max(s, 4); } return t * 1.06;
}
export function pickRivals(course, count, seed, diff) { const r = makeRng(course + seed), pool = { easy: ['Bex Amari', 'Mako Reyes', 'Tank Oduya', 'Dela Voss', 'Juno Park', 'Pike'], medium: ['Mako Reyes', 'Dela Voss', 'Tank Oduya', 'Ingrid Sol', 'Pike', 'Juno Park', 'Sal Brandt', 'Bex Amari'], hard: RIVALS.map(x => x.name).filter(n => n !== 'Bex Amari') }[diff], list = pool.map(n => RIVALS.find(x => x.name === n)), out = []; while (out.length < count && list.length) out.push(list.splice(r.int(0, list.length - 1), 1)[0]); return out; }
