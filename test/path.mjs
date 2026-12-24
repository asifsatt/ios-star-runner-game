// Stars must drift gently: sideways movement per unit travelled, and how sharply that changes, between neighbours in a run and between runs.
import { STAGES, CRAFT, craftStats } from '../src/data.js'; import { Track, FULL, wrap } from '../src/track.js'; import { Race, autopilot } from '../src/sim.js';
let slope = 0, turn = 0, next = 0, got = 0, all = 0, few = 1e9;
for (const st of STAGES) {
  const t = new Track(st), a = t.stars.filter(o => !o.fork); let prev = null; few = Math.min(few, a.length);
  for (let i = 1; i < a.length; i++) { const d = a[i].s - a[i - 1].s, k = wrap(a[i].u - a[i - 1].u, t.scalar(a[i].s, {}).round ? t.scalar(a[i].s, {}).half : 1e9) / Math.max(d, .1); if (d < 20) { slope = Math.max(slope, Math.abs(k)); if (process.env.V && (Math.abs(k) > .14 || prev !== null && Math.abs(k - prev) > .05)) console.log(st.name, a[i].s, a[i].u.toFixed(1), k.toFixed(2), t.toks.find(x => a[i].s < x.s + x.len).kind); if (prev !== null) turn = Math.max(turn, Math.abs(k - prev)); prev = k; } else { prev = null; if (d < 160) next = Math.max(next, Math.abs(k)); } }
  const r = new Race(st, craftStats(CRAFT[0], { engine: 0, grip: 0, cannon: 0, hull: 0, boost: 0, seeker: 0, pulse: 0 })); for (let n = 0; (r.state === 'race' || r.state === 'count') && n < 40000; n++) { r.step(1 / 90, autopilot(r)); r.ev.length = 0; }
  got += r.gotStars; all += a.length;
}
console.log(`steepest drift ${slope.toFixed(2)}, sharpest turn ${turn.toFixed(2)}, between runs ${next.toFixed(2)}, autopilot collects ${(100 * got / all).toFixed(0)}% of ${all}, fewest on a stage ${few}`);
if (slope > .14 || turn > .05 || next > .14) { console.log('FAIL too abrupt'); process.exitCode = 1; }
