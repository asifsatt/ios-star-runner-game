// Each weapon upgrade must do what the hangar says.
import { STAGES, CRAFT, craftStats } from '../src/data.js'; import { Race } from '../src/sim.js';
const up = o => ({ engine: 0, grip: 0, cannon: 0, hull: 0, boost: 0, seeker: 0, pulse: 0, ...o });
const mk = (o, foes) => { const r = new Race(STAGES[0], craftStats(CRAFT[0], up(o))); r.state = 'race'; r.p.s = 100; r.p.v = 80; r.wi = 1e9; r.track.waves = []; r.shutters = []; r.enemies = foes.map(([ds, u]) => ({ kind: 'd', s: 100 + ds, u, u0: u, hp: 1, max: 1, t: 0, cd: 9, flash: 0, h: 1.3 })); return r; };
const go = (r, inp, t = 1.6) => { for (let i = 0; i < t * 90; i++) r.step(1 / 90, inp); return r.kills; };
const F = { steer: 0, fire: true, pulse: false }, one = r => { r.step(1 / 90, F); return r.shots.length; };
const T = [['base fires one bolt', one(mk({}, [])) === 1], ['level 2 fans to three', one(mk({ cannon: 2 }, [])) === 3],
  ['seekers reach a drone the cannon misses', go(mk({}, [[60, 10]]), F, .9) === 0 && go(mk({ seeker: 1 }, [[60, 10]]), F, .9) === 1]];
const line = [[30, 0], [40, 0]], solo = o => { const r = mk(o, line); r.step(1 / 90, F); r.shots.length = 1; r.enemies.forEach(e => e.hp = .5); return go(r, { ...F, fire: false }, .3); };
T.push(['bolts stop at the first drone', solo({}) === 1], ['level 4 pierces', solo({ cannon: 4 }) === 2]);
const pl = o => { const r = mk(o, [[380, 0]]); r.p.pulse = 1; r.step(1 / 90, { steer: 0, fire: false, pulse: true }); return r.kills; }; T.push(['pulse coil reaches further', pl({}) === 0 && pl({ pulse: 5 }) === 1]);
for (const [n, v] of T) { console.log(v ? 'ok  ' : 'FAIL', n); if (!v) process.exitCode = 1; }
