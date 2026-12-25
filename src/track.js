// Track geometry and item placement. No rendering or DOM in here.
export const STEP = 4, R = 8.5, FULL = Math.PI * R, GRAV = 22;
// The bottom of every section is a flat road, ROAD either side of centre; the rest of a bore is round.
export const ROAD = FULL / 4;
// Surface tilt at arc offset u: level on the road, easing into the curve of the wall.
export function slope(u, k) { const x = Math.min(1, Math.max(0, (Math.abs(u) / ROAD - .7) / .7)); return u * k * x * x * (3 - 2 * x); }
export const GAPS = [0, 45, 68, 90, 112, 132];
// Tunnel shapes: size against a normal bore, and how square the walls are.
export const SHAPES = { '': [1, 0], w: [1.55, 0], t: [.76, 0], q: [1, 1], g: [1, 0] };
// A Warden fight happens on a lap that repeats for ever. The lap is LAP long and begins inside a tunnel; the race is moved
// back one lap from SEAM metres into the next one, where nothing outside the tunnel is in view and the road is identical.
export const LAP = 2304, SEAM = 252;
// However fast you leave a ramp, you are down again within this distance of the far edge (or of a kicker), so nothing to collect is ever flown over.
export const reach = st => st.twist === 'float' ? { gap: 100, kick: 140 } : { gap: 50, kick: 85 };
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
    const m = /^([TOHJFDLK])(\d+)([lr])?(\d)?([ud])?([wtqg])?$/.exec(t);
    if (!m) throw new Error('bad token ' + t);
    const k = m[1], type = 'LK'.includes(k) ? 'T' : 'FD'.includes(k) ? 'O' : k;
    return { type, kind: type === k ? '' : k, shape: m[6] || ('LK'.includes(k) ? 'g' : ''), n: +m[2], fix: k === 'L' ? 340 : 'FD'.includes(k) ? m[2] * 80 : 0, bend: m[3] ? BEND[+m[4]] * (m[3] === 'r' ? 1 : -1) : 0, climb: m[5] === 'u' ? 1 : m[5] === 'd' ? -1 : 0 };
  });
  // Wind the course: most straights become S-bends, and long bends swing back the other way.
  const rand = rng(501 + stage.seed * 37), src = toks.splice(0), lv = () => BEND[Math.min(4, 1 + (stage.i / 6 | 0) + (rand() * 2 | 0))];
  src.forEach((t, i) => {
    const jump = src[i + 1]?.type === 'J' || src[i - 1]?.type === 'J', edge = i === 0 || i === src.length - 1;
    if (t.kind || stage.practice) toks.push(t);
    else if (t.type === 'T' && !t.bend && rand() < .8 || t.type === 'O' && !t.bend && !jump && !edge) {
      const d = rand() < .5 ? -1 : 1, parts = t.n >= 6 ? 3 : 2;
      for (let j = 0; j < parts; j++) toks.push({ ...t, n: t.n / parts, bend: (j % 2 ? -d : d) * lv() });
    } else if (t.type === 'T' && t.bend && t.n >= 5) toks.push({ ...t, n: t.n * .6 }, { ...t, n: t.n * .4, bend: -Math.sign(t.bend) * lv() });
    else toks.push(t);
  });
  let tun = 0, open = 0, fixed = 0;
  for (const t of toks) {
    if (t.type === 'T') tun += t.len = t.fix || t.n * 125;
    else if (t.type === 'J') fixed += t.len = 40 + GAPS[t.n];
    else if (t.fix) fixed += t.len = t.fix;
    else open += t.len = t.n * 125;
  }
  const k = (tun * (1 - stage.tunnel) / stage.tunnel - fixed) / open;
  for (const t of toks) { if ((t.type === 'O' || t.type === 'H') && !t.fix) t.len *= k; t.len = Math.round(t.len / STEP) * STEP; }
  if (stage.boss) {
    toks.at(-1).len += 12 - toks.reduce((a, t) => a + t.len, 0) % 12;      // facets are 12 long, so start the lap on one
    const q = ['q', 'w', '', 'g'][stage.line], lap = [['T', 504, -2, ''], ['T', 504, 2, ''], ['O', 312, 0, ''], ['T', 372, -3, q], ['T', 372, 3, q], ['H', 240, 0, '']];
    for (const [type, len, b, shape] of [...lap, ...lap.slice(0, 3)]) toks.push({ type, kind: 'A', shape, n: 0, len, bend: Math.sign(b) * BEND[Math.abs(b)], climb: 0, fix: len, arena: 1 });
  }
  return toks;
}

export class Track {
  constructor(stage, calm) {
    this.stage = stage;
    const toks = this.toks = parse(stage);
    toks.push({ type: 'O', kind: '', shape: '', n: 5, len: 600, bend: 0, climb: 0, tail: 1 });
    let s = 0;
    for (const t of toks) { t.s = s; s += t.len; }
    const first = toks.find(t => t.arena); this.arena = first ? { a: first.s, seam: first.s + LAP + SEAM } : null;
    // Bridges: open runs become narrow spans, kept clear of the start, the finish and jump landings.
    this.bridges = [];
    toks.forEach((t, i) => {
      if (t.type !== 'O' || t.tail || t.s < 150 || t.kind === 'F' || t.kind === 'D' || t.arena) return;
      const a = t.s + (toks[i - 1].type === 'J' ? 72 : 12), b = t.s + t.len - (toks[i + 1].type === 'J' ? 48 : toks[i + 1].tail ? 90 : 12), l = this.bridges.at(-1);
      if (l && a - l.b < 30) l.b = b; else if (b - a >= 60) this.bridges.push({ a, b });
    });
    const n = this.n = s / STEP + 1;
    this.length = s - 600;             // finish line
    this.total = s;
    let bend = new Float32Array(n), pitch = new Float32Array(n), curl = new Float32Array(n), half = new Float32Array(n), full = new Float32Array(n), sq = new Float32Array(n), loop = new Float32Array(n), turn = new Float32Array(n), slide = new Float32Array(n);
    this.glass = new Uint8Array(n); this.busy = new Uint8Array(n); this.med = new Float32Array(n); this.rise = new Float32Array(n); this.forks = [];
    const dirs = rng(311 + stage.seed * 17); let lp = 0, tw = 0, sl = 0;
    const lift = this.lift = new Float32Array(n), solid = this.solid = new Uint8Array(n).fill(1);
    for (const t of toks) {
      const a = t.s / STEP, b = Math.min(n, a + t.len / STEP + 1);
      const [c, h] = t.type === 'T' ? [1, FULL * SHAPES[t.shape][0]] : t.type === 'H' ? [.55, 17] : [.25, 12];
      for (let i = a; i < b; i++) { bend[i] = t.bend; pitch[i] = t.kind === 'D' ? -.95 : t.climb * .36; curl[i] = c; half[i] = h; full[i] = t.type === 'T' ? 1 : c / R * h / Math.PI; sq[i] = t.type === 'T' ? SHAPES[t.shape][1] : 0; this.glass[i] = t.shape === 'g' && t.type === 'T' ? 1 : 0; if (t.kind) this.busy[i] = 1; }
      // Loops and corkscrews turn the whole road over; a loop also steps aside so it clears itself.
      const dir = t.kind === 'L' || t.kind === 'K' ? dirs() < .5 ? -1 : 1 : 0;
      for (let i = a; i < b; i++) { const x = clamp((i - a) / (b - 1 - a), 0, 1), e = x - Math.sin(x * 2 * Math.PI) / (2 * Math.PI) * (t.kind === 'L' ? .4 : 1); loop[i] = lp + (t.kind === 'L' ? e * 2 * Math.PI : 0); slide[i] = sl + (t.kind === 'L' ? x * x * (3 - 2 * x) * 26 * dir : 0); turn[i] = tw + (t.kind === 'K' ? e * 2 * Math.PI * dir : 0); }
      if (t.kind === 'L') { lp += 2 * Math.PI; sl += 26 * dir; } if (t.kind === 'K') tw += 2 * Math.PI * dir;
      if (t.kind === 'F') this.forks.push({ a: t.s, b: t.s + t.len, side: dirs() < .5 ? -1 : 1 });
      if (t.type === 'J') {
        const edge = a + 10;
        for (let i = a; i <= edge; i++) { const x = (i - a) / 10; lift[i] = 4.5 * x * x; }
        for (let i = edge + 1; i < b - 1; i++) solid[i] = 0;      // still road, but flown over: nothing is placed here
        t.edge = edge * STEP; t.land = (b - 1) * STEP;
      }
    }
    for (const g of this.bridges) for (let i = Math.ceil(g.a / STEP); i <= g.b / STEP; i++) { curl[i] = .05; half[i] = 9; full[i] = .05 / R * 9 / Math.PI; }
    this.bend = smooth(smooth(bend, 7), 7);
    this.pitch = smooth(smooth(pitch, 14), 14);
    this.curl = smooth(curl, 6); this.half = smooth(half, 6); this.sq = smooth(sq, 4);
    // Forks: the deck widens, then splits round a gap. The lane on `side` climbs away and holds the prizes.
    const ease = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
    for (const k of this.forks) for (let i = k.a / STEP; i <= k.b / STEP; i++) { const x = Math.min(i * STEP - k.a, k.b - i * STEP); this.half[i] = lerp(this.half[i], 20, ease(x / 70)); this.med[i] = 7 * ease((x - 44) / 60); this.rise[i] = 8 * ease((x - 60) / 70) * k.side; }
    // Curvature from the share of a full circle the section covers, so a bore stays closed while it changes size.
    if (calm) for (const a of [loop, slide, turn]) a.fill(0);      // reduced motion: same course, but the road stays upright
    const cover = smooth(full, 6); this.kk = new Float32Array(n); for (let i = 0; i < n; i++) this.kk[i] = cover[i] * Math.PI / this.half[i];
    this.P = new Float32Array(n * 3); this.F = new Float32Array(n * 3); this.Rt = new Float32Array(n * 3); this.U = new Float32Array(n * 3);
    let x = 0, y = 0, z = 0, yaw = 0;
    for (let i = 0; i < n; i++) {
      const p = this.pitch[i] + loop[i], cp = Math.cos(p), sp = Math.sin(p), sy = Math.sin(yaw), cy = Math.cos(yaw);
      const f = [cp * sy, sp, cp * cy], r = [-cy, 0, sy], u = [-sp * sy, cp, -sp * cy];
      const ro = clamp(this.bend[i] * 80, -.4, .4) * (1 - this.curl[i]) * 1.2 + turn[i], cr = Math.cos(ro), sr = Math.sin(ro);
      for (let j = 0; j < 3; j++) {
        this.F[i * 3 + j] = f[j];
        this.Rt[i * 3 + j] = r[j] * cr - u[j] * sr;
        this.U[i * 3 + j] = u[j] * cr + r[j] * sr;
      }
      // Corkscrews turn about the middle of the bore, not the road.
      const w = turn[i], ax = 6 * this.curl[i], o = i * 3;
      this.P.set([0, 1, 2].map(j => [x, y, z][j] + r[j] * slide[i] + (u[j] - u[j] * Math.cos(w) - r[j] * Math.sin(w)) * ax), o);
      x += f[0] * STEP; y += f[1] * STEP; z += f[2] * STEP; yaw -= this.bend[i] * STEP;
    }
    this.items();
  }

  scalar(s, o) {
    const q = clamp(s / STEP, 0, this.n - 1.001), i = q | 0, t = q - i;
    o.i = i; o.t = t;
    o.curl = lerp(this.curl[i], this.curl[i + 1], t); o.half = lerp(this.half[i], this.half[i + 1], t);
    o.bend = lerp(this.bend[i], this.bend[i + 1], t); o.k = lerp(this.kk[i], this.kk[i + 1], t); o.sq = lerp(this.sq[i], this.sq[i + 1], t); o.med = lerp(this.med[i], this.med[i + 1], t); o.rise = lerp(this.rise[i], this.rise[i + 1], t);
    o.solid = this.solid[i] && this.solid[i + 1];
    o.lift = o.solid ? lerp(this.lift[i], this.lift[i + 1], t) : 0;
    o.round = o.curl > .97;
    return o;
  }

  // World position (and optional surface normal / right / forward) at distance s, arc offset u, height h.
  place(s, u, h, pos, nor, right, fwd) {
    const f = this.scalar(s, this._f || (this._f = {})), a = f.i * 3, b = a + 3, t = f.t;
    const au = Math.abs(u), sg = u < 0 ? -1 : 1, flat = au < ROAD, e = (flat ? ROAD : au) * f.k;
    let tilt = slope(u, f.k), q = 1;
    if (f.sq > .001) {        // square bore: push each point out to a box, and stand the walls upright
      q = 1 + (1 / Math.max(Math.abs(Math.cos(e)), Math.abs(Math.sin(e))) - 1) * f.sq;
      const g = au * f.k * 180 / Math.PI, st = x => { x = clamp(x / 16 + .5, 0, 1); return x * x * (3 - 2 * x); }; tilt += ((st(g - 45) + st(g - 135)) * Math.PI / 2 * sg - tilt) * f.sq;
    }
    const sn = Math.sin(tilt), cs = Math.cos(tilt);
    let X = Math.sin(e) / f.k * q * (flat ? u / ROAD : sg), Y = (1 - Math.cos(e) * q) / f.k;
    if (f.med > 0) { const z = Math.min(1, au / f.med); X += sg * f.med * 1.2 * z; if (sg === Math.sign(f.rise)) Y += Math.abs(f.rise) * z; }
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
  axis(s) { const f = this.scalar(s, {}), c = Math.cos(ROAD * f.k); return (c + (1 - c) * f.sq) / f.k; }
  // Arc offset of mesh column w (0 to 16) on row i. Beside a fork's gap the columns are shared out between the two lanes.
  col(i, w) {
    const m = Math.abs(w - 8), sg = Math.sign(w - 8), h = this.half[i], d = this.med[i];
    if (d > 0) return m ? sg * (d + (h - d) * (m - 1) / 7) : 0;
    return sg * (m <= 2 ? m / 2 * ROAD : ROAD + (m - 2) / 6 * (h - ROAD));
  }
  // The star line, and the middle of a fork's lane.
  line(s) { const x = clamp(s / STEP, 0, this.n - 1.001), i = x | 0; return this.path[i] + (this.path[i + 1] - this.path[i]) * (x - i); }
  lane(f, side) { return side * (f.med + f.half) / 2; }
  fork(s) { return this.forks.find(k => s > k.a && s < k.b); }

  // How far back a wall or blade at (s, u) first comes into clear view: a straight line from the camera that stays inside the bore and above the road.
  sight(s, u, max = 420) {
    const v = () => ({ set(x, y, z) { this.x = x; this.y = y; this.z = z; } }), A = v(), B = v(), f = {}; this.place(s, u, 2, B); let d = 24;
    for (; d < max; d += 12) {
      if (s - d < 0) return max; this.place(s - d, this.path ? this.line(s - d) * .8 : 0, 3.2, A);
      for (let q = 6; q < d - 4; q += 6) {
        const t = q / d, o = this.scalar(s - d + q, f).i * 3, x = A.x + (B.x - A.x) * t - this.P[o], y = A.y + (B.y - A.y) * t - this.P[o + 1], z = A.z + (B.z - A.z) * t - this.P[o + 2];
        const X = x * this.Rt[o] + y * this.Rt[o + 1] + z * this.Rt[o + 2], Y = x * this.U[o] + y * this.U[o + 1] + z * this.U[o + 2], r = 1 / f.k;
        if (this.glass[f.i] || f.curl < .9 ? Y < -.2 && Math.abs(X) < f.half : X * X + (Y - r) ** 2 > (r * (f.sq > .5 ? 1.25 : 1)) ** 2) return d - 12;
      }
    }
    return max;
  }

  items() {
    const st = this.stage, rand = rng(7919 * (st.seed + 1)), f = {}, vref = 88 + st.i;
    const stars = [], pads = [], kicks = [], shutters = [], rotors = [], waves = [];
    // Things you hit must not sit where the surface is changing or missing.
    const clear = (s, r) => { for (let q = s - r; q <= s + r; q += STEP) { this.scalar(q, f); if (!f.solid || f.lift > 0) return false; } return s < this.length - 60; };
    const star = (s, u) => { if (clear(s, 6)) { this.scalar(s, f); if (f.med > 0 && Math.abs(u) < f.med + 1.8) return; stars.push({ s, u: f.round ? u : clamp(u, -f.half + 2, f.half - 2) }); } };
    // One smooth line for the whole stage: the fast line plus a slow weave, level through jumps, never drifting faster than DRIFT.
    const DRIFT = .13, n = this.n, want = new Float32Array(n), wr = rng(4021 + st.seed * 61); let ph = wr() * 6.28;
    for (let i = 0; i < n; i++) { this.scalar(i * STEP, f); ph += STEP / (f.round ? 100 : 88); want[i] = clamp(idealU(f, vref) + Math.sin(ph) * (f.round ? 7 : f.half * .42), 3 - f.half, f.half - 3); }
    for (const t of this.toks) if (t.type === 'J') for (let i = Math.max(0, (t.s - 70) / STEP | 0); i < Math.min(n, (t.land + 90) / STEP); i++) want[i] = 0;
    // Lead into the star lane of a fork.
    for (const k of this.forks) for (let i = Math.max(0, k.a / STEP - 8); i <= Math.min(n - 1, k.b / STEP + 22); i++) { this.scalar(i * STEP, f); want[i] = k.side * (f.med > 0 ? (f.med + f.half) / 2 : 8); }
    const A = this.arena, i0 = A ? A.a / STEP : n, lapN = LAP / STEP;
    if (A) for (let i = i0; i < n; i++) { this.scalar(i * STEP, f); want[i] = clamp(idealU(f, vref) + Math.sin((i - i0) / lapN * 8 * Math.PI) * (f.round ? 7 : f.half * .42), 3 - f.half, f.half - 3); }
    const w = Math.round(44 / STEP), fw = smooth(smooth(want, w), w), bw = fw.slice(), D = DRIFT * STEP;
    for (let i = 1; i < n; i++) fw[i] = clamp(fw[i], fw[i - 1] - D, fw[i - 1] + D);
    for (let i = n - 2; i >= 0; i--) bw[i] = clamp(bw[i], bw[i + 1] - D, bw[i + 1] + D);
    const path = this.path = smooth(smooth(fw.map((v, i) => (v + bw[i]) / 2), w), w), line = s => this.line(s);
    // Where a deck is narrower than the tunnel beside it, ease the line in early rather than at the join.
    { const lim = new Float32Array(n); for (let i = 0; i < n; i++) lim[i] = this.curl[i] > .97 ? 1e3 : this.half[i] - 3; for (let i = 1; i < n; i++) lim[i] = Math.min(lim[i], lim[i - 1] + .08 * STEP); for (let i = n - 2; i >= 0; i--) lim[i] = Math.min(lim[i], lim[i + 1] + .08 * STEP); const q = smooth(path.map((v, i) => clamp(v, -lim[i], lim[i])), 5); path.set(q); }
    if (A) for (let i = i0 + lapN + 50; i < n; i++) path[i] = path[i - lapN];
    for (const k of this.forks) for (let i = k.a / STEP; i <= k.b / STEP; i++) if (this.med[i] > 0) path[i] = k.side * Math.max(k.side * path[i], this.med[i] + 2.6);
    for (const t of this.toks) {
      if (t.tail) continue;
      if (t.kind === 'F') {        // every star is in the climbing lane, with a wall to shoot; every pad is in the other
        const side = this.forks.find(k => k.a === t.s).side;
        for (let s = t.s + 16; s < t.s + t.len - 10; s += s > t.s + 90 && s < t.s + t.len - 90 ? 8 : 13) { const n = stars.length; star(s, line(s)); if (stars.length > n && s > t.s + 90 && s < t.s + t.len - 90) stars[n].fork = 1; }
        for (const z of [.34, .5, .66]) { const s = t.s + t.len * z; this.scalar(s, f); pads.push({ s, u: this.lane(f, -side), fork: 1 }); }
        for (const [z, d] of [[.62, 1]]) { const s = t.s + t.len * z; this.scalar(s, f); shutters.push({ s, u: this.lane(f, side) + d * 3.2, hp: 1, fork: 1 }); }
        continue;
      }
      if (t.arena) { if (t.s < A.a + LAP) { for (let s = t.s + 24; s < t.s + t.len - 24; s += 13) if (s % 180 < 125) star(s, line(s)); if (t.type === 'T') pads.push({ s: t.s + 200, u: line(t.s + 200) }); } continue; }
      if (t.kind) { for (let s = t.s + 20; s < t.s + t.len - 10; s += 13) star(s, line(s)); pads.push({ s: t.s + 30, u: line(t.s + 30) }); continue; }
      if (t.type === 'J') {
        for (const du of [0]) pads.push({ s: Math.max(20, t.s - 34), u: du });
        for (let i = 0, a = t.land + reach(st).gap + 12; i < 5; i++) star(a + i * 12, line(a + i * 12));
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
        if (t.type === 'O' && straight && rand() < (st.twist === 'float' ? .9 : .5) && clear(s + 70, 50) && !this.toks.some(j => j.edge > s && j.edge < s + 330)) kicks.push({ s: s + 60, u: (rand() - .5) * 10 });
        s += 50 + rand() * 70;
      }
    }
    // Nothing to collect lies under a jump, or at a blade you must steer round.
    const air = this.air = this.toks.filter(t => t.type === 'J').map(t => ({ a: t.edge, b: t.land + reach(st).gap }));
    for (let i = kicks.length; i--;) if (air.some(z => kicks[i].s > z.a - 40 && kicks[i].s < z.b + 20) || kicks.some((o, j) => j < i && Math.abs(o.s - kicks[i].s) < reach(st).kick + 60)) kicks.splice(i, 1);
    for (const k of kicks) air.push({ a: k.s - 14, b: k.s + reach(st).kick });
    const drop = (list, z) => { for (let i = list.length; i--;) if (list[i].s > z.a - 4 && list[i].s < z.b + 6) list.splice(i, 1); };
    for (const z of air) { drop(stars, z); drop(pads, z); }
    { let e = -1e9; const q = stars.sort((a, b) => a.s - b.s).filter(o => { const ok = o.s - e > 7; if (ok) e = o.s; return ok; }); stars.splice(0, stars.length, ...q); }
    // The start of the next lap holds the same things as this one, so moving back a lap cannot be seen.
    if (A) for (const list of [stars, pads]) list.push(...list.filter(o => o.s >= A.a && o.s < A.a + LAP && o.s + LAP < this.length - 40).map(o => ({ ...o, s: o.s + LAP, u: line(o.s + LAP) })));
    // Hazards on their own cadence, nothing in the opening stretch.
    const last = this.length - (A ? this.length - A.a + 60 : 160);
    const near = (s, r) => { for (let q = s - r; q <= s + r; q += STEP * 3) if (this.busy[clamp(q / STEP | 0, 0, n - 1)]) return true; return false; };
    const clash = (s, r) => [...shutters, ...rotors, ...kicks].some(o => Math.abs(o.s - s) < r);
    // Every wall and blade must be in view for long enough to steer round it, even boosting in the ship you would have by then,
    // with room after the one before it and after a landing. If a spot fails, look a little further on.
    const V = this.vmax = (88 + st.i * 2.2) * 1.38, open = (s, u, time) => clear(s, 40) && !near(s, 40) && !clash(s, V * 1.4) && !air.some(z => s > z.a - 30 && s < z.b + V * .9) && this.sight(s, u) >= V * time;
    const find = (s, u, time) => { for (let k = 0; k < 14; k++) { const q = s + k * 12; if (q > last) break; this.scalar(q, f); let c = u(q); if (!f.round) c = clamp(c, 4 - f.half, f.half - 4); if (open(q, c, time)) return [q, c]; } return null; };
    const gap = 1.25 - st.i * .02, more = st.twist === 'walls' || st.goal === 'survive' ? 1.6 : 1;      // hazards close up steadily from course to course
    for (let s = 420; s < last; s += (100 + rand() * 70) * gap) {
      const a = rand(), r1 = rand() - .5, r2 = rand(), r3 = rand(); this.scalar(s, f);
      if (f.round && Math.abs(f.half - FULL) < .5 && f.sq < .01 && a < (st.rotor || 0) * .75) {
        const at = find(s, () => 0, 1.7); if (!at || !this.scalar(s = at[0], f).round || Math.abs(f.half - FULL) > .5 || f.sq > .01) continue;
        const n = st.i > 12 && rand() < .5 ? 2 : 1;
        drop(stars, { a: s - 46, b: s + 46 }); rotors.push({ s, n, arc: n === 2 ? 1.05 : 1.5 + st.i * .03, spd: (rand() < .5 ? -1 : 1) * (.5 + st.i * .035), ph: rand() * 6.28 });
      } else if (a > 1 - (st.shut || 0) * .5 * more ) {
        const at = find(s, () => idealU(f, vref) + r1 * 8, 1.3); if (!at) continue; s = at[0];
        shutters.push({ s, u: at[1], hp: 1 });
        if (st.i > 8 && r2 < .5) { const c = at[1] - r1 * 8 + (r3 < .5 ? -1 : 1) * 12; this.scalar(s, f); const u = f.round ? wrap(c, f.half) : clamp(c, 4 - f.half, f.half - 4); if (this.sight(s, u) >= V * 1.3) shutters.push({ s, u, hp: 1 }); }
      }
    }
    for (let s = 480; s < last; s += gap * (st.goal === 'survive' ? .7 : 1) * (330 + rand() * 160) / (Math.max(.4, st.drones) * (1 + st.i * .05))) {
      const kind = st.mix[rand() * st.mix.length | 0], big = st.i / 5 | 0, n = kind === 'd' ? 3 + (rand() * 3 | 0) + Math.min(2, big) : kind === 'w' ? 2 + big : kind === 'g' ? 1 + (st.i > 9 ? 1 : 0) + (st.i > 15 ? 1 : 0) : 1 + (st.i > 7 ? 1 : 0);      // groups grow from course 6 on
      const u0 = (rand() - .5) * 14, id = s;
      // Drifters fly in formation: a column, a vee, or a ring round the bore.
      const shape = kind === 'd' ? rand() * 3 | 0 : 3; this.scalar(s, f);
      for (let i = 0; i < n; i++) {
        const m = i - (n - 1) / 2;
        if (shape === 0) waves.push({ s: s + i * 11, u: u0, kind, w: id, o: i * 11 });
        else if (shape === 2 && f.round) waves.push({ s, u: wrap(u0 + i * 2 * f.half / n, f.half), kind, w: id, o: 0 });
        else waves.push({ s: s + Math.abs(m) * (shape === 3 ? 16 : 8), u: u0 + m * 5, kind, w: id, o: Math.abs(m) * (shape === 3 ? 16 : 8) });
      }
    }
    // Haulers: heavy enemy ships that block part of the road until you shoot them or steer round.
    const hr = rng(977 + st.seed * 53);
    for (let s = 620; s < last; s += (420 + hr() * 260) / (1 + st.i * .04)) {
      this.scalar(s, f); if (!f.solid || near(s, 30)) continue;
      const n = 1 + (hr() * Math.min(3, 1.6 + st.i * .12) | 0), sd = hr() < .5 ? -1 : 1, u0 = (hr() - .5) * 8;
      for (let i = 0; i < n; i++) waves.push({ s: s + i * 14, u: u0 + sd * (i - (n - 1) / 2) * 7.5, kind: 's', w: s, o: i * 14 });
    }
    if (st.goal === 'chase') waves.push({ s: 200, u: 0, kind: 'C' });
    if (st.boss) waves.push({ s: A.a + 160, u: 0, kind: 'B' });
    if (st.practice) {
      const T = this.toks.filter(t => t.type === 'T'); waves.length = shutters.length = kicks.length = 0;
      for (let i = 0; i < 3; i++) waves.push({ s: T[0].s + 210 + i * 14, u: 0, kind: 'd', w: 1, o: i * 14 }); for (let i = 0; i < 7; i++) waves.push({ s: T[2].s + 230 + (i % 3) * 12, u: (i - 3) * 4, kind: 'd', w: 2, o: (i % 3) * 12 });
      const J = this.toks.find(t => t.type === 'J'); this.tips = [[14, 'steer'], [T[0].s * .55, 'star'], [T[0].s + 20, 'fire'], [T[1].s + 10, 'wall'], [J.s - 210, 'jump'], [this.forks[0].a - 300, 'fork'], [T[2].s - 10, 'pulse']];
    }
    const by = (a, b) => a.s - b.s;
    shutters.forEach(o => { this.scalar(o.s, f); if (!f.round) o.u = clamp(o.u, -f.half + 4, f.half - 4); else o.u = wrap(o.u, f.half); o.c = o.u; o.ph = o.s * .37; if (st.twist === 'walls' && !o.fork) o.sway = f.round ? 4.5 : Math.max(0, Math.min(4.5, f.half - 5)); });
    pads.forEach(o => { this.scalar(o.s, f); o.u = clamp(o.u, -f.half + 3, f.half - 3); });
    Object.assign(this, { stars: stars.sort(by), pads: pads.sort(by), kicks: kicks.sort(by), shutters: shutters.sort(by), rotors: rotors.sort(by), waves: waves.sort(by) });
  }
}
export function wrap(u, h) { const w = 2 * h; return ((u + h) % w + w) % w - h; }
