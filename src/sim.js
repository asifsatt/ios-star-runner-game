// Race simulation. Deterministic for a given input stream; emits events for sound and effects.
import { Track, wrap, idealU, slope, ROAD, FULL, R, GRAV } from './track.js';
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const DRONES = {
  d: { name: 'Drifter', hp: 1, speed: .45, size: 1.8, stars: 1 },
  w: { name: 'Weaver', hp: 2, speed: .55, size: 1.8, stars: 2 },
  g: { name: 'Gunner', hp: 3, speed: .5, size: 2, stars: 3 },
  r: { name: 'Rammer', hp: 2, speed: -.2, size: 1.8, stars: 2 },
  s: { name: 'Hauler', hp: 3, speed: .3, size: 2.5, stars: 2 },
  B: { name: 'Warden', hp: 42, speed: 1, size: 3.6, stars: 40 },
};
export const refSpeed = i => 84 + i * 1.8;

export const CONVERGE = 60;
// Where a shot is heading: twin beams steer by the line between them, so the pair stays together.
const aim = b => b.off ? b.u - b.off * Math.max(0, 1 - b.d / CONVERGE) : b.u;

export class Race {
  constructor(stage, stats) {
    this.stage = stage; this.st = stats; this.track = new Track(stage);
    this.limit = Math.round(this.track.length / refSpeed(stage.i) * 1.04) + 4;
    this.time = this.limit; this.clock = 0; this.state = 'count'; this.count = 2.4;
    this.p = { s: 12, u: 0, v: 0, uv: 0, h: 0, vh: 0, air: false, shield: stats.shield, boost: 0, inv: 0, dead: 0, cd: 0, pulse: 0, steer: 0, line: 0 };
    const t = this.track;
    this.stars = t.stars.map(o => ({ ...o, got: false })); this.shutters = t.shutters.map(o => ({ ...o }));
    this.enemies = []; this.shots = []; this.bolts = [];
    this.wi = 0; this.gotStars = 0; this.kills = 0; this.falls = 0; this.hits = 0; this.bonus = 0; this.boss = null;
    this.ev = []; this.f = {}; this.g = {}; this.gun = 0;
  }
  emit(t, o) { this.ev.push({ t, ...o }); }
  du(a, b, f) { return f.round ? wrap(a - b, FULL) : a - b; }

  step(dt, inp) {
    const { p, st, track } = this, f = track.scalar(p.s, this.f);
    if (this.state === 'count') {
      const c = Math.ceil(this.count / .8); this.count -= dt;
      if (this.count <= 0) { this.state = 'race'; p.v = 40; this.emit('go'); } else if (Math.ceil(this.count / .8) !== c) this.emit('tick');
      return;
    }
    if (this.state !== 'race') { p.v += ((this.state === 'done' ? st.speed : 0) - p.v) * dt * 1.2; p.s = Math.min(p.s + p.v * dt, track.total - 60); p.h += (0 - p.h) * dt * 5; return; }
    this.clock += dt; const before = this.time; this.time -= dt;
    if (this.time < 10 && Math.ceil(this.time) !== Math.ceil(before)) this.emit('low');
    if (this.time <= 0) { this.time = 0; this.state = 'fail'; this.emit('fail'); return; }
    p.inv = Math.max(0, p.inv - dt); p.boost = Math.max(0, p.boost - dt); p.cd -= dt;

    if (p.dead > 0) {
      p.dead -= dt; p.v *= Math.exp(-3 * dt);
      if (p.dead <= 0) this.respawn();
      this.world(dt); return;
    }

    // Speed: base cap, boost, and a bonus for holding the fast line through bends.
    const ideal = idealU(f, p.v), bending = Math.abs(f.bend) > .0012;
    p.line = bending && !p.air ? clamp(1 - Math.abs(this.du(p.u, ideal, f)) / 11, 0, 1) : 0;
    let cap = st.speed * (bending ? .93 + .13 * p.line : 1);
    if (p.boost > 0) cap *= 1.38;
    p.v += (cap - p.v) * dt * (p.v < cap ? (p.boost > 0 ? 3 : .9) : .8);

    // Sideways: thrusters, the push of the bend, and gravity pulling back to the floor.
    const steer = p.steer += (clamp(inp.steer, -1, 1) - p.steer) * Math.min(1, dt * 14);
    const ang = slope(p.u, f.k);
    let a = steer * 132 * st.grip * (p.air ? .6 : 1) - p.uv * 3.6;
    if (!p.air) a += -f.bend * p.v * p.v * (f.curl > .4 ? Math.cos(ang) : .35) - GRAV * Math.sin(ang);
    p.uv += a * dt; p.u += p.uv * dt;
    if (f.round) p.u = wrap(p.u, FULL);
    else {
      const m = f.half - 1.3;
      if (Math.abs(p.u) > m) {
        const o = Math.abs(p.u) - m, sg = Math.sign(p.u);
        p.u -= sg * Math.min(o, Math.max(.3, o * 10) * dt * 6 + o * .2); if (p.uv * sg > 0) p.uv *= -.25;
        if (!p.air && f.curl < .9) { p.v -= p.v * .35 * dt; this.emit('scrape', {}); }
      }
    }

    const s0 = p.s; p.s += p.v * dt;
    const g = track.scalar(p.s, this.g);
    // Height
    if (!p.air) {
      if (!g.solid) { p.air = true; p.vh = p.v * .21; p.h = 4.5; this.emit('jump'); }
      else {
        p.h = g.lift;
        for (const k of track.kicks) if (k.s > s0 - 14 && k.s - 14 < p.s && Math.abs(this.du(p.u, k.u, g)) < 3.4) {
          const x = (p.s - (k.s - 14)) / 14;
          if (x >= 1 && s0 < k.s) { p.air = true; p.h = 2.2; p.vh = p.v * .17; this.emit('jump'); } else if (x > 0 && x < 1) p.h = x * 2.2;
        }
      }
    } else {
      p.vh -= 42 * (1 - st.glide) * dt; p.h += p.vh * dt;
      if (g.solid && p.h <= g.lift && p.h > -2.6) { p.air = false; p.h = g.lift; p.vh = 0; this.emit('land'); }
      else if (p.h < -9 || (g.solid && p.h <= -2.6)) { this.falls++; p.dead = 1; p.fell = true; this.emit('fall'); return; }
    }
    if (p.s >= track.length) { this.state = 'done'; this.emit('done'); return; }

    // Pickups
    if (p.h < 1.6 + g.lift) {
      for (const o of this.stars) if (!o.got && o.s > s0 - 1.5 && o.s <= p.s + 1.5 && Math.abs(this.du(p.u, o.u, g)) < 2.6) {
        o.got = true; this.gotStars++; p.pulse = Math.min(1, p.pulse + .035 * st.charge); this.emit('star', { s: o.s, u: o.u });
      }
      for (const o of track.pads) if (o.s + 6 > s0 && o.s - 6 <= p.s && Math.abs(this.du(p.u, o.u, g)) < 3.6) {
        if (p.boost < st.boost - .3) this.emit('boost'); p.boost = st.boost;
      }
    }
    for (const o of this.shutters) if (o.hp > 0 && o.s > s0 && o.s <= p.s + 1.5 && Math.abs(this.du(p.u, o.u, g)) < 4.6 && p.h < 3) { o.hp = 0; this.emit('boom', { s: o.s, u: o.u, big: 0 }); this.hurt(); }
    for (const o of track.rotors) if (o.s > s0 && o.s <= p.s && this.blocked(o, p.u)) this.hurt();

    // Weapons
    if (inp.fire && p.cd <= 0) {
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
    this.world(dt);
  }

  blocked(o, u) {
    const seg = 2 * Math.PI / o.n, e = ROAD / R, at = Math.abs(u) < ROAD ? Math.atan(u / ROAD * Math.tan(e)) : u / R, a = ((at - (o.ph + o.spd * this.clock)) % seg + seg) % seg;
    return a < o.arc;
  }
  respawn() {
    const { p, track } = this;
    if (p.fell) { for (const t of track.toks) if (t.type === 'J' && t.edge <= p.s + 60 && t.land > p.s - 20) p.s = t.land + 12; }
    Object.assign(p, { u: 0, uv: 0, h: 0, vh: 0, air: false, v: 48, inv: 2.2, dead: 0, fell: false, shield: p.shield > 0 ? p.shield : this.st.shield });
    this.emit('respawn');
  }
  hurt() {
    const { p } = this; if (p.inv > 0 || p.dead > 0) return;
    this.hits++; p.shield--; p.inv = 1.6; p.v *= .62; p.boost = 0; this.emit('hurt');
    if (p.shield <= 0) { p.dead = 1.6; this.emit('wreck'); }
  }
  damage(e, d) {
    if (e.dead) return; e.hp -= d; e.flash = .1;
    if (e.hp <= 0) {
      e.dead = true; const k = DRONES[e.kind]; this.kills++; this.bonus += k.stars; this.p.pulse = Math.min(1, this.p.pulse + .07 * this.st.charge);
      this.emit('boom', { s: e.s, u: e.u, big: e.kind === 'B' ? 2 : 1, stars: k.stars });
      if (e.kind === 'B') { this.bolts.length = 0; this.emit('boss'); }
    } else this.emit('hit', { s: e.s, u: e.u });
  }

  world(dt) {
    const { p, track, st } = this, f = this.g, w = track.waves;
    while (this.wi < w.length && w[this.wi].s < p.s + 340) {
      const q = w[this.wi++], k = DRONES[q.kind];
      const hp = q.kind === 'B' ? k.hp + this.stage.line * 22 : k.hp;
      const e = { ...q, u0: q.u, hp, max: hp, t: 0, cd: 1.2, flash: 0, h: 1.3 };
      if (q.kind === 'B') { this.boss = e; e.h = 2.4; this.emit('warn'); }
      this.enemies.push(e);
    }
    for (const e of this.enemies) {
      if (e.dead) continue;
      track.scalar(e.s, f); e.t += dt; e.flash -= dt;
      const k = DRONES[e.kind], ds = e.s - p.s;
      let v = (e.kind === 'B' ? .45 : k.speed) * st.speed;
      if (e.kind === 'w') e.u = e.u0 + Math.sin(e.t * 2) * 7;
      if (e.kind === 'r') { if (ds < 200) { v = -34; e.u += clamp(this.du(p.u, e.u, f), -1, 1) * 5 * dt; } }
      if (e.kind === 'g' && ds < 60 && (e.eng = (e.eng || 0) + dt) < 7 || e.kind === 'B' && ds < 58) {
        v = p.v + ((e.kind === 'B' ? 46 : 44) - ds) * 1.6;
        e.u += clamp(this.du(p.u, e.u, f), -1, 1) * (e.kind === 'B' ? 7 : 6) * dt;
        if (e.kind === 'B') e.u += Math.cos(e.t * 1.3) * 14 * dt;
        e.cd -= dt;
        if (e.cd <= 0 && p.dead <= 0) {
          e.cd = e.kind === 'B' ? 1.5 - this.stage.line * .15 : 1.7;
          const n = e.kind === 'B' ? 3 : 1;
          for (let i = 0; i < n; i++) this.bolts.push({ s: e.s - 2, u: e.u, uv: this.du(p.u, e.u, f) + (i - (n - 1) / 2) * 7.5, h: 1, t: 0 });
          this.emit('bolt');
        }
      }
      e.s += v * dt;
      if (!f.round) e.u = clamp(e.u, -f.half + 2, f.half - 2); else e.u = wrap(e.u, FULL);
      if (Math.abs(e.s - p.s) < 2.8 && Math.abs(this.du(p.u, e.u, f)) < k.size + .9 && Math.abs(p.h - e.h + 1.2) < 2.6 && p.inv <= 0 && p.dead <= 0) { this.damage(e, 6); this.hurt(); }
      if (e.s < p.s - 25 || e.s > p.s + 520) e.gone = true;
    }
    for (const b of this.shots) {
      const s0 = b.s; b.s += (p.v + (b.tgt ? 120 : 230)) * dt; b.life -= dt; track.scalar(b.s, f);
      let best = null, bd = 6.5;
      for (const e of this.enemies) if (!e.dead && e.s > s0 - 2) { const d = Math.abs(this.du(e.u, aim(b), f)); if (d < bd && e.s < b.s + 90) { bd = d; best = e; } }
      if (b.tgt) { if (b.tgt.dead || b.tgt.gone) b.tgt = null; else best = b.tgt; }
      if (b.uv) b.u += b.uv * dt;
      if (best) b.u += clamp(this.du(best.u, aim(b), f), -1, 1) * (b.tgt ? 75 : b.uv ? 0 : 26) * dt;
      b.h += ((best ? best.h : 1) - b.h) * dt * 6;
      if (b.off) { const gap = q => b.off * Math.max(0, 1 - q / CONVERGE), was = gap(b.d); b.d += 230 * dt; b.u += gap(b.d) - was; }
      if (f.round) b.u = wrap(b.u, FULL);
      for (const e of this.enemies) if (!e.dead && e !== b.last && e.s > s0 - 2 && e.s < b.s + 2 && Math.abs(this.du(e.u, b.u, f)) < DRONES[e.kind].size + .5) { this.damage(e, b.dmg); b.last = e; if (!b.pierce) { b.life = 0; break; } }
      if (b.life > 0) for (const o of this.shutters) if (o.hp > 0 && o.s > s0 && o.s <= b.s && Math.abs(this.du(o.u, b.u, f)) < 4) {
        o.hp -= b.dmg; b.life = 0; o.flash = this.clock;
        if (o.hp <= 0) { this.emit('boom', { s: o.s, u: o.u, big: 0 }); } else this.emit('hit', { s: o.s, u: o.u }); break;
      }
      if (b.life > 0) for (const o of track.rotors) if (o.s > s0 && o.s <= b.s && this.blocked(o, b.u)) b.life = 0;
    }
    for (const b of this.bolts) {
      b.t += dt; b.s += (p.v - 46) * dt; b.u += b.uv * dt * .95; track.scalar(b.s, f);
      if (f.round) b.u = wrap(b.u, FULL);
      if (Math.abs(b.s - p.s) < 1.8 && Math.abs(this.du(p.u, b.u, f)) < 1.7 && p.h < 2.4 && p.dead <= 0) { b.t = 9; this.hurt(); }
      if (b.s < p.s - 12 || b.t > 4) b.gone = true;
    }
    this.enemies = this.enemies.filter(e => !e.dead && !e.gone);
    this.shots = this.shots.filter(b => b.life > 0); this.bolts = this.bolts.filter(b => !b.gone);
  }

  result() {
    const won = this.state === 'done', left = this.time / this.limit;
    return { won, time: this.clock, left: this.time, stars: this.gotStars, total: this.stars.length, bonus: this.bonus, kills: this.kills, medal: !won ? 0 : left >= .25 ? 3 : left >= .13 ? 2 : 1 };
  }
}

// Autopilot: drives the title screen and the automated playtests.
export function autopilot(race, skill = 1) {
  const { p, track } = race, f = track.scalar(p.s + 25, race._b || (race._b = {}));
  let target = idealU(f, p.v), bestS = 1e9;
  for (const o of track.pads) if (o.s > p.s + 8 && o.s < p.s + 130 && o.s < bestS) { target = o.u; bestS = o.s; }
  if (bestS > p.s + 90) for (const o of race.stars) if (!o.got && o.s > p.s + 6 && o.s < p.s + 60) { target = o.u; break; }
  let fire = false;
  const dodge = (o, w) => { const d = race.du(target, o.u, f); if (Math.abs(d) < w) target = o.u + (race.du(p.u, o.u, f) >= 0 ? w : -w); };
  for (const o of race.shutters) if (o.hp > 0 && o.s > p.s && o.s < p.s + 110) { fire = true; if (o.s < p.s + 80) dodge(o, 6); }
  for (const e of race.enemies) if (e.s > p.s && e.s < p.s + 120) { fire = true; if (e.s < p.s + 40) dodge(e, 5); else if (skill > .8 && bestS > 1e8) target = e.u; }
  for (const b of race.bolts) if (b.s > p.s && b.s < p.s + 45) dodge({ u: b.u + b.uv * .95 * (b.s - p.s) / 46 }, 3.6);
  for (const o of track.rotors) if (o.s > p.s && o.s < p.s + 130) {
    const t = (o.s - p.s) / Math.max(30, p.v), seg = 6.2832 / o.n;
    const mid = (o.ph + o.spd * (race.clock + t) + o.arc + (seg - o.arc) / 2) * R;
    let b = null; for (let i = 0; i < o.n; i++) { const u = wrap(mid + i * seg * R, FULL); if (b === null || Math.abs(race.du(u, p.u, f)) < Math.abs(race.du(b, p.u, f))) b = u; } target = b; break;
  }
  const e = race.du(target, p.u, f);
  return { steer: clamp((e * .28 - p.uv * .045) * (.6 + .4 * skill), -1, 1), fire, pulse: p.pulse >= 1 && race.enemies.length > 1 };
}
