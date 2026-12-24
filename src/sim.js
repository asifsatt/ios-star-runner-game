// Race simulation. Deterministic for a given input stream; emits events for sound and effects.
import { Track, rng, reach, LAP, wrap, idealU, slope, ROAD, FULL, R, GRAV } from './track.js';
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const DRONES = {
  d: { name: 'Drifter', hp: 1, speed: .45, size: 1.8, stars: 1 },
  w: { name: 'Weaver', hp: 2, speed: .55, size: 1.8, stars: 2 },
  g: { name: 'Gunner', hp: 3, speed: .5, size: 2, stars: 3 },
  r: { name: 'Rammer', hp: 2, speed: -.2, size: 1.8, stars: 2 },
  s: { name: 'Hauler', hp: 3, speed: .3, size: 2.5, stars: 2 },
  m: { name: 'Boulder', hp: 2, speed: 0, size: 2.3, stars: 1 },
  p: { name: 'Pod', hp: 5, speed: 0, size: 1.7, stars: 1 },
  C: { name: 'Raider', hp: 36, speed: .9, size: 2.6, stars: 120 },
  B: { name: 'Warden', hp: 34, speed: 1, size: 3.6, stars: 40 },
};
// How enemy ships fly: they close at `close`, hold `hold` metres ahead for `stay` seconds so you can shoot, then break away or, if `drop` is set, fall back at you that fast.
export const FLY = { d: { hold: 42, stay: 5 }, w: { hold: 46, stay: 5.5 }, g: { hold: 46, stay: 7 }, s: { hold: 40, stay: 3, drop: 14 }, r: { hold: 78, stay: 1, drop: 30 } }, CLOSE = 55;
export const PUSH = 72, TOUCH = 3.1;      // the most a bend can throw you sideways (always less than the thrusters), and how close counts as touching a star
export const refSpeed = i => 84 + i * 1.8;

export const WARDEN = [100, 145, 220, 260];
export const FIELD = 6, CHAIN = [20, 50, 100];          // ships in a rival race; stars in a row for x2, x3 and x4
// Where each Warden can be hurt, and how much of a shot gets through there and elsewhere.
export function guard(e, u, race) {
  if (e.type === 1) return Math.abs(u - e.u - e.side * 3.1) < 2.1 ? 1.7 : .5;
  if (e.type === 2) return race.enemies.some(o => o.kind === 'p' && !o.dead) ? .15 : 1.4;
  return e.open > 0 ? 1.9 : .45;
}
export const CONVERGE = 60;
// Where a shot is heading: twin beams steer by the line between them, so the pair stays together.
const aim = b => b.off ? b.u - b.off * Math.max(0, 1 - b.d / CONVERGE) : b.u;

export class Race {
  constructor(stage, stats) {
    this.stage = stage; this.st = stats; this.track = new Track(stage, stats.calm); this.calm = !!stats.calm; this.tip = 0;
    // `help` is 0 to 3: more time and shields after failed tries. `lane` is only used by the autopilot.
    const help = this.help = stats.help || 0, goal = this.goal = stage.goal || 'race', tw = this.twist = stage.twist || '';
    if (tw === 'surge') stats = this.st = { ...stats, speed: stats.speed * 1.12 };
    const bonus = goal === 'survive' ? 2 : goal === 'boss' ? 1 : 0; stats = this.st = { ...stats, shield: stats.shield + bonus + (goal === 'race' || goal === 'stars' ? 0 : help) };
    this.timed = goal === 'race' || goal === 'stars' || goal === 'boss';
    this.limit = Math.round((this.track.arena?.a ?? this.track.length) / (refSpeed(stage.i) * (tw === 'surge' ? 1.1 : 1)) * (1.03 - stage.i * .0095 + help * .06)) + 4;
    this.need = goal === 'stars' ? Math.round(this.track.stars.length * (.44 + stage.i * .005 - help * .08)) : 0;
    this.rand = rng(613 + (stage.seed ?? 0) * 7); this.rec = []; this.recT = 0; this.chain = 0; this.best = 0; this.si = 0; this.score = 0; this.repairs = 0; this.why = ''; this.gust = 0;
    this.mines = []; this.beam = null; this.drop = {}; this.rock = 5; this.rivals = [];
    const base = refSpeed(stage.i) * (tw === 'surge' ? 1.1 : 1);
    if (goal === 'rivals') for (let i = 0; i < FIELD - 1; i++) this.rivals.push({ i, s: 20 + i * 7, u: [-6, 6, -3, 3, 0][i], v: 40, h: 0, off: [-5, 5, -2.5, 2.5, 0][i], side: i % 2 ? 1 : -1, pace: base * (1.2 + stage.i * .004 - i * .045 - help * .03), slow: 0, stun: 0, bump: 0 });
    this.time = this.limit; this.clock = 0; this.state = 'count'; this.count = 2.4;
    this.p = { s: 12, u: 0, v: 0, uv: 0, h: 0, vh: 0, air: false, shield: stats.shield, boost: 0, inv: 0, dead: 0, cd: 0, pulse: 0, steer: 0, line: 0 }; this.p.shield = stats.shield;
    const t = this.track;
    this.stars = t.stars.map(o => ({ ...o, got: false })); this.shutters = t.shutters.map(o => ({ ...o }));
    this.enemies = []; this.shots = []; this.bolts = [];
    this.wi = 0; this.gotStars = 0; this.kills = 0; this.falls = 0; this.hits = 0; this.bonus = 0; this.boss = null;
    this.ev = []; this.f = {}; this.g = {}; this.gun = 0;
  }
  emit(t, o) { this.ev.push({ t, ...o }); }
  du(a, b, f) { return f.round ? wrap(a - b, f.half) : a - b; }
  fail(why) { this.state = 'fail'; this.why = why; this.emit('fail'); }
  get place() { return 1 + this.rivals.filter(r => r.s > this.p.s).length; }
  get mult() { return 1 + CHAIN.filter(n => this.chain >= n).length; }
  // Leaves a ramp of slope k. The arc is fixed as you go: as long as your speed and wings earn, but never past `max` metres.
  launch(k, max) {
    const { p } = this, g = 42 * (1 - this.st.glide) * (this.twist === 'float' ? .62 : 1), vh = p.v * k;
    p.vh = vh; p.arc = { s: p.s, h: p.h, k, L: Math.min(max || 1e9, p.v * (vh + Math.sqrt(vh * vh + 2 * g * p.h)) / g) };
  }
  hole(s, u) { for (const h of this.track.holes) if (s > h.a && s < h.b && u * h.side > .2 && this.clock - (this.drop[h.a] ?? 1e9) > .35) return h; return null; }

  step(dt, inp) {
    const { p, st, track } = this, f = track.scalar(p.s, this.f);
    if (this.state === 'count') {
      const c = Math.ceil(this.count / .8); this.count -= dt;
      if (this.count <= 0) { this.state = 'race'; p.v = 40; this.emit('go'); } else if (Math.ceil(this.count / .8) !== c) this.emit('tick');
      return;
    }
    if (this.state !== 'race') { p.v += ((this.state === 'done' ? st.speed : 0) - p.v) * dt * 1.2; p.s = Math.min(p.s + p.v * dt, track.total - 60); p.h += (0 - p.h) * dt * 5; return; }
    this.clock += dt; const before = this.time; if (this.timed && !this.boss) this.time -= dt;
    if (!this.boss && (this.recT -= dt) <= 0) { this.recT += .2; this.rec.push([p.s, p.u, p.h]); }
    if (this.timed && !this.boss && this.time < 10 && Math.ceil(this.time) !== Math.ceil(before)) this.emit('low');
    if (this.time <= 0) { this.time = 0; this.fail('time'); return; }
    p.inv = Math.max(0, p.inv - dt); p.boost = Math.max(0, p.boost - dt); p.cd -= dt;

    if (p.dead > 0) {
      p.dead -= dt; p.v *= Math.exp(-3 * dt);
      if (p.dead <= 0) this.respawn();
      this.world(dt); return;
    }

    // Speed: base cap, boost, and a bonus for holding the fast line through bends.
    const ideal = idealU(f, p.v), bending = Math.abs(f.bend) > .0012;
    p.line = bending && !p.air ? clamp(1 - Math.abs(this.du(p.u, ideal, f)) / 11, 0, 1) : 0;
    let cap = st.speed * (bending ? .93 + .13 * p.line : 1) * (track.pitch[f.i] < -.5 ? 1.25 : 1);      // long drops run fast
    if (p.boost > 0) cap *= 1.38;
    p.v += (cap - p.v) * dt * (p.v < cap ? (p.boost > 0 ? 3 : .9) : .8);

    // Sideways: thrusters, the push of the bend, and gravity pulling back to the floor.
    const steer = p.steer += (clamp(inp.steer, -1, 1) - p.steer) * Math.min(1, dt * 14);
    const ang = slope(p.u, f.k);
    let a = steer * 132 * st.grip * (p.air ? .6 : 1) * (this.twist === 'ice' ? .68 : 1) - p.uv * (this.twist === 'ice' ? 2.1 : 3.6);
    // Crosswind: slow, readable gusts on anything without a roof.
    this.gust = this.twist === 'wind' && f.curl < .8 ? Math.sin(this.clock * .8 + this.track.length) * (20 + this.stage.i * .8) : 0; a += this.gust;
    if (!p.air) a += -clamp(f.bend * p.v * p.v, -PUSH, PUSH) * (f.curl > .4 ? Math.cos(ang) : .35) - GRAV * Math.sin(ang);
    p.uv += a * dt; p.u += p.uv * dt;
    if (f.round) p.u = wrap(p.u, f.half);
    else {
      if (f.med > .3 && Math.abs(p.u) < f.med + 1.4) { const sg = p.u < 0 ? -1 : 1; p.u = sg * Math.min(f.med + 1.4, Math.abs(p.u) + 60 * dt); if (p.uv * sg < 0) p.uv *= -.2; }
      const m = f.half - 1.3;
      if (Math.abs(p.u) > m) {
        const o = Math.abs(p.u) - m, sg = Math.sign(p.u);
        p.u -= sg * Math.min(o, Math.max(.3, o * 10) * dt * 6 + o * .2); if (p.uv * sg > 0) p.uv *= -.25;
        if (!p.air && f.curl < .9) { p.v -= p.v * .35 * dt; this.emit('scrape', {}); }
      }
    }

    const s0 = p.s; p.s += p.v * dt;
    while (track.tips && track.tips[this.tip]?.[0] < p.s) { const id = track.tips[this.tip++][1]; if (id === 'pulse') p.pulse = 1; this.emit('tip', { id }); }
    for (const h of track.holes) if (this.drop[h.a] === undefined && p.s > h.a - 130 && p.s < h.b) { this.drop[h.a] = this.clock; this.emit('crack'); }
    for (const k of track.forks) if (s0 <= k.a - 300 && p.s > k.a - 300) this.emit('fork', { side: k.side });
    const g = track.scalar(p.s, this.g);
    // Height
    if (!p.air) {
      if (this.hole(p.s, p.u)) { p.air = true; p.arc = null; p.vh = -4; p.h = 0; p.sank = true; }
      else if (!g.solid) { p.air = true; p.h = 4.5; this.launch(.21, track.air.find(z => p.s < z.b && p.s >= z.a - 8)?.b - p.s); this.emit('jump'); }
      else {
        p.h = g.lift;
        for (const k of track.kicks) if (k.s > s0 - 14 && k.s - 14 < p.s && Math.abs(this.du(p.u, k.u, g)) < 3.4) {
          const x = (p.s - (k.s - 14)) / 14;
          if (x >= 1 && s0 < k.s) { p.air = true; p.h = 2.2; this.launch(.17, reach(this.stage).kick - (p.s - k.s)); this.emit('jump'); } else if (x > 0 && x < 1) p.h = x * 2.2;
        }
      }
    } else {
      if (p.arc) { const { s, h, k, L } = p.arc, d = p.s - s, b = (h + k * L) / (L * L); p.h = h + k * d - b * d * d; p.vh = (k - 2 * b * d) * p.v; }
      else { p.vh -= 42 * (1 - st.glide) * dt; p.h += p.vh * dt; }
      const hole = this.hole(p.s, p.u), floor = g.solid && !hole;
      if (floor && p.h <= g.lift && p.h > (p.sank ? -1.6 : -2.6)) { p.air = false; p.sank = false; p.h = g.lift; p.vh = 0; this.emit('land'); }
      else if (p.h < -9 || (floor && p.h <= (p.sank ? -1.6 : -2.6))) { this.falls++; p.dead = 1; p.fell = true; p.hole = p.sank; this.chain = 0; this.emit('fall', { hole: p.sank, s: p.s }); if (this.goal === 'survive' && --p.shield <= 0) this.fail('wreck'); return; }
    }
    if (this.beat > 0 && (this.beat -= dt) <= 0) { this.state = 'done'; this.emit('done'); return; }
    if (p.s >= track.length) {
      if (this.need && this.gotStars < this.need) return this.fail('stars');
      if (this.rivals.length && this.place > 3) { this.placed = this.place; return this.fail('place'); }
      if (this.goal === 'chase') return this.fail('away');
      this.placed = this.place; this.state = 'done'; this.emit('done'); return;
    }

    // Pickups
    if (p.h < 1.6 + g.lift) {
      for (const o of this.stars) if (!o.got && o.s > s0 - 1.5 && o.s <= p.s + 1.5 && Math.abs(this.du(p.u, o.u, g)) < TOUCH) {
        o.got = true; this.gotStars++; const m = this.mult; this.chain++; this.best = Math.max(this.best, this.chain); this.score += this.mult + (o.fork ? 1 : 0); if (this.mult > m) this.emit('chain', { n: this.mult });
        if ((this.goal === 'survive' && this.chain % 30 === 0 || this.boss && this.chain % 20 === 0) && p.shield < st.shield) { p.shield++; this.repairs++; this.emit('mend'); }
        p.pulse = Math.min(1, p.pulse + .035 * st.charge); this.emit('star', { s: o.s, u: o.u });
      }
      for (const o of track.pads) if (o.s + 6 > s0 && o.s - 6 <= p.s && Math.abs(this.du(p.u, o.u, g)) < 3.6) {
        if (p.boost < st.boost - .3) this.emit('boost'); p.boost = st.boost;
      }
    }
    // A star left behind breaks the chain, unless it was in the other lane of a fork or passed under a jump.
    while (this.si < this.stars.length && this.stars[this.si].s < p.s - 2) { const o = this.stars[this.si++]; if (!o.got && !track.fork(o.s + 40) && !track.fork(o.s) && this.chain && !p.air && p.dead <= 0 && !(track.scalar(o.s, this.h ||= {}).med > .3 && o.u * p.u < 0)) { if (this.chain >= CHAIN[0]) this.emit('drop'); this.chain = 0; } }
    for (const o of this.shutters) if (o.sway) o.u = o.c + Math.sin(this.clock * 1.1 + o.ph) * o.sway;
    for (const o of this.shutters) if (o.hp > 0 && o.s > s0 && o.s <= p.s + 1.5 && Math.abs(this.du(p.u, o.u, g)) < 4.6 && p.h < 3) { o.hp = 0; this.emit('boom', { s: o.s, u: o.u, big: 0 }); this.hurt(); }
    for (const o of track.rotors) if (o.s > s0 && o.s <= p.s && this.blocked(o, p.u)) this.hurt();

    // Weapons
    const W = st.weapon || 'laser', mid = { s: p.s + 3, u: p.u, h: p.h + .8, d: 0, pierce: st.pierce };
    p.heat = W === 'lance' ? inp.fire ? Math.min(1, (p.heat || 0) + dt * st.rate) : Math.max(0, (p.heat || 0) - dt * .6) : 0;
    if (inp.fire && W !== 'laser' && (W === 'lance' ? p.heat >= 1 : p.cd <= 0)) {
      p.cd = 1 / st.rate; p.heat = 0;
      if (W === 'scatter') for (let i = -2; i <= 2; i++) this.shots.push({ ...mid, u: p.u + i * .5, uv: i * 11, life: .3, dmg: st.dmg / 5, w: .8 });
      if (W === 'lance') this.shots.push({ ...mid, life: .7, dmg: st.dmg, pierce: true, w: 2.6 });
      if (W === 'mine') this.shots.push({ ...mid, h: .6, life: 1, dmg: st.dmg, mine: true, pierce: false, splash: st.pierce ? 9 : 7 });
      if (st.fan && W !== 'scatter') for (const d of [-1, 1]) this.shots.push({ s: p.s + 3, u: p.u + d, uv: d * 16, h: p.h + .8, life: .45, dmg: st.dmg * .2 });
      this.emit('shot', { w: W });
    }
    if (inp.fire && W === 'laser' && p.cd <= 0) {
      p.cd = 1 / st.rate;
      // Twin lasers: one from each gun, meeting CONVERGE units ahead. `off` is the gun's side of the aim line.
      for (const d of [-1, 1]) this.shots.push({ s: p.s + 3, u: p.u + d * st.muzzle, off: d * st.muzzle, d: 0, h: p.h + .8, life: .55, dmg: st.dmg / 2, pierce: st.pierce });
      if (st.fan) for (const d of [-1, 1]) this.shots.push({ s: p.s + 3, u: p.u + d, uv: d * 16, h: p.h + .8, life: .45, dmg: st.dmg * .4 });
      this.emit('shot');
    }
    p.sk = (p.sk || 0) - dt;
    if (st.seek && inp.fire && p.sk <= 0) {
      const near = this.enemies.filter(e => !e.dead && e.s > p.s + 8 && e.s < p.s + 130).sort((a, b) => a.s - b.s);
      if (near.length) { p.sk = st.seekCd; for (let i = 0; i < st.seek; i++) this.shots.push({ s: p.s + 2, u: p.u + (i - (st.seek - 1) / 2) * 2.4, h: p.h + 1, life: 1.3, dmg: 1.6, tgt: near[i % near.length] }); this.emit('seek'); }
    }
    if (inp.pulse && p.pulse >= 1) {
      p.pulse = 0; this.emit('pulse'); this.bolts.length = 0;
      for (const e of this.enemies) if (e.s > p.s - 10 && e.s < p.s + st.reach + 60) this.damage(e, 14);
      for (const o of this.shutters) if (o.hp > 0 && o.s > p.s && o.s < p.s + st.reach) { o.hp = 0; this.emit('boom', { s: o.s, u: o.u, big: 0 }); }
    }
    for (const m of this.mines) if (!m.gone && m.s > s0 - 1 && m.s <= p.s + 1.2 && p.h < 1.4 && Math.abs(this.du(p.u, m.u, g)) < 2.4) { m.gone = true; this.hurt(); }
    this.world(dt);
    if (track.arena && p.s > track.arena.seam) this.lap();
  }
  // Moves everything back one lap of the boss arena and lays its stars again.
  lap() {
    const { p, track } = this; this.laps = (this.laps || 0) + 1; p.s -= LAP;
    for (const l of [this.enemies, this.shots, this.bolts, this.mines]) for (const o of l) o.s -= LAP;
    for (const o of this.stars) if (o.s >= track.arena.a && (o.s < p.s - 30 || o.s > p.s)) o.got = false;
    this.si = this.stars.findIndex(o => o.s > p.s - 2); this.emit('lap');
  }

  blocked(o, u) {
    const seg = 2 * Math.PI / o.n, e = ROAD / R, at = Math.abs(u) < ROAD ? Math.atan(u / ROAD * Math.tan(e)) : u / R, a = ((at - (o.ph + o.spd * this.clock)) % seg + seg) % seg;
    return a < o.arc;
  }
  respawn() {
    const { p, track } = this;
    if (p.fell) { for (const t of track.toks) if (t.type === 'J' && t.edge <= p.s + 60 && t.land > p.s - 20) p.s = t.land + 12; for (const h of track.holes) if (p.s > h.a - 20 && p.s < h.b + 4) p.s = h.b + 6; }
    const f = track.scalar(p.s, {}), k = track.fork(p.s);
    Object.assign(p, { u: k && f.med > .3 ? track.lane(f, p.u < 0 ? -1 : 1) : 0, sank: false, uv: 0, h: 0, vh: 0, air: false, v: 48, inv: 2.2, dead: 0, fell: false, shield: p.shield > 0 ? p.shield : this.st.shield });
    this.emit('respawn');
  }
  hurt() {
    const { p } = this; if (p.inv > 0 || p.dead > 0) return;
    this.hits++; this.chain = 0; p.shield--; p.inv = 1.6; p.v *= .62; p.boost = 0; this.emit('hurt');
    if (p.shield <= 0) { p.dead = 1.6; this.emit('wreck'); if (this.goal === 'survive' || this.boss) this.fail('wreck'); }
  }
  damage(e, d, u) {
    if (e.dead || e.flee > 0) return; if (e.kind === 'B') { const m = u === undefined ? 1 : guard(e, u, this); d *= m; e.weak = m > 1; } e.hp -= d; e.flash = .1;
    // The raider breaks away twice before it can be brought down.
    if (e.kind === 'C' && e.lives && e.hp <= e.max * e.lives / 3) { e.hp = e.max * e.lives / 3; e.lives--; e.flee = 4 - this.help * .8; this.mines.length = 0; this.emit('flee', { s: e.s, u: e.u }); return; }
    if (e.hp <= 0) {
      e.dead = true; const k = DRONES[e.kind]; this.kills++; this.bonus += k.stars; this.p.pulse = Math.min(1, this.p.pulse + .07 * this.st.charge);
      this.emit('boom', { s: e.s, u: e.u, big: 'BC'.includes(e.kind) ? 2 : 1, stars: k.stars });
      if (e.kind === 'B') { this.bolts.length = this.mines.length = 0; this.beam = null; this.beat = 2.6; this.fight = e.t; this.p.inv = 9; for (const o of this.enemies) if (o.kind === 'p') o.dead = true; this.emit('boss'); }
      if (e.kind === 'C') { this.mines.length = 0; this.caught = this.p.s / this.track.length; this.state = 'done'; this.emit('caught'); this.emit('done'); }
    } else this.emit('hit', { s: e.s, u: e.u });
  }

  world(dt) {
    const { p, track, st } = this, f = this.g, w = track.waves;
    while (this.wi < w.length && w[this.wi].s < p.s + 340) {
      const q = w[this.wi], k = DRONES[q.kind], big = 'BC'.includes(q.kind);
      // Ships hold ahead of you, so at most three groups fly at once. A group with no room waits a while, then is dropped.
      if (!big && new Set(this.enemies.filter(e => e.w !== undefined && e.w !== q.w && !e.off).map(e => e.w)).size >= 3) { if (q.s < p.s - 200 || w.some(x => x.kind === 'B' && x.s < p.s + 340)) { this.wi++; continue; } break; }
      this.wi++;
      const hp = (q.kind === 'B' ? WARDEN[this.stage.line] : q.kind === 'C' ? k.hp + this.stage.i * 10 : k.hp) * ('BC'.includes(q.kind) ? 1 - this.help * .12 : 1);
      const e = { ...q, s: big ? q.s : Math.max(q.s, p.s + 290 + (q.o || 0)), u0: q.u, hp, max: hp, t: 0, cd: 1.2, flash: 0, h: 1.3 };
      if (q.kind === 'C') { this.raider = e; e.cd = 3; e.lives = 2; }
      if (q.kind === 'B') { this.boss = e; e.type = this.stage.line; e.side = 1; e.open = 0; e.h = 3; for (const o of this.enemies) o.off = true; p.shield = st.shield; this.emit('warn'); }
      this.enemies.push(e);
    }
    if (this.twist === 'meteors' && !this.boss && p.s < track.length - 260 && (this.rock -= dt) <= 0) {
      this.rock = 1.5 + this.rand() * 1.6 - this.stage.i * .03; const s = p.s + p.v * 2.4 + this.rand() * 30; track.scalar(s, f);
      if (!f.round && f.solid && f.lift < .1 && f.curl < .8) { const m = f.half - 3; this.enemies.push({ kind: 'm', s, u: clamp(p.u + (this.rand() - .5) * 14, -m, m), hp: DRONES.m.hp, max: 2, t: 0, cd: 0, flash: 0, h: 46 }); }
    }
    this.field(dt);
    const queue = [...new Set(this.enemies.filter(e => e.w !== undefined && !e.off && !e.dead).map(e => e.w))];
    for (const e of this.enemies) {
      if (e.dead) continue;
      if (e.kind === 'm') { if (e.h > 1.2 && (e.h -= 46 * dt) <= 1.2) { e.h = 1.2; this.emit('thud', { s: e.s, u: e.u }); } }
      if (e.kind === 'p') { const b = this.boss; e.t += dt; e.flash -= dt; const w = b.t * 1.6 + e.k * 2.094; e.s = b.s - 3; e.u = b.u + Math.cos(w) * 6; e.h = 3 + Math.sin(w) * 1.8; continue; }
      if (e.kind === 'B') { this.warden(e, dt, f); continue; }
      track.scalar(e.s, f); e.t += dt; e.flash -= dt;
      const k = DRONES[e.kind], ds = e.s - p.s;
      let v = k.speed * st.speed; const fly = FLY[e.kind];
      if (fly) {
        const at = Math.max(0, queue.indexOf(e.w)), hold = fly.hold + (e.o || 0) * .8 + at * 26 - (p.boost > 0 ? 8 : 0);
        if (!at && ds < hold + 12 && p.dead <= 0) e.eng = (e.eng || 0) + dt;
        if (e.eng > fly.stay && !fly.drop) e.off = true;
        v = e.off ? p.v + 75 : e.eng > fly.stay && p.dead <= 0 ? p.v - fly.drop : Math.max(0, p.v + clamp((hold - ds) * .9, -CLOSE, 40));
        if (e.off && ds > 240) e.gone = true;
      }
      if (e.kind === 'C') {
        // The raider runs a little slower than you until you are on its tail, then matches you and drops mines.
        e.flee = Math.max(0, (e.flee || 0) - dt); if (e.flee) v = p.v + 70; else if (ds < 55) v = p.v + (46 - ds) * 1.5; else v = Math.min(k.speed * st.speed, p.v - 18); const want = track.line(e.s) + Math.sin(e.t * .9) * 4.5; e.u += clamp(this.du(want, e.u, f), -1, 1) * 9 * dt;
        e.cd -= dt; if (ds < 70 && e.cd <= 0 && f.solid) { e.cd = 2.2 - this.stage.i * .05; this.mines.push({ s: e.s - 2, u: e.u, t: 0 }); this.emit('bolt'); }
        e.h = f.solid ? 1.3 + f.lift : 5; if (e.s > track.length) { this.fail('away'); return; }
      }
      if (e.kind === 'w') e.u = e.u0 + Math.sin(e.t * 2) * 7;
      if (e.kind === 'r' && ds > 14) e.u += clamp(this.du(p.u, e.u, f), -1, 1) * 5 * dt;
      if (e.kind === 'g' && ds < 64 && !e.off) {
        e.u += clamp(this.du(p.u, e.u, f), -1, 1) * 6 * dt; e.cd -= dt;
        if (e.cd <= 0 && p.dead <= 0) { e.cd = 1.7; this.volley(e, 1, f); }
      }
      e.s += v * dt;
      if (!f.round) e.u = clamp(e.u, -f.half + 2, f.half - 2); else e.u = wrap(e.u, f.half);
      if (f.med > 1 && Math.abs(e.u) < f.med + 2) e.u += (e.u < 0 ? -1 : 1) * 30 * dt;
      if (Math.abs(e.s - p.s) < 2.8 && Math.abs(this.du(p.u, e.u, f)) < k.size + .9 && Math.abs(p.h - e.h + 1.2) < 2.6 && p.inv <= 0 && p.dead <= 0) { this.damage(e, 6); this.hurt(); }
      if (e.kind !== 'C' && (e.s < p.s - 25 || e.s > p.s + 520)) e.gone = true;
    }
    for (const b of this.shots) {
      const s0 = b.s; b.s += (p.v + (b.tgt ? 120 : b.mine ? 150 : 230)) * dt; b.life -= dt; track.scalar(b.s, f);
      let best = null, bd = 6.5;
      for (const e of this.enemies) if (!e.dead && e.s > s0 - 2) { const d = Math.abs(this.du(e.u, aim(b), f)); if (d < bd && e.s < b.s + 90) { bd = d; best = e; } }
      if (b.tgt) { if (b.tgt.dead || b.tgt.gone) b.tgt = null; else best = b.tgt; }
      if (b.uv) b.u += b.uv * dt;
      if (best && best.type !== 1) b.u += clamp(this.du(best.u, aim(b), f), -1, 1) * (b.tgt ? 75 : b.uv ? 0 : 26) * dt;
      b.h += ((best ? best.h : 1) - b.h) * dt * 6;
      if (b.off) { const gap = q => b.off * Math.max(0, 1 - q / CONVERGE), was = gap(b.d); b.d += 230 * dt; b.u += gap(b.d) - was; }
      if (f.round) b.u = wrap(b.u, f.half);
      for (const r of this.rivals) if (b.life > 0 && r.s > s0 - 2 && r.s < b.s + 2 && Math.abs(this.du(r.u, b.u, f)) < 2.4) { r.stun = Math.min(1.6, r.stun + b.dmg * .5); r.flash = .1; b.life = 0; this.emit('hit', { s: r.s, u: r.u }); }
      if (b.life > 0) for (const e of this.enemies) if (!e.dead && e !== b.last && e.s > s0 - 2 && e.s < b.s + 2 && Math.abs(this.du(e.u, b.u, f)) < DRONES[e.kind].size + .5) { this.damage(e, b.dmg, b.u); b.last = e; if (b.splash) { this.emit('blast', { s: b.s, u: b.u }); for (const o of this.enemies) if (o !== e && !o.dead && Math.abs(o.s - b.s) < b.splash * 1.5 && Math.abs(this.du(o.u, b.u, f)) < b.splash) this.damage(o, b.dmg * .7, o.u); } if (!b.pierce) { b.life = 0; break; } }
      if (b.life > 0) for (const o of this.shutters) if (o.hp > 0 && o.s > s0 && o.s <= b.s && Math.abs(this.du(o.u, b.u, f)) < 4) {
        o.hp -= b.dmg; b.life = 0; o.flash = this.clock;
        if (o.hp <= 0) { this.emit('boom', { s: o.s, u: o.u, big: 0 }); } else this.emit('hit', { s: o.s, u: o.u }); break;
      }
      if (b.life > 0) for (const o of track.rotors) if (o.s > s0 && o.s <= b.s && this.blocked(o, b.u)) b.life = 0;
    }
    for (const b of this.bolts) {
      b.t += dt; b.s += (p.v - 46) * dt; b.u += b.uv * dt * .95; track.scalar(b.s, f);
      if (f.round) b.u = wrap(b.u, f.half);
      if (Math.abs(b.s - p.s) < 1.8 && Math.abs(this.du(p.u, b.u, f)) < 1.7 && p.h < 2.4 && p.dead <= 0) { b.t = 9; this.hurt(); }
      if (b.s < p.s - 12 || b.t > 4) b.gone = true;
    }
    this.enemies = this.enemies.filter(e => !e.dead && !e.gone);
    this.shots = this.shots.filter(b => b.life > 0); this.bolts = this.bolts.filter(b => !b.gone);
    for (const m of this.mines) { m.t += dt; m.s += Math.max(0, p.v - 36) * dt; }      // they skid along, so there is time to steer
    if (this.mines.length) this.mines = this.mines.filter(m => !m.gone && m.s > p.s - 12);
  }
  volley(e, n, f, gap = 7.5) { const { p } = this; for (let i = 0; i < n; i++) this.bolts.push({ s: e.s - 2, u: e.u, uv: this.du(p.u, e.u, f) + (i - (n - 1) / 2) * gap, h: 1, t: 0 }); this.emit('bolt'); }

  // The four Wardens. Each holds station ahead, and each is hurt in a different way (see guard).
  warden(e, dt, f) {
    const { p } = this, ds = e.s - p.s, near = ds < 62; e.t += dt; e.flash -= dt; let v = .45 * this.st.speed;
    if (near) {
      v = p.v + (46 - ds) * 1.6; e.eng = (e.eng || 0) + dt; e.cd -= dt; e.open -= dt;
      e.u += (clamp(this.du(p.u, e.u, f), -1, 1) * 7 + Math.cos(e.t * 1.3) * (e.type === 1 ? 7 : 12)) * dt;
      const live = p.dead <= 0;
      if (e.type === 0) {                 // Rime: opens its eye, fires three, then shuts
        if (e.cd < .7 && !e.aim) { e.aim = true; e.open = 1.7; } if (e.cd <= 0) { e.cd = 2.3; e.aim = false; if (live) this.volley(e, 3, f); }
      } else if (e.type === 1) {          // Slag: lays burning slag, vents swap sides
        if ((e.swap = (e.swap ?? 2.6) - dt) <= 0) { e.swap = 2.6; e.side = -e.side; } e.open = 1;
        if (e.cd <= 0) { e.cd = 1.7; if (live && f.solid) { for (const d of [-6.5, 6.5]) this.mines.push({ s: e.s - 2, u: f.round ? wrap(e.u + d, f.half) : clamp(e.u + d, 2 - f.half, f.half - 2), t: 0 }); this.emit('bolt'); } }
      } else if (e.type === 2) {          // Polyp: three pods shield it, and it grows them back
        const pods = this.enemies.filter(o => o.kind === 'p' && !o.dead).length;
        if (!pods && (e.grow = (e.grow ?? 0) - dt) <= 0) { e.grow = 6.5; for (let k = 0; k < 3; k++) this.enemies.push({ kind: 'p', k, s: e.s, u: e.u, hp: DRONES.p.hp, max: 5, t: 0, cd: 0, flash: 0, h: 2 }); }
        e.open = pods ? 0 : 1; if (e.cd <= 0) { e.cd = 1.8; if (live) this.volley(e, pods ? 3 : 2, f, 8); }
      } else {                            // Crown: core opens while the beam charges, then the beam sweeps the road
        const b = this.beam;
        if (!b && e.cd <= 0) { this.beam = { t: 0, dir: this.rand() < .5 ? -1 : 1, u: e.u }; e.open = 1.9; this.emit('charge'); }
        if (b) {
          b.t += dt; b.on = b.t > 1.5; if (b.on && !b.shot) { b.shot = true; this.emit('beam'); }
          b.u = e.u + b.dir * (b.on ? -9 + (b.t - 1.5) * 11 : -9); if (f.round) b.u = wrap(b.u, f.half);
          if (b.on && live && p.h < 3 && Math.abs(this.du(p.u, b.u, f)) < 1.5) this.hurt();
          if (b.t > 3.1) { this.beam = null; e.cd = 1.7; if (live) this.volley(e, 3, f, 9); }
        }
      }
    }
    e.s += v * dt; if (f.round) e.u = wrap(e.u, f.half); else e.u = clamp(e.u, 4 - f.half, f.half - 4);
    if (Math.abs(ds) < 3.4 && Math.abs(this.du(p.u, e.u, f)) < 4.4 && p.inv <= 0 && p.dead <= 0) this.hurt();
  }

  // Rival ships: each keeps its own pace, bends a little toward yours, and can be shot or bumped.
  field(dt) {
    const { p, track } = this, f = this.rf ||= {};
    for (const r of this.rivals) {
      track.scalar(r.s, f); r.stun = Math.max(0, r.stun - dt); r.bump = Math.max(0, r.bump - dt); r.flash = (r.flash || 0) - dt;
      const pull = 1 + clamp((p.s - r.s) / 1800, -.05, .05), want = r.pace * pull * (r.stun > 0 ? .62 : 1); r.v += (want - r.v) * dt * (r.stun > 0 ? 3 : .9);
      r.s = Math.min(r.s + r.v * dt, track.total - 40);
      const k = f.med > .3 || track.fork(r.s), c = k && f.med > .3 ? track.lane(f, r.side) : track.line(r.s) + r.off * (track.holes.some(h => r.s > h.a - 60 && r.s < h.b) ? .2 : 1);
      r.u += clamp(this.du(c, r.u, f) * 2, -11, 11) * dt; if (f.round) r.u = wrap(r.u, f.half); else r.u = clamp(r.u, 2 - f.half, f.half - 2);
      if (!f.solid) { r.gap = (r.gap || 0) + dt; r.h = 4.5 + Math.sin(Math.min(3.1, r.gap * 3)) * 3; } else { r.gap = 0; r.h += (f.lift - r.h) * Math.min(1, dt * 9); }
      const d = this.du(p.u, r.u, f); if (Math.abs(r.s - p.s) < 3.6 && Math.abs(d) < 2.8 && Math.abs(p.h - r.h) < 2 && r.bump <= 0 && p.dead <= 0) { const sg = d < 0 ? -1 : 1; p.uv += sg * 15; r.u -= sg * 1.4; r.bump = .5; if (r.s > p.s) p.v *= .9; else r.v *= .85; this.emit('bump'); }
    }
  }

  result() {
    const won = this.state === 'done', left = this.time / this.limit, share = this.gotStars / Math.max(1, this.stars.length), knocks = this.hits + this.falls;
    const m = { race: left >= .2 ? 3 : left >= .1 ? 2 : 1, stars: share >= .72 ? 3 : share >= .62 ? 2 : 1, rivals: 4 - (this.placed || 3), chase: this.caught < .5 ? 3 : this.caught < .75 ? 2 : 1, survive: knocks <= 1 ? 3 : knocks <= 2 ? 2 : 1, practice: 1, boss: knocks <= 2 ? 3 : knocks <= 5 ? 2 : 1 }[this.goal];
    return { won, goal: this.goal, why: this.why, time: this.clock, left: this.time, stars: this.gotStars, total: this.goal === 'boss' ? 0 : this.goal === 'chase' && won ? this.stars.filter(o => o.s <= this.p.s).length : this.stars.length, combo: this.score - this.gotStars, best: this.best, need: this.need, place: this.placed, bonus: this.bonus, kills: this.kills, hits: this.hits, medal: won ? m : 0 };
  }
}

// Autopilot: drives the title screen and the automated playtests.
export function autopilot(race, skill = 1) {
  const { p, track } = race, f = track.scalar(p.s + 25, race._b || (race._b = {}));
  let target = idealU(f, p.v), bestS = 1e9;
  // In a fork, pick a lane before it splits and hold it.
  const k = track.forks.find(k => p.s > k.a - 90 && p.s < k.b - 40), side = k ? (race.lane === 'risk' ? k.side : -k.side) : 0;
  for (const o of track.pads) if (!(k && o.u * side < 0) && o.s > p.s + 8 && o.s < p.s + 130 && o.s < bestS) { target = o.u; bestS = o.s; }
  if (bestS > p.s + 90) for (const o of race.stars) if (!(k && o.u * side < 0) && !o.got && o.s > p.s + 6 && o.s < p.s + 60) { target = o.u; break; }
  if (k && target * side < f.med + 2) target = track.lane(f, side);
  let fire = false;
  const dodge = (o, w) => { const d = race.du(target, o.u, f); if (Math.abs(d) < w) target = o.u + (race.du(p.u, o.u, f) >= 0 ? w : -w); };
  for (const o of race.shutters) if (o.hp > 0 && o.s > p.s && o.s < p.s + 110) { fire = true; if (o.s < p.s + 80) dodge(o, 6); }
  for (const e of race.enemies) if (e.s > p.s && e.s < p.s + 120) { fire = true; if (e.s < p.s + (FLY[e.kind] ? 24 : 40)) dodge(e, 5); else if (skill > .8 && bestS > 1e8) target = e.u; }
  for (const b of race.bolts) if (b.s > p.s && b.s < p.s + 45) dodge({ u: b.u + b.uv * .95 * (b.s - p.s) / 46 }, 3.6);
  for (const o of track.rotors) if (o.s > p.s && o.s < p.s + 130) {
    const t = (o.s - p.s) / Math.max(30, p.v), seg = 6.2832 / o.n;
    const mid = (o.ph + o.spd * (race.clock + t) + o.arc + (seg - o.arc) / 2) * R;
    let b = null; for (let i = 0; i < o.n; i++) { const u = wrap(mid + i * seg * R, f.half); if (b === null || Math.abs(race.du(u, p.u, f)) < Math.abs(race.du(b, p.u, f))) b = u; } target = b; break;
  }
  for (const r of race.rivals) if (r.s > p.s && r.s < p.s + 110) { fire = true; if (r.s < p.s + 16) dodge(r, 4); }
  for (const m of race.mines) if (m.s > p.s && m.s < p.s + 45) dodge(m, 4);
  const w = race.boss; if (w && !w.dead && race.bolts.length === 0) { fire = true; if (w.type === 1) target = w.u + w.side * 3.1; }
  if (race.beam && race.du(p.u, race.beam.u, f) * race.beam.dir > -1) target = race.beam.u - race.beam.dir * 5;
  for (const h of track.holes) if (h.b > p.s && h.a < p.s + 85 && target * h.side > -3) target = -h.side * 5;
  if (k && f.med > 0) target = side * clamp(target * side, f.med + 2, f.half - 1.5);
  const e = race.du(target, p.u, f);
  return { steer: clamp((e * .28 - p.uv * .045) * (.6 + .4 * skill), -1, 1), fire, pulse: p.pulse >= 1 && race.enemies.length > 1 };
}
