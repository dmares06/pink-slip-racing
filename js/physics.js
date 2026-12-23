// Vehicle dynamics and collision. Pure simulation: no rendering in here.
import { clamp, lerp, damp, smooth, wrapPi } from './util.js';
import { WINGS, KITS } from './data.js';

export const G = 9.81;
export function statsFor(def, up = {}, look = {}) {
  const u = k => up[k] || 0, p = def.perf, aero = (WINGS.find(w => w.id === look.wing)?.grip || 0) + (KITS.find(k => k.id === look.kit)?.grip || 0);
  return { top: p.top / 3.6 * (1 + .03 * u('engine')), a0: p.a0 * (1 + .07 * u('turbo')), latA: p.grip * G * 1.16 * (1 + .04 * u('tires') + aero), brake: 15.5 * (p.grip / 1.7) * (1 + .09 * u('brakes')), tank: p.nitro * (1 + .15 * u('nitro')), hp: p.hp * (1 + .18 * u('armor')), mass: p.mass };
}
export const gradeFor = st => Math.round(st.top * 3.6 * .9 + st.a0 * 14 + st.latA * 9 + st.brake * 4 + st.hp * .4);

export class Vehicle {
  constructor(stats, dim) {
    this.st = stats; this.hl = dim.hl; this.hw = dim.hw; this.mass = stats.mass; this.inertia = stats.mass * (dim.hl * dim.hl + dim.hw * dim.hw) * 4 / 12;
    this.x = this.z = this.y = 0; this.yaw = 0; this.vx = this.vz = this.vy = 0; this.w = 0; this.steer = 0; this.hp = stats.hp; this.nitro = .5; this.boosting = 0; this.over = 0; this.slick = 0; this.emp = 0; this.shield = 0; this.ghost = 0; this.wreck = null;
    this.air = false; this.pitch = 0; this.roll = 0; this.slope = 0; this.bPitch = 0; this.bRoll = 0; this.slip = 0; this.ax = 0; this.q = { i: -1 }; this.lap = 0; this.prog = 0; this.impacts = []; this.landed = 0; this.gear = 1; this.rpm = .2;
  }
  place(track, s, lat, speed = 0) { const p = track.at(s, lat); this.x = p.x; this.z = p.z; this.yaw = p.yaw; this.vx = p.tx * speed; this.vz = p.tz * speed; this.vy = 0; this.w = 0; this.air = false; this.q.i = p.i; track.near(this.x, this.z, p.i, this.q); this.y = track.heightAt(this.q); this.wreck = null; }
  get speed() { return Math.hypot(this.vx, this.vz); }
  get fwd() { return this.vx * Math.sin(this.yaw) + this.vz * Math.cos(this.yaw); }
  step(dt, inp, track, env) {
    this.slick = Math.max(0, this.slick - dt); this.emp = Math.max(0, this.emp - dt); this.shield = Math.max(0, this.shield - dt); this.ghost = Math.max(0, this.ghost - dt); this.over = Math.max(0, this.over - dt); this.landed = 0;
    if (this.wreck) return this.stepWreck(dt, track);
    const st = this.st, sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), q = this.q, off = Math.abs(q.lat || 0) > track.half + .2 ? .86 : 1, hurt = 1 - .10 * (1 - this.hp / st.hp), grip = env.grip * (this.slick > 0 ? .3 : 1) * off;
    let vf = this.vx * sy + this.vz * cy, vr = -this.vx * cy + this.vz * sy; const vf0 = vf;
    // Nitro.
    const want = inp.nitro && this.nitro > 0 && this.emp <= 0 && !this.air && inp.throttle > 0; if (want) this.nitro = Math.max(0, this.nitro - dt * .24 / st.tank); const kick = want || this.over > 0; this.boosting = damp(this.boosting, kick ? 1 : 0, kick ? 9 : 4, dt);
    const top = st.top * hurt * (env.pace || 1) * (1 + .20 * this.boosting) * (off < 1 ? .92 : 1), latA = st.latA * grip;
    if (!this.air) {
      const x = clamp(vf / top, 0, 1), power = this.emp > 0 ? 0 : 1; let a = 0;
      if (inp.throttle > 0) { if (vf < 0) a += 14 * inp.throttle; else a += inp.throttle * power * st.a0 * (env.pace || 1) * (1 - x ** 1.9) * (1 - .30 * x) * Math.min(1, .45 + grip * .6) + (power * this.boosting * 8.5 * (1 - x ** 5)); }
      if (vf > top) a -= (vf - top) * .7;
      if (inp.brake > 0) a -= vf > .6 ? st.brake * inp.brake * Math.min(1, .25 + grip * .8) : vf > -11 ? 7 * inp.brake : 0; if (inp.hand && vf > 1) a -= 5.5 * grip;
      a -= Math.sign(vf) * (inp.throttle > 0 ? .15 : 1.5) * Math.min(1, Math.abs(vf)); a -= G * .55 * (q.slope || 0) * Math.cos(this.yaw - (q.yaw || 0)); if (this.emp > 0) a -= 3;
      vf += a * dt;
      // Steering. Positive input turns right, which is negative yaw.
      this.steer = damp(this.steer, clamp(inp.steer, -1, 1), Math.abs(inp.steer) < Math.abs(this.steer) ? 11 : lerp(8.5, 5.5, clamp(vf / 70, 0, 1)), dt);
      const sp = Math.abs(vf), ang = this.steer * lerp(.58, .085, smooth(0, 62, sp)), cap = latA * (inp.hand ? 1.75 : 1.05) / Math.max(sp, 4); let wT = clamp(-vf * Math.tan(ang) * (inp.hand ? 1.7 : 1) / 2.65, -cap, cap);
      this.w = damp(this.w, wT, inp.hand ? 5 : 8, dt); const slipA = Math.atan2(vr, Math.max(Math.abs(vf), 3)); this.slip = slipA; if (!inp.hand && vf > 4) this.w -= slipA * (env.assist ? 5.2 : 2.6) * grip * dt * 2;
      const sliding = Math.abs(vr) > 3.4, mx = latA * dt * (inp.hand ? .42 : sliding ? .80 : 1.18), dv = clamp(-vr * 15 * dt, -mx, mx); vr += dv; if (inp.throttle > .3) vf += Math.abs(dv) * (sliding || inp.hand ? .34 : .12) * Math.sign(vf);
      this.drift = sliding || (inp.hand && sp > 8) ? damp(this.drift || 0, 1, 8, dt) : damp(this.drift || 0, 0, 6, dt);
    } else { this.drift = 0; this.w *= 1 - dt * .4; this.w -= inp.steer * dt * .35; }
    this.yaw = wrapPi(this.yaw + this.w * dt); this.vx = vf * sy - vr * cy; this.vz = vf * cy + vr * sy; this.ax = damp(this.ax, (vf - vf0) / dt, 9, dt);
    this.x += this.vx * dt; this.z += this.vz * dt; const prevS = q.s; track.near(this.x, this.z, q.i, q); if (prevS !== undefined) { let d = q.s - prevS; if (d < -track.length / 2) d += track.length; else if (d > track.length / 2) d -= track.length; this.prog += d; }
    this.vertical(dt, track); this.walls(track);
    // Body attitude.
    const rel = this.yaw - q.yaw, gs = this.air ? this.pitch : -Math.atan(q.slope * Math.cos(rel)); this.pitch = damp(this.pitch, this.air ? this.pitch + .1 * dt : gs, 12, dt); this.roll = damp(this.roll, Math.atan(q.slope * Math.sin(rel)), 10, dt); this.bPitch = damp(this.bPitch, clamp(-this.ax * .0035, -.045, .055), 7, dt); this.bRoll = damp(this.bRoll, clamp(this.w * vf * .0032, -.07, .07), 7, dt);
    // Gearbox, for sound and gauges.
    const r = clamp(Math.abs(vf) / (st.top * 1.02), 0, 1.2), gears = [0, .15, .29, .44, .61, .79, 1.05]; if (vf < -.5) { this.gear = 0; this.rpm = damp(this.rpm, .3 + Math.abs(vf) / 20, 8, dt); } else { if (this.gear < 1) this.gear = 1; if (this.gear < 6 && r > gears[this.gear] * .985) this.gear++; else if (this.gear > 1 && r < gears[this.gear - 1] * .82) this.gear--; const lo = gears[this.gear - 1] * .62; this.rpm = damp(this.rpm, clamp(.16 + .84 * (r - lo) / (gears[this.gear] - lo), .14, 1) + (this.air ? .1 : 0), 14, dt); }
  }
  vertical(dt, track) {
    const g = track.heightAt(this.q);
    if (this.air) { this.vy -= G * 1.55 * dt; this.y += this.vy * dt; if (this.y <= g) { const hit = -this.vy + this.speed * this.q.slope * Math.cos(this.yaw - this.q.yaw); this.landed = Math.max(0, hit); this.y = g; this.air = false; this.vy = 0; this.gy = undefined; } return; }
    const vg = this.gy === undefined ? 0 : (g - this.gy) / dt; this.gy = g; const ballistic = this.y + (this.vyS || 0) * dt; if (ballistic - g > .055 && this.speed > 24) { this.air = true; this.vy = Math.min(this.vyS, 6); this.y = ballistic; this.vyS = 0; } else { this.y = g; this.vyS = damp(this.vyS || 0, clamp(vg, -14, 9), 14, dt); }
  }
  walls(track) {
    const q = this.q, rel = this.yaw - q.yaw, ext = Math.abs(Math.sin(rel)) * this.hl + Math.abs(Math.cos(rel)) * this.hw, lim = track.wall - .05 - ext, d = Math.abs(q.lat) - lim; if (d <= 0) return;
    const s = Math.sign(q.lat), nx = q.tz * s, nz = -q.tx * s; this.x += nx * d; this.z += nz * d; q.lat -= s * d; const vn = this.vx * nx + this.vz * nz; if (vn >= 0) return;
    const e = .22, tx = q.tx, tz = q.tz, vt = this.vx * tx + this.vz * tz, loss = clamp(1 - .28 * -vn / (Math.abs(vt) + 4) - .012, .35, 1); this.vx = tx * vt * loss - nx * vn * e; this.vz = tz * vt * loss - nz * vn * e;
    // Glancing blows straighten the car along the barrier; square hits spin it.
    const along = wrapPi(this.yaw - q.yaw), aim = Math.abs(along) > Math.PI / 2 ? Math.PI * Math.sign(along) : 0; this.w += clamp((aim - along) * -vn * .22, -2.6, 2.6);
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), front = (fx * -nx + fz * -nz) > 0 ? 1 : -1, right = (-fz * -nx + fx * -nz) > 0 ? 1 : -1; this.impacts.push({ v: -vn, kind: 'wall', x: this.x + fx * front * this.hl * .9 - fz * right * this.hw, z: this.z + fz * front * this.hl * .9 + fx * right * this.hw, nx, nz });
  }
  crash(track, power = 0) {
    const s = Math.min(this.speed, 60); this.wreck = { t: 0, rx: 0, rz: 0, wx: (Math.random() - .35) * (2 + s * .12), wz: (Math.random() < .5 ? -1 : 1) * (2.5 + s * .13 + power), h: 0 }; this.vy = 2.2 + s * .095 + power; this.w = (Math.random() - .5) * (4 + s * .12); this.vx *= .72; this.vz *= .72; this.boosting = 0;
  }
  stepWreck(dt, track) {
    const k = this.wreck, q = this.q; k.t += dt; this.vy -= G * 1.25 * dt; this.x += this.vx * dt; this.z += this.vz * dt; this.y += this.vy * dt; this.yaw += this.w * dt; k.rx += k.wx * dt; k.rz += k.wz * dt; const ps = q.s; track.near(this.x, this.z, q.i, q); let d = q.s - ps; if (Math.abs(d) < track.length / 2) this.prog += d;
    const lim = track.wall - 1.5; if (Math.abs(q.lat) > lim && this.y - q.y < 1.4) { const s = Math.sign(q.lat), nx = q.tz * s, nz = -q.tx * s, o = Math.abs(q.lat) - lim; this.x += nx * o; this.z += nz * o; const vn = this.vx * nx + this.vz * nz; if (vn < 0) { this.vx -= 1.4 * vn * nx; this.vz -= 1.4 * vn * nz; this.impacts.push({ v: -vn * .6, kind: 'scrape', x: this.x - nx, z: this.z - nz, nx, nz }); } }
    // The shell rests on whichever face is down.
    const tilt = Math.abs(Math.sin(k.rz)), over = Math.cos(k.rz) < 0 ? 1 : 0, rest = q.y + tilt * this.hw * .9 + over * (1 - tilt) * 1.15 + Math.abs(Math.sin(k.rx)) * .7;
    if (this.y <= rest) { const v = -this.vy; this.y = rest; if (v > 1.2) { this.vy = v * .34; this.impacts.push({ v: v * 1.4, kind: 'ground', x: this.x, z: this.z, nx: 0, nz: 0 }); } else this.vy = 0; const f = Math.exp(-dt * 2.0); this.vx *= f; this.vz *= f; this.w *= f; const settle = Math.round(k.rz / Math.PI) * Math.PI; k.wz = k.wz * Math.exp(-dt * 2.4) + (settle - k.rz) * 9 * dt; k.wx = k.wx * Math.exp(-dt * 3) - k.rx * 9 * dt; }
    this.pitch = this.roll = this.bPitch = this.bRoll = 0; this.rpm = damp(this.rpm, .1, 3, dt);
  }
}

const cor = (b, sx, sz) => { const s = Math.sin(b.yaw), c = Math.cos(b.yaw), l = sz * b.hl, w = sx * b.hw; return [b.x + s * l - c * w, b.z + c * l + s * w]; };
const inside = (b, x, z) => { const dx = x - b.x, dz = z - b.z, s = Math.sin(b.yaw), c = Math.cos(b.yaw); return Math.abs(dx * s + dz * c) <= b.hl && Math.abs(-dx * c + dz * s) <= b.hw; };
// Oriented-box collision between two bodies with x, z, yaw, hl, hw, vx, vz, w, mass, inertia.
export function collide(a, b, restitution = .28) {
  const dx = b.x - a.x, dz = b.z - a.z, R = Math.hypot(a.hl, a.hw) + Math.hypot(b.hl, b.hw); if (dx * dx + dz * dz > R * R || Math.abs((a.y || 0) - (b.y || 0)) > 1.7) return null;
  let best = 1e9, nx = 0, nz = 0; for (const o of [a, b]) for (const k of [0, 1]) { const s = Math.sin(o.yaw), c = Math.cos(o.yaw), ax = k ? s : -c, az = k ? c : s, d = dx * ax + dz * az, pr = m => Math.abs(Math.sin(m.yaw) * ax + Math.cos(m.yaw) * az) * m.hl + Math.abs(-Math.cos(m.yaw) * ax + Math.sin(m.yaw) * az) * m.hw, o2 = pr(a) + pr(b) - Math.abs(d); if (o2 <= 0) return null; if (o2 < best) { best = o2; const g = d < 0 ? -1 : 1; nx = ax * g; nz = az * g; } }
  let cx = 0, cz = 0, n = 0; for (const [p, q] of [[a, b], [b, a]]) for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const [x, z] = cor(p, sx, sz); if (inside(q, x, z)) { cx += x; cz += z; n++; } } if (n) { cx /= n; cz /= n; } else { cx = (a.x + b.x) / 2; cz = (a.z + b.z) / 2; }
  const ia = 1 / a.mass, ib = 1 / b.mass, tot = ia + ib; a.x -= nx * best * ia / tot; a.z -= nz * best * ia / tot; b.x += nx * best * ib / tot; b.z += nz * best * ib / tot;
  // yaw rate w turns +z toward +x, so v at offset (rx, rz) is (w·rz, −w·rx).
  const rax = cx - a.x, raz = cz - a.z, rbx = cx - b.x, rbz = cz - b.z, vx = b.vx + b.w * rbz - a.vx - a.w * raz, vz = b.vz - b.w * rbx - a.vz + a.w * rax, vn = vx * nx + vz * nz; if (vn > 0) return { v: 0, x: cx, z: cz, nx, nz };
  const ca = raz * nx - rax * nz, cb = rbz * nx - rbx * nz, j = -(1 + restitution) * vn / (tot + ca * ca / a.inertia + cb * cb / b.inertia); a.vx -= j * ia * nx; a.vz -= j * ia * nz; b.vx += j * ib * nx; b.vz += j * ib * nz; a.w -= ca * j / a.inertia * .7; b.w += cb * j / b.inertia * .7;
  const tx = -nz, tz = nx, vt = vx * tx + vz * tz, jt = clamp(-vt / tot * .25, -j * .3, j * .3); a.vx -= jt * ia * tx; a.vz -= jt * ia * tz; b.vx += jt * ib * tx; b.vz += jt * ib * tz;
  return { v: -vn, da: j * ia, db: j * ib, x: cx, z: cz, nx, nz };
}
