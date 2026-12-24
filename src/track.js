// Track geometry and item placement. No rendering or DOM in here.
export const STEP = 4, R = 8.5, FULL = Math.PI * R, GRAV = 22;
// The bottom of every section is a flat road, ROAD either side of centre; the rest of a bore is round.
export const ROAD = FULL / 4;
// Surface tilt at arc offset u: level on the road, easing into the curve of the wall.
export function slope(u, k) { const x = Math.min(1, Math.max(0, (Math.abs(u) / ROAD - .7) / .7)); return u * k * x * x * (3 - 2 * x); }
export const GAPS = [0, 45, 68, 90, 112, 132];
const BEND = [0, .002, .0036, .0051, .0064];

export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const lerp = (a, b, t) => a + (b - a) * t;

function smooth(a, r) {
  const n = a.length, out = new Float32Array(n);
  let sum = 0;
  for (let i = -r; i <= r; i++) sum += a[clamp(i, 0, n - 1)];
  for (let i = 0; i < n; i++) { out[i] = sum / (2 * r + 1); sum += a[clamp(i + r + 1, 0, n - 1)] - a[clamp(i - r, 0, n - 1)]; }
  return out;
}

// The line where wall slope balances the push of a bend: the fast line.
export function idealU(f, v) {
  if (f.curl > .4) {
    const want = Math.atan(Math.abs(f.bend) * v * v / GRAV); let a = 0, b = f.half * .8;
    if (Math.abs(f.bend) < 2e-4) return 0;
    for (let i = 0; i < 12; i++) { const m = (a + b) / 2; if (slope(m, f.k) < want) a = m; else b = m; }
    return -Math.sign(f.bend) * a;
  }
  return clamp(-f.bend * 900, -f.half * .5, f.half * .5);
}

export function parse(stage) {
  const toks = stage.r.split(' ').map(t => {
    const m = /^([TOHJ])(\d+)([lr])?(\d)?([ud])?$/.exec(t);
    if (!m) throw new Error('bad token ' + t);
    return { type: m[1], n: +m[2], bend: m[3] ? BEND[+m[4]] * (m[3] === 'r' ? 1 : -1) : 0, climb: m[5] === 'u' ? 1 : m[5] === 'd' ? -1 : 0 };
  });
  // Wind the course: most straights become S-bends, and long bends swing back the other way.
  const rand = rng(501 + stage.i * 37), src = toks.splice(0), lv = () => BEND[Math.min(4, 1 + (stage.i / 6 | 0) + (rand() * 2 | 0))];
  src.forEach((t, i) => {
    const jump = src[i + 1]?.type === 'J' || src[i - 1]?.type === 'J', edge = i === 0 || i === src.length - 1;
    if (t.type === 'T' && !t.bend && rand() < .8 || t.type === 'O' && !t.bend && !jump && !edge) {
      const d = rand() < .5 ? -1 : 1, parts = t.n >= 6 ? 3 : 2;
      for (let j = 0; j < parts; j++) toks.push({ ...t, n: t.n / parts, bend: (j % 2 ? -d : d) * lv() });
    } else if (t.type === 'T' && t.bend && t.n >= 5) toks.push({ ...t, n: t.n * .6 }, { ...t, n: t.n * .4, bend: -Math.sign(t.bend) * lv() });
    else toks.push(t);
  });
  let tun = 0, open = 0, fixed = 0;
  for (const t of toks) {
    if (t.type === 'T') tun += t.len = t.n * 125;
    else if (t.type === 'J') fixed += t.len = 40 + GAPS[t.n];
    else open += t.len = t.n * 125;
  }
  const k = (tun * (1 - stage.tunnel) / stage.tunnel - fixed) / open;
  for (const t of toks) { if (t.type === 'O' || t.type === 'H') t.len *= k; t.len = Math.round(t.len / STEP) * STEP; }
  return toks;
}

export class Track {
  constructor(stage) {
    this.stage = stage;
    const toks = this.toks = parse(stage);
    toks.push({ type: 'O', n: 5, len: 600, bend: 0, climb: 0, tail: 1 });
    let s = 0;
    for (const t of toks) { t.s = s; s += t.len; }
    // Bridges: open runs become narrow spans, kept clear of the start, the finish and jump landings.
    this.bridges = [];
    toks.forEach((t, i) => {
      if (t.type !== 'O' || t.tail || t.s < 150) return;
      const a = t.s + (toks[i - 1].type === 'J' ? 72 : 12), b = t.s + t.len - (toks[i + 1].type === 'J' ? 48 : toks[i + 1].tail ? 90 : 12), l = this.bridges.at(-1);
      if (l && a - l.b < 30) l.b = b; else if (b - a >= 60) this.bridges.push({ a, b });
    });
    const n = this.n = s / STEP + 1;
    this.length = s - 600;             // finish line
    this.total = s;
    let bend = new Float32Array(n), pitch = new Float32Array(n), curl = new Float32Array(n), half = new Float32Array(n);
    const lift = this.lift = new Float32Array(n), solid = this.solid = new Uint8Array(n).fill(1);
    for (const t of toks) {
      const a = t.s / STEP, b = Math.min(n, a + t.len / STEP + 1);
      const [c, h] = t.type === 'T' ? [1, FULL] : t.type === 'H' ? [.55, 17] : [.25, 12];
      for (let i = a; i < b; i++) { bend[i] = t.bend; pitch[i] = t.climb * .36; curl[i] = c; half[i] = h; }
      if (t.type === 'J') {
        const edge = a + 10;
        for (let i = a; i <= edge; i++) { const x = (i - a) / 10; lift[i] = 4.5 * x * x; }
        for (let i = edge + 1; i < b - 1; i++) solid[i] = 0;
        t.edge = edge * STEP; t.land = (b - 1) * STEP;
      }
    }
    for (const g of this.bridges) for (let i = Math.ceil(g.a / STEP); i <= g.b / STEP; i++) { curl[i] = .05; half[i] = 9; }
    this.bend = smooth(smooth(bend, 7), 7);
    this.pitch = smooth(smooth(pitch, 14), 14);
    this.curl = smooth(curl, 6); this.half = smooth(half, 6);
    this.P = new Float32Array(n * 3); this.F = new Float32Array(n * 3); this.Rt = new Float32Array(n * 3); this.U = new Float32Array(n * 3);
    let x = 0, y = 0, z = 0, yaw = 0;
    for (let i = 0; i < n; i++) {
      const p = this.pitch[i], cp = Math.cos(p), sp = Math.sin(p), sy = Math.sin(yaw), cy = Math.cos(yaw);
      const f = [cp * sy, sp, cp * cy], r = [-cy, 0, sy], u = [-sp * sy, cp, -sp * cy];
      const ro = clamp(this.bend[i] * 80, -.4, .4) * (1 - this.curl[i]) * 1.2, cr = Math.cos(ro), sr = Math.sin(ro);
      for (let j = 0; j < 3; j++) {
        this.F[i * 3 + j] = f[j];
        this.Rt[i * 3 + j] = r[j] * cr - u[j] * sr;
        this.U[i * 3 + j] = u[j] * cr + r[j] * sr;
      }
      this.P.set([x, y, z], i * 3);
      x += f[0] * STEP; y += f[1] * STEP; z += f[2] * STEP; yaw -= this.bend[i] * STEP;
    }
    this.items();
  }

  scalar(s, o) {
    const q = clamp(s / STEP, 0, this.n - 1.001), i = q | 0, t = q - i;
    o.i = i; o.t = t;
    o.curl = lerp(this.curl[i], this.curl[i + 1], t); o.half = lerp(this.half[i], this.half[i + 1], t);
    o.bend = lerp(this.bend[i], this.bend[i + 1], t); o.k = o.curl / R;
    o.solid = this.solid[i] && this.solid[i + 1];
    o.lift = o.solid ? lerp(this.lift[i], this.lift[i + 1], t) : 0;
    o.round = o.curl > .97;
    return o;
  }

  // World position (and optional surface normal / right / forward) at distance s, arc offset u, height h.
  place(s, u, h, pos, nor, right, fwd) {
    const f = this.scalar(s, this._f || (this._f = {})), a = f.i * 3, b = a + 3, t = f.t;
    const tilt = slope(u, f.k), sn = Math.sin(tilt), cs = Math.cos(tilt), flat = Math.abs(u) < ROAD, e = (flat ? ROAD : u) * f.k;
    const X = Math.sin(e) / f.k * (flat ? u / ROAD : 1), Y = (1 - Math.cos(e)) / f.k;
    const { P, Rt, U, F } = this, o = [0, 0, 0], N = [0, 0, 0], Q = [0, 0, 0], W = [0, 0, 0];
    for (let j = 0; j < 3; j++) {
      const r = lerp(Rt[a + j], Rt[b + j], t), up = lerp(U[a + j], U[b + j], t);
      N[j] = up * cs - r * sn; Q[j] = r * cs + up * sn;
      W[j] = lerp(F[a + j], F[b + j], t);
      o[j] = lerp(P[a + j], P[b + j], t) + r * X + up * Y + N[j] * h;
    }
    pos.set(o[0], o[1], o[2]);
    if (nor) nor.set(N[0], N[1], N[2]).normalize();
    if (right) right.set(Q[0], Q[1], Q[2]).normalize();
    if (fwd) fwd.set(W[0], W[1], W[2]).normalize();
    return f;
  }

  // Height of the bore's centre above the road.
  axis(s) { const k = this.scalar(s, {}).k; return R - (1 - Math.cos(ROAD * k)) / k; }

  items() {
    const st = this.stage, rand = rng(7919 * (st.i + 1)), f = {}, vref = 88 + st.i;
    const stars = [], pads = [], kicks = [], shutters = [], rotors = [], waves = [];
    // Things you hit must not sit where the surface is changing or missing.
    const clear = (s, r) => { for (let q = s - r; q <= s + r; q += STEP) { this.scalar(q, f); if (!f.solid || f.lift > 0) return false; } return s < this.length - 60; };
    const star = (s, u) => { if (clear(s, 6)) { this.scalar(s, f); stars.push({ s, u: f.round ? u : clamp(u, -f.half + 2, f.half - 2) }); } };
    // One smooth line for the whole stage: the fast line plus a slow weave, level through jumps, never drifting faster than DRIFT.
    const DRIFT = .13, n = this.n, want = new Float32Array(n), wr = rng(4021 + st.i * 61); let ph = wr() * 6.28;
    for (let i = 0; i < n; i++) { this.scalar(i * STEP, f); ph += STEP / (f.round ? 100 : 88); want[i] = clamp(idealU(f, vref) + Math.sin(ph) * (f.round ? 7 : f.half * .42), 3 - f.half, f.half - 3); }
    for (const t of this.toks) if (t.type === 'J') for (let i = Math.max(0, (t.s - 70) / STEP | 0); i < Math.min(n, (t.land + 90) / STEP); i++) want[i] = 0;
    const w = Math.round(44 / STEP), fw = smooth(smooth(want, w), w), bw = fw.slice(), D = DRIFT * STEP;
    for (let i = 1; i < n; i++) fw[i] = clamp(fw[i], fw[i - 1] - D, fw[i - 1] + D);
    for (let i = n - 2; i >= 0; i--) bw[i] = clamp(bw[i], bw[i + 1] - D, bw[i + 1] + D);
    const path = smooth(smooth(fw.map((v, i) => (v + bw[i]) / 2), w), w), line = s => { const x = clamp(s / STEP, 0, n - 1.001), i = x | 0; return path[i] + (path[i + 1] - path[i]) * (x - i); };
    for (const t of this.toks) {
      if (t.tail) continue;
      if (t.type === 'J') {
        for (const du of [0]) pads.push({ s: Math.max(20, t.s - 34), u: du });
        for (let i = 0; i < 5; i++) star(t.land + 24 + i * 12, line(t.land + 24 + i * 12));
        continue;
      }
      let s = t.s + 50 + rand() * 30, step = 0;
      const end = t.s + t.len - 40, straight = Math.abs(t.bend) < .001;
      while (s < end) {
        const cnt = t.type === 'T' ? 8 + (rand() * 5 | 0) : 6 + (rand() * 4 | 0);
        for (let i = 0; i < cnt; i++) star(s + i * 13, line(s + i * 13));
        s += cnt * 13; this.scalar(s, f);
        if ((step++ % 2 === 0 || rand() < .25 * (st.pads || 1)) && clear(s + 14, 12)) {
          pads.push({ s: s + 14, u: line(s + 14) });
          if (st.pads > 1 && clear(s + 50, 12)) { pads.push({ s: s + 50, u: line(s + 50) }); }
        }
        if (t.type === 'O' && straight && rand() < .5 && clear(s + 70, 50)) kicks.push({ s: s + 60, u: (rand() - .5) * 10 });
        s += 50 + rand() * 70;
      }
    }
    // Hazards on their own cadence, nothing in the opening stretch.
    const last = this.length - (st.boss ? 1500 : 160);
    const clash = (s, r) => [...shutters, ...rotors, ...kicks].some(o => Math.abs(o.s - s) < r);
    for (let s = 420; s < last; s += 150 + rand() * 90) {
      this.scalar(s, f);
      const a = rand();
      if (f.round && a < (st.rotor || 0) * .75 && clear(s, 60) && !clash(s, 130)) {
        const n = st.i > 12 && rand() < .5 ? 2 : 1;
        rotors.push({ s, n, arc: n === 2 ? 1.05 : 1.5 + st.i * .03, spd: (rand() < .5 ? -1 : 1) * (.5 + st.i * .035), ph: rand() * 6.28 });
      } else if (a > 1 - (st.shut || 0) * .5 && clear(s, 40) && !clash(s, 110)) {
        const c = idealU(f, vref);
        shutters.push({ s, u: c + (rand() - .5) * 8, hp: 3 });
        if (st.i > 8 && rand() < .5) shutters.push({ s, u: c + (rand() < .5 ? -1 : 1) * 12, hp: 3 });
      }
    }
    for (let s = 480; s < last; s += (330 + rand() * 160) / (Math.max(.4, st.drones) * (1 + st.i * .03))) {
      const kind = st.mix[rand() * st.mix.length | 0], n = kind === 'd' ? 3 + (rand() * 3 | 0) : kind === 'w' ? 2 : 1;
      const u0 = (rand() - .5) * 14;
      // Drifters fly in formation: a column, a vee, or a ring round the bore.
      const shape = kind === 'd' ? rand() * 3 | 0 : 3; this.scalar(s, f);
      for (let i = 0; i < n; i++) {
        const m = i - (n - 1) / 2;
        if (shape === 0) waves.push({ s: s + i * 11, u: u0, kind });
        else if (shape === 2 && f.round) waves.push({ s, u: wrap(u0 + i * 2 * FULL / n, FULL), kind });
        else waves.push({ s: s + Math.abs(m) * (shape === 3 ? 16 : 8), u: u0 + m * 5, kind });
      }
    }
    // Haulers: slow enemy ships that block part of the road until you shoot them or steer round.
    const hr = rng(977 + st.i * 53);
    for (let s = 620; s < last; s += (420 + hr() * 260) / (1 + st.i * .04)) {
      this.scalar(s, f); if (!f.solid) continue;
      const n = 1 + (hr() * Math.min(3, 1.6 + st.i * .12) | 0), sd = hr() < .5 ? -1 : 1, u0 = (hr() - .5) * 8;
      for (let i = 0; i < n; i++) waves.push({ s: s + i * 14, u: u0 + sd * (i - (n - 1) / 2) * 7.5, kind: 's' });
    }
    if (st.boss) waves.push({ s: this.length - 1450, u: 0, kind: 'B' });
    const by = (a, b) => a.s - b.s;
    shutters.forEach(o => { this.scalar(o.s, f); if (!f.round) o.u = clamp(o.u, -f.half + 4, f.half - 4); else o.u = wrap(o.u, FULL); });
    pads.forEach(o => { this.scalar(o.s, f); o.u = clamp(o.u, -f.half + 3, f.half - 3); });
    Object.assign(this, { stars: stars.sort(by), pads: pads.sort(by), kicks: kicks.sort(by), shutters: shutters.sort(by), rotors: rotors.sort(by), waves: waves.sort(by) });
  }
}
export function wrap(u, h) { const w = 2 * h; return ((u + h) % w + w) % w - h; }
